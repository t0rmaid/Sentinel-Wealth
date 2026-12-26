import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Repeat, X } from 'lucide-react';
import type { Account, Category, RecurringRule, Transaction } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate } from '../utils/format';
import { projectRuleOccurrencesInMonth } from '../utils/recurring';
import { TransactionsTable } from './TransactionsTable';
import { useModalA11y } from '../hooks/useModalA11y';

interface CalendarViewProps {
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  categories: Category[];
  accounts: Account[];
  /** ADR-047: data di riferimento (demo: DEMO_TODAY; reale: oggi locale). */
  todayIso?: string;
  onSelectTransaction?: (tx: Transaction) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const MONTH_LABELS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export const CalendarView: React.FC<CalendarViewProps> = ({
  transactions,
  recurringRules,
  categories,
  accounts,
  todayIso,
  onSelectTransaction,
}) => {
  const [selectedIso, setSelectedIso] = useState(() => todayIso ?? getLocalIsoDate());
  const [year, setYear] = useState(() => Number(selectedIso.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(selectedIso.slice(5, 7)) - 1);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const sheetRef = useModalA11y<HTMLDivElement>(mobileSheetOpen, () => setMobileSheetOpen(false));

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;

  const txByDay = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of transactions) {
      if (!tx.date.startsWith(monthPrefix)) continue;
      if (!map.has(tx.date)) map.set(tx.date, []);
      map.get(tx.date)!.push(tx);
    }
    return map;
  }, [transactions, monthPrefix]);

  // ADR-035: proietta tutte le occorrenze del mese (non solo la prossima data),
  // rispettando numero di volte ed eventuali scadenze arretrate.
  const plannedByDay = useMemo(() => {
    const map = new Map<string, RecurringRule[]>();
    for (const r of recurringRules) {
      for (const iso of projectRuleOccurrencesInMonth(r, monthPrefix)) {
        if (!map.has(iso)) map.set(iso, []);
        map.get(iso)!.push(r);
      }
    }
    return map;
  }, [recurringRules, monthPrefix]);

  const calendarCells = useMemo(() => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${monthPrefix}-${String(d).padStart(2, '0')}`);
    }
    return cells;
  }, [year, month, monthPrefix]);

  // ADR-047: al cambio mese la giornata selezionata resta valida (giorno equivalente o ultimo del mese).
  const goToMonth = (targetYear: number, targetMonth: number) => {
    setYear(targetYear);
    setMonth(targetMonth);
    const desiredDay = Number(selectedIso.slice(8, 10)) || 1;
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const day = Math.min(desiredDay, lastDay);
    setSelectedIso(
      `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    );
  };

  const prevMonth = () => {
    if (month === 0) goToMonth(year - 1, 11);
    else goToMonth(year, month - 1);
  };

  const nextMonth = () => {
    if (month === 11) goToMonth(year + 1, 0);
    else goToMonth(year, month + 1);
  };

  const dayTxs = txByDay.get(selectedIso) ?? [];
  const dayPlanned = plannedByDay.get(selectedIso) ?? [];
  const dayIncome = dayTxs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountCents, 0);
  const dayExpense = dayTxs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountCents, 0);
  const dayNet = dayIncome - dayExpense;

  const renderDetailContent = () => (
    <>
      {dayTxs.length === 0 && dayPlanned.length === 0 ? (
        <div className="py-6 text-sm lg:text-xs" style={{ color: 'var(--text-muted)' }}>
          Nessun movimento registrato in questa data.
        </div>
      ) : (
        <div className="space-y-3">
          {dayTxs.length > 0 && (
            <TransactionsTable
              transactions={dayTxs}
              accounts={accounts}
              categories={categories}
              onSelectTransaction={(tx) => {
                setMobileSheetOpen(false);
                onSelectTransaction?.(tx);
              }}
            />
          )}

          {dayPlanned.map((r) => (
            <div key={r.id} className="hairline-b flex items-start justify-between gap-3 pb-2.5 opacity-75">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-medium lg:text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <Repeat size={12} strokeWidth={1.5} />
                  {r.title} (pianificata)
                </div>
                <div className="text-xs lg:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {r.category}
                </div>
              </div>
              <div className="shrink-0 text-sm tabular-nums lg:text-xs" style={{ color: 'var(--text-secondary)' }}>
                {r.kind === 'income' ? '+' : r.kind === 'expense' ? '-' : ''}
                {formatEur(r.amountCents)}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );

  const renderDetailHeader = (showClose = false) => (
    <div className="hairline-b shrink-0 pb-3">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span
            className="inline-block h-3.5 w-[3px] rounded-full"
            style={{ backgroundColor: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          Dettaglio giornata
        </div>
        {showClose && (
          <button
            type="button"
            onClick={() => setMobileSheetOpen(false)}
            aria-label="Chiudi dettaglio giornata"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        )}
      </div>
      <div className="mt-1.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
        {formatDateFull(selectedIso)}
      </div>
      <div className="mt-2 flex items-baseline gap-4 text-sm tabular-nums lg:text-xs">
        <span style={{ color: 'var(--semantic-positive)' }}>
          +{formatEur(dayIncome)}
        </span>
        <span style={{ color: 'var(--text-secondary)' }}>
          -{formatEur(dayExpense)}
        </span>
        <span
          className="ml-auto font-semibold"
          style={{ color: dayNet >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
        >
          {formatEur(dayNet, { signed: true })}
        </span>
      </div>
    </div>
  );

  return (
    <div className="fade-in grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
      {/* Calendar Grid */}
      <section aria-label="Calendario giornaliero">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {MONTH_LABELS[month]} {year}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] sm:h-8 sm:w-8 sm:rounded-md"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="Mese precedente"
            >
              <ChevronLeft size={19} strokeWidth={1.6} className="sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] sm:h-8 sm:w-8 sm:rounded-md"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="Mese successivo"
            >
              <ChevronRight size={19} strokeWidth={1.6} className="sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        {/* Weekday header */}
        <div className="hairline-b grid grid-cols-7 pb-2 text-center text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {calendarCells.map((iso, idx) => {
            if (!iso) {
              return <div key={`empty-${idx}`} className="hairline-b h-16 sm:h-20" />;
            }
            const list = txByDay.get(iso) ?? [];
            const planned = plannedByDay.get(iso) ?? [];
            const inc = list.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountCents, 0);
            const exp = list.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountCents, 0);
            const isSelected = iso === selectedIso;
            const dayNum = Number(iso.slice(8));

            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  setSelectedIso(iso);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setMobileSheetOpen(true);
                  }
                }}
                className="hairline-b flex h-16 cursor-pointer flex-col justify-between p-1.5 text-left transition-colors sm:h-20 sm:p-2"
                style={{
                  backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
                  boxShadow: isSelected ? 'inset 0 0 0 1px var(--accent-primary)' : 'none',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-medium tabular-nums"
                    style={{ color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                  >
                    {dayNum}
                  </span>
                  {planned.length > 0 && (
                    <Repeat size={10} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                  )}
                </div>

                {/* Desktop micro numbers / Mobile tiny dots */}
                <div className="hidden space-y-0.5 text-[10px] tabular-nums sm:block">
                  {inc > 0 && (
                    <div className="truncate font-medium" style={{ color: 'var(--semantic-positive)' }}>
                      +{formatEur(inc, { compact: true })}
                    </div>
                  )}
                  {exp > 0 && (
                    <div className="truncate" style={{ color: 'var(--semantic-negative)' }}>
                      -{formatEur(exp, { compact: true })}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 sm:hidden">
                  {inc > 0 && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--semantic-positive)' }} />}
                  {exp > 0 && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--semantic-negative)' }} />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Desktop / Laptop Side Detail Panel */}
      <aside className="hidden lg:hairline-l lg:block lg:space-y-4 lg:pl-6">
        {renderDetailHeader(false)}
        {renderDetailContent()}
      </aside>

      {/* Mobile / Narrow Bottom Sheet Detail Panel */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end p-0 lg:hidden"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            ref={sheetRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Dettaglio giornata ${formatDateFull(selectedIso)}`}
            className="m3-sheet-enter flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-6 outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
            {renderDetailHeader(true)}
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {renderDetailContent()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
