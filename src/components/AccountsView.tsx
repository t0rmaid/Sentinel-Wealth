import React, { useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CornerDownRight,
  EyeOff,
  FileSpreadsheet,
  Plus,
  Star,
} from 'lucide-react';
import type { Account, AccountType } from '../types';
import { formatEur } from '../utils/format';
import { getAccountSubtitle, orderAccountsHierarchically } from '../utils/accounts';
import { AccountIcon, getAccountVisualKey } from './AccountIcon';
import { FormattedAmount } from './FormattedAmount';

interface AccountsViewProps {
  accounts: Account[];
  accountBalances: Map<string, number>;
  defaultExpenseAccountId?: string;
  defaultIncomeAccountId?: string;
  /** ADR-040: se il modulo Investimenti è OFF, nasconde badge/icona Broker (dati preservati). */
  investmentsEnabled?: boolean;
  onAddAccount: () => void;
  onEditAccount: (account: Account) => void;
  /** ADR-065: spostamento touch di conti/Pocket (delta -1/+1 nello scope visibile). */
  onMoveAccount?: (accountId: string, delta: number, visibleIds: string[]) => void;
  /** Esporta foglio .xlsx di recap saldi nella cartella Documenti/SentinelWealth. */
  onExportReconciliation?: () => void | Promise<void>;
  exportingReconciliation?: boolean;
}

