import { describe, expect, it } from 'vitest';
import type { Account, RecurringRule, Transaction, TrashEntry } from '../../types';
import {
  collectAccountBundle,
  collectAccountBundleWithPockets,
  computeAccountBundleBalanceCents,
  getTrashTransactionCategory,
  purgeExpiredTrash,
  trashDaysRemaining,
  TRASH_RETENTION_DAYS,
} from '../trash';

function account(id: string, patch: Partial<Account> = {}): Account {
  return {
    id,
    name: id,
    type: 'checking',
    initialBalanceCents: 10000,
    initialBalanceDate: '2026-01-01',
    ...patch,
  };
}

function tx(id: string, patch: Partial<Transaction> = {}): Transaction {
  return {
    id,
    date: '2026-01-10',
    amountCents: 1000,
    kind: 'expense',
    accountId: 'main',
    category: 'Spesa',
    note: '',
    ...patch,
  };
}

function rule(id: string, patch: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id,
    title: 'Rule',
    kind: 'expense',
    amountCents: 1000,
    accountId: 'main',
    category: 'Spesa',
    interval: 1,
    period: 'month',
    totalOccurrences: 0,
    occurrencesDone: 0,
    autoConfirm: true,
    dayOfMonth: 10,
    nextRunDate: '2026-02-10',
    isActive: true,
    ...patch,
  };
}

function trashEntry(id: string, deletedAt: Date): TrashEntry {
  return { id, kind: 'transaction', deletedAt: deletedAt.toISOString(), transaction: tx(id) } as TrashEntry;
}

describe('Cestino (ADR-033)', () => {
  it('etichetta categoria: Trasferimento solo per i trasferimenti, altrimenti Senza categoria', () => {
    expect(getTrashTransactionCategory({ kind: 'expense', category: '' })).toBe('Senza categoria');
    expect(getTrashTransactionCategory({ kind: 'expense', category: '   ' })).toBe('Senza categoria');
    expect(getTrashTransactionCategory({ kind: 'income', category: undefined })).toBe('Senza categoria');
    expect(getTrashTransactionCategory({ kind: 'expense', category: 'Spesa' })).toBe('Spesa');
    expect(getTrashTransactionCategory({ kind: 'transfer', category: '' })).toBe('Trasferimento');
    expect(getTrashTransactionCategory({ kind: 'transfer', category: undefined })).toBe('Trasferimento');
    expect(getTrashTransactionCategory({ kind: 'transfer', category: 'Giroconto' })).toBe('Giroconto');
  });

  it('elimina le voci oltre 30 giorni e conserva quelle valide', () => {
    const now = new Date('2026-02-01T12:00:00.000Z');
    const expired = trashEntry('expired', new Date(now.getTime() - (TRASH_RETENTION_DAYS + 1) * 86400000));
    const valid = trashEntry('valid', new Date(now.getTime() - 10 * 86400000));
    const malformed = { id: 'bad', kind: 'transaction', deletedAt: 'non-una-data' } as unknown as TrashEntry;

    expect(purgeExpiredTrash([expired, valid, malformed], now).map((e) => e.id)).toEqual(['valid']);
  });

  it('calcola i giorni mancanti senza valori negativi', () => {
    const now = new Date('2026-02-01T12:00:00.000Z');
    expect(trashDaysRemaining(new Date(now.getTime() - 29 * 86400000).toISOString(), now)).toBe(1);
    expect(trashDaysRemaining(new Date(now.getTime() - 30 * 86400000).toISOString(), now)).toBe(0);
    expect(trashDaysRemaining('non-una-data', now)).toBe(0);
  });
});

describe('bundle conto e Pocket (ADR-034)', () => {
  const main = account('main', { initialBalanceCents: 10000 });
  const pocket = account('pocket', { parentAccountId: 'main', initialBalanceCents: 2000 });
  const other = account('other', { initialBalanceCents: 5000 });
  const accounts = [main, pocket, other];

  const transactions = [
    tx('t1', { kind: 'expense', amountCents: 3000, accountId: 'main' }),
    tx('t2', { kind: 'income', amountCents: 1000, accountId: 'main' }),
    tx('t3', { kind: 'transfer', amountCents: 4000, accountId: 'main', toAccountId: 'pocket' }),
    tx('t4', { kind: 'transfer', amountCents: 500, accountId: 'main', toAccountId: 'other' }),
    tx('t5', { kind: 'expense', amountCents: 200, accountId: 'pocket' }),
    tx('t6', { kind: 'expense', amountCents: 999, accountId: 'other' }),
  ];
  const rules = [
    rule('r1', { accountId: 'main' }),
    rule('r2', { accountId: 'pocket' }),
    rule('r3', { accountId: 'other' }),
    rule('r4', { accountId: 'other', toAccountId: 'main' }),
  ];

  it('collectAccountBundleWithPockets raccoglie conto, pocket, movimenti e regole collegati', () => {
    const bundle = collectAccountBundleWithPockets(main, accounts, transactions, rules);
    expect(bundle.accounts.map((a) => a.id)).toEqual(['pocket']);
    expect(bundle.transactions.map((t) => t.id).sort()).toEqual(['t1', 't2', 't3', 't4', 't5']);
    expect(bundle.recurringRules.map((r) => r.id).sort()).toEqual(['r1', 'r2', 'r4']);
  });

  it('collectAccountBundle semplice collega solo il conto indicato', () => {
    const bundle = collectAccountBundle('main', transactions, rules);
    expect(bundle.transactions.map((t) => t.id).sort()).toEqual(['t1', 't2', 't3', 't4']);
    expect(bundle.recurringRules.map((r) => r.id).sort()).toEqual(['r1', 'r4']);
  });

  it('computeAccountBundleBalanceCents ricalcola il saldo dai movimenti del bundle', () => {
    // main: 10000 - 3000 + 1000 - 4000 - 500 = 3500
    // pocket: 2000 + 4000 (trasferimento da main) - 200 = 5800
    const bundleTxs = transactions.filter((t) => ['t1', 't2', 't3', 't4', 't5'].includes(t.id));
    expect(computeAccountBundleBalanceCents(main, bundleTxs)).toBe(3500);
    // Per il pocket, il rendiconto include il trasferimento in entrata.
    expect(computeAccountBundleBalanceCents(pocket, bundleTxs)).toBe(5800);
  });
});
