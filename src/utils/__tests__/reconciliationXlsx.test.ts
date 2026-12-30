import { describe, expect, it } from 'vitest';
import type { Account } from '../../types';
import {
  buildReconciliationFilename,
  buildReconciliationRows,
  buildReconciliationXlsxBytes,
} from '../reconciliationXlsx';

const BASE_ACCOUNTS: Account[] = [
  {
    id: 'acc-1',
    name: 'Revolut',
    type: 'checking',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    institution: 'Revolut',
  },
  {
    id: 'acc-pocket',
    name: 'Vacanze',
    type: 'savings_deposit',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    institution: 'Revolut',
    parentAccountId: 'acc-1',
  },
  {
    id: 'acc-card',
    name: 'Fineco Credit',
    type: 'card',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    institution: 'Fineco',
  },
  {
    id: 'acc-archived',
    name: 'Vecchio Conto',
    type: 'checking',
    initialBalanceCents: 0,
    initialBalanceDate: '2025-01-01',
    isArchived: true,
  },
  {
    id: 'acc-directa',
    name: 'Directa',
    type: 'checking',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    institution: 'Directa',
    isBroker: true,
  },
];

describe('reconciliationXlsx', () => {
  it('generates a local timestamped xlsx filename distinct from auto backups', () => {
    const dt = new Date(2026, 11, 29, 17, 25, 9);
    const name = buildReconciliationFilename(dt);
    expect(name).toBe('sentinel-censimento-2026-12-29_172509.xlsx');
    expect(name).not.toContain('-auto-');
  });

  it('includes only active non-card accounts with pockets indented under parent', () => {
    const balances = new Map<string, number>([
      ['acc-1', 124050],
      ['acc-pocket', 30000],
      ['acc-card', -40000],
      ['acc-archived', 500],
      ['acc-directa', 125000],
    ]);

    const rows = buildReconciliationRows(BASE_ACCOUNTS, balances);
    expect(rows.map((r) => r.name)).toEqual(['Revolut', '↳ Vacanze', 'Directa']);
    expect(rows[0].balanceCents).toBe(124050);
    expect(rows[1].note).toContain('Pocket');
    expect(rows[2].note).toContain('Broker');
    expect(rows[2].institution).toBe('Directa SIM');
  });

  it('normalizza gli alias storici dell istituto anche nel foglio XLSX', () => {
    const rows = buildReconciliationRows(
      [
        {
          id: 'acc-old-buddy',
          name: 'Conto vecchio',
          type: 'checking',
          initialBalanceCents: 0,
          initialBalanceDate: '2026-01-01',
          institution: 'Buddybank',
        },
      ],
      new Map([['acc-old-buddy', 0]])
    );
    expect(rows[0].institution).toBe('buddy UniCredit');
  });

  it('builds a valid OOXML ZIP with formulas and conditional formatting', () => {
    const balances = new Map<string, number>([
      ['acc-1', 124050],
      ['acc-pocket', 30000],
      ['acc-directa', 125000],
    ]);

    const bytes = buildReconciliationXlsxBytes(BASE_ACCOUNTS, balances);
    // ZIP signature PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('[Content_Types].xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('xl/styles.xml');
    expect(text).toContain('IF(ISBLANK(D2),"",ROUND(D2-C2,2))');
    expect(text).toContain('ROUND(SUM(C2:C4),2)');
    expect(text).toContain('AND(ISNUMBER(E2),E2&gt;0)');
    expect(text).toContain('AND(ISNUMBER(E2),E2&lt;0)');
    expect(text).toContain('1240.50');
    expect(text).not.toContain('Fineco Credit');
    expect(text).not.toContain('Vecchio Conto');
  });
});
