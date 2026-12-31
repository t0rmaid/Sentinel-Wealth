import { isValidIsin, normalizeIsin } from './investments.ts';
import { getLocalIsoDate } from './format.ts';

/** ADR-039: endpoint documentati Eulerpool per quotazioni ETF e multi-borsa. */
export const EULERPOOL_QUOTES_BASE = 'https://api.eulerpool.com/api/1/etf/quotes';
export const EULERPOOL_EXCHANGES_BASE = 'https://api.eulerpool.com/api/1/market/quotes/exchanges';
export const FRANKFURTER_FX_BASE = 'https://api.frankfurter.dev/v1/latest';

export type FxCurrency = 'EUR' | 'GBP' | 'USD' | 'CHF';

const fxCache = new Map<string, { day: string; rate: number }>();

/**
 * ADR-070: converte una valuta estera (GBP/USD/CHF) in EUR usando i tassi ufficiali BCE
 * tramite Frankfurter (gratuita, senza chiave API, CORS aperto), con cache giornaliera.
 */
export async function fetchFxRateToEur(
  currency: FxCurrency,
  fetchImpl: typeof fetch = fetch,
  todayIso: string = getLocalIsoDate()
): Promise<number | null> {
  if (currency === 'EUR') return 1;
  const cached = fxCache.get(currency);
  if (cached && cached.day === todayIso && cached.rate > 0) return cached.rate;
  try {
    const resp = await fetchImpl(`${FRANKFURTER_FX_BASE}?from=${encodeURIComponent(currency)}&to=EUR`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { rates?: Record<string, unknown> };
    const rate = Number(data?.rates?.EUR);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    fxCache.set(currency, { day: todayIso, rate });
    return rate;
  } catch {
    return null;
  }
}

export type EulerpoolErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'not_found'
  | 'rate_limited'
  | 'server'
  | 'http'
  | 'network'
  | 'no_data'
  | 'wrong_currency'
  | 'parse'
  | 'invalid_isin';

export interface EulerpoolQuoteSuccess {
  ok: true;
  isin: string;
  price: number;
  priceCents: number;
  timestampMs: number;
  /** Giorno di riferimento della quotazione EOD (YYYY-MM-DD, locale). */
  quoteDate: string;
  currency?: string;
  exchange?: string;
}

export interface EulerpoolQuoteFailure {
  ok: false;
  error: EulerpoolErrorCode;
  message: string;
}

export type EulerpoolQuoteResult = EulerpoolQuoteSuccess | EulerpoolQuoteFailure;

export interface ParsedEulerpoolQuote {
  price: number;
  timestampMs: number;
  quoteDate: string;
  currency?: string;
  exchange?: string;
}

function normalizeTsMs(rawTs: unknown): number | null {
  if (typeof rawTs === 'string' && rawTs.includes('-')) {
    const parsed = Date.parse(rawTs);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  let ts = Number(rawTs);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  if (ts < 1e12) ts *= 1000;
  return ts;
}

/**
 * Estrae l'ultima coppia [timestamp, prezzo] dalla risposta di
 * GET /api/1/etf/quotes/{identifier} (array di coppie, timestamp in ms).
 * Tollera anche oggetti {timestamp, price/close} per robustezza.
 */
export function parseEulerpoolQuotePayload(payload: unknown): ParsedEulerpoolQuote | null {
  if (!Array.isArray(payload)) return null;
  let best: { price: number; timestampMs: number } | null = null;
  for (const item of payload) {
    let rawTs: unknown;
    let rawPrice: unknown;
    if (Array.isArray(item)) {
      rawTs = item[0];
      rawPrice = item[1];
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      rawTs = obj.timestamp ?? obj.date ?? obj.time;
      rawPrice = obj.price ?? obj.close ?? obj.value;
    } else {
      continue;
    }
    let ts = Number(rawTs);
    const price = Number(rawPrice);
    if (!Number.isFinite(ts) || ts <= 0) continue;
    // Alcune risposte potrebbero esprimere il timestamp in secondi.
    if (ts < 1e12) ts *= 1000;
    if (!Number.isFinite(price) || price <= 0) continue;
    if (!best || ts > best.timestampMs) best = { price, timestampMs: ts };
  }
  if (!best) return null;
  const d = new Date(best.timestampMs);
  if (!Number.isFinite(d.getTime())) return null;
  return {
    price: best.price,
    timestampMs: best.timestampMs,
    quoteDate: getLocalIsoDate(d),
  };
}

function exchangePriority(exchangeRaw: string): number {
  const ex = exchangeRaw.toUpperCase();
  // Preferenza per le piazze EUR più usate su Directa / Europa
  if (ex.includes('XMIL') || ex.includes('MIL') || ex.includes('BIT') || ex.includes('ITALIA')) return 1;
  if (ex.includes('XETR') || ex.includes('XETRA') || ex.endsWith('.DE')) return 2;
  if (ex.includes('XFRA') || ex.includes('FRANKFURT') || ex.includes('GETTEX') || ex.includes('MUNC')) return 3;
  if (ex.includes('XAMS') || ex.includes('XPAR') || ex.includes('EURONEXT')) return 4;
  return 5;
}

export interface ExchangeParseOutcome {
  kind: 'ok';
  quote: ParsedEulerpoolQuote;
}

export interface ExchangeWrongCurrencyOutcome {
  kind: 'wrong_currency';
  currencies: string[];
}

export interface ExchangeEmptyOutcome {
  kind: 'empty';
}

/**
 * ADR-069: seleziona la quotazione in EUR dall'endpoint multi-borsa
 * GET /api/1/market/quotes/exchanges/{identifier}.
 * Se trova solo quotazioni in valuta diversa da EUR (es. USD/GBP/CHF), ritorna
 * `wrong_currency` così non viene mai attaccato il simbolo € a una valuta estera.
 */
export function parseEulerpoolExchangePayload(
  payload: unknown
): ExchangeParseOutcome | ExchangeWrongCurrencyOutcome | ExchangeEmptyOutcome {
  const list: unknown[] | null = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
    ? (() => {
        const obj = payload as Record<string, unknown>;
        if (Array.isArray(obj.quotes)) return obj.quotes;
        if (Array.isArray(obj.exchanges)) return obj.exchanges;
        if (Array.isArray(obj.data)) return obj.data;
        return null;
      })()
    : null;

  if (!list || list.length === 0) return { kind: 'empty' };

  const eurCandidates: Array<{ quote: ParsedEulerpoolQuote; priority: number }> = [];
  const otherCurrencies = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawPrice = obj.price ?? obj.close ?? obj.lastPrice ?? obj.value;
    const price = Number(rawPrice);
    if (!Number.isFinite(price) || price <= 0) continue;

    const currency = typeof obj.currency === 'string' ? obj.currency.trim().toUpperCase() : '';
    const exchange = String(
      obj.exchange ?? obj.exchangeCode ?? obj.mic ?? obj.venue ?? obj.market ?? ''
    ).trim();

    if (currency && currency !== 'EUR') {
      otherCurrencies.add(currency);
      continue;
    }
    if (!currency) continue;

    // Senza timestamp valido non inventiamo "adesso": una quotazione vecchia
    // sembrerebbe fresca. Il fallback storico /etf/quotes potrà fornirla.
    const ts = normalizeTsMs(obj.timestamp ?? obj.date ?? obj.time ?? obj.updatedAt);
    if (ts === null) continue;
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) continue;

    eurCandidates.push({
      quote: {
        price,
        timestampMs: ts,
        quoteDate: getLocalIsoDate(d),
        currency: 'EUR',
        exchange: exchange || undefined,
      },
      priority: exchangePriority(exchange),
    });
  }

  if (eurCandidates.length > 0) {
    eurCandidates.sort(
      (a, b) => a.priority - b.priority || b.quote.timestampMs - a.quote.timestampMs
    );
    return { kind: 'ok', quote: eurCandidates[0].quote };
  }

  if (otherCurrencies.size > 0) {
    return {
      kind: 'wrong_currency',
      currencies: Array.from(otherCurrencies).sort(),
    };
  }

  return { kind: 'empty' };
}