const ACCOUNT_TYPE_META: Record<AccountType, { label: string }> = {
  checking: { label: 'Conto corrente' },
  savings_deposit: { label: 'Conto deposito' },
  card: { label: 'Carta' },
  cash: { label: 'Contanti' },
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  accountBalances,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  investmentsEnabled = true,
  onAddAccount,
  onEditAccount,
  onMoveAccount,
  onExportReconciliation,
  exportingReconciliation = false,
}) => {
  // ADR-050: archiviati collassati di default a ogni apertura.
  const [archivedOpen, setArchivedOpen] = useState(false);
  // ADR-065: modalità "Riordina" touch-first (frecce su/giù, nessun drag HTML5).
  const [reorderMode, setReorderMode] = useState(false);
  const nonCardAccounts = accounts.filter((a) => a.type !== 'card');
  const activeAccounts = nonCardAccounts.filter((a) => !a.isArchived);
  const archivedAccounts = nonCardAccounts.filter((a) => a.isArchived);
  // ADR-034: i Pocket compaiono in cascata subito sotto il conto Revolut genitore.
  const activeOrdered = orderAccountsHierarchically(activeAccounts);
  const archivedOrdered = orderAccountsHierarchically(archivedAccounts);

  const activeIds = activeAccounts.map((a) => a.id);
  const activeIdSet = new Set(activeIds);
  const activeRootIds = activeAccounts
    .filter((a) => !a.parentAccountId || !activeIdSet.has(a.parentAccountId))
    .map((a) => a.id);

  const balanceColor = (bal: number) =>
    bal > 0
      ? 'var(--semantic-positive)'
      : bal < 0
      ? 'var(--semantic-negative)'
      : 'var(--text-secondary)';

  const getMoveAvailability = (acc: Account, canReorder: boolean) => {
    if (!canReorder) return { canMoveUp: false, canMoveDown: false };
    if (acc.parentAccountId && activeIdSet.has(acc.parentAccountId)) {
      const siblingIds = activeAccounts
        .filter((a) => a.parentAccountId === acc.parentAccountId)
        .map((a) => a.id);
      const idx = siblingIds.indexOf(acc.id);
      return {
        canMoveUp: idx > 0,
        canMoveDown: idx >= 0 && idx < siblingIds.length - 1,
      };
    }
    const idx = activeRootIds.indexOf(acc.id);
    return {
      canMoveUp: idx > 0,
      canMoveDown: idx >= 0 && idx < activeRootIds.length - 1,
    };
  };

  const renderRow = (acc: Account, depth = 0, isActiveList = true) => {
    const bal = accountBalances.get(acc.id) ?? 0;
    const meta = ACCOUNT_TYPE_META[acc.type];
    const isDefExp = acc.id === defaultExpenseAccountId;
    const isDefInc = acc.id === defaultIncomeAccountId;
    const isHidden = Boolean(acc.isHiddenFromTotals);
    const isBroker = investmentsEnabled && Boolean(acc.isBroker);
    const isPocket = Boolean(acc.parentAccountId);
    // ADR-034/036: i Pocket non ripetono il sottotitolo descrittivo: derivano già dal conto genitore.
    // ADR-040: con modulo OFF il conto non mostra più il sottotitolo "Broker" (dati preservati).
    // ADR-068: niente etichetta "Conto corrente" per i conti standard, solo banca/broker.
    const subtitle = isPocket
      ? ''
      : getAccountSubtitle(
          isBroker ? acc : { ...acc, isBroker: false },
          isBroker ? 'Broker' : acc.type === 'checking' ? '' : meta.label
        );

    const canReorder = Boolean(reorderMode && isActiveList && !acc.isArchived && onMoveAccount);
    const { canMoveUp, canMoveDown } = getMoveAvailability(acc, canReorder);

    const leftContent = (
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
          data-account-visual={getAccountVisualKey(acc)}
          className={`flex shrink-0 items-center justify-center ${
            isPocket ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
          }`}
          style={{
            backgroundColor: isBroker ? 'var(--accent-soft)' : 'var(--bg-surface)',
            color: isBroker ? 'var(--accent-primary)' : 'var(--text-primary)',
          }}
          aria-hidden="true"
        >
          <AccountIcon account={acc} size={isPocket ? 15 : 17} showBroker={investmentsEnabled} />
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
              <span className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}>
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
    );

    if (canReorder) {
      return (
        <div
          key={acc.id}
          data-account-row={acc.id}
          data-pocket={isPocket ? 'true' : undefined}
          data-depth={depth}
          data-reorder-row="true"
          className="hairline-b flex min-h-[60px] w-full flex-nowrap items-center justify-between gap-2 py-2"
        >
          {leftContent}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-move-up={acc.id}
              aria-label={`Sposta su ${acc.name}`}
              title="Sposta su"
              disabled={!canMoveUp}
              onClick={() => onMoveAccount?.(acc.id, -1, activeIds)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronUp size={18} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              data-move-down={acc.id}
              aria-label={`Sposta giù ${acc.name}`}
              title="Sposta giù"
              disabled={!canMoveDown}
              onClick={() => onMoveAccount?.(acc.id, 1, activeIds)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronDown size={18} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      );
    }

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
        {leftContent}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            className="text-right text-[15px] font-semibold tabular-nums whitespace-nowrap sm:text-sm"
            style={{ color: balanceColor(bal) }}
          >
            <FormattedAmount cents={bal} decimalClassName="text-[0.68em] opacity-[0.42] font-medium" />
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
        <div className="hairline-b flex items-center justify-between gap-2 pb-2.5">
          <span
            className="min-w-0 truncate text-[13px] font-medium tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {activeOrdered.length === 1 ? '1 conto' : `${activeOrdered.length} conti`}
          </span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onAddAccount}
              className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[13px] font-semibold sm:min-h-9"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-primary)',
              }}
            >
              <Plus size={15} strokeWidth={2.2} />
              Nuovo conto
            </button>

            {activeOrdered.length > 0 && onExportReconciliation && (
              <button
                type="button"
                data-export-reconciliation
                disabled={exportingReconciliation}
                onClick={onExportReconciliation}
                aria-label="Esporta recap Excel"
                title="Esporta recap Excel (.xlsx)"
                className="m3-pressable inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60 sm:h-9 sm:w-9"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <FileSpreadsheet size={15} strokeWidth={1.85} />
              </button>
            )}

            {activeOrdered.length > 1 && onMoveAccount && (
              <button
                type="button"
                data-reorder-accounts-toggle
                aria-pressed={reorderMode}
                aria-label={reorderMode ? 'Conferma ordine' : 'Riordina conti'}
                title={reorderMode ? 'Conferma ordine' : 'Riordina conti'}
                onClick={() => setReorderMode((mode) => !mode)}
                className="m3-pressable inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                style={{
                  backgroundColor: reorderMode
                    ? 'var(--semantic-positive-soft)'
                    : 'var(--bg-surface)',
                  border: `1px solid ${
                    reorderMode ? 'var(--semantic-positive)' : 'var(--border-strong)'
                  }`,
                  color: reorderMode ? 'var(--semantic-positive)' : 'var(--text-primary)',
                }}
              >
                {reorderMode ? (
                  <Check size={16} strokeWidth={2.3} />
                ) : (
                  <ArrowUpDown size={15} strokeWidth={1.85} />
                )}
              </button>
            )}
          </div>
        </div>

        {reorderMode && onMoveAccount && (
          <div
            data-reorder-accounts-hint
            className="mt-2.5 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-secondary)' }}
          >
            <ArrowUpDown
              size={13}
              strokeWidth={1.7}
              className="mt-0.5 shrink-0"
              style={{ color: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            <span>
              Usa le frecce per riordinare. Un conto principale si sposta insieme ai suoi Pocket; i Pocket si spostano
              dentro il conto genitore. Tocca la spunta verde per confermare.
            </span>
          </div>
        )}

        {activeOrdered.length === 0 ? (
          <div className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Nessun conto attivo.
          </div>
        ) : (
          <div>{activeOrdered.map(({ account, depth }) => renderRow(account, depth, true))}</div>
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
                {archivedOrdered.map(({ account, depth }) => renderRow(account, depth, false))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
