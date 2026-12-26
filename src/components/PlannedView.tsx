import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BellRing,
  Check,
  Pause,
  Pencil,
  Play,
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

export const PlannedView: React.FC<PlannedViewProps> = ({
  rules,
  accounts,
  todayIso,
  onToggleActive,
  onConfirmRule,
  onSkipRule,
  onAddRule,
  onEditRule,
}) => {
  const [tab, setTab] = useState<PlannedTab>('planned');
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const normalizedRules = useMemo(() => rules.map((r) => normalizeRecurringRule(r)), [rules]);
  const pendingRules = useMemo(
    () => getPendingManualRules(normalizedRules, todayIso),
    [normalizedRules, todayIso]
  );
  const pendingIds = useMemo(() => new Set(pendingRules.map((r) => r.id)), [pendingRules]);
  const subscriptions = useMemo(() => summarizeSubscriptions(normalizedRules), [normalizedRules]);

  // ADR-035: totali mensili equivalenti su TUTTE le frequenze (non solo le mensili).
  const activeRules = normalizedRules.filter((r) => r.isActive && !isRecurringRuleCompleted(r));
  const monthlyExpenses = activeRules
    .filter((r) => r.kind === 'expense')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);
  const monthlyIncome = activeRules
    .filter((r) => r.kind === 'income')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);
  const monthlyTransfers = activeRules
    .filter((r) => r.kind === 'transfer')
    .reduce((s, r) => s + monthlyEquivalentCents(r.amountCents, r), 0);

  return (
    <div className="fade-in space-y-6">
      <div className="hairline-b flex flex-col items-stretch gap-4 pb-5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="w-full sm:flex-1">
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Le pianificate si inseriscono da sole alla scadenza, senza duplicati. Puoi programmare spese, entrate e
            trasferimenti (es. ricarica Revolut Pocket); con «Conferma automatica» disattivata decidi tu se confermarle
            o saltarle.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 tabular-nums sm:gap-4">
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Entrate mensili</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--semantic-positive)' }}>
                {formatEur(monthlyIncome, { signed: true })}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Uscite mensili</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                -{formatEur(monthlyExpenses)}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Trasf. automatici</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--semantic-neutral)' }}>
                {formatEur(monthlyTransfers)}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddRule}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-lg px-3 py-1.5 text-xs font-medium sm:self-auto"
          style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
        >
          <Plus size={14} strokeWidth={2} />
          Nuova pianificata
        </button>
      </div>

      {/* ADR-035: segmented control Pianificate | Abbonamenti */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Pianificate e Abbonamenti"
          className="inline-flex gap-1 rounded-xl p-1"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'planned'}
            data-planned-tab="planned"
            onClick={() => setTab('planned')}
            className="m3-pressable cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === 'planned' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'planned' ? 'var(--text-primary)' : 'var(--text-muted)',
              border: tab === 'planned' ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            Pianificate
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'subscriptions'}
            data-planned-tab="subscriptions"
            onClick={() => setTab('subscriptions')}
            className="m3-pressable inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
            style={{
              backgroundColor: tab === 'subscriptions' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'subscriptions' ? 'var(--text-primary)' : 'var(--text-muted)',
              border: tab === 'subscriptions' ? '1px solid var(--border-strong)' : '1px solid transparent',
            }}
          >
            Abbonamenti
            {subscriptions.active.length > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                {subscriptions.active.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ADR-035: scadenze con conferma manuale */}
      {pendingRules.length > 0 && (
        <section
          aria-label="Da confermare"
          data-pending-section
          className="space-y-2 rounded-xl p-3"
          style={{
            backgroundColor: 'var(--accent-soft)',
            border: '1px solid var(--accent-primary)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            <BellRing size={14} strokeWidth={1.5} />
            Da confermare ({pendingRules.length})
          </div>
          <div className="space-y-1.5">
            {pendingRules.map((r) => {
              const accName = accountMap.get(r.accountId) ?? 'Conto';
              return (
                <div
                  key={r.id}
                  data-pending-rule={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2"
                  style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)' }}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                      {r.title}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Scadenza {formatDateFull(r.nextRunDate)} · {accName} ·{' '}
                      <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {r.kind === 'income' ? '+' : r.kind === 'expense' ? '-' : ''}
                        {formatEur(r.amountCents)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-confirm-rule={r.id}
                      aria-label={`Conferma ${r.title}`}
                      onClick={() => onConfirmRule(r.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                      style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                    >
                      <Check size={12} strokeWidth={2} />
                      Conferma
                    </button>
                    <button
                      type="button"
                      data-skip-rule={r.id}
                      aria-label={`Salta ${r.title}`}
                      onClick={() => onSkipRule(r.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                      style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      <X size={12} strokeWidth={1.75} />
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
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                className="hairline-b text-[11px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                <th className="py-2 pr-4 font-medium">Voce</th>
                <th className="py-2 pr-4 font-medium">Conto</th>
                <th className="py-2 pr-4 font-medium">Frequenza</th>
                <th className="py-2 pr-4 font-medium">Prossima</th>
                <th className="py-2 pr-4 text-right font-medium">Importo</th>
                <th className="py-2 text-right font-medium">Azioni</th>
              </tr>
            </thead>
            <tbody>
              {normalizedRules.map((r) => {
                const fromAcc = accountMap.get(r.accountId) ?? 'Conto';
                const toAcc = r.toAccountId ? accountMap.get(r.toAccountId) ?? 'Conto' : null;
                const accLabel = r.kind === 'transfer' && toAcc ? `${fromAcc} → ${toAcc}` : fromAcc;
                const completed = isRecurringRuleCompleted(r);
                const remaining = remainingOccurrences(r);
                const showDayOfMonth = r.period === 'month' || r.period === 'year';
                const isPending = pendingIds.has(r.id);
                const isSub = r.kind === 'expense' && Boolean(r.isSubscription);

                return (
                  <tr
                    key={r.id}
                    data-planned-row={r.id}
                    className={`hairline-b text-[13px] transition-opacity ${
                      r.isActive && !completed ? '' : 'opacity-45'
                    }`}
                  >
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          style={{
                            color:
                              r.kind === 'income'
                                ? 'var(--semantic-positive)'
                                : r.kind === 'transfer'
                                ? 'var(--accent-primary)'
                                : 'var(--semantic-negative)',
                          }}
                        >
                          {r.kind === 'income' ? (
                            <ArrowDownLeft size={14} strokeWidth={1.5} />
                          ) : r.kind === 'transfer' ? (
                            <ArrowLeftRight size={14} strokeWidth={1.5} />
                          ) : (
                            <ArrowUpRight size={14} strokeWidth={1.5} />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{r.title}</span>
                            {isSub && (
                              <span
                                data-subscription-badge
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                              >
                                <Repeat size={9} strokeWidth={1.75} />
                                Abbonamento
                              </span>
                            )}
                            {isPending && (
                              <span
                                data-pending-badge
                                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                              >
                                Da confermare
                              </span>
                            )}
                            {completed && (
                              <span
                                data-completed-badge
                                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                              >
                                Completata
                              </span>
                            )}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {r.payee ? `${r.payee} · ` : ''}{r.category}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-xs whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>{accLabel}</td>
                    <td className="py-2.5 pr-4 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {describeRecurrence(r)}{showDayOfMonth ? ` (g. ${r.dayOfMonth})` : ''}
                      {Number.isFinite(remaining) && (
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {remaining === 1 ? '1 rimanente' : `${remaining} rimanenti`}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {formatDateFull(r.nextRunDate)}
                    </td>
                    <td
                      className="py-2.5 pr-4 text-right font-medium tabular-nums whitespace-nowrap"
                      style={{
                        color:
                          r.kind === 'income'
                            ? 'var(--semantic-positive)'
                            : r.kind === 'transfer'
                            ? 'var(--semantic-neutral)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {r.kind === 'income' ? '+' : r.kind === 'expense' ? '-' : ''}
                      {formatEur(r.amountCents)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditRule(r)}
                        className="cursor-pointer rounded p-1.5 hover:bg-[var(--bg-elevated)]"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label={`Modifica ${r.title}`}
                      >
                        <Pencil size={12} strokeWidth={1.5} />
                      </button>
                      {completed ? (
                        <span className="px-2 py-1 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          Completata
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleActive(r.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                          style={{ color: r.isActive ? 'var(--text-secondary)' : 'var(--accent-primary)' }}
                        >
                          {r.isActive ? <><Pause size={11} strokeWidth={1.5} /> Pausa</> : <><Play size={11} strokeWidth={1.5} /> Attiva</>}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'subscriptions' && (
        <section aria-label="Abbonamenti" data-subscriptions-section className="space-y-5">
          <div className="grid grid-cols-3 gap-4 tabular-nums">
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Abbonamenti attivi</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {subscriptions.active.length}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Costo mensile</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {formatEur(subscriptions.monthlyTotalCents)}
              </div>
            </div>
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Costo annuo</div>
              <div className="mt-0.5 text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                {formatEur(subscriptions.annualTotalCents)}
              </div>
            </div>
          </div>

          {subscriptions.active.length === 0 ? (
            <div
              className="rounded-xl px-4 py-6 text-center text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px dashed var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              Nessun abbonamento attivo. Apri una spesa pianificata e attiva «È un abbonamento» per ritrovarla qui.
            </div>
          ) : (
            <div
              className="overflow-hidden rounded-xl"
              style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)' }}
            >
              {subscriptions.active.map((r) => {
                const progress = subscriptionCycleProgress(r, todayIso);
                const pct = Math.round(progress * 100);
                const accName = accountMap.get(r.accountId) ?? 'Conto';
                return (
                  <div
                    key={r.id}
                    data-subscription-row={r.id}
                    className="hairline-b flex flex-col gap-2 p-3.5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                          {r.title}
                        </span>
                        <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatEur(r.amountCents)} · {describeRecurrence(r)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {r.payee ? `${r.payee} · ` : ''}{r.category} · {accName}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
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
                        <span className="shrink-0 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:justify-center">
                      <div className="text-[11px] sm:text-right" style={{ color: 'var(--text-secondary)' }}>
                        <div style={{ color: 'var(--text-muted)' }}>Prossimo rinnovo</div>
                        <div className="tabular-nums">{formatDateFull(r.nextRunDate)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditRule(r)}
                        aria-label={`Modifica abbonamento ${r.title}`}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                        style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
                      >
                        <Pencil size={12} strokeWidth={1.5} />
                        Modifica
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Sono mostrati solo gli abbonamenti attivi (spese pianificate con «È un abbonamento»). Le voci in pausa o
            completate non sono conteggiate. Costo annuo = equivalente mensile × 12.
          </p>
        </section>
      )}
    </div>
  );
};
