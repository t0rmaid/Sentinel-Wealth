import React from 'react';
import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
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
   ADR-042 — Trasferimento: due card DA → A con saldi, Dopo e inversione
   ========================================================================== */
interface TransferAccountCardsProps {
  accounts: Account[];
  accountId: string;
  toAccountId: string;
  onChangeFrom: (accountId: string) => void;
  onChangeTo: (accountId: string) => void;
  onSwap: () => void;
  showLogo?: boolean;
  balances?: ReadonlyMap<string, number>;
  privacyMode?: boolean;
  amountCents: number | null;
  editingTransaction?: Transaction | null;
}

export const TransferAccountCards: React.FC<TransferAccountCardsProps> = ({
  accounts,
  accountId,
  toAccountId,
  onChangeFrom,
  onChangeTo,
  onSwap,
  showLogo = true,
  balances = EMPTY_BALANCES,
  privacyMode = false,
  amountCents,
  editingTransaction,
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

  const renderCard = (role: 'from' | 'to') => {
    const isFrom = role === 'from';
    const currentCents = isFrom ? projection.sourceBeforeCents : projection.destBeforeCents;
    const afterCents = isFrom ? projection.sourceAfterCents : projection.destAfterCents;
    const warn = isFrom && fromWarning;
    const label = isFrom ? 'Da' : 'A';
    const value = isFrom ? accountId : toAccountId;
    const handleChange = isFrom ? onChangeFrom : onChangeTo;

    return (
      <div
        data-transfer-card={role}
        className="flex min-w-0 flex-col rounded-xl p-2.5"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          border: `1px solid ${warn ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
        }}
      >
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[10px] font-bold tracking-[0.14em] uppercase"
            style={{ color: 'var(--accent-primary)' }}
          >
            {label}
          </span>
          <span style={{ color: 'var(--accent-primary)' }} aria-hidden="true">
            {isFrom ? (
              <ArrowUpRight size={12} strokeWidth={1.75} />
            ) : (
              <ArrowDownLeft size={12} strokeWidth={1.75} />
            )}
          </span>
        </div>

        <AccountSelect
          value={value}
          accounts={accounts}
          onChange={handleChange}
          menuAlign={isFrom ? 'left' : 'right'}
          showLogo={showLogo}
          balances={balances}
          privacyMode={privacyMode}
        />

        <div className="mt-2.5 flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <span
              className="text-[10px] font-medium tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Saldo
            </span>
            <span
              data-transfer-balance={role}
              className="text-[11px] font-semibold tabular-nums"
              style={{ color: warn ? 'var(--semantic-negative)' : 'var(--text-primary)' }}
            >
              {currentCents !== null ? formatEur(currentCents, { masked: privacyMode }) : '—'}
            </span>
          </div>
          {afterCents !== null && (
            <div className="flex items-baseline justify-between gap-1.5">
              <span
                className="text-[10px] font-medium tracking-wider uppercase"
                style={{ color: warn ? 'var(--semantic-negative)' : 'var(--text-muted)' }}
              >
                Dopo
              </span>
              <span
                data-transfer-projected={role}
                className="text-[11px] font-semibold tabular-nums"
                style={{ color: warn ? 'var(--semantic-negative)' : 'var(--text-primary)' }}
              >
                {formatEur(afterCents, { masked: privacyMode })}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div data-transfer-accounts>
      <div className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_36px_minmax(0,1fr)] sm:gap-1">
        {renderCard('from')}
        <div className="flex items-center justify-center py-0.5 sm:py-0">
          <button
            type="button"
            onClick={onSwap}
            data-swap-transfer
            aria-label="Inverti direzione trasferimento"
            title="Inverti direzione"
            className="m3-pressable flex h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              color: 'var(--accent-primary)',
            }}
          >
            <ArrowLeftRight size={17} strokeWidth={1.75} className="rotate-90 sm:rotate-0" />
          </button>
        </div>
        {renderCard('to')}
      </div>

      {fromWarning && (
        <div
          data-balance-warning="transfer"
          className="mt-2 flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--semantic-negative-soft)',
            color: 'var(--semantic-negative)',
          }}
        >
          <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0" />
          <span>Saldo insufficiente dopo il trasferimento</span>
        </div>
      )}
    </div>
  );
};
