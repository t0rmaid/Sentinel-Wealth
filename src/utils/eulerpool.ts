import { isValidIsin, normalizeIsin } from './investments.ts';
import { getLocalIsoDate } from './format.ts';

/** ADR-039: endpoint documentato Eulerpool per le quotazioni storiche ETF. */
export const EULERPOOL_QUOTES_BASE = 'https://api.eulerpool.com/api/1/etf/quotes';

export type EulerpoolErrorCode =
  | 'missing_key'
  | 'invalid_key'
  | 'not_found'
  | 'rate_limited'
  | 'server'
  | 'http'
  | 'network'
  | 'no_data'
  | 'parse'
  | 'invalid_isin';

export interface EulerpoolQuoteSuccess {
  ok: true;
  isin: string;
  price: number;
  priceCents: number;
  timestampMs: number;
  /** Giorno di riferimento della quotazione EOD (YYYY-MM-DD, UTC). */
  quoteDate: string;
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

export function buildEulerpoolQuotesUrl(isin: string, apiKey: string, nowMs: number): string {
  const start = nowMs - 21 * 24 * 60 * 60 * 1000;
  const end = nowMs + 24 * 60 * 60 * 1000;
  return `${EULERPOOL_QUOTES_BASE}/${encodeURIComponent(normalizeIsin(isin))}?startdate=${start}&enddate=${end}&token=${encodeURIComponent(apiKey)}`;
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
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Recupera l'ultima quotazione EOD per ISIN da Eulerpool.
 * Non lancia mai: restituisce sempre un risultato tipizzato per gestire il fallback manuale.
 * La chiave viaggia solo nella richiesta query `token` e non viene mai inclusa nei messaggi d'errore.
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

  return {
    ok: true,
    isin,
    price: parsed.price,
    priceCents: Math.round(parsed.price * 100),
    timestampMs: parsed.timestampMs,
    quoteDate: parsed.quoteDate,
  };
}