export function buildEulerpoolQuotesUrl(isin: string, apiKey: string, nowMs: number): string {
  const start = nowMs - 21 * 24 * 60 * 60 * 1000;
  const end = nowMs + 24 * 60 * 60 * 1000;
  return `${EULERPOOL_QUOTES_BASE}/${encodeURIComponent(normalizeIsin(isin))}?startdate=${start}&enddate=${end}&token=${encodeURIComponent(apiKey)}`;
}

export function buildEulerpoolExchangesUrl(isin: string, apiKey: string): string {
  return `${EULERPOOL_EXCHANGES_BASE}/${encodeURIComponent(normalizeIsin(isin))}?token=${encodeURIComponent(apiKey)}`;
}

export function classifyEulerpoolHttpError(status: number): { error: EulerpoolErrorCode; message: string } {
  if (status === 401 || status === 403) {
    return { error: 'invalid_key', message: 'Chiave API Eulerpool non valida o non autorizzata.' };
  }
  if (status === 404) {
    return { error: 'not_found', message: 'Strumento non trovato su Eulerpool (ISIN non coperto).' };
  }
  if (status === 429) {
    return { error: 'rate_limited', message: 'Quota richieste Eulerpool esaurita. Riprova più tardi.' };
  }
  if (status >= 500) {
    return { error: 'server', message: 'Eulerpool non disponibile al momento. Riprova più tardi.' };
  }
  return { error: 'http', message: `Errore Eulerpool (HTTP ${status}).` };
}

