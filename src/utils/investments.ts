import type {
  AssetValuation,
  EtfLot,
  InvestmentAsset,
} from '../types';
import { normalizeDecimalAmount } from './format';

/** ADR-039: soglia oltre la quale un prezzo automatico è considerato "stale". */
export const PRICE_STALE_DAYS = 3;

/** Formato ISIN standard: 2 lettere paese + 9 alfanumerici + 1 cifra di controllo. */
const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

export function normalizeIsin(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function isValidIsin(raw: string): boolean {
  return ISIN_RE.test(normalizeIsin(raw));
}

/** Converte una quantità (numero positivo, virgola o punto) in numero. */
export function parsePositiveQuantity(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 1e6) / 1e6;
}

/** Come parseItalianAmountToCents ma accetta anche 0 (es. commissioni). */
export function parseEuroToCentsAllowZero(raw: string): number | null {
  const normalized = normalizeDecimalAmount(raw);
  if (normalized === null) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function formatEuroInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function formatQuantity(quantity: number | undefined): string {
  const n = quantity ?? 0;
  return new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4 }).format(n);
}

export interface EtfRecomputeResult {
  quantity: number;
  avgUnitPriceCents: number;
  costBasisCents: number;
}

/**
 * ADR-037: quantità e PMC ponderato calcolati dai lotti di acquisto.
 * PMC = somma(quantità * prezzo unitario) / somma(quantità), arrotondato al centesimo.
 * Le commissioni restano tracciate per lotto ma escluse dal PMC (come da ADR-012).
 */
export function recomputeEtfFromLots(
  lots: Array<Pick<EtfLot, 'quantity' | 'unitPriceCents'>>
): EtfRecomputeResult {
  let quantity = 0;
  let totalCost = 0;
  for (const lot of lots) {
    const q = Number(lot.quantity);
    const p = Number(lot.unitPriceCents);
    if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) continue;
    quantity += q;
    totalCost += q * p;
  }
  quantity = Math.round(quantity * 1e6) / 1e6;
  const avgUnitPriceCents = quantity > 0 ? Math.round(totalCost / quantity) : 0;
  const costBasisCents = Math.round(quantity * avgUnitPriceCents);
  return { quantity, avgUnitPriceCents, costBasisCents };
}

export interface ValuationInput {
  assetId: string;
  valuedAt: string;
  valueCents: number;
  source: AssetValuation['source'];
}

/** ADR-038: inserisce o aggiorna lo snapshot del giorno per lo strumento. */
export function upsertAssetValuation(
  valuations: AssetValuation[],
  input: ValuationInput
): AssetValuation[] {
  const valuedAt = input.valuedAt.slice(0, 10);
  const idx = valuations.findIndex(
    (v) => v.assetId === input.assetId && v.valuedAt.slice(0, 10) === valuedAt
  );
  if (idx >= 0) {
    const existing = valuations[idx];
    if (existing.valueCents === input.valueCents && existing.source === input.source) {
      return valuations;
    }
    const copy = [...valuations];
    copy[idx] = { ...existing, valueCents: input.valueCents, source: input.source };
    return copy;
  }
  return [
    ...valuations,
    {
      id: `val-${input.assetId}-${valuedAt}`,
      assetId: input.assetId,
      valuedAt,
      valueCents: input.valueCents,
      source: input.source,
    },
  ];
}

/**
 * ADR-038: serie storica del portafoglio con carry-forward.
 * Per ogni data somma l'ultimo valore noto (<= data) di ogni strumento attivo.
 */
export function buildInvestmentsCarryForward(
  valuations: AssetValuation[],
  activeAssetIds: string[],
  dates: string[]
): number[] {
  const active = new Set(activeAssetIds);
  const byAsset = new Map<string, AssetValuation[]>();
  for (const id of active) byAsset.set(id, []);
  for (const v of valuations) {
    if (!active.has(v.assetId)) continue;
    byAsset.get(v.assetId)!.push(v);
  }
  for (const list of byAsset.values()) {
    list.sort((a, b) => a.valuedAt.slice(0, 10).localeCompare(b.valuedAt.slice(0, 10)));
  }
  return dates.map((date) => {
    const day = date.slice(0, 10);
    let total = 0;
    for (const list of byAsset.values()) {
      let latest: AssetValuation | undefined;
      for (const v of list) {
        if (v.valuedAt.slice(0, 10) <= day) latest = v;
        else break;
      }
      if (latest) total += latest.valueCents;
    }
    return total;
  });
}

function parseIsoDay(iso: string): number | null {
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? t : null;
}

/** Giorni di calendario tra due date ISO (YYYY-MM-DD...). */
export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = parseIsoDay(fromIso);
  const b = parseIsoDay(toIso);
  if (a === null || b === null) return Number.POSITIVE_INFINITY;
  return Math.floor((b - a) / 86_400_000);
}

