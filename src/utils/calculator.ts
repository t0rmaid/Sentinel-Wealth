import { parseItalianAmountToCents } from './format';

/** ADR-074: helper puri e testabili per calcolatrice e calcolo percentuale. */

export type CalcOp = '+' | '-' | '×' | '÷';

export type CalcOpResult = { ok: true; value: number } | { ok: false; error: string };

const CALC_NUMBER_FORMATTER = new Intl.NumberFormat('it-IT', {
  useGrouping: false,
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const PERCENT_NUMBER_FORMATTER = new Intl.NumberFormat('it-IT', {
  useGrouping: false,
  maximumFractionDigits: 2,
});

/** Arrotonda al centesimo evitando artefatti tipo 0.30000000000000004 (simmetrico sui negativi). */
export function roundToCents(value: number): number {
  if (!Number.isFinite(value)) return NaN;
  const scaled = Number((Math.abs(value) * 100).toPrecision(15));
  const rounded = (Math.sign(value) * Math.round(scaled)) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Formatta un numero per il display della calcolatrice (virgola italiana, max 2 decimali). */
export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return CALC_NUMBER_FORMATTER.format(roundToCents(value));
}

/**
 * Parse del display calcolatrice: virgola italiana (con eventuali punti migliaia)
 * oppure punto decimale; spazi ignorati. Input non valido => null.
 */
export function parseCalcNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  if (!/^-?\d+(?:\.\d*)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function computeCalcOp(a: number, b: number, op: CalcOp): CalcOpResult {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return { ok: false, error: 'Numeri non validi.' };
  }
  if (op === '÷' && b === 0) {
    return { ok: false, error: 'Non si può dividere per zero.' };
  }
  let raw: number;
  switch (op) {
    case '+':
      raw = a + b;
      break;
    case '-':
      raw = a - b;
      break;
    case '×':
      raw = a * b;
      break;
    case '÷':
      raw = a / b;
      break;
  }
  if (!Number.isFinite(raw)) {
    return { ok: false, error: 'Risultato fuori intervallo.' };
  }
  // Mantiene una piccola precisione interna (6 decimali) per i passaggi intermedi.
  const value = Number(raw.toFixed(6));
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'Risultato fuori intervallo.' };
  }
  return { ok: true, value };
}

/** Valore positivo applicabile a un importo (arrotondato al centesimo), oppure null. */
export function toPositiveApplyValue(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  const rounded = roundToCents(value);
  if (rounded <= 0) return null;
  if (!Number.isSafeInteger(Math.round(rounded * 100))) return null;
  return rounded;
}

export type PercentMode = 'discount' | 'markup' | 'part';

export interface PercentModeBounds {
  min: number;
  max: number;
  rangeMessage: string;
}

export const PERCENT_MODE_BOUNDS: Record<PercentMode, PercentModeBounds> = {
  discount: { min: 0, max: 100, rangeMessage: 'Lo sconto deve essere tra 0 e 100%.' },
  markup: { min: 0, max: 1000, rangeMessage: "L'aumento deve essere tra 0 e 1000%." },
  part: { min: 0, max: 100, rangeMessage: 'La quota percentuale deve essere tra 0 e 100%.' },
};

export function parseItalianPercent(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\s/g, '')
    .replace(/%$/, '')
    .replace(',', '.');
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export type PercentComputation =
  | {
      valid: true;
      baseCents: number;
      pct: number;
      deltaCents: number;
      resultCents: number;
    }
  | { valid: false; error: string | null };

export function computePercent(
  mode: PercentMode,
  baseText: string,
  pctText: string
): PercentComputation {
  const baseTrim = baseText.trim();
  const pctTrim = pctText.trim();
  if (!baseTrim) {
    return { valid: false, error: pctTrim ? "Inserisci l'importo di partenza." : null };
  }
  const baseCents = parseItalianAmountToCents(baseText);
  if (baseCents === null) {
    return { valid: false, error: 'Inserisci un importo valido maggiore di zero.' };
  }
  if (!Number.isSafeInteger(baseCents)) {
    return { valid: false, error: 'Importo troppo grande.' };
  }
  if (!pctTrim) {
    return { valid: false, error: null };
  }
  const bounds = PERCENT_MODE_BOUNDS[mode];
  const pct = parseItalianPercent(pctText);
  if (pct === null) {
    return { valid: false, error: 'Inserisci una percentuale valida.' };
  }
  if (pct < bounds.min || pct > bounds.max) {
    return { valid: false, error: bounds.rangeMessage };
  }
  const deltaCents = Math.round((baseCents * pct) / 100);
  let resultCents: number;
  if (mode === 'discount') {
    resultCents = Math.max(0, baseCents - deltaCents);
  } else if (mode === 'markup') {
    resultCents = baseCents + deltaCents;
  } else {
    resultCents = deltaCents;
  }
  if (!Number.isSafeInteger(resultCents)) {
    return { valid: false, error: 'Importo troppo grande.' };
  }
  if (resultCents <= 0) {
    return {
      valid: false,
      error:
        mode === 'discount'
          ? 'Lo sconto azzera il risultato: riducilo per poterlo usare.'
          : mode === 'part'
          ? 'La quota deve essere maggiore di zero.'
          : 'Il risultato deve essere maggiore di zero.',
    };
  }
  return { valid: true, baseCents, pct, deltaCents, resultCents };
}

export function formatPercentLabel(pct: number): string {
  if (!Number.isFinite(pct)) return '0%';
  return `${PERCENT_NUMBER_FORMATTER.format(pct)}%`;
}
