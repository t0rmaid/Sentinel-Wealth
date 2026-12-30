import type { TransactionKind } from '../types';

export const ALL_TRANSACTION_KINDS: TransactionKind[] = ['expense', 'income', 'transfer'];

/** ADR-088: chiave localStorage dei filtri tipo movimento (azzerata da reset/demo). */
export const TX_KIND_FILTERS_STORAGE_KEY = 'pw_tx_kind_filters_v1';

function isTransactionKind(value: unknown): value is TransactionKind {
  return value === 'expense' || value === 'income' || value === 'transfer';
}

/** Converte il contenuto grezzo di localStorage in filtri validi (sicuro contro JSON corrotto). */
export function parseStoredTxKindFilters(raw: string | null): TransactionKind[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeTxKindFilters(parsed.filter(isTransactionKind));
  } catch {
    return [];
  }
}

export function readStoredTxKindFilters(): TransactionKind[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    return parseStoredTxKindFilters(localStorage.getItem(TX_KIND_FILTERS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function writeStoredTxKindFilters(filters: TransactionKind[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (filters.length === 0) {
      localStorage.removeItem(TX_KIND_FILTERS_STORAGE_KEY);
    } else {
      localStorage.setItem(TX_KIND_FILTERS_STORAGE_KEY, JSON.stringify(filters));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredTxKindFilters(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(TX_KIND_FILTERS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Normalizza i tipi selezionati:
 * - lista vuota o tutti e tre i tipi => [] (Tutti / nessun filtro);
 * - deduplica e mantiene l'ordine canonico.
 */
export function normalizeTxKindFilters(kinds: TransactionKind[]): TransactionKind[] {
  const set = new Set(kinds);
  const normalized = ALL_TRANSACTION_KINDS.filter((k) => set.has(k));
  if (normalized.length === 0 || normalized.length === ALL_TRANSACTION_KINDS.length) return [];
  return normalized;
}

export function isTxKindFilterAll(filters: TransactionKind[]): boolean {
  return normalizeTxKindFilters(filters).length === 0;
}

/**
 * Toggle multi-select di un chip tipo movimento:
 * - da "Tutti" (nessun filtro) toccando un tipo si isola solo quel tipo;
 * - toccando un tipo già attivo lo si rimuove;
 * - rimuovendo l'ultimo tipo attivo si torna a "Tutti";
 * - selezionando tutti e tre i tipi si torna a "Tutti".
 */
export function toggleTxKindFilter(current: TransactionKind[], kind: TransactionKind): TransactionKind[] {
  const base = normalizeTxKindFilters(current);
  if (base.length === 0) return [kind];
  if (base.includes(kind)) {
    const next = base.filter((k) => k !== kind);
    return next.length === 0 ? [] : next;
  }
  return normalizeTxKindFilters([...base, kind]);
}

export function matchesTxKindFilters(kind: TransactionKind, filters: TransactionKind[]): boolean {
  const normalized = normalizeTxKindFilters(filters);
  return normalized.length === 0 || normalized.includes(kind);
}
