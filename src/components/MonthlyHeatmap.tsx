import React, { useMemo, useState } from 'react';
import type { Transaction } from '../types';
import { formatEur } from '../utils/format';

interface MonthlyHeatmapProps {
  transactions: Transaction[];
  todayIso: string;
  privacyMode?: boolean;
}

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
  if (ratio < 0.22) return 1;
  if (ratio < 0.48) return 2;
  if (ratio < 0.78) return 3;
  return 4;
}

/**
 * Modulo Home sperimentale: Heat Map dot-matrix 7×5 unificata del mese corrente.
 * - Compatta (~105–115px) per poter stare in Home al posto del grafico.
 * - Mappa unica: rosso in 4 intensità per giorni di spesa netta, verde per giorni con entrata netta positiva.
 * - Tap su qualsiasi pallino per leggere il riepilogo del giorno nella riga superiore.
 */
export const MonthlyHeatmap: React.FC<MonthlyHeatmapProps> = ({
  transactions,
  todayIso,
  privacyMode = false,
}) => {
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const [year, monthOneBased, todayDay] = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    return [y || 2026, m || 1, d || 1];
  }, [todayIso]);

  const monthPrefix = `${year}-${String(monthOneBased).padStart(2, '0')}`;
  const monthLabel = MONTHS_IT[(monthOneBased - 1 + 12) % 12] ?? '';

  const { byDay, maxExpense, monthExpense, monthIncome, cells } = useMemo(() => {
    const map = new Map<number, DayTotals>();
    let mExp = 0;
    let mInc = 0;

    for (const tx of transactions) {
      if (!tx.date.startsWith(monthPrefix)) continue;
      if (tx.kind === 'transfer' || tx.isDebtCreditMove || tx.isInvestmentMove) continue;
      const day = Number(tx.date.slice(8, 10));
      if (!Number.isFinite(day) || day < 1 || day > 31) continue;
      const prev = map.get(day) ?? { expenseCents: 0, incomeCents: 0, count: 0 };
      if (tx.kind === 'income' && tx.isReimbursement) {
        prev.expenseCents = Math.max(0, prev.expenseCents - tx.amountCents);
        mExp -= tx.amountCents;
      } else if (tx.kind === 'income') {
        prev.incomeCents += tx.amountCents;
        mInc += tx.amountCents;
      } else if (tx.kind === 'expense') {
        prev.expenseCents += tx.amountCents;
        mExp += tx.amountCents;
      }
      prev.count += 1;
      map.set(day, prev);
    }

    let maxExp = 0;
    for (const val of map.values()) {
      const net = val.incomeCents - val.expenseCents;
      if (net <= 0 && val.expenseCents > maxExp) {
        maxExp = val.expenseCents;
      }
    }

    const first = new Date(year, monthOneBased - 1, 1);
    const offset = (first.getDay() + 6) % 7; // Lunedì = 0
    const daysInMonth = new Date(year, monthOneBased, 0).getDate();
    const gridCells: (number | null)[] = [];
    for (let i = 0; i < offset; i++) gridCells.push(null);
    for (let d = 1; d <= daysInMonth; d++) gridCells.push(d);

    return {
      byDay: map,
      maxExpense: maxExp,
      monthExpense: Math.max(0, mExp),
      monthIncome: Math.max(0, mInc),
      cells: gridCells,
    };
  }, [transactions, monthPrefix, year, monthOneBased]);

  const selectedTotals = selectedDay ? byDay.get(selectedDay) : undefined;

  const getDotStyle = (day: number): React.CSSProperties => {
    const totals = byDay.get(day);
    const isToday = day === todayDay;
    const isSel = day === selectedDay;
    let background = 'color-mix(in srgb, var(--text-primary) 10%, transparent)';
    let boxShadow: string | undefined;

    if (totals && (totals.expenseCents > 0 || totals.incomeCents > 0)) {
      if (totals.incomeCents > totals.expenseCents) {
        background = 'var(--semantic-positive)';
        boxShadow = '0 0 6px color-mix(in srgb, var(--semantic-positive) 50%, transparent)';
      } else {
        const lv = expenseLevel(totals.expenseCents, maxExpense);
        const alphas = [0, 34, 56, 78, 100];
        background = `color-mix(in srgb, var(--semantic-negative) ${alphas[lv]}%, transparent)`;
        if (lv >= 4) {
          boxShadow = '0 0 6px color-mix(in srgb, var(--semantic-negative) 55%, transparent)';
        }
      }
    }

    const outline = isSel
      ? '2px solid var(--text-primary)'
      : isToday
      ? '1.5px solid var(--accent-primary)'
      : undefined;

    return {
      backgroundColor: background,
      boxShadow,
      outline,
      outlineOffset: outline ? '1px' : undefined,
    };
  };

  return (
    <section
      aria-label="Heat map mensile"
      data-home-heatmap
      className="rounded-2xl px-3.5 py-2.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {/* Riga unica di testa: mese + readout del giorno toccato */}
      <div className="mb-2 flex items-center justify-between gap-2 text-[12px] tabular-nums">
        <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
          {selectedDay ? `${selectedDay} ${monthLabel.slice(0, 3).toLowerCase()}` : monthLabel}
        </span>
        <div className="flex min-w-0 items-center gap-2 truncate">
          {selectedDay ? (
            selectedTotals && (selectedTotals.incomeCents > 0 || selectedTotals.expenseCents > 0) ? (
              <>
                {selectedTotals.incomeCents > 0 && (
                  <span style={{ color: 'var(--semantic-positive)' }}>
                    +{formatEur(selectedTotals.incomeCents, { masked: privacyMode })}
                  </span>
                )}
                {selectedTotals.expenseCents > 0 && (
                  <span style={{ color: 'var(--semantic-negative)' }}>
                    −{formatEur(selectedTotals.expenseCents, { masked: privacyMode })}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>Nessun movimento</span>
            )
          ) : (
            <>
              {monthIncome > 0 && (
                <span style={{ color: 'var(--semantic-positive)' }}>
                  +{formatEur(monthIncome, { masked: privacyMode })}
                </span>
              )}
              <span style={{ color: 'var(--semantic-negative)' }}>
                −{formatEur(monthExpense, { masked: privacyMode })}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Intestazione giorni L-D */}
      <div
        className="mb-1 grid grid-cols-7 place-items-center text-[10px] font-medium"
        style={{ color: 'var(--text-muted)' }}
        aria-hidden="true"
      >
        {WEEKDAYS.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>

      {/* Griglia 7×5 dot-matrix */}
      <div className="grid grid-cols-7 place-items-center gap-x-1 gap-y-1.5">
        {cells.map((day, idx) =>
          day === null ? (
            <span key={`empty-${idx}`} className="h-3 w-3" />
          ) : (
            <button
              key={day}
              type="button"
              data-heatmap-day={day}
              aria-label={`${day} ${monthLabel}`}
              aria-pressed={selectedDay === day}
              onClick={() => setSelectedDay((prev) => (prev === day ? null : day))}
              className="h-3.5 w-3.5 cursor-pointer rounded-[4px] transition-transform hover:scale-125 active:scale-110"
              style={getDotStyle(day)}
            />
          )
        )}
      </div>
    </section>
  );
};
