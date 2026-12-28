import type { TransactionKind } from '../types';

export const ALL_TRANSACTION_KINDS: TransactionKind[] = ['expense', 'income', 'transfer'];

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
