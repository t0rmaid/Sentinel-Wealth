import { describe, expect, it } from 'vitest';
import {
  formatDateWithFormat,
  formatEur,
  formatFileSize,
  formatMonthLabel,
  getLocalIsoDate,
  getLocalIsoDateFromIso,
  normalizeDateFormat,
  parseItalianAmountToCents,
  parseSignedEuroToCents,
} from '../format';

describe('date locali (ADR-047)', () => {
  it('getLocalIsoDate usa i componenti locali e non UTC', () => {
    const local = new Date(2026, 0, 5, 0, 30, 0);
    expect(getLocalIsoDate(local)).toBe('2026-01-05');

    const endOfDay = new Date(2026, 11, 31, 23, 59, 59);
    expect(getLocalIsoDate(endOfDay)).toBe('2026-12-31');
  });

  it('getLocalIsoDateFromIso converte il timestamp nella data locale', () => {
    const localMidnight = new Date(2026, 11, 20, 0, 30, 0);
    expect(getLocalIsoDateFromIso(localMidnight.toISOString())).toBe('2026-12-20');
    expect(getLocalIsoDateFromIso(null)).toBeNull();
    expect(getLocalIsoDateFromIso('non-una-data')).toBeNull();
  });
});

describe('formattazione date', () => {
  it('supporta tutti i formati', () => {
    expect(formatDateWithFormat('2026-12-20', 'dd-mm-yyyy')).toBe('20-12-2026');
    expect(formatDateWithFormat('2026-12-20', 'dd/mm/yyyy')).toBe('20/12/2026');
    expect(formatDateWithFormat('2026-12-20', 'dd.mm.yyyy')).toBe('20.12.2026');
    expect(formatDateWithFormat('2026-12-20', 'yyyy-mm-dd')).toBe('2026-12-20');
    expect(formatDateWithFormat('2026-12-20', 'mm/dd/yyyy')).toBe('12/20/2026');
    expect(formatDateWithFormat('2026-12-04', 'd-mmm-yyyy')).toBe('4 dic 2026');
    expect(formatDateWithFormat('2026-12-04', 'd-mmmm-yyyy')).toBe('4 dicembre 2026');
  });

  it('normalizza formati sconosciuti al default', () => {
    expect(normalizeDateFormat('formato-invalido')).toBe('dd-mm-yyyy');
    expect(normalizeDateFormat(undefined)).toBe('dd-mm-yyyy');
    expect(normalizeDateFormat('yyyy-mm-dd')).toBe('yyyy-mm-dd');
  });

  it('formatta etichette mese e importi', () => {
    expect(formatMonthLabel('2026-12')).toBe('Dicembre 2026');
    expect(formatMonthLabel('non-valido')).toBe('non-valido');
    expect(formatEur(123456)).toMatch(/1\.?234,56/);
    expect(formatEur(1234567)).toMatch(/12\.345,67/);
    expect(formatEur(1234567, { signed: true })).toMatch(/\+.*12\.345,67/);
    expect(formatEur(-500)).toMatch(/-.*5,00/);
    expect(formatEur(123456, { masked: true })).not.toMatch(/\d/);
  });
});

describe('parseItalianAmountToCents', () => {
  it('interpreta importi italiani', () => {
    expect(parseItalianAmountToCents('1.234,56')).toBe(123456);
    expect(parseItalianAmountToCents('12,5')).toBe(1250);
    expect(parseItalianAmountToCents(' 10 ')).toBe(1000);
  });

  it('accetta il punto decimale senza moltiplicare gli importi', () => {
    expect(parseItalianAmountToCents('10.50')).toBe(1050);
    expect(parseItalianAmountToCents('10.5')).toBe(1050);
    expect(parseItalianAmountToCents('1.500.50')).toBe(150050);
    expect(parseItalianAmountToCents('1,234.56')).toBe(123456);
    expect(parseItalianAmountToCents('10.500')).toBe(1050000);
    expect(parseItalianAmountToCents('€ 1.234,56')).toBe(123456);
  });

  it('rifiuta valori vuoti, non numerici o non positivi', () => {
    expect(parseItalianAmountToCents('')).toBeNull();
    expect(parseItalianAmountToCents('0')).toBeNull();
    expect(parseItalianAmountToCents('-5')).toBeNull();
    expect(parseItalianAmountToCents('abc')).toBeNull();
    expect(parseItalianAmountToCents('1,2,3')).toBeNull();
    expect(parseItalianAmountToCents('10..50')).toBeNull();
    expect(parseItalianAmountToCents('10,')).toBeNull();
  });

  it('parseSignedEuroToCents gestisce segno e zero', () => {
    expect(parseSignedEuroToCents('-1.234,56')).toBe(-123456);
    expect(parseSignedEuroToCents('0')).toBe(0);
    expect(parseSignedEuroToCents('10.50')).toBe(1050);
    expect(parseSignedEuroToCents('')).toBeNull();
    expect(parseSignedEuroToCents('non-valido')).toBeNull();
  });
});

describe('formatFileSize (ADR-048)', () => {
  it('formatta byte, KB, MB e GB in stile italiano', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1,5 KB');
    expect(formatFileSize(12 * 1024)).toBe('12 KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2,50 MB');
    expect(formatFileSize(15 * 1024 * 1024)).toBe('15,0 MB');
    expect(formatFileSize(2 * 1024 * 1024 * 1024)).toBe('2,00 GB');
    expect(formatFileSize(-1)).toBe('');
    expect(formatFileSize(Number.NaN)).toBe('');
  });
});
