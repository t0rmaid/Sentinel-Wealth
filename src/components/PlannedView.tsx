import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  Pause,
  Plus,
  Repeat,
  X,
} from 'lucide-react';
import type { Account, RecurringRule, TableDensity } from '../types';
import { formatDateFull, formatEur } from '../utils/format';
import {
  describeRecurrence,
  getPendingManualRules,
  isRecurringRuleCompleted,
  monthlyEquivalentCents,
  normalizeRecurringRule,
  remainingOccurrences,
  subscriptionCycleProgress,
  summarizeSubscriptions,
} from '../utils/recurring';

interface PlannedViewProps {
  rules: RecurringRule[];
  accounts: Account[];
  /** ADR-035: data di riferimento (DEMO_TODAY in demo, oggi reale in produzione). */
  todayIso: string;
  density?: TableDensity;
  onToggleActive: (id: string) => void;
  /** ADR-035: conferma manuale di una occorrenza scaduta. */
  onConfirmRule: (id: string) => void;
  /** ADR-035: salta una occorrenza scaduta senza generare movimenti. */
  onSkipRule: (id: string) => void;
  onAddRule: () => void;
  onEditRule: (rule: RecurringRule) => void;
}

type PlannedTab = 'planned' | 'subscriptions';

function getKindMeta(kind: RecurringRule['kind']) {
  if (kind === 'income') {
    return {
      color: 'var(--semantic-positive)',
      soft: 'var(--semantic-positive-soft)',
      sign: '+',
      Icon: ArrowDownLeft,
    };
  }
  if (kind === 'transfer') {
    return {
      color: 'var(--semantic-transfer)',
      soft: 'var(--semantic-transfer-soft)',
      sign: '',
      Icon: ArrowLeftRight,
    };
  }
  return {
    color: 'var(--semantic-negative)',
    soft: 'var(--semantic-negative-soft)',
    sign: '−',
    Icon: ArrowUpRight,
  };
}

/**
 * Redesign mobile-first coerente con Investimenti (v1.8.3-1.8.5) e Conti (v1.8.6):
 * - Spiegone ridotto a una riga.
 * - Zero tabella e zero scroll orizzontale.
 * - Tab full-width con accenti palette.
 * - Righe cliccabili (tap -> PlannedModal) con solo l'essenziale.
 * - Sezione "In pausa / completate" collassata di default come Archiviati in Conti.
 */
