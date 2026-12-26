import type { Category, Transaction } from '../types';

/**
 * ADR-029 — Suggerimenti e pre-selezione intelligente della Categoria
 * a partire dal Beneficiario (solo Spesa).
 *
 * Regole:
 * - Si guarda solo allo storico reale delle spese (`kind === 'expense'`).
 * - Match del beneficiario per frequenza pura, case-insensitive (trim + spazi compattati).
 * - Si mostrano al massimo le top 3 categorie/sottocategorie con quota >= 15%
 *   (soglia per filtrare il rumore).
 * - Pre-selezione automatica solo ad alta confidenza: >= 85% di quota e >= 2 occorrenze.
 */

export const PAYEE_SUGGESTION_MIN_SHARE = 0.15;
export const PAYEE_AUTO_SELECT_MIN_SHARE = 0.85;
export const PAYEE_AUTO_SELECT_MIN_COUNT = 2;
export const PAYEE_SUGGESTION_LIMIT = 3;

/**
 * ADR-031 — Livelli di confidenza mostrati con sparkle colorato:
 * verde (alta) ≥ 50%, ambra (media) 25–49%, rosso (bassa) < 25%.
 */
export const PAYEE_TIER_HIGH_MIN_SHARE = 0.5;
export const PAYEE_TIER_MEDIUM_MIN_SHARE = 0.25;
export type SuggestionConfidenceTier = 'high' | 'medium' | 'low';

export function getSuggestionConfidenceTier(share: number): SuggestionConfidenceTier {
  if (share >= PAYEE_TIER_HIGH_MIN_SHARE - 1e-9) return 'high';
  if (share >= PAYEE_TIER_MEDIUM_MIN_SHARE - 1e-9) return 'medium';
  return 'low';
}

export interface PayeeCategorySuggestion {
  categoryId: string;
  parentName?: string;
  name: string;
  icon?: string;
  count: number;
  /** Quota sul totale delle spese che hanno questo beneficiario (0..1). */
  share: number;
}

export interface PayeeCategorySuggestionsResult {
  suggestions: PayeeCategorySuggestion[];
  highConfidenceCategoryId: string | null;
  totalCount: number;
}

export const EMPTY_PAYEE_SUGGESTIONS: PayeeCategorySuggestionsResult = {
  suggestions: [],
  highConfidenceCategoryId: null,
  totalCount: 0,
};

interface PayeeStat {
  total: number;
  counts: Map<string, number>;
}

export interface PayeeCategoryIndex {
  byPayee: Map<string, PayeeStat>;
  /** Solo categorie di tipo `expense` (comprese le sottocategorie). */
  expenseCategoriesById: Map<string, Category>;
}

export function normalizePayeeKey(value: string | undefined | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Indicizza lo storico delle spese per beneficiario normalizzato.
 * Da costruire una sola volta con `useMemo` su transazioni + categorie.
 */
export function buildPayeeCategoryIndex(
  transactions: Transaction[],
  categories: Category[]
): PayeeCategoryIndex {
  const expenseCategoriesById = new Map<string, Category>();
  for (const c of categories) {
    if (c.kind === 'expense') expenseCategoriesById.set(c.id, c);
  }

  const byPayee = new Map<string, PayeeStat>();
  for (const tx of transactions) {
    if (tx.kind !== 'expense') continue;
    const key = normalizePayeeKey(tx.payee);
    if (!key) continue;

    let stat = byPayee.get(key);
    if (!stat) {
      stat = { total: 0, counts: new Map() };
      byPayee.set(key, stat);
    }
    stat.total += 1;

    if (tx.categoryId && expenseCategoriesById.has(tx.categoryId)) {
      stat.counts.set(tx.categoryId, (stat.counts.get(tx.categoryId) ?? 0) + 1);
    }
  }

  return { byPayee, expenseCategoriesById };
}

export function suggestCategoriesForPayee(
  index: PayeeCategoryIndex,
  payeeText: string | undefined | null
): PayeeCategorySuggestionsResult {
  const key = normalizePayeeKey(payeeText);
  if (!key) return EMPTY_PAYEE_SUGGESTIONS;

  const stat = index.byPayee.get(key);
  if (!stat || stat.total === 0) return EMPTY_PAYEE_SUGGESTIONS;

  const ranked: Array<{ category: Category; count: number; share: number }> = [];
  for (const [categoryId, count] of stat.counts) {
    const category = index.expenseCategoriesById.get(categoryId);
    if (!category) continue;
    ranked.push({ category, count, share: count / stat.total });
  }

  ranked.sort(
    (a, b) =>
      b.count - a.count ||
      b.share - a.share ||
      a.category.name.localeCompare(b.category.name, 'it')
  );

  const top = ranked[0];
  const highConfidenceCategoryId =
    top &&
    top.count >= PAYEE_AUTO_SELECT_MIN_COUNT &&
    top.share >= PAYEE_AUTO_SELECT_MIN_SHARE - 1e-9
      ? top.category.id
      : null;

  const suggestions: PayeeCategorySuggestion[] = ranked
    .filter((r) => r.share >= PAYEE_SUGGESTION_MIN_SHARE - 1e-9)
    .slice(0, PAYEE_SUGGESTION_LIMIT)
    .map(({ category, count, share }) => {
      const parent = category.parentId
        ? index.expenseCategoriesById.get(category.parentId)
        : undefined;
      return {
        categoryId: category.id,
        parentName: parent?.name,
        name: category.name,
        icon: category.icon || parent?.icon,
        count,
        share,
      };
    });

  return {
    suggestions,
    highConfidenceCategoryId,
    totalCount: stat.total,
  };
}
