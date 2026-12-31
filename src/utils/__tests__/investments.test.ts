import { describe, expect, it } from 'vitest';
import {
  buildInvestmentsCarryForward,
  formatEuroInput,
  formatQuantity,
  isValidIsin,
  normalizeIsin,
  parseEuroToCentsAllowZero,
  parsePositiveQuantity,
  recomputeEtfFromLots,
  upsertAssetValuation,
} from '../investments';
import { parseEulerpoolExchangePayload } from '../eulerpool';

describe('strumenti finanziari (ADR-037/038)', () => {
  it('normalizza e valida gli ISIN', () => {
    expect(normalizeIsin(' ie00b4l5y983 ')).toBe('IE00B4L5Y983');
    expect(isValidIsin('ie00b4l5y983')).toBe(true);
    expect(isValidIsin('IE00B4L5Y98')).toBe(false);
    expect(isValidIsin('IT0000000000')).toBe(true);
    expect(isValidIsin('123456789012')).toBe(false);
    expect(isValidIsin('')).toBe(false);
  });

  it('interpreta quantità positive con virgola o punto', () => {
    expect(parsePositiveQuantity('12,5')).toBe(12.5);
    expect(parsePositiveQuantity(' 12.5 ')).toBe(12.5);
    expect(parsePositiveQuantity('0')).toBeNull();
    expect(parsePositiveQuantity('-3')).toBeNull();
    expect(parsePositiveQuantity('')).toBeNull();
    expect(parsePositiveQuantity('abc')).toBeNull();
  });

  it('interpreta importi in euro anche a zero', () => {
    expect(parseEuroToCentsAllowZero('1.234,56')).toBe(123456);
    expect(parseEuroToCentsAllowZero('0')).toBe(0);
    expect(parseEuroToCentsAllowZero('9,99')).toBe(999);
    expect(parseEuroToCentsAllowZero('9.99')).toBe(999);
    expect(parseEuroToCentsAllowZero('1234.50')).toBe(123450);
    expect(parseEuroToCentsAllowZero('-1')).toBeNull();
    expect(parseEuroToCentsAllowZero('')).toBeNull();
    expect(formatEuroInput(123456)).toBe('1234,56');
    expect(formatQuantity(12.5)).toBe('12,5');
    expect(formatQuantity(undefined)).toBe('0');
  });

  it('ricalcola quantità, PMC ponderato e costo dai lotti', () => {
    const result = recomputeEtfFromLots([
      { quantity: 10, unitPriceCents: 10000 },
      { quantity: 5, unitPriceCents: 12000 },
      { quantity: 0, unitPriceCents: 99999 },
      { quantity: -1, unitPriceCents: 99999 },
    ]);
    expect(result.quantity).toBe(15);
    expect(result.avgUnitPriceCents).toBe(10667);
    expect(result.costBasisCents).toBe(160005);

    expect(recomputeEtfFromLots([])).toEqual({ quantity: 0, avgUnitPriceCents: 0, costBasisCents: 0 });
  });

  it('upsertAssetValuation aggiorna lo snapshot del giorno senza duplicati', () => {
    const base = [
      { id: 'v1', assetId: 'a1', valuedAt: '2026-01-10', valueCents: 10000, source: 'manual' as const },
    ];
    const same = upsertAssetValuation(base, {
      assetId: 'a1',
      valuedAt: '2026-01-10T12:30:00.000Z',
      valueCents: 10000,
      source: 'manual',
    });
    expect(same).toBe(base);

    const updated = upsertAssetValuation(base, {
      assetId: 'a1',
      valuedAt: '2026-01-10',
      valueCents: 11000,
      source: 'auto',
    });
    expect(updated).not.toBe(base);
    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({ valueCents: 11000, source: 'auto' });

    const added = upsertAssetValuation(updated, {
      assetId: 'a1',
      valuedAt: '2026-01-11',
      valueCents: 12000,
      source: 'auto',
    });
    expect(added).toHaveLength(2);
    expect(added[1].valuedAt).toBe('2026-01-11');
  });

  it('buildInvestmentsCarryForward porta avanti l’ultimo valore noto per ogni strumento attivo', () => {
    const valuations = [
      { id: 'v1', assetId: 'a1', valuedAt: '2026-01-01', valueCents: 10000, source: 'manual' as const },
      { id: 'v2', assetId: 'a1', valuedAt: '2026-01-03', valueCents: 12000, source: 'manual' as const },
      { id: 'v3', assetId: 'a2', valuedAt: '2026-01-02', valueCents: 5000, source: 'manual' as const },
      { id: 'v4', assetId: 'inactive', valuedAt: '2026-01-01', valueCents: 99999, source: 'manual' as const },
    ];
    const series = buildInvestmentsCarryForward(
      valuations,
      ['a1', 'a2'],
      ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04']
    );
    expect(series).toEqual([10000, 15000, 17000, 17000]);
  });

  it('parseEulerpoolExchangePayload preferisce piazze EUR e rifiuta solo valute estere', () => {
    const eurRes = parseEulerpoolExchangePayload([
      { exchange: 'XLON', currency: 'GBP', price: 85.2, timestamp: 1798120000000 },
      { exchange: 'XETR', currency: 'EUR', price: 100.4, timestamp: 1798120000000 },
      { exchange: 'XMIL', currency: 'EUR', price: 100.5, timestamp: 1798120000000 },
    ]);
    expect(eurRes.kind).toBe('ok');
    if (eurRes.kind === 'ok') {
      expect(eurRes.quote.exchange).toBe('XMIL');
      expect(eurRes.quote.price).toBe(100.5);
      expect(eurRes.quote.currency).toBe('EUR');
    }

    const nonEur = parseEulerpoolExchangePayload([
      { exchange: 'XLON', currency: 'USD', price: 112.1, timestamp: 1798120000000 },
      { exchange: 'XLON', currency: 'GBP', price: 88.4, timestamp: 1798120000000 },
    ]);
    expect(nonEur).toEqual({ kind: 'wrong_currency', currencies: ['GBP', 'USD'] });

    // Una quotazione senza timestamp valido viene scartata (non datata "adesso").
    const noTs = parseEulerpoolExchangePayload([
      { exchange: 'XMIL', currency: 'EUR', price: 100.5 },
    ]);
    expect(noTs).toEqual({ kind: 'empty' });
  });
});
