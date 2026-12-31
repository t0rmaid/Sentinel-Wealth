import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Transaction } from '../types';
import { formatEur } from '../utils/format';

interface MonthlyHeatmapProps {
  transactions: Transaction[];
  todayIso: string;
  privacyMode?: boolean;
}

const MONTHS_SHORT_IT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
];

interface DayTotals {
  expenseCents: number;
  incomeCents: number;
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
  const [y, m, d] = iso.split('-').map(Number);
  const label = MONTHS_SHORT_IT[((m || 1) - 1 + 12) % 12] ?? '';
  return `${d || 1} ${label} ${y || ''}`.trim();
}

/**
 * Heat Map 12M (ultimi 365 giorni scorrevoli):
 * - Intestazione esterna coerente con le altre sezioni Home (`| HEAT MAP 12M`).
 * - Dentro la card SOLO quadratini (nessun toggle, nessuna legenda, nessun totale fisso).
 * - Separatore verticale sottile prima della settimana che contiene il 1° gennaio.
 * - Auto-scroll a destra (oggi) ad ogni apertura.
 */
export const MonthlyHeatmap: React.FC<MonthlyHeatmapProps> = ({
  transactions,
  todayIso,
  privacyMode = false,
}) => {
  const [selectedIso, setSelectedIso] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const { byIso, maxExp, weeks } = useMemo(() => {
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const endDate = new Date(ty || 2026, (tm || 1) - 1, td || 1);
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - 364);
    const startIso = toIsoDate(startDate);

    const map = new Map<string, DayTotals>();
    for (const tx of transactions) {
      if (tx.kind === 'transfer' || tx.isDebtCreditMove || tx.isInvestmentMove) continue;
      const iso = tx.date.slice(0, 10);
      if (iso < startIso || iso > todayIso) continue;
      const prev = map.get(iso) ?? { expenseCents: 0, incomeCents: 0 };
      if (tx.kind === 'income' && tx.isReimbursement) {
        prev.expenseCents = Math.max(0, prev.expenseCents - tx.amountCents);
      } else if (tx.kind === 'income') {
        prev.incomeCents += tx.amountCents;
      } else if (tx.kind === 'expense') {
        prev.expenseCents += tx.amountCents;
      }
      map.set(iso, prev);
    }

    let maxE = 0;
    for (const val of map.values()) {
      if (val.incomeCents <= val.expenseCents && val.expenseCents > maxE) {
        maxE = val.expenseCents;
      }
    }

    // Allinea la prima settimana al lunedì.
    const startOffset = (startDate.getDay() + 6) % 7;
    const endOffset = 6 - ((endDate.getDay() + 6) % 7);
    const totalDays = 365 + startOffset + endOffset;
    const weekCols: { cells: (string | null)[]; isYearStart: boolean }[] = [];

    for (let w = 0; w < Math.ceil(totalDays / 7); w++) {
      const cells: (string | null)[] = [];
      let isYearStart = false;
      for (let r = 0; r < 7; r++) {
        const dayIndex = w * 7 + r - startOffset;
        if (dayIndex < 0 || dayIndex >= 365) {
          cells.push(null);
        } else {
          const cur = new Date(
            startDate.getFullYear(),
            startDate.getMonth(),
            startDate.getDate() + dayIndex
          );
          if (w > 0 && cur.getMonth() === 0 && cur.getDate() === 1) {
            isYearStart = true;
          }
          cells.push(toIsoDate(cur));
        }
      }
      weekCols.push({ cells, isYearStart });
    }

    return { byIso: map, maxExp: maxE, weeks: weekCols };
  }, [transactions, todayIso]);

  // Auto-posiziona sempre sul periodo corrente (destra) al mount e quando cambia la data.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.scrollLeft = el.scrollWidth;
    });
  }, [todayIso]);

  const selectedTotals = selectedIso ? byIso.get(selectedIso) : undefined;

  return (
    <section aria-label="Heat Map 12M" data-home-heatmap className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-3.5 w-[3px] shrink-0 rounded-full"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          />
          <h2
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Heat Map 12M
          </h2>
        </div>

        {selectedIso && (
          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tabular-nums">
            <span style={{ color: 'var(--text-secondary)' }}>{formatShortIt(selectedIso)}</span>
            {selectedTotals && (selectedTotals.expenseCents > 0 || selectedTotals.incomeCents > 0) ? (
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
                —
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="overflow-hidden rounded-2xl px-2 py-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {/* p-1 evita che l'outline dell'ultimo quadratino venga tagliato dall'overflow */}
        <div ref={scrollRef} className="no-scrollbar overflow-x-auto p-1">
          <div className="inline-flex items-stretch gap-[3px]">
            {weeks.map((week, wIdx) => (
              <React.Fragment key={wIdx}>
                {week.isYearStart && (
                  <span
                    aria-hidden="true"
                    className="mx-[2px] w-[1.5px] shrink-0 rounded-full"
                    style={{ backgroundColor: 'color-mix(in srgb, var(--accent-primary) 55%, transparent)' }}
                  />
                )}
                <div className="flex flex-col gap-[3px]">
                  {week.cells.map((iso, rIdx) => {
                    if (!iso) {
                      return <span key={`ye-${wIdx}-${rIdx}`} className="block h-2.5 w-2.5" />;
                    }
                    const { bg, isPeak } = getDayVisual(byIso.get(iso), maxExp);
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
                          outlineOffset: isSel || isToday ? '0.5px' : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
