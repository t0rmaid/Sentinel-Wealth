import { describe, expect, it } from 'vitest';
import type { Account, AssetValuation, Broker, InvestmentAsset, Transaction } from '../../types';
import { computeAccountBalances } from '../balances';
import {
  buildInvestmentLedgerEntries,
  buildInvestmentsHistoryWithBackfill,
  isEligibleBrokerLinkedAccount,
  sanitizeBrokerLinkedAccounts,
  syncBrokerInvestmentTransactions,
} from '../investmentSync';

const accounts: Account[] = [
  { id: 'acc_rev', name: 'Revolut', type: 'checking', initialBalanceCents: 100000, initialBalanceDate: '2026-01-01' },
  { id: 'acc_dir', name: 'Directa Investimenti', type: 'checking', initialBalanceCents: 0, initialBalanceDate: '2026-01-01', isBroker: true },
];

const brokers: Broker[] = [
  { id: 'br_dir', name: 'Directa', linkedAccountId: 'acc_dir' },
];

const assets: InvestmentAsset[] = [
  {
    id: 'as_vwce',
    brokerId: 'br_dir',
    assetClass: 'etf',
    ticker: 'VWCE',
    name: 'Vanguard FTSE All-World',
    isin: 'IE00BK5BQT80',
    quantity: 2,
    avgUnitPriceCents: 10000,
    lots: [
      { id: 'l1', date: '2026-02-01', quantity: 1, unitPriceCents: 10000, feesCents: 500 },
      { id: 'l2', date: '2026-04-01', quantity: 1, unitPriceCents: 10000, feesCents: 500 },
    ],
    currentValueCents: 22000,
    lastValuedAt: '2026-06-01',
  },
];

