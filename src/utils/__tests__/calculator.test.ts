import { describe, expect, it } from 'vitest';
import {
  computeCalcOp,
  computePercent,
  formatCalcNumber,
  formatPercentLabel,
  parseCalcNumber,
  parseItalianPercent,
  roundToCents,
  toPositiveApplyValue,
} from '../calculator';

describe('calcolatrice (ADR-074)', () => {
  it('formatta i numeri in locale italiano senza artefatti floating-point', () => {
    expect(formatCalcNumber(45.5)).toBe('45,5');
    expect(formatCalcNumber(0.1 + 0.2)).toBe('0,3');
    expect(formatCalcNumber(1234.56)).toBe('1234,56');
    expect(formatCalcNumber(-2.5)).toBe('-2,5');
    expect(formatCalcNumber(-0.001)).toBe('0');
    expect(formatCalcNumber(Number.NaN)).toBe('0');
    expect(roundToCents(10.005)).toBeCloseTo(10.01, 2);
    expect(roundToCents(-10.005)).toBeCloseTo(-10.01, 2);
    expect(roundToCents(-0.001)).toBe(0);
  });

  it('esegue le operazioni con errori espliciti per divisione per zero e overflow', () => {
    expect(computeCalcOp(2, 3, '+')).toEqual({ ok: true, value: 5 });
    expect(computeCalcOp(10, 4, '-')).toEqual({ ok: true, value: 6 });
    expect(computeCalcOp(2.5, 4, '×')).toEqual({ ok: true, value: 10 });
    expect(computeCalcOp(10, 4, '÷')).toEqual({ ok: true, value: 2.5 });
    expect(computeCalcOp(10, 3, '÷')).toEqual({ ok: true, value: 3.333333 });

    const divZero = computeCalcOp(10, 0, '÷');
    expect(divZero.ok).toBe(false);
    if (!divZero.ok) expect(divZero.error).toContain('dividere per zero');

    const overflow = computeCalcOp(1e308, 10, '×');
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error).toContain('fuori intervallo');
  });

  it('interpreta il display e valida il valore applicabile', () => {
    expect(parseCalcNumber('12,34')).toBe(12.34);
    expect(parseCalcNumber('0,')).toBe(0);
    expect(parseCalcNumber('1.234,5')).toBe(1234.5);
    expect(parseCalcNumber('12.5')).toBe(12.5);
    expect(parseCalcNumber('1,2,3')).toBeNull();
    expect(parseCalcNumber('abc')).toBeNull();
    expect(parseCalcNumber('')).toBeNull();

    expect(toPositiveApplyValue(12.344)).toBe(12.34);
    expect(toPositiveApplyValue(12.345)).toBe(12.35);
    expect(toPositiveApplyValue(0)).toBeNull();
    expect(toPositiveApplyValue(-5)).toBeNull();
    expect(toPositiveApplyValue(Number.NaN)).toBeNull();
    expect(toPositiveApplyValue(1e20)).toBeNull();
  });
});

describe('calcolo percentuale (ADR-074)', () => {
  it('calcola sconto, aumento e quota con arrotondamento ai centesimi', () => {
    expect(computePercent('discount', '120,00', '20')).toEqual({
      valid: true,
      baseCents: 12000,
      pct: 20,
      deltaCents: 2400,
      resultCents: 9600,
    });
    expect(computePercent('markup', '100', '20')).toEqual({
      valid: true,
      baseCents: 10000,
      pct: 20,
      deltaCents: 2000,
      resultCents: 12000,
    });
    expect(computePercent('part', '250,50', '10')).toEqual({
      valid: true,
      baseCents: 25050,
      pct: 10,
      deltaCents: 2505,
      resultCents: 2505,
    });
    expect(computePercent('discount', '19,99', '12,5')).toMatchObject({
      valid: true,
      resultCents: 1749,
    });
  });

  it('spiega gli errori di validazione e limita le percentuali per modalità', () => {
    const empty = computePercent('discount', '', '');
    expect(empty).toEqual({ valid: false, error: null });

    const missingBase = computePercent('discount', '', '20');
    expect(missingBase.valid).toBe(false);
    if (!missingBase.valid) expect(missingBase.error).toContain('importo di partenza');

    const zeroBase = computePercent('discount', '0', '20');
    expect(zeroBase.valid).toBe(false);
    if (!zeroBase.valid) expect(zeroBase.error).toContain('maggiore di zero');

    const badPct = computePercent('discount', '100', 'abc');
    expect(badPct.valid).toBe(false);
    if (!badPct.valid) expect(badPct.error).toContain('percentuale valida');

    const tooMuchDiscount = computePercent('discount', '100', '101');
    expect(tooMuchDiscount.valid).toBe(false);
    if (!tooMuchDiscount.valid) expect(tooMuchDiscount.error).toBe('Lo sconto deve essere tra 0 e 100%.');

    const negativeMarkup = computePercent('markup', '100', '-1');
    expect(negativeMarkup.valid).toBe(false);
    if (!negativeMarkup.valid) expect(negativeMarkup.error).toContain('tra 0 e 1000%');

    const tooMuchPart = computePercent('part', '100', '150');
    expect(tooMuchPart.valid).toBe(false);
    if (!tooMuchPart.valid) expect(tooMuchPart.error).toBe('La quota percentuale deve essere tra 0 e 100%.');

    const zeroDiscountResult = computePercent('discount', '100', '100');
    expect(zeroDiscountResult.valid).toBe(false);
    if (!zeroDiscountResult.valid) expect(zeroDiscountResult.error).toContain('azzera il risultato');

    const zeroPart = computePercent('part', '100', '0');
    expect(zeroPart.valid).toBe(false);
    if (!zeroPart.valid) expect(zeroPart.error).toContain('maggiore di zero');

    const maxMarkup = computePercent('markup', '10', '1000');
    expect(maxMarkup).toMatchObject({ valid: true, resultCents: 11000 });
  });

  it('gestisce input percentuali e etichette in formato italiano', () => {
    expect(parseItalianPercent(' 12,5 % ')).toBe(12.5);
    expect(parseItalianPercent('-3')).toBe(-3);
    expect(parseItalianPercent('')).toBeNull();
    expect(parseItalianPercent('12,5,6')).toBeNull();
    expect(parseItalianPercent('1%2')).toBeNull();
    expect(formatPercentLabel(20)).toBe('20%');
    expect(formatPercentLabel(12.5)).toBe('12,5%');
    expect(formatPercentLabel(Number.NaN)).toBe('0%');
  });
});
