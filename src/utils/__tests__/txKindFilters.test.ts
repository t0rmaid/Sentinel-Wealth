import { describe, expect, it } from 'vitest';
import {
  isTxKindFilterAll,
  matchesTxKindFilters,
  normalizeTxKindFilters,
  toggleTxKindFilter,
} from '../txKindFilters';

describe('filtro multi-select tipi movimento (v1.6.9)', () => {
  it('considera vuoto o tutti e tre i tipi come Tutti', () => {
    expect(normalizeTxKindFilters([])).toEqual([]);
    expect(normalizeTxKindFilters(['transfer', 'expense', 'income'])).toEqual([]);
    expect(isTxKindFilterAll([])).toBe(true);
    expect(isTxKindFilterAll(['expense', 'income', 'transfer'])).toBe(true);
  });

  it('da Tutti isola il tipo toccato e permette di aggiungerne altri', () => {
    const onlyExpense = toggleTxKindFilter([], 'expense');
    expect(onlyExpense).toEqual(['expense']);
    const plusIncome = toggleTxKindFilter(onlyExpense, 'income');
    expect(plusIncome).toEqual(['expense', 'income']);
    const plusTransfer = toggleTxKindFilter(plusIncome, 'transfer');
    expect(plusTransfer).toEqual([]);
    expect(isTxKindFilterAll(plusTransfer)).toBe(true);
  });

  it('deselezionando l ultimo tipo attivo torna a Tutti', () => {
    expect(toggleTxKindFilter(['income'], 'income')).toEqual([]);
    expect(toggleTxKindFilter(['expense', 'income'], 'income')).toEqual(['expense']);
  });

  it('filtra i movimenti in base ai tipi selezionati', () => {
    expect(matchesTxKindFilters('transfer', [])).toBe(true);
    expect(matchesTxKindFilters('transfer', ['expense'])).toBe(false);
    expect(matchesTxKindFilters('transfer', ['expense', 'transfer'])).toBe(true);
  });
});