export interface FetchEulerpoolQuoteOptions {
  isin: string;
  apiKey: string;
  /** Valuta attesa dal fallback storico /api/1/etf/quotes (se != EUR converte via BCE/Frankfurter). */
  quoteCurrency?: FxCurrency;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Recupera l'ultima quotazione EOD in EUR per ISIN da Eulerpool.
 * 1) Tenta prima `/api/1/market/quotes/exchanges/{ISIN}` per filtrare per valuta `EUR`
 *    (priorità Milano / Xetra / Francoforte / Euronext).
 * 2) Se trova solo valute estere (USD/GBP/CHF), blocca con errore `wrong_currency`.
 * 3) Se l'endpoint multi-borsa non risponde dati (404/vuoto), ripiega su `/api/1/etf/quotes/{ISIN}`.
 */
export async function fetchEulerpoolEtfQuote(
  options: FetchEulerpoolQuoteOptions
): Promise<EulerpoolQuoteResult> {
  const apiKey = options.apiKey.trim();
  const isin = normalizeIsin(options.isin);
  if (!apiKey) {
    return {
      ok: false,
      error: 'missing_key',
      message: 'Chiave API Eulerpool mancante. Inseriscila in Impostazioni → Investimenti.',
    };
  }
  if (!isValidIsin(isin)) {
    return {
      ok: false,
      error: 'invalid_isin',
      message: 'ISIN non valido per la ricerca del prezzo.',
    };
  }
  const nowMs = options.nowMs ?? Date.now();
  const doFetch = options.fetchImpl ?? fetch;
  const targetCurrency: FxCurrency = options.quoteCurrency ?? 'EUR';

  // Passo 1: se l'utente ha scelto esplicitamente una valuta estera (es. GBP per LSE),
  // salta direttamente alla quotazione storica e converte via BCE/Frankfurter.
  if (targetCurrency === 'EUR') {
    try {
      const exUrl = buildEulerpoolExchangesUrl(isin, apiKey);
      const exResp = await doFetch(exUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (exResp.ok) {
        const exText = await exResp.text().catch(() => '');
        if (exText) {
          try {
            const exPayload = JSON.parse(exText);
            const outcome = parseEulerpoolExchangePayload(exPayload);
            if (outcome.kind === 'ok') {
              return {
                ok: true,
                isin,
                price: outcome.quote.price,
                priceCents: Math.round(outcome.quote.price * 100),
                timestampMs: outcome.quote.timestampMs,
                quoteDate: outcome.quote.quoteDate,
                currency: outcome.quote.currency,
                exchange: outcome.quote.exchange,
              };
            }
            if (outcome.kind === 'wrong_currency') {
              return {
                ok: false,
                error: 'wrong_currency',
                message: `Quotazione trovata solo in ${outcome.currencies.join('/')}, non in EUR. Imposta la valuta in Anagrafica o usa il valore manuale.`,
              };
            }
          } catch {
            // Risposta non JSON: prova il fallback storico
          }
        }
      } else if (exResp.status === 401 || exResp.status === 403 || exResp.status === 429) {
        const info = classifyEulerpoolHttpError(exResp.status);
        return { ok: false, error: info.error, message: info.message };
      }
    } catch {
      // Rete non disponibile o endpoint bloccato: lascia gestire il fallback/errore sotto
    }
  }

  // Passo 2: fallback storico ETF
  const url = buildEulerpoolQuotesUrl(isin, apiKey, nowMs);
  let response: Response;
  try {
    response = await doFetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
  } catch {
    return {
      ok: false,
      error: 'network',
      message: 'Impossibile contattare Eulerpool: controlla la connessione e riprova.',
    };
  }

  let text = '';
  try {
    text = await response.text();
  } catch {
    text = '';
  }

  if (!response.ok) {
    const info = classifyEulerpoolHttpError(response.status);
    return { ok: false, error: info.error, message: info.message };
  }

  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    return { ok: false, error: 'parse', message: 'Risposta Eulerpool non leggibile.' };
  }

  const parsed = parseEulerpoolQuotePayload(payload);
  if (!parsed) {
    return {
      ok: false,
      error: 'no_data',
      message: 'Nessun prezzo disponibile su Eulerpool per questo ISIN.',
    };
  }

  let finalPrice = parsed.price;
  if (targetCurrency !== 'EUR') {
    const fxRate = await fetchFxRateToEur(targetCurrency, doFetch);
    if (!fxRate) {
      return {
        ok: false,
        error: 'network',
        message: `Impossibile scaricare il cambio ${targetCurrency} → EUR dalla BCE.`,
      };
    }
    finalPrice = parsed.price * fxRate;
  }

  return {
    ok: true,
    isin,
    price: finalPrice,
    priceCents: Math.round(finalPrice * 100),
    timestampMs: parsed.timestampMs,
    quoteDate: parsed.quoteDate,
    currency: 'EUR',
  };
}
