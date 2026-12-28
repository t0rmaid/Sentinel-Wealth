import { describe, expect, it } from 'vitest';
import type { Category, RecurringRule, Transaction } from '../../types';
import {
  SYSTEM_CATEGORY_ID,
  propagateCategoryUpdate,
  validateCategoryUpdate,
} from '../categories';

const categories: Category[] = [
  { id: 'cat-food', name: 'Alimentazione', kind: 'expense', parentId: null, icon: 'utensils' },
  { id: 'cat-food-market', name: 'Supermarket', kind: 'expense', parentId: 'cat-food', icon: 'shopping-cart' },
  { id: 'cat-inc', name: 'Guadagni', kind: 'income', parentId: null, icon: 'wallet' },
  { id: SYSTEM_CATEGORY_ID, name: 'Rettifica saldo', kind: 'expense', parentId: null, icon: 'scale' },
];

describe('modifica categorie (v1.6.9)', () => {
  it('rinomina e cambia icona a una categoria foglia', () => {
    const result = validateCategoryUpdate(categories, 'cat-food-market', {
      name: '  Spesa alimentare ',
      kind: 'expense',
      parentId: 'cat-food',
      icon: 'shopping-basket',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.category.name).toBe('Spesa alimentare');
      expect(result.category.icon).toBe('shopping-basket');
      expect(result.category.parentId).toBe('cat-food');
    }
  });

  it('protegge la categoria di sistema Rettifica saldo', () => {
    const result = validateCategoryUpdate(categories, SYSTEM_CATEGORY_ID, {
      name: 'Altra cosa',
      kind: 'expense',
      parentId: null,
      icon: 'tag',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('sistema');
  });

  it('impedisce cambio tipo a una categoria con sottocategorie', () => {
    const result = validateCategoryUpdate(categories, 'cat-food', {
      name: 'Alimentazione',
      kind: 'income',
      parentId: null,
      icon: 'utensils',
    });
    expect(result.ok).toBe(false);
  });

  it('valida tipo e livello della categoria principale', () => {
    const wrongKind = validateCategoryUpdate(categories, 'cat-food-market', {
      name: 'Supermarket',
      kind: 'expense',
      parentId: 'cat-inc',
      icon: 'shopping-cart',
    });
    expect(wrongKind.ok).toBe(false);

    const nested = validateCategoryUpdate(categories, 'cat-food-market', {
      name: 'Supermarket',
      kind: 'expense',
      parentId: 'cat-food-market',
      icon: 'shopping-cart',
    });
    expect(nested.ok).toBe(false);

    const selfParent = validateCategoryUpdate(categories, 'cat-food-market', {
      name: 'Supermarket',
      kind: 'expense',
      parentId: 'cat-food-market',
      icon: 'shopping-cart',
    });
    expect(selfParent.ok).toBe(false);
  });

  it('aggiorna i riferimenti display in movimenti e pianificate', () => {
    const oldCategory = categories[0];
    const updated: Category = { ...oldCategory, name: 'Cibo', icon: 'pizza' };
    const transactions = [
      {
        id: 't1',
        date: '2026-01-10',
        amountCents: 1000,
        kind: 'expense',
        accountId: 'a',
        categoryId: 'cat-food',
        category: 'Alimentazione',
        note: '',
      },
      {
        id: 't2',
        date: '2026-01-11',
        amountCents: 500,
        kind: 'expense',
        accountId: 'a',
        categoryId: 'cat-food-market',
        category: 'Supermarket',
        note: '',
      },
      {
        id: 't3',
        date: '2026-01-12',
        amountCents: 200,
        kind: 'expense',
        accountId: 'a',
        category: 'Alimentazione',
        note: '',
      },
    ] satisfies Transaction[];
    const rules = [
      {
        id: 'r1',
        title: 'Affitto',
        kind: 'expense',
        amountCents: 50000,
        accountId: 'a',
        categoryId: 'cat-food',
        category: 'Alimentazione',
        interval: 1,
        period: 'month',
        totalOccurrences: 0,
        occurrencesDone: 0,
        autoConfirm: true,
        dayOfMonth: 1,
        nextRunDate: '2026-02-01',
        isActive: true,
      },
      {
        id: 'r2',
        title: 'Altro',
        kind: 'expense',
        amountCents: 1000,
        accountId: 'a',
        categoryId: 'cat-food-market',
        category: 'Supermarket',
        interval: 1,
        period: 'month',
        totalOccurrences: 0,
        occurrencesDone: 0,
        autoConfirm: true,
        dayOfMonth: 1,
        nextRunDate: '2026-02-01',
        isActive: true,
      },
    ] satisfies RecurringRule[];
    const result = propagateCategoryUpdate(oldCategory, updated, transactions, rules);
    expect(result.transactions.map((t) => t.category)).toEqual(['Cibo', 'Supermarket', 'Cibo']);
    expect(result.recurringRules.map((r) => r.category)).toEqual(['Cibo', 'Supermarket']);
  });
});
