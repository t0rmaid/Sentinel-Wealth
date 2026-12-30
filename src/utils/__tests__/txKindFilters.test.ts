import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TX_KIND_FILTERS_STORAGE_KEY,
  clearStoredTxKindFilters,
  isTxKindFilterAll,
  matchesTxKindFilters,
  normalizeTxKindFilters,
  parseStoredTxKindFilters,
  readStoredTxKindFilters,
  toggleTxKindFilter,
  writeStoredTxKindFilters,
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

describe('persistenza filtri tipo movimento e reset (v1.8.18)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function makeStorage(initial: Record<string, string> = {}) {
    const store = new Map(Object.entries(initial));
    const storage = {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      get length() {
        return store.size;
      },
    };
    vi.stubGlobal('localStorage', storage);
    return { store, storage };
  }

  it('interpreta in modo sicuro JSON e valori non validi', () => {
    expect(parseStoredTxKindFilters(null)).toEqual([]);
    expect(parseStoredTxKindFilters('non-json')).toEqual([]);
    expect(parseStoredTxKindFilters('{"a":1}')).toEqual([]);
    expect(parseStoredTxKindFilters('["bogus","expense"]')).toEqual(['expense']);
    expect(parseStoredTxKindFilters('["transfer","income","expense"]')).toEqual([]);
  });

  it('legge e scrive solo i filtri attivi, rimuovendo la chiave quando si torna a Tutti', () => {
    const { store } = makeStorage({ [TX_KIND_FILTERS_STORAGE_KEY]: '["income"]' });
    expect(readStoredTxKindFilters()).toEqual(['income']);

    writeStoredTxKindFilters(['expense', 'transfer']);
    expect(store.get(TX_KIND_FILTERS_STORAGE_KEY)).toBe('["expense","transfer"]');

    writeStoredTxKindFilters([]);
    expect(store.has(TX_KIND_FILTERS_STORAGE_KEY)).toBe(false);
    expect(readStoredTxKindFilters()).toEqual([]);
  });

  it('clearStoredTxKindFilters azzera la preferenza salvata', () => {
    const { store } = makeStorage({ [TX_KIND_FILTERS_STORAGE_KEY]: '["expense"]' });
    clearStoredTxKindFilters();
    expect(store.has(TX_KIND_FILTERS_STORAGE_KEY)).toBe(false);
  });
});