describe('investmentSync (ADR-073)', () => {
  it('scala automaticamente i lotti dal conto liquidità del broker in modo idempotente', () => {
    const baseTx: Transaction[] = [
      {
        id: 't_trf',
        date: '2026-01-15',
        amountCents: 50000,
        kind: 'transfer',
        accountId: 'acc_rev',
        toAccountId: 'acc_dir',
        category: 'Trasferimento',
        note: '',
      },
    ];

    const first = syncBrokerInvestmentTransactions(brokers, assets, baseTx);
    expect(first.changed).toBe(true);
    expect(first.transactions).toHaveLength(3);

    // Saldi: Revolut 500€, Directa 500 - 105 - 105 = 290€
    const balances = computeAccountBalances(accounts, first.transactions);
    expect(balances.get('acc_rev')).toBe(50000);
    expect(balances.get('acc_dir')).toBe(29000);

    // Idempotente alla seconda esecuzione
    const second = syncBrokerInvestmentTransactions(brokers, assets, first.transactions);
    expect(second.changed).toBe(false);
  });

  it('esegue il backfill storico del grafico sulle date reali di acquisto', () => {
    const valuations: AssetValuation[] = [
      { id: 'v1', assetId: 'as_vwce', valuedAt: '2026-06-01', valueCents: 22000, source: 'auto' },
    ];
    const series = buildInvestmentsHistoryWithBackfill(
      valuations,
      assets,
      ['2026-01-15', '2026-02-01', '2026-03-01', '2026-04-01', '2026-06-01']
    );
    expect(series).toEqual([0, 10500, 10500, 21000, 22000]);
  });

  it('non genera movimenti se il conto collegato manca, è archiviato o è una carta', () => {
    const emptyBase: Transaction[] = [];
    const missingBroker: Broker[] = [{ id: 'br_dir', name: 'Directa', linkedAccountId: 'acc_missing' }];
    const missingSync = syncBrokerInvestmentTransactions(missingBroker, assets, emptyBase, accounts);
    expect(missingSync.changed).toBe(false);
    expect(missingSync.transactions).toHaveLength(0);

    const archivedAccounts: Account[] = accounts.map((a) =>
      a.id === 'acc_dir' ? { ...a, isArchived: true } : a
    );
    const archivedSync = syncBrokerInvestmentTransactions(brokers, assets, emptyBase, archivedAccounts);
    expect(archivedSync.transactions).toHaveLength(0);

    const cardAccounts: Account[] = accounts.map((a) =>
      a.id === 'acc_dir' ? { ...a, type: 'card' as const } : a
    );
    const cardSync = syncBrokerInvestmentTransactions(brokers, assets, emptyBase, cardAccounts);
    expect(cardSync.transactions).toHaveLength(0);
  });

  it('rimuove i movimenti derivati se il conto viene archiviato o scollegato e li ricrea al ripristino', () => {
    const first = syncBrokerInvestmentTransactions(brokers, assets, [], accounts);
    expect(first.changed).toBe(true);
    expect(first.transactions).toHaveLength(2);

    const archivedAccounts: Account[] = accounts.map((a) =>
      a.id === 'acc_dir' ? { ...a, isArchived: true } : a
    );
    const sanitizedArchived = sanitizeBrokerLinkedAccounts(brokers, archivedAccounts);
    expect(sanitizedArchived.changed).toBe(true);
    expect(sanitizedArchived.brokers[0].linkedAccountId).toBeUndefined();

    const archivedSync = syncBrokerInvestmentTransactions(
      brokers,
      assets,
      first.transactions,
      archivedAccounts
    );
    expect(archivedSync.changed).toBe(true);
    expect(archivedSync.transactions).toHaveLength(0);

    const unlinkedBroker: Broker[] = [{ id: 'br_dir', name: 'Directa', linkedAccountId: undefined }];
    const unlinkedSync = syncBrokerInvestmentTransactions(
      unlinkedBroker,
      assets,
      first.transactions,
      accounts
    );
    expect(unlinkedSync.changed).toBe(true);
    expect(unlinkedSync.transactions).toHaveLength(0);

    const relinkedSync = syncBrokerInvestmentTransactions(brokers, assets, unlinkedSync.transactions, accounts);
    expect(relinkedSync.changed).toBe(true);
    expect(relinkedSync.transactions).toHaveLength(2);

    const stable = sanitizeBrokerLinkedAccounts(brokers, accounts);
    expect(stable.changed).toBe(false);
    expect(stable.brokers).toBe(brokers);
  });

  it('ripulisce i collegamenti orfani e i conti non idonei', () => {
    const linkedBrokers: Broker[] = [
      { id: 'br_a', name: 'A', linkedAccountId: 'acc_missing' },
      { id: 'br_b', name: 'B', linkedAccountId: 'acc_card' },
      { id: 'br_c', name: 'C', linkedAccountId: 'acc_arch' },
      { id: 'br_d', name: 'D', linkedAccountId: 'acc_dir' },
      { id: 'br_e', name: 'E' },
    ];
    const mixedAccounts: Account[] = [
      ...accounts,
      { id: 'acc_card', name: 'Carta', type: 'card', initialBalanceCents: 0, initialBalanceDate: '2026-01-01' },
      { id: 'acc_arch', name: 'Vecchio', type: 'checking', initialBalanceCents: 0, initialBalanceDate: '2026-01-01', isArchived: true },
    ];
    expect(isEligibleBrokerLinkedAccount(mixedAccounts.find((a) => a.id === 'acc_dir'))).toBe(true);
    expect(isEligibleBrokerLinkedAccount(mixedAccounts.find((a) => a.id === 'acc_card'))).toBe(false);
    expect(isEligibleBrokerLinkedAccount(mixedAccounts.find((a) => a.id === 'acc_arch'))).toBe(false);
    expect(isEligibleBrokerLinkedAccount(undefined)).toBe(false);

    const result = sanitizeBrokerLinkedAccounts(linkedBrokers, mixedAccounts);
    expect(result.changed).toBe(true);
    expect(result.brokers.map((b) => b.linkedAccountId)).toEqual([
      undefined,
      undefined,
      undefined,
      'acc_dir',
      undefined,
    ]);
  });

  it('riallinea tutti i campi dei movimenti derivati manomessi e rimuove le righe orfane', () => {
    const first = syncBrokerInvestmentTransactions(brokers, assets, [], accounts);
    const generated = first.transactions[0];
    const corrupted: Transaction[] = [
      {
        ...generated,
        date: '2020-01-01',
        amountCents: 1,
        kind: 'expense',
        accountId: 'acc_rev',
        toAccountId: 'acc_rev',
        categoryId: 'cat_x',
        category: 'Manomessa',
        payee: 'Errato',
        isReimbursement: true,
        note: 'nota errata',
        recurringRuleId: 'rule_x',
      },
      { ...generated, id: 'orphan', investmentRefId: 'lot:ghost' },
      { ...generated, id: 'no_ref', investmentRefId: undefined },
    ];

    const repaired = syncBrokerInvestmentTransactions(brokers, assets, corrupted, accounts);
    expect(repaired.changed).toBe(true);
    expect(repaired.transactions).toHaveLength(2);
    expect(repaired.transactions.every((t) => t.isInvestmentMove)).toBe(true);
    expect(repaired.transactions.map((t) => t.investmentRefId).sort()).toEqual([
      'lot:as_vwce:l1',
      'lot:as_vwce:l2',
    ]);
    const l1 = repaired.transactions.find((t) => t.investmentRefId === 'lot:as_vwce:l1')!;
    expect(l1.id).toBe(generated.id);
    expect(l1.createdAt).toBe(generated.createdAt);
    expect(l1.kind).toBe('transfer');
    expect(l1.toAccountId).toBeUndefined();
    expect(l1.categoryId).toBeUndefined();
    expect(l1.category).toBe('Investimento');
    expect(l1.payee).toBe('VWCE');
    expect(l1.amountCents).toBe(10500);
    expect(l1.date).toBe('2026-02-01');
    expect(l1.accountId).toBe('acc_dir');
    expect(l1.isReimbursement).toBeUndefined();
    expect(l1.recurringRuleId).toBeUndefined();
    expect(l1.note).toBe('Acquisto VWCE');

    const stable = syncBrokerInvestmentTransactions(brokers, assets, repaired.transactions, accounts);
    expect(stable.changed).toBe(false);
    expect(stable.transactions).toBe(repaired.transactions);
  });

  it('costruisce il registro cronologico unificato con trasferimenti e acquisti', () => {
    const baseTx: Transaction[] = [
      {
        id: 't_trf',
        date: '2026-01-15',
        amountCents: 50000,
        kind: 'transfer',
        accountId: 'acc_rev',
        toAccountId: 'acc_dir',
        category: 'Trasferimento',
        note: '',
      },
    ];
    const ledger = buildInvestmentLedgerEntries(brokers, assets, accounts, baseTx);
    expect(ledger).toHaveLength(3);
    expect(ledger[0].date).toBe('2026-04-01');
    expect(ledger[0].kind).toBe('buy_etf');
    expect(ledger[2].date).toBe('2026-01-15');
    expect(ledger[2].kind).toBe('transfer_in');
  });
});
