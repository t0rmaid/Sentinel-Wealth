import { describe, expect, it } from 'vitest';
import type { Account, AssetValuation, Broker, InvestmentAsset, Transaction } from '../../types';
import { computeAccountBalances } from '../balances';
import {
  buildInvestmentLedgerEntries,
  buildInvestmentsHistoryWithBackfill,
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
