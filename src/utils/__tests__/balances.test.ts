import { describe, expect, it } from 'vitest';
import {
  applyTransactionDelta,
  computeAccountBalances,
  projectBalances,
  shouldWarnInsufficientBalance,
} from '../balances';
import type { Account, Transaction } from '../../types';

function account(id: string, initialBalanceCents: number, type: Account['type'] = 'checking'): Account {
  return {
    id,
    name: id,
    type,
    initialBalanceCents,
    initialBalanceDate: '2026-01-01',
  };
}

describe('saldi (ADR-042)', () => {
  const accounts = [account('a', 100000), account('b', 20000), account('card', -5000, 'card')];

  const txs: Transaction[] = [
    {
      id: 't1',
      date: '2026-01-02',
      amountCents: 5000,
      kind: 'expense',
      accountId: 'a',
      category: 'Spesa',
      note: '',
    },
    {
      id: 't2',
      date: '2026-01-03',
      amountCents: 2500,
      kind: 'income',
      accountId: 'a',
      category: 'Stipendio',
      note: '',
    },
    {
      id: 't3',
      date: '2026-01-04',
      amountCents: 10000,
      kind: 'transfer',
      accountId: 'a',
      toAccountId: 'b',
      category: 'Trasferimento',
      note: '',
    },
  ];

  it('applica entrate, uscite e trasferimenti', () => {
    const balances = computeAccountBalances(accounts, txs);
    expect(balances.get('a')).toBe(100000 - 5000 + 2500 - 10000);
    expect(balances.get('b')).toBe(30000);
    expect(balances.get('card')).toBe(-5000);
  });

  it('applica e annulla un singolo movimento in modo simmetrico', () => {
    const balances = computeAccountBalances(accounts, []);
    for (const tx of txs) applyTransactionDelta(balances, tx, 1);
    for (const tx of txs) applyTransactionDelta(balances, tx, -1);
    expect(balances.get('a')).toBe(100000);
    expect(balances.get('b')).toBe(20000);
  });

  it('projectBalances gestisce nuovo movimento non valido senza inventare saldi', () => {
    const balances = computeAccountBalances(accounts, []);
    const invalid = projectBalances(balances, {
      kind: 'expense',
      amountCents: null,
      accountId: 'a',
    });
    expect(invalid.sourceBeforeCents).toBe(100000);
    expect(invalid.sourceAfterCents).toBeNull();

    const valid = projectBalances(balances, {
      kind: 'expense',
      amountCents: 15000,
      accountId: 'a',
    });
    expect(valid.sourceAfterCents).toBe(85000);
  });

  it('projectBalances annulla il vecchio movimento in modifica prima del nuovo', () => {
    const balances = computeAccountBalances(accounts, txs);
    const editing = txs[0]; // spesa 50€ su a, nuovo importo 70€
    const projection = projectBalances(balances, {
      kind: 'expense',
      amountCents: 7000,
      accountId: 'a',
      editingTransaction: editing,
    });
    // Saldo attuale di a = 87500; si annulla +5000 e si sottrae 7000 => 85500.
    expect(projection.sourceBeforeCents).toBe(87500);
    expect(projection.sourceAfterCents).toBe(85500);
  });

  it('projectBalances gestisce i trasferimenti fonte/destinazione', () => {
    const balances = computeAccountBalances(accounts, []);
    const projection = projectBalances(balances, {
      kind: 'transfer',
      amountCents: 10000,
      accountId: 'a',
      toAccountId: 'b',
    });
    expect(projection.sourceAfterCents).toBe(90000);
    expect(projection.destBeforeCents).toBe(20000);
    expect(projection.destAfterCents).toBe(30000);
  });

  it('avvisa solo per saldi negativi su uscite da conti non carta', () => {
    expect(shouldWarnInsufficientBalance(accounts[0], 'expense', -1)).toBe(true);
    expect(shouldWarnInsufficientBalance(accounts[0], 'expense', 0)).toBe(false);
    expect(shouldWarnInsufficientBalance(accounts[0], 'income', -1)).toBe(false);
    expect(shouldWarnInsufficientBalance(accounts[0], 'transfer', -1)).toBe(true);
    expect(shouldWarnInsufficientBalance(accounts[2], 'expense', -1)).toBe(false);
    expect(shouldWarnInsufficientBalance(null, 'expense', -1)).toBe(false);
    expect(shouldWarnInsufficientBalance(accounts[0], 'expense', null)).toBe(false);

    const balances = computeAccountBalances(accounts, [
      {
        id: 'big',
        date: '2026-01-01',
        amountCents: 200000,
        kind: 'expense',
        accountId: 'a',
        category: 'Spesa',
        note: '',
      },
    ]);
    expect(balances.get('a')).toBe(-100000);
  });
});
