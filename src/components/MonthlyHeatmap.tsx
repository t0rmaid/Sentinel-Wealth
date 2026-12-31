import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Transaction } from '../types';
import { formatEur } from '../utils/format';

interface MonthlyHeatmapProps {
  transactions: Transaction[];
  todayIso: string;
  privacyMode?: boolean;
}

type HeatmapView = 'month' | 'year';

const WEEKDAYS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const MONTHS_IT = [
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

interface DayTotals {
  expenseCents: number;
  incomeCents: number;
  count: number;
}

function expenseLevel(expenseCents: number, maxExpense: number): 0 | 1 | 2 | 3 | 4 {
  if (expenseCents <= 0 || maxExpense <= 0) return 0;
  const ratio = expenseCents / maxExpense;
  if (ratio < 0.2) return 1;
  if (ratio < 0.45) return 2;
  if (ratio < 0.72) return 3;
  return 4;
}

const EXPENSE_RAMP = ['', '#f87171', '#ef4444', '#dc2626', '#ff3b5c'];
const INCOME_COLOR = '#22c55e';
const EMPTY_COLOR = 'color-mix(in srgb, var(--text-primary) 9%, transparent)';

function getDayVisual(totals: DayTotals | undefined, maxExpense: number): {
  bg: string;
  isPeak: boolean;
} {
  if (!totals || (totals.expenseCents <= 0 && totals.incomeCents <= 0)) {
    return { bg: EMPTY_COLOR, isPeak: false };
  }
  if (totals.incomeCents > totals.expenseCents) {
    return { bg: INCOME_COLOR, isPeak: true };
  }
  const lv = expenseLevel(totals.expenseCents, maxExpense);
  return { bg: EXPENSE_RAMP[lv] || EMPTY_COLOR, isPeak: lv >= 4 };
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortIt(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  const label = MONTHS_IT[((m || 1) - 1 + 12) % 12] ?? '';
  return `${d || 1} ${label.slice(0, 3).toLowerCase()}`;
}

/**
 * Heat Map dot-matrix unificata (Mensile 7×5 piena + Annuale 52×7 scrollabile stile GitHub).
 * - Mappa unica: rosso vibrante in 4 intensità per spese nette, verde acceso per entrate nette.
 * - Header compatto con toggle M / A e totali nell'ordine richiesto (prima Uscite, poi Entrate).
 */
export const MonthlyHeatmap: React.FC<MonthlyHeatmapProps> = ({
  transactions,
  todayIso,
  privacyMode = false,
}) => {
  const [view, setView] = useState<HeatmapView>('month');
  const [selectedIso, setSelectedIso] = useState<string | null>(null);
  const yearScrollRef = useRef<HTMLDivElement | null>(null);

  const [year, monthOneBased] = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return [y || 2026, m || 1];
  }, [todayIso]);

  const monthPrefix = `${year}-${String(monthOneBased).padStart(2, '0')}`;
  const yearPrefix = `${year}-`;
  const monthLabel = MONTHS_IT[(monthOneBased - 1 + 12) % 12] ?? '';

  // Aggrega tutti i giorni dell'anno corrente (riutilizzato sia da M che da A).
  const byIso = useMemo(() => {
    const map = new Map<string, DayTotals>();
    for (const tx of transactions) {
      if (!tx.date.startsWith(yearPrefix)) continue;
      if (tx.kind === 'transfer' || tx.isDebtCreditMove || tx.isInvestmentMove) continue;
      const iso = tx.date.slice(0, 10);
      const prev = map.get(iso) ?? { expenseCents: 0, incomeCents: 0, count: 0 };
      if (tx.kind === 'income' && tx.isReimbursement) {
        prev.expenseCents = Math.max(0, prev.expenseCents - tx.amountCents);
      } else if (tx.kind === 'income') {
        prev.incomeCents += tx.amountCents;
      } else if (tx.kind === 'expense') {
        prev.expenseCents += tx.amountCents;
      }
      prev.count += 1;
      map.set(iso, prev);
    }
    return map;
  }, [transactions, yearPrefix]);

  const monthStats = useMemo(() => {
    let maxExp = 0;
    let totalExp = 0;
    let totalInc = 0;
    for (const [iso, val] of byIso.entries()) {
      if (!iso.startsWith(monthPrefix)) continue;
      totalExp += val.expenseCents;
      totalInc += val.incomeCents;
      if (val.incomeCents <= val.expenseCents && val.expenseCents > maxExp) {
        maxExp = val.expenseCents;
      }
    }
    const first = new Date(year, monthOneBased - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthOneBased, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${monthPrefix}-${String(d).padStart(2, '0')}`);
    }
    return { maxExp, totalExp, totalInc, cells };
  }, [byIso, monthPrefix, year, monthOneBased]);

  const yearStats = useMemo(() => {
    let maxExp = 0;
    let totalExp = 0;
    let totalInc = 0;
    for (const val of byIso.values()) {
      totalExp += val.expenseCents;
      totalInc += val.incomeCents;
      if (val.incomeCents <= val.expenseCents && val.expenseCents > maxExp) {
        maxExp = val.expenseCents;
      }
    }
    const jan1 = new Date(year, 0, 1);
    const startOffset = (jan1.getDay() + 6) % 7;
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const daysInYear = isLeap ? 366 : 365;
    const totalCells = Math.ceil((startOffset + daysInYear) / 7) * 7;
    const weeks: (string | null)[][] = [];
    for (let w = 0; w < totalCells / 7; w++) {
      const col: (string | null)[] = [];
      for (let r = 0; r < 7; r++) {
        const idx = w * 7 + r - startOffset;
        if (idx < 0 || idx >= daysInYear) {
          col.push(null);
        } else {
          col.push(toIsoDate(new Date(year, 0, 1 + idx)));
        }
      }
      weeks.push(col);
    }
    return { maxExp, totalExp, totalInc, weeks };
  }, [byIso, year]);

  // Auto-scrolla la vista annuale sul periodo corrente (destra) quando si passa ad "Anno".
  useEffect(() => {
    if (view !== 'year') return;
    const el = yearScrollRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.scrollLeft = el.scrollWidth;
    });
  }, [view]);

  const selectedTotals = selectedIso ? byIso.get(selectedIso) : undefined;
  const activeExp = view === 'month' ? monthStats.totalExp : yearStats.totalExp;
  const activeInc = view === 'month' ? monthStats.totalInc : yearStats.totalInc;

  return (
    <section
      aria-label="Heat map spese ed entrate"
      data-home-heatmap
      className="space-y-2 rounded-2xl px-3.5 py-3"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {/* Header unico: titolo/giorno selezionato + toggle M/A + totali (prima Uscite, poi Entrate) */}
      <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
            {selectedIso ? formatShortIt(selectedIso) : view === 'month' ? monthLabel : `${year}`}
          </span>
          <div
            className="flex shrink-0 rounded-md p-0.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {(
              [
                { id: 'month', label: 'M' },
                { id: 'year', label: 'A' },
              ] as const
            ).map((opt) => {
              const active = view === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-label={opt.id === 'month' ? 'Vista mensile' : 'Vista annuale'}
                  aria-pressed={active}
                  onClick={() => {
                    setView(opt.id);
                    setSelectedIso(null);
                  }}
                  className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-semibold leading-none transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 font-semibold">
          {selectedIso ? (
            selectedTotals && (selectedTotals.expenseCents > 0 || selectedTotals.incomeCents > 0) ? (
              <>
                {selectedTotals.expenseCents > 0 && (
                  <span style={{ color: '#ff5c5c' }}>
                    −{formatEur(selectedTotals.expenseCents, { masked: privacyMode })}
                  </span>
                )}
                {selectedTotals.incomeCents > 0 && (
                  <span style={{ color: INCOME_COLOR }}>
                    +{formatEur(selectedTotals.incomeCents, { masked: privacyMode })}
                  </span>
                )}
              </>
            ) : (
              <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                Nessun movimento
              </span>
            )
          ) : (
            <>
              <span style={{ color: '#ff5c5c' }}>
                −{formatEur(activeExp, { masked: privacyMode })}
              </span>
              {activeInc > 0 && (
                <span style={{ color: INCOME_COLOR }}>
                  +{formatEur(activeInc, { masked: privacyMode })}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* Griglia Mensile 7×5 piena e vibrante */}
      {view === 'month' ? (
        <div>
          <div
            className="mb-1 grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          >
            {WEEKDAYS.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthStats.cells.map((iso, idx) => {
              if (!iso) return <span key={`empty-${idx}`} className="h-6" />;
              const { bg, isPeak } = getDayVisual(byIso.get(iso), monthStats.maxExp);
              const isToday = iso === todayIso;
              const isSel = iso === selectedIso;
              const outline = isSel
                ? '2px solid var(--text-primary)'
                : isToday
                ? '2px solid var(--accent-primary)'
                : undefined;
              return (
                <button
                  key={iso}
                  type="button"
                  data-heatmap-day={iso}
                  aria-label={formatShortIt(iso)}
                  aria-pressed={isSel}
                  onClick={() => setSelectedIso((prev) => (prev === iso ? null : iso))}
                  className="h-6 w-full cursor-pointer rounded-[6px] transition-transform active:scale-95"
                  style={{
                    backgroundColor: bg,
                    boxShadow: isPeak ? `0 0 8px ${bg}80` : undefined,
                    outline,
                    outlineOffset: outline ? '1px' : undefined,
                  }}
                />
              );
            })}
          </div>
        </div>
      ) : (
        /* Griglia Annuale 52×7 scrollabile stile GitHub */
        <div
          ref={yearScrollRef}
          className="no-scrollbar overflow-x-auto pb-0.5"
          aria-label={`Heat map annuale ${year}`}
        >
          <div className="inline-flex gap-[3px]">
            {yearStats.weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-[3px]">
                {week.map((iso, rIdx) => {
                  if (!iso) return <span key={`ye-${wIdx}-${rIdx}`} className="block h-2.5 w-2.5" />;
                  const { bg, isPeak } = getDayVisual(byIso.get(iso), yearStats.maxExp);
                  const isToday = iso === todayIso;
                  const isSel = iso === selectedIso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      aria-label={formatShortIt(iso)}
                      aria-pressed={isSel}
                      onClick={() => setSelectedIso((prev) => (prev === iso ? null : iso))}
                      className="block h-2.5 w-2.5 cursor-pointer rounded-[2px]"
                      style={{
                        backgroundColor: bg,
                        boxShadow: isPeak ? `0 0 4px ${bg}88` : undefined,
                        outline: isSel
                          ? '1.5px solid var(--text-primary)'
                          : isToday
                          ? '1.5px solid var(--accent-primary)'
                          : undefined,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
