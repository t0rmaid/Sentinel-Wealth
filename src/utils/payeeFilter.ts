import type { Payee, Transaction } from '../types';
import { normalizePayeeName } from './payees';

export interface PayeeFilterOption {
  key: string;
  name: string;
  usage: number;
}

/** ADR-068: beneficiari disponibili nel filtro (tabella payees + nomi presenti nelle transazioni). */
export function collectPayeeFilterOptions(
  payees: ReadonlyArray<Payee>,
  transactions: ReadonlyArray<Pick<Transaction, 'payee'>>
): PayeeFilterOption[] {
  const map = new Map<string, PayeeFilterOption>();
  for (const p of payees) {
    const name = p.name?.trim();
    const key = normalizePayeeName(name ?? '');
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { key, name, usage: Math.max(0, p.usageCount ?? 0) });
    } else if (p.usageCount > existing.usage) {
      existing.usage = p.usageCount;
    }
  }
  const txCounts = new Map<string, number>();
  for (const tx of transactions) {
    const key = normalizePayeeName(tx.payee ?? '');
    if (!key) continue;
    txCounts.set(key, (txCounts.get(key) ?? 0) + 1);
  }
  for (const [key, count] of txCounts) {
    const existing = map.get(key);
    if (existing) {
      existing.usage = Math.max(existing.usage, count);
    } else {
      const sample = transactions.find((tx) => normalizePayeeName(tx.payee ?? '') === key)?.payee?.trim();
      if (sample) map.set(key, { key, name: sample, usage: count });
    }
  }
  return [...map.values()];
}

/** Suggerimenti mentre si digita: prefisso prima, poi uso e alfabetico. */
export function suggestPayeeFilterOptions(
  options: ReadonlyArray<PayeeFilterOption>,
  query: string,
  limit = 8
): PayeeFilterOption[] {
  const q = normalizePayeeName(query);
  const matches = q ? options.filter((opt) => opt.key.includes(q)) : [...options];
  matches.sort((a, b) => {
    if (q) {
      const aPrefix = a.key.startsWith(q) ? 0 : 1;
      const bPrefix = b.key.startsWith(q) ? 0 : 1;
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;
    }
    if (b.usage !== a.usage) return b.usage - a.usage;
    return a.name.localeCompare(b.name, 'it');
  });
  return matches.slice(0, limit);
}

/** Confronto sul nome normalizzato: le transazioni salvano il beneficiario come testo. */
export function matchesPayeeFilter(txPayee: string | undefined, selectedPayee: string): boolean {
  const selectedKey = normalizePayeeName(selectedPayee);
  if (!selectedKey) return true;
  return normalizePayeeName(txPayee ?? '') === selectedKey;
}
