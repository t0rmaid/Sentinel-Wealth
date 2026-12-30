import React from 'react';
import { AlertTriangle, ArrowUpDown } from 'lucide-react';
import type { Account, Transaction, TransactionKind } from '../types';
import { formatEur } from '../utils/format';
import { projectBalances, shouldWarnInsufficientBalance } from '../utils/balances';
import { AccountSelect } from './CustomPickers';

const EMPTY_BALANCES: ReadonlyMap<string, number> = new Map<string, number>();

/* ==========================================================================
   ADR-042 — Saldo attuale → Dopo per Spesa / Guadagno (conto singolo)
   ========================================================================== */
interface AccountBalanceBarProps {
  account?: Account;
  currentCents: number | null;
  afterCents: number | null;
  kind: TransactionKind;
  privacyMode?: boolean;
  warningLabel?: string;
}

export const AccountBalanceBar: React.FC<AccountBalanceBarProps> = ({
  account,
  currentCents,
  afterCents,
  kind,
  privacyMode = false,
  warningLabel,
}) => {
  if (currentCents === null && afterCents === null) return null;
  const warning = shouldWarnInsufficientBalance(account, kind, afterCents);
  const hasAfter = afterCents !== null;
  const afterColor = warning
    ? 'var(--semantic-negative)'
    : kind === 'income' && afterCents !== null && afterCents >= 0
    ? 'var(--semantic-positive)'
    : 'var(--text-primary)';

  return (
    <div
      data-account-balance-bar={account?.id ?? ''}
      className="mt-2 rounded-xl px-3 py-2"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        border: `1px solid ${warning ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
      }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
          <span
            className="text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Saldo
          </span>
          <span
            data-balance-current
            className="text-[12px] font-semibold tabular-nums"
            style={{ color: warning ? 'var(--semantic-negative)' : 'var(--text-primary)' }}
          >
            {currentCents !== null ? formatEur(currentCents, { masked: privacyMode }) : '—'}
          </span>
        </div>
        {hasAfter && (
          <div
            className="flex min-w-0 flex-1 items-baseline justify-between gap-2 pl-3"
            style={{ borderLeft: '1px solid var(--border-hairline)' }}
          >
            <span
              className="text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: warning ? 'var(--semantic-negative)' : 'var(--text-muted)' }}
            >
              Dopo
            </span>
            <span
              data-balance-projected
              className="text-[12px] font-semibold tabular-nums"
              style={{ color: afterColor }}
            >
              {formatEur(afterCents, { masked: privacyMode })}
            </span>
          </div>
        )}
      </div>
      {warning && (
        <div
          data-balance-warning="single"
          className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium"
          style={{ color: 'var(--semantic-negative)' }}
        >
          <AlertTriangle size={12} strokeWidth={1.75} className="shrink-0" />
          <span>{warningLabel ?? 'Saldo insufficiente dopo questo movimento'}</span>
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   Trasferimento: blocco compatto DA / A con inversione laterale,
   nessuna proiezione live "Dopo" e singolo avviso non bloccante opzionale.
   ========================================================================== */
interface TransferAccountCardsProps {
  accounts: Account[];
  accountId: string;
  toAccountId: string;
  onChangeFrom: (accountId: string) => void;
  onChangeTo: (accountId: string) => void;
  onSwap: () => void;
  balances?: ReadonlyMap<string, number>;
  privacyMode?: boolean;
  amountCents: number | null;
  editingTransaction?: Transaction | null;
  /** ADR-088: gruppi Pocket collassabili (attivi da QuickAddModal). */
  collapsiblePockets?: boolean;
}

export const TransferAccountCards: React.FC<TransferAccountCardsProps> = ({
  accounts,
  accountId,
  toAccountId,
  onChangeFrom,
  onChangeTo,
  onSwap,
  balances = EMPTY_BALANCES,
  privacyMode = false,
  amountCents,
  editingTransaction,
  collapsiblePockets = false,
}) => {
  const projection = projectBalances(balances, {
    kind: 'transfer',
    amountCents,
    accountId,
    toAccountId,
    editingTransaction,
  });
  const fromAccount = accounts.find((a) => a.id === accountId);
  const fromWarning = shouldWarnInsufficientBalance(
    fromAccount,
    'transfer',
    projection.sourceAfterCents
  );
  const availableLabel =
    projection.sourceBeforeCents !== null
      ? formatEur(projection.sourceBeforeCents, { masked: privacyMode })
      : null;

  return (
    <div data-transfer-accounts>
      <div
        className="flex items-center gap-2 rounded-xl p-2.5"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          border: `1px solid ${fromWarning ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
        }}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div data-transfer-card="from" className="flex min-w-0 items-center gap-2">
            <span
              className="w-7 shrink-0 text-center text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--semantic-transfer)' }}
            >
              Da
            </span>
            <AccountSelect
              value={accountId}
              accounts={accounts}
              onChange={onChangeFrom}
              menuAlign="left"
              balances={balances}
              privacyMode={privacyMode}
              collapsiblePockets={collapsiblePockets}
            />
          </div>

          <div data-transfer-card="to" className="flex min-w-0 items-center gap-2">
            <span
              className="w-7 shrink-0 text-center text-[11px] font-bold tracking-wider uppercase"
              style={{ color: 'var(--semantic-transfer)' }}
            >
              A
            </span>
            <AccountSelect
              value={toAccountId}
              accounts={accounts}
              onChange={onChangeTo}
              menuAlign="left"
              balances={balances}
              privacyMode={privacyMode}
              collapsiblePockets={collapsiblePockets}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onSwap}
          data-swap-transfer
          aria-label="Inverti direzione trasferimento"
          title="Inverti direzione"
          className="m3-pressable flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            color: 'var(--semantic-transfer)',
          }}
        >
          <ArrowUpDown size={18} strokeWidth={1.85} />
        </button>
      </div>

      {fromWarning && (
        <div
          data-balance-warning="transfer"
          className="mt-1.5 flex items-center gap-1.5 px-1 text-[12px] font-medium"
          style={{ color: 'var(--semantic-negative)' }}
        >
          <AlertTriangle size={13} strokeWidth={1.8} className="shrink-0" />
          <span className="min-w-0 truncate">
            Saldo insufficiente su {fromAccount?.name ?? 'conto'}
            {availableLabel ? ` (disp. ${availableLabel})` : ''}
          </span>
        </div>
      )}
    </div>
  );
};
