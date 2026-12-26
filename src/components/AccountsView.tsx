import React, { useState } from 'react';
import {
  Banknote,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  EyeOff,
  Landmark,
  PiggyBank,
  Plus,
  Star,
  TrendingUp,
} from 'lucide-react';
import type { Account, AccountType } from '../types';
import { formatEur } from '../utils/format';
import { resolveBankLogoId } from '../utils/bankLogos';
import { getAccountSubtitle, orderAccountsHierarchically } from '../utils/accounts';
import { BankLogo } from './BankLogo';

interface AccountsViewProps {
  accounts: Account[];
  accountBalances: Map<string, number>;
  defaultExpenseAccountId?: string;
  defaultIncomeAccountId?: string;
  showBankLogos?: boolean;
  /** ADR-040: se il modulo Investimenti è OFF, nasconde badge/icona Broker (dati preservati). */
  investmentsEnabled?: boolean;
  onAddAccount: () => void;
  onEditAccount: (account: Account) => void;
}

const ACCOUNT_TYPE_META: Record<AccountType, { label: string; icon: React.ReactNode }> = {
  checking: { label: 'Conto corrente', icon: <Landmark size={15} strokeWidth={1.5} /> },
  savings_deposit: { label: 'Conto deposito', icon: <PiggyBank size={15} strokeWidth={1.5} /> },
  card: { label: 'Carta', icon: <Landmark size={15} strokeWidth={1.5} /> },
  cash: { label: 'Contanti', icon: <Banknote size={15} strokeWidth={1.5} /> },
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  accountBalances,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  showBankLogos = true,
  investmentsEnabled = true,
  onAddAccount,
  onEditAccount,
}) => {
  // ADR-050: archiviati collassati di default a ogni apertura.
  const [archivedOpen, setArchivedOpen] = useState(false);
  const nonCardAccounts = accounts.filter((a) => a.type !== 'card');
  const activeAccounts = nonCardAccounts.filter((a) => !a.isArchived);
  const archivedAccounts = nonCardAccounts.filter((a) => a.isArchived);
  // ADR-034: i Pocket compaiono in cascata subito sotto il conto Revolut genitore.
  const activeOrdered = orderAccountsHierarchically(activeAccounts);
  const archivedOrdered = orderAccountsHierarchically(archivedAccounts);

  const balanceColor = (bal: number) =>
    bal > 0
      ? 'var(--semantic-positive)'
      : bal < 0
      ? 'var(--semantic-negative)'
      : 'var(--text-secondary)';

  const renderRow = (acc: Account, depth = 0) => {
    const bal = accountBalances.get(acc.id) ?? 0;
    const meta = ACCOUNT_TYPE_META[acc.type];
    const isDefExp = acc.id === defaultExpenseAccountId;
    const isDefInc = acc.id === defaultIncomeAccountId;
    const isHidden = Boolean(acc.isHiddenFromTotals);
    const isBroker = investmentsEnabled && Boolean(acc.isBroker);
    const isPocket = Boolean(acc.parentAccountId);
    const logoId = showBankLogos ? resolveBankLogoId(acc.institution) : null;
    // ADR-034/036: i Pocket non ripetono il sottotitolo descrittivo: derivano già dal conto genitore.
    // ADR-040: con modulo OFF il conto non mostra più il sottotitolo "Broker" (dati preservati).
    const subtitle = isPocket
      ? ''
      : getAccountSubtitle(isBroker ? acc : { ...acc, isBroker: false }, isBroker ? 'Broker' : meta.label);

    return (
      <button
        key={acc.id}
        type="button"
        data-account-row={acc.id}
        data-pocket={isPocket ? 'true' : undefined}
        data-depth={depth}
        onClick={() => onEditAccount(acc)}
        aria-label={`Modifica ${acc.name}${isHidden ? ', conto nascosto' : ''}, saldo ${formatEur(bal)}`}
        className={`hairline-b flex min-h-[60px] w-full flex-nowrap items-center justify-between gap-2 py-3 text-left transition-colors hover:bg-[var(--bg-surface)] active:bg-[var(--bg-surface)] sm:gap-3 ${
          acc.isArchived ? 'opacity-60' : ''
        }`}
      >
        <div
          className="flex min-w-0 flex-1 items-center gap-3"
          style={depth > 0 ? { paddingLeft: 18 } : undefined}
        >
          {depth > 0 && (
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <CornerDownRight size={13} strokeWidth={1.5} />
            </span>
          )}
          <span
            className={`flex shrink-0 items-center justify-center ${
              isPocket ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
            }`}
            style={{
              backgroundColor: isBroker ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: isBroker
                ? 'var(--accent-primary)'
                : logoId
                ? 'var(--text-primary)'
                : 'var(--text-secondary)',
            }}
            aria-hidden="true"
          >
            {logoId ? (
              <BankLogo id={logoId} size={isPocket ? 15 : 17} />
            ) : isBroker ? (
              <TrendingUp size={15} strokeWidth={1.5} />
            ) : (
              meta.icon
            )}
          </span>
          <div className="min-w-0">
            <div
              className="flex min-w-0 items-center gap-1.5 text-sm font-medium"
              style={{ color: 'var(--text-primary)' }}
            >
              <span className="truncate">{acc.name}</span>
              {/* ADR-034: se il conto è predefinito per entrambi, verde (entrate) a sinistra e rossa (uscite) a destra. */}
              {isDefInc && (
                <span
                  title="Predefinito entrate"
                  aria-label="Predefinito entrate"
                  data-default-star="income"
                  className="shrink-0"
                  style={{ color: 'var(--semantic-positive)' }}
                >
                  <Star size={12} strokeWidth={1.75} fill="currentColor" />
                </span>
              )}
              {isDefExp && (
                <span
                  title="Predefinito uscite"
                  aria-label="Predefinito uscite"
                  data-default-star="expense"
                  className="shrink-0"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <Star size={12} strokeWidth={1.75} fill="currentColor" />
                </span>
              )}
              {isPocket && (
                <span
                  data-pocket-badge
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  Pocket
                </span>
              )}
              {isBroker && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  Broker
                </span>
              )}
              {isHidden && (
                <span
                  data-hidden-indicator
                  title="Conto nascosto (escluso dal patrimonio)"
                  aria-hidden="true"
                  className="inline-flex shrink-0 items-center"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <EyeOff size={13} strokeWidth={1.5} />
                </span>
              )}
            </div>
            {subtitle && (
              <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            className="text-right text-[15px] font-semibold tabular-nums whitespace-nowrap sm:text-sm"
            style={{ color: balanceColor(bal) }}
          >
            {formatEur(bal)}
          </div>
          <ChevronRight
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            style={{ color: 'var(--text-muted)' }}
          />
        </div>
      </button>
    );
  };

  return (
    <div className="fade-in space-y-6">
      <section aria-label="Conti">
        <div className="hairline-b flex items-center justify-between gap-3 pb-4">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Conti
          </h2>

          <button
            type="button"
            onClick={onAddAccount}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium sm:min-h-9"
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            <Plus size={14} strokeWidth={2} />
            Nuovo conto
          </button>
        </div>

        {activeOrdered.length === 0 ? (
          <div className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Nessun conto attivo.
          </div>
        ) : (
          <div>{activeOrdered.map(({ account, depth }) => renderRow(account, depth))}</div>
        )}

        {archivedAccounts.length > 0 && (
          <div className="mt-8">
            <button
              type="button"
              onClick={() => setArchivedOpen((o) => !o)}
              aria-expanded={archivedOpen}
              aria-controls="archived-accounts-list"
              className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-2 text-left transition-colors hover:bg-[var(--bg-surface)]"
            >
              <span
                className="flex items-center gap-2 text-xs font-semibold tracking-[0.1em] uppercase"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span
                  className="inline-block h-3.5 w-[3px] rounded-full"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  aria-hidden="true"
                />
                Archiviati ({archivedAccounts.length})
              </span>
              {archivedOpen ? (
                <ChevronDown size={16} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
              ) : (
                <ChevronRight size={16} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
              )}
            </button>
            {archivedOpen && (
              <div id="archived-accounts-list" className="mt-1">
                {archivedOrdered.map(({ account, depth }) => renderRow(account, depth))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