export function formatDayIt(iso: string | undefined): string {
  if (!iso) return '—';
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function formatDayMonthIt(iso: string | undefined): string {
  if (!iso) return '—';
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return `${m[3]}-${m[2]}`;
}

/** Formatta un timestamp ISO locale come `oggi hh:mm` (se stesso giorno) o `gg-mm hh:mm`. */
function formatSyncShort(iso: string, todayIso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return formatDayIt(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const localDay = `${yyyy}-${mm}-${dd}`;
  if (localDay === todayIso.slice(0, 10)) return `oggi ${hh}:${min}`;
  return `${dd}-${mm} ${hh}:${min}`;
}

/** Formatta un timestamp ISO locale come `gg-mm-yyyy hh:mm` (o solo data). */
export function formatSyncTimestamp(iso: string | undefined): string {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return formatDayIt(iso);
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return formatDayIt(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

export type FreshnessState = 'fresh' | 'stale' | 'offline' | 'error' | 'manual';

export interface InvestmentsFreshness {
  state: FreshnessState;
  /** Testo completo per badge/header. */
  label: string;
  /** Testo brevissimo per badge compatto in Home. */
  shortLabel: string;
  /** Spiegazione per tooltip/dettaglio. */
  detail: string;
  /** Giorni dall'ultimo valore automatico (Infinity se assente). */
  staleDays: number;
  autoEtfCount: number;
}

export interface FreshnessInput {
  assets: InvestmentAsset[];
  todayIso: string;
  offline: boolean;
  lastPriceSyncAt?: string;
  lastPriceSyncError?: string;
  staleDays?: number;
}

/**
 * ADR-039: stato sintetico della freschezza prezzi ETF.
 * Priorità: offline > errore > manuale (nessun ETF Auto) > stale (> 3 giorni) > fresco.
 */
export function getInvestmentsFreshness(input: FreshnessInput): InvestmentsFreshness {
  const threshold = input.staleDays ?? PRICE_STALE_DAYS;
  const autoEtfs = input.assets.filter(
    (a) => a.assetClass === 'etf' && a.priceSource === 'auto'
  );
  const etfCount = input.assets.filter((a) => a.assetClass === 'etf').length;
  let latestValuedAt: string | undefined;
  for (const a of autoEtfs) {
    if (!a.lastValuedAt) continue;
    if (!latestValuedAt || a.lastValuedAt.slice(0, 10) > latestValuedAt.slice(0, 10)) {
      latestValuedAt = a.lastValuedAt;
    }
  }
  const staleDays = latestValuedAt
    ? Math.max(0, daysBetweenIso(latestValuedAt, input.todayIso))
    : Number.POSITIVE_INFINITY;

  if (input.offline) {
    const detail = latestValuedAt
      ? `Sei offline: i prezzi mostrati sono gli ultimi salvati (${formatDayIt(latestValuedAt)}).`
      : 'Sei offline: vengono mostrati i valori manuali salvati localmente.';
    return {
      state: 'offline',
      label: 'Offline · ultimi prezzi salvati',
      shortLabel: 'Offline',
      detail,
      staleDays,
      autoEtfCount: autoEtfs.length,
    };
  }

  if (input.lastPriceSyncError) {
    return {
      state: 'error',
      label: 'Aggiornamento non riuscito',
      shortLabel: 'Errore',
      detail: input.lastPriceSyncError,
      staleDays,
      autoEtfCount: autoEtfs.length,
    };
  }

  if (autoEtfs.length === 0) {
    return {
      state: 'manual',
      label: 'Solo valori manuali',
      shortLabel: 'Manuale',
      detail:
        etfCount > 0
          ? 'Nessun prezzo automatico disponibile: viene usato il valore manuale di fallback.'
          : input.assets.length > 0
          ? 'Obbligazioni/BOT aggiornati manualmente.'
          : 'Nessuno strumento in portafoglio: aggiungi un ETF o un BOT.',
      staleDays,
      autoEtfCount: 0,
    };
  }

  if (!Number.isFinite(staleDays) || staleDays > threshold) {
    const daysLabel = Number.isFinite(staleDays) ? ` (${staleDays} gg)` : '';
    const eodPart = latestValuedAt ? `EOD ${formatDayMonthIt(latestValuedAt)}` : 'Da aggiornare';
    return {
      state: 'stale',
      label: `${eodPart}${daysLabel}`,
      shortLabel: eodPart,
      detail: `Ultimo prezzo automatico: ${formatDayIt(latestValuedAt)}. Soglia di freschezza: ${threshold} giorni.`,
      staleDays,
      autoEtfCount: autoEtfs.length,
    };
  }

  const fullWhen = input.lastPriceSyncAt
    ? `ultimo controllo ${formatSyncTimestamp(input.lastPriceSyncAt)}`
    : `EOD ${formatDayIt(latestValuedAt)}`;
  const shortWhen = input.lastPriceSyncAt
    ? formatSyncShort(input.lastPriceSyncAt, input.todayIso)
    : `EOD ${formatDayMonthIt(latestValuedAt)}`;
  return {
    state: 'fresh',
    label: `Aggiornato ${shortWhen}`,
    shortLabel: 'Auto',
    detail: `Prezzi automatici aggiornati (${fullWhen}).`,
    staleDays,
    autoEtfCount: autoEtfs.length,
  };
}

export interface AssetPriceBadge {
  kind: 'auto' | 'manual';
  label: string;
  detail: string;
}

/** Etichetta per riga strumento: `Auto · EOD gg-mm` oppure `Manuale`. */
export function getAssetPriceBadge(asset: InvestmentAsset): AssetPriceBadge {
  if (asset.assetClass === 'etf' && asset.priceSource === 'auto') {
    const fxSuffix =
      asset.quoteCurrency && asset.quoteCurrency !== 'EUR'
        ? ` (${asset.quoteCurrency} → EUR)`
        : '';
    return {
      kind: 'auto',
      label: `Auto · EOD ${formatDayMonthIt(asset.lastValuedAt)}${fxSuffix}`,
      detail: `Prezzo automatico Eulerpool (EOD ${formatDayIt(asset.lastValuedAt)}${fxSuffix}).`,
    };
  }
  return {
    kind: 'manual',
    label: 'Manuale',
    detail:
      asset.assetClass === 'etf'
        ? `Valore manuale di fallback (${formatDayIt(asset.lastValuedAt)}). Verrà sostituito al prossimo aggiornamento automatico riuscito.`
        : `Valore aggiornato manualmente (${formatDayIt(asset.lastValuedAt)}).`,
  };
}
