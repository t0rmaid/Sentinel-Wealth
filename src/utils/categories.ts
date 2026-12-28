import type { Category, RecurringRule, Transaction } from '../types';

/** Categoria di sistema usata da Rettifica saldo: non rinominabile/eliminabile. */
export const SYSTEM_CATEGORY_ID = 'cat-reconcile';

export function isSystemCategory(category: Pick<Category, 'id'> | null | undefined): boolean {
  return Boolean(category && category.id === SYSTEM_CATEGORY_ID);
}

export interface CategoryDraft {
  name: string;
  kind: 'expense' | 'income';
  parentId: string | null;
  icon: string;
}

export type CategoryValidationResult =
  | { ok: true; category: Category }
  | { ok: false; error: string };

/**
 * Valida la modifica di una categoria esistente:
 * - protegge la categoria di sistema Rettifica saldo;
 * - una categoria con sottocategorie non può cambiare tipo né diventare sottocategoria;
 * - la categoria principale deve esistere, essere di primo livello e dello stesso tipo;
 * - nome obbligatorio.
 */
export function validateCategoryUpdate(
  categories: Category[],
  currentId: string,
  draft: CategoryDraft
): CategoryValidationResult {
  const current = categories.find((c) => c.id === currentId);
  if (!current) return { ok: false, error: 'Categoria non trovata.' };
  if (isSystemCategory(current)) {
    return { ok: false, error: 'La categoria di sistema «Rettifica saldo» non può essere modificata.' };
  }
  const cleanName = draft.name.trim();
  if (!cleanName) return { ok: false, error: 'Inserisci un nome per la categoria.' };

  const hasChildren = categories.some((c) => c.parentId === currentId);
  if (hasChildren) {
    if (draft.kind !== current.kind) {
      return {
        ok: false,
        error: 'Una categoria con sottocategorie non può cambiare tipo: sposta o rinomina prima le sottocategorie.',
      };
    }
    if (draft.parentId) {
      return {
        ok: false,
        error: 'Una categoria con sottocategorie non può diventare una sottocategoria.',
      };
    }
  }

  let parentId: string | null = draft.parentId ?? null;
  if (parentId) {
    if (parentId === currentId) {
      return { ok: false, error: 'Una categoria non può essere sottocategoria di sé stessa.' };
    }
    const parent = categories.find((c) => c.id === parentId);
    if (!parent) return { ok: false, error: 'Categoria principale non trovata.' };
    if (parent.parentId) {
      return { ok: false, error: 'La categoria principale deve essere di primo livello.' };
    }
    if (parent.kind !== draft.kind) {
      return { ok: false, error: 'La categoria principale deve essere dello stesso tipo (Spese/Guadagni).' };
    }
  } else {
    parentId = null;
  }

  return {
    ok: true,
    category: {
      ...current,
      name: cleanName,
      kind: draft.kind,
      parentId,
      icon: draft.icon.trim() || 'tag',
    },
  };
}

/**
 * Propaga nome/icona aggiornati alle copie denormalizzate dei movimenti e delle
 * pianificate (campo display `category`), così l'UI resta coerente senza migrazioni DB.
 */
export function propagateCategoryUpdate(
  oldCategory: Category,
  updatedCategory: Category,
  transactions: Transaction[],
  recurringRules: RecurringRule[]
): { transactions: Transaction[]; recurringRules: RecurringRule[] } {
  const oldName = oldCategory.name.trim().toLowerCase();
  const nextTransactions = transactions.map((tx) => {
    const matchesById = tx.categoryId === updatedCategory.id;
    const matchesByName =
      !tx.categoryId && oldName.length > 0 && tx.category.trim().toLowerCase() === oldName;
    if (!matchesById && !matchesByName) return tx;
    if (tx.category === updatedCategory.name) return tx;
    return { ...tx, category: updatedCategory.name };
  });
  const nextRules = recurringRules.map((rule) => {
    const matchesById = rule.categoryId === updatedCategory.id;
    const matchesByName =
      !rule.categoryId && oldName.length > 0 && rule.category.trim().toLowerCase() === oldName;
    if (!matchesById && !matchesByName) return rule;
    if (rule.category === updatedCategory.name) return rule;
    return { ...rule, category: updatedCategory.name };
  });
  return { transactions: nextTransactions, recurringRules: nextRules };
}
