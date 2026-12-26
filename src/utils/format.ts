const eurFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const eurCompactFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const pctFormatter = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const PRIVACY_MASK = '••••••';

export function formatEur(
  cents: number,
  opts?: { signed?: boolean; compact?: boolean; masked?: boolean }
): string {
  if (opts?.masked) return `€ ${PRIVACY_MASK}`;
  const value = cents / 100;
  const absFormatted = opts?.compact
    ? eurCompactFormatter.format(Math.abs(value))
    : eurFormatter.format(Math.abs(value));

  if (cents < 0) return `-${absFormatted}`;
  if (opts?.signed && cents > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatEurAxis(cents: number, masked = false): string {
  if (masked) return '•••';
  const value = cents / 100;
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    const formatted = Number.isInteger(k) ? k.toString() : k.toFixed(1).replace('.', ',');
    return `€\u00A0${formatted}k`;
  }
  return eurCompactFormatter.format(value);
}

export function formatPct(ratio: number, signed = true): string {
  const pct = ratio * 100;
  const absFormatted = pctFormatter.format(Math.abs(pct));
  if (pct < 0) return `-${absFormatted}%`;
  if (signed && pct > 0) return `+${absFormatted}%`;
  return `${absFormatted}%`;
}

import type { DateFormatId } from '../types';

const MONTHS_ABBR_IT_LOWER = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];

const MONTHS_FULL_IT_LOWER = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

export const DATE_FORMAT_OPTIONS: { id: DateFormatId; label: string }[] = [
  { id: 'dd-mm-yyyy', label: 'DD-MM-YYYY' },
  { id: 'dd/mm/yyyy', label: 'DD/MM/YYYY' },
  { id: 'dd.mm.yyyy', label: 'DD.MM.YYYY' },
  { id: 'yyyy-mm-dd', label: 'YYYY-MM-DD' },
  { id: 'mm/dd/yyyy', label: 'MM/DD/YYYY' },
  { id: 'd-mmm-yyyy', label: 'D MMM YYYY' },
  { id: 'd-mmmm-yyyy', label: 'D MMMM YYYY' },
];

export const DEFAULT_DATE_FORMAT: DateFormatId = 'dd-mm-yyyy';

export function normalizeDateFormat(format: string | null | undefined): DateFormatId {
  return DATE_FORMAT_OPTIONS.some((o) => o.id === format)
    ? (format as DateFormatId)
    : DEFAULT_DATE_FORMAT;
}

let activeDateFormat: DateFormatId = DEFAULT_DATE_FORMAT;

/** Sincronizzato da App a ogni render: tutti i formatDateFull() senza secondo argomento usano questo. */
export function setActiveDateFormat(format: DateFormatId): void {
  activeDateFormat = normalizeDateFormat(format);
}

export function getActiveDateFormat(): DateFormatId {
  return activeDateFormat;
}

export function formatDateWithFormat(isoDate: string, format: DateFormatId): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  const monthIdx = Number(m) - 1;
  const day = String(Number(d));
  const year = y;
  const abbr = MONTHS_ABBR_IT_LOWER[monthIdx] ?? m;
  const full = MONTHS_FULL_IT_LOWER[monthIdx] ?? m;

  switch (format) {
    case 'dd/mm/yyyy':
      return `${d}/${m}/${y}`;
    case 'dd.mm.yyyy':
      return `${d}.${m}.${y}`;
    case 'yyyy-mm-dd':
      return `${y}-${m}-${d}`;
    case 'mm/dd/yyyy':
      return `${m}/${d}/${y}`;
    case 'd-mmm-yyyy':
      return `${day} ${abbr} ${year}`;
    case 'd-mmmm-yyyy':
      return `${day} ${full} ${year}`;
    case 'dd-mm-yyyy':
    default:
      return `${d}-${m}-${y}`;
  }
}

/**
 * Data locale `YYYY-MM-DD` (mai UTC: `toISOString()` in Italia restituirebbe
 * il giorno precedente tra mezzanotte e le 01:00/02:00).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Converte un timestamp ISO (es. `lastPriceSyncAt`) nella data locale `YYYY-MM-DD`. */
export function getLocalIsoDateFromIso(iso: string | undefined | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return getLocalIsoDate(d);
}

export function formatDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}-${m}-${y}`;
}

export function formatDateFull(isoDate: string, format: DateFormatId = activeDateFormat): string {
  return formatDateWithFormat(isoDate, normalizeDateFormat(format));
}

const MONTH_NAMES_IT = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  if (!y || !Number.isFinite(idx) || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES_IT[idx]} ${y}`;
}

export function formatDateAxis(isoDate: string, spanDays: number): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  if (spanDays <= 45) {
    return date.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' });
  }
  if (spanDays <= 240) {
    return date.toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
  }
  return date.toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
}

export function parseItalianAmountToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace('€', '').replace(/\./g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${(kb < 10 ? kb.toFixed(1) : kb.toFixed(0)).replace('.', ',')} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${(mb < 10 ? mb.toFixed(2) : mb.toFixed(1)).replace('.', ',')} MB`;
  }
  return `${(mb / 1024).toFixed(2).replace('.', ',')} GB`;
}

export function getCostBasisCents(asset: {
  assetClass: 'etf' | 'bond_bot';
  quantity?: number;
  avgUnitPriceCents?: number;
  purchaseCostCents?: number;
}): number {
  if (asset.assetClass === 'etf') {
    return Math.round((asset.quantity ?? 0) * (asset.avgUnitPriceCents ?? 0));
  }
  return asset.purchaseCostCents ?? 0;
}