export const PlannedView: React.FC<PlannedViewProps> = ({
  rules,
  accounts,
  todayIso,
  onConfirmRule,
  onSkipRule,
  onAddRule,
  onEditRule,
}) => {
  const [tab, setTab] = useState<PlannedTab>('planned');
  const [inactiveOpen, setInactiveOpen] = useState(false);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);

  const normalizedRules = useMemo(() => rules.map((r) => normalizeRecurringRule(r)), [rules]);
  const pendingRules = useMemo(
    () => getPendingManualRules(normalizedRules, todayIso),
    [normalizedRules, todayIso]
  );
  const pendingIds = useMemo(() => new Set(pendingRules.map((r) => r.id)), [pendingRules]);
  const subscriptions = useMemo(() => summarizeSubscriptions(normalizedRules), [normalizedRules]);

  const activeRules = useMemo(
    () =>
      normalizedRules
        .filter((r) => r.isActive && !isRecurringRuleCompleted(r))
        .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate)),
    [normalizedRules]
  );

  const inactiveRules = useMemo(
    () =>
      normalizedRules
        .filter((r) => !r.isActive || isRecurringRuleCompleted(r))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [normalizedRules]
  );

  // Totali mensili equivalenti su tutte le frequenze (solo voci attive non completate).
  const monthlyExpenses = activeRules
    .filter((r) => r.kind === 'expense')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);
  const monthlyIncome = activeRules
    .filter((r) => r.kind === 'income')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);
  const monthlyTransfers = activeRules
    .filter((r) => r.kind === 'transfer')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);

  const renderRuleRow = (r: RecurringRule, inactive = false) => {
    const meta = getKindMeta(r.kind);
    const Icon = meta.Icon;
    const fromAcc = accountMap.get(r.accountId) ?? 'Conto';
    const toAcc = r.toAccountId ? accountMap.get(r.toAccountId) ?? 'Conto' : null;
    const accLabel = r.kind === 'transfer' && toAcc ? `${fromAcc} → ${toAcc}` : fromAcc;
    const completed = isRecurringRuleCompleted(r);
    const remaining = remainingOccurrences(r);
    const isPending = pendingIds.has(r.id);
    const isSub = r.kind === 'expense' && Boolean(r.isSubscription);
    const amountColor =
      r.kind === 'income'
        ? 'var(--semantic-positive)'
        : r.kind === 'transfer'
        ? 'var(--semantic-transfer)'
        : 'var(--text-primary)';

    return (
      <button
        key={r.id}
        type="button"
        data-planned-row={r.id}
        onClick={() => onEditRule(r)}
        className={`m3-pressable flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)] ${
          inactive ? 'opacity-65' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: meta.soft, color: meta.color }}
          >
            <Icon size={16} strokeWidth={2} />
          </span>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="truncate text-[15px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {r.title}
              </span>
              {isSub && (
                <span
                  data-subscription-badge
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  <Repeat size={9} strokeWidth={2} />
                  Abb.
                </span>
              )}
              {isPending && (
                <span
                  data-pending-badge
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: 'var(--semantic-warning-soft)', color: 'var(--semantic-warning)' }}
                >
                  Scaduta
                </span>
              )}
              {completed ? (
                <span
                  data-completed-badge
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                >
                  Finita
                </span>
              ) : (
                !r.isActive && (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                  >
                    <Pause size={9} strokeWidth={2} />
                    Pausa
                  </span>
                )
              )}
            </div>

            <div className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {accLabel} · {describeRecurrence(r)}
              {Number.isFinite(remaining) && !completed
                ? ` · ${remaining === 1 ? '1 rim.' : `${remaining} rim.`}`
                : ''}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="text-right">
            <div
              className="text-[15px] font-semibold whitespace-nowrap tabular-nums"
              style={{ color: amountColor }}
            >
              {meta.sign}
              {formatEur(r.amountCents)}
            </div>
            <div
              className="text-[11px] whitespace-nowrap tabular-nums"
              style={{ color: isPending ? 'var(--semantic-warning)' : 'var(--text-muted)' }}
            >
              {completed ? 'Completata' : formatDateFull(r.nextRunDate)}
            </div>
          </div>
          <ChevronRight size={15} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
        </div>
      </button>
    );
  };

  return (
    <div className="fade-in space-y-3.5 pb-8">
      {/* Header compatto: spiegone 1 riga + KPI mensili + +Nuova morbido */}
      <div className="hairline-b pb-3.5">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-[13px]" style={{ color: 'var(--text-muted)' }}>
            Spese, entrate e trasferimenti ricorrenti.
          </p>
          <button
            type="button"
            onClick={onAddRule}
            className="m3-pressable inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[13px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1px solid var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Plus size={15} strokeWidth={2.2} />
            Nuova
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
          <div className="min-w-0">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Entrate / mese
            </div>
            <div
              className="mt-0.5 truncate text-[15px] font-semibold sm:text-base"
              style={{ color: 'var(--semantic-positive)' }}
            >
              {formatEur(monthlyIncome, { signed: true })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Uscite / mese
            </div>
            <div
              className="mt-0.5 truncate text-[15px] font-semibold sm:text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              −{formatEur(monthlyExpenses)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Trasf. / mese
            </div>
            <div
              className="mt-0.5 truncate text-[15px] font-semibold sm:text-base"
              style={{ color: 'var(--semantic-transfer)' }}
            >
              {formatEur(monthlyTransfers)}
            </div>
          </div>
        </div>
      </div>

      {/* Tab full-width identica a Investimenti */}
      <div
        role="tablist"
        aria-label="Pianificate e Abbonamenti"
        className="grid grid-cols-2 gap-1 rounded-xl p-[3px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {(
          [
            { id: 'planned', label: `Pianificate (${activeRules.length})` },
            { id: 'subscriptions', label: `Abbonamenti (${subscriptions.active.length})` },
          ] as const
        ).map((tabOpt) => {
          const active = tab === tabOpt.id;
          return (
            <button
              key={tabOpt.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-planned-tab={tabOpt.id}
              onClick={() => setTab(tabOpt.id)}
              className="min-h-[38px] cursor-pointer rounded-lg px-3 text-[13px] font-semibold transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                border: active
                  ? '1px solid var(--accent-primary)'
                  : '1px solid transparent',
                color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              {tabOpt.label}
            </button>
          );
        })}
      </div>

      {/* Scadenze con conferma manuale */}
      {pendingRules.length > 0 && (
        <section
          aria-label="Da confermare"
          data-pending-section
          className="space-y-2 rounded-2xl p-3"
          style={{
            backgroundColor: 'var(--semantic-warning-soft)',
            border: '1px solid var(--semantic-warning)',
          }}
        >
          <div
            className="flex items-center gap-1.5 text-[12px] font-semibold"
            style={{ color: 'var(--semantic-warning)' }}
          >
            <BellRing size={14} strokeWidth={1.9} />
            Da confermare ({pendingRules.length})
          </div>
          <div className="space-y-2">
            {pendingRules.map((r) => {
              const accName = accountMap.get(r.accountId) ?? 'Conto';
              const meta = getKindMeta(r.kind);
              return (
                <div
                  key={r.id}
                  data-pending-rule={r.id}
                  className="rounded-xl p-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className="truncate text-[14px] font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {r.title}
                      </div>
                      <div className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {formatDateFull(r.nextRunDate)} · {accName}
                      </div>
                    </div>
                    <span
                      className="shrink-0 text-[14px] font-semibold tabular-nums"
                      style={{ color: r.kind === 'transfer' ? 'var(--semantic-transfer)' : meta.color }}
                    >
                      {meta.sign}
                      {formatEur(r.amountCents)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      data-confirm-rule={r.id}
                      aria-label={`Conferma ${r.title}`}
                      onClick={() => onConfirmRule(r.id)}
                      className="m3-pressable inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl px-3 text-[12px] font-semibold"
                      style={{
                        backgroundColor: 'var(--semantic-positive-soft)',
                        border: '1px solid var(--semantic-positive)',
                        color: 'var(--semantic-positive)',
                      }}
                    >
                      <Check size={14} strokeWidth={2.2} />
                      Conferma
                    </button>
                    <button
                      type="button"
                      data-skip-rule={r.id}
                      aria-label={`Salta ${r.title}`}
                      onClick={() => onSkipRule(r.id)}
                      className="m3-pressable inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl px-3 text-[12px] font-medium hover:bg-[var(--bg-elevated)]"
                      style={{
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <X size={14} strokeWidth={1.9} />
                      Salta
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'planned' && (
        <div className="space-y-4">
          {activeRules.length === 0 ? (
            <div
              className="rounded-2xl px-5 py-10 text-center text-[14px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              Nessuna pianificata attiva. Tocca «+ Nuova» per programmare una spesa, un'entrata o un trasferimento.
            </div>
          ) : (
            <div
              className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {activeRules.map((r) => renderRuleRow(r, false))}
            </div>
          )}

          {inactiveRules.length > 0 && (
            <section>
              <button
                type="button"
                onClick={() => setInactiveOpen((o) => !o)}
                aria-expanded={inactiveOpen}
                aria-controls="inactive-planned-list"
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
                  In pausa / completate ({inactiveRules.length})
                </span>
                {inactiveOpen ? (
                  <ChevronDown size={16} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <ChevronRight size={16} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
                )}
              </button>

              {inactiveOpen && (
                <div
                  id="inactive-planned-list"
                  className="mt-1 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {inactiveRules.map((r) => renderRuleRow(r, true))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {tab === 'subscriptions' && (
        <section aria-label="Abbonamenti" data-subscriptions-section className="space-y-3.5">
          <div
            className="grid grid-cols-2 gap-3 rounded-2xl p-3.5 tabular-nums"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Costo mensile
              </div>
              <div
                className="mt-0.5 text-[18px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatEur(subscriptions.monthlyTotalCents)}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Costo annuo
              </div>
              <div
                className="mt-0.5 text-[18px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatEur(subscriptions.annualTotalCents)}
              </div>
            </div>
          </div>

          {subscriptions.active.length === 0 ? (
            <div
              className="rounded-2xl px-5 py-10 text-center text-[14px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              Nessun abbonamento attivo. Apri una spesa pianificata e attiva «È un abbonamento».
            </div>
          ) : (
            <div
              className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {subscriptions.active.map((r) => {
                const progress = subscriptionCycleProgress(r, todayIso);
                const pct = Math.round(progress * 100);
                const accName = accountMap.get(r.accountId) ?? 'Conto';
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-subscription-row={r.id}
                    onClick={() => onEditRule(r)}
                    className="m3-pressable flex w-full cursor-pointer flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className="truncate text-[15px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {r.title}
                        </div>
                        <div className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                          {accName} · {describeRecurrence(r)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className="text-[15px] font-semibold tabular-nums"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatEur(r.amountCents)}
                        </div>
                        <div
                          className="text-[11px] tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Rinnovo {formatDateFull(r.nextRunDate)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                        role="progressbar"
                        aria-label={`Ciclo di fatturazione ${r.title}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        data-subscription-progress={pct}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--accent-primary)' }}
                        />
                      </div>
                      <span
                        className="shrink-0 text-[11px] font-medium tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
