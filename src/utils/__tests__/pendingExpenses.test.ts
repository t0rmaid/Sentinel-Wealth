import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../../types';
import {
  buildTransactionsFromPendingExpenses,
  makeWidgetTransactionId,
  parsePendingExpenses,
  resolveWidgetExpenseAccountId,
} from '../pendingExpenses';

const accounts: Account[] = [
  {
    id: 'acc_card',
    name: 'Carta',
    type: 'card',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
  },
  {
    id: 'acc_check',
    name: 'Conto Principale',
    type: 'checking',
    initialBalanceCents: 100000,
    initialBalanceDate: '2026-01-01',
  },
  {
    id: 'acc_arch',
    name: 'Vecchio',
    type: 'checking',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    isArchived: true,
  },
];

const categories: Category[] = [
  { id: 'cat_food', name: 'Alimentari', kind: 'expense', parentId: null, icon: 'utensils' },
  { id: 'cat_other', name: 'Varie', kind: 'expense', parentId: null, icon: 'tag' },
];

describe('pendingExpenses', () => {
  it('parses valid entries and filters malformed or duplicate IDs', () => {
    const raw = JSON.stringify([
      { id: 'p1', amountCents: 450, payee: ' Bar ', note: 'Caffè', date: '2026-12-27', createdAt: '2026-12-27T08:00:00Z' },
      { id: 'p1', amountCents: 999, payee: 'Dup', note: '', date: '2026-12-27' },
      { id: 'p2', amountCents: 0, payee: 'Zero', note: '', date: '2026-12-27' },
      { id: '', amountCents: 500, payee: 'NoId', note: '', date: '2026-12-27' },
      { id: 'p3', amountCents: 1250, payee: 'R7', note: '', date: 'invalid-date' },
    ]);

    const parsed = parsePendingExpenses(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ id: 'p1', amountCents: 450, payee: 'Bar', note: 'Caffè', date: '2026-12-27' });
    expect(parsed[1].id).toBe('p3');
    expect(parsed[1].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('prefers defaultExpenseAccountId when active, else first non-archived non-card account', () => {
    expect(resolveWidgetExpenseAccountId(accounts, 'acc_card')).toBe('acc_card');
    expect(resolveWidgetExpenseAccountId(accounts, 'acc_arch')).toBe('acc_check');
    expect(resolveWidgetExpenseAccountId(accounts)).toBe('acc_check');
  });

  it('imports idempotently and auto-categorizes high-confidence payees', () => {
    const existing: Transaction[] = [
      { id: 't1', date: '2026-12-01', amountCents: 3000, kind: 'expense', accountId: 'acc_check', categoryId: 'cat_food', category: 'Alimentari', payee: 'R7', note: '' },
      { id: 't2', date: '2026-12-10', amountCents: 2500, kind: 'expense', accountId: 'acc_check', categoryId: 'cat_food', category: 'Alimentari', payee: 'R7', note: '' },
      { id: makeWidgetTransactionId('already'), date: '2026-12-26', amountCents: 500, kind: 'expense', accountId: 'acc_check', categoryId: 'cat_other', category: 'Varie', note: 'Da widget' },
    ];

    const res = buildTransactionsFromPendingExpenses({
      pending: [
        { id: 'already', amountCents: 500, payee: '', note: '', date: '2026-12-26', createdAt: '2026-12-26T10:00:00Z' },
        { id: 'new1', amountCents: 1850, payee: 'R7', note: 'Spesa veloce', date: '2026-12-27', createdAt: '2026-12-27T09:00:00Z' },
        { id: 'new2', amountCents: 200, payee: 'Edicola', note: '', date: '2026-12-27', createdAt: '2026-12-27T09:05:00Z' },
      ],
      existingTransactions: existing,
      accounts,
      categories,
      defaultExpenseAccountId: 'acc_check',
      payeeCategorySuggestionsEnabled: true,
    });

    expect(res.skippedIds).toEqual(['already']);
    expect(res.importedIds).toEqual(['new1', 'new2']);
    expect(res.imported).toHaveLength(2);
    expect(res.imported[0]).toMatchObject({
      id: 'widget_new1',
      amountCents: 1850,
      kind: 'expense',
      accountId: 'acc_check',
      categoryId: 'cat_food',
      category: 'Alimentari',
      payee: 'R7',
      note: 'Spesa veloce · Widget',
    });
    expect(res.imported[1]).toMatchObject({
      id: 'widget_new2',
      categoryId: 'cat_other',
      note: 'Da widget',
    });
  });
});
