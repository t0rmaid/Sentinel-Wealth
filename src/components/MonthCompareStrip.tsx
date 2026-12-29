import React from 'react';
import { CheckCircle2, Hourglass } from 'lucide-react';
import { formatEur, formatPct } from '../utils/format';

export interface MonthSummaryData {
  monthKey: string;
  label: string;
  status: 'in_progress' | 'closed';
  incomeCents: number;
  expenseCents: number;
}

interface MonthCompareStripProps {
  current: MonthSummaryData;
  previous: MonthSummaryData;
  onOpenBudget: (monthKey?: string) => void;
}

const BalanceBars: React.FC<{
  income: number;
  expense: number;
  maxScale: number;
}> = ({ income, expense, maxScale }) => {
  const safeMax = Math.max(1, maxScale);
  const incPct = income > 0 ? Math.max(4, Math.min(100, (income / safeMax) * 100)) : 0;
  const expPct = expense > 0 ? Math.max(4, Math.min(100, (expense / safeMax) * 100)) : 0;

  return (
    <div className="mt-1.5 space-y-1" aria-hidden="true">
      <div className="h-[7px] w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${incPct}%`, backgroundColor: 'var(--semantic-positive)' }}
        />
      </div>
      <div className="h-[7px] w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${expPct}%`, backgroundColor: 'var(--semantic-negative)' }}
        />
      </div>
    </div>
  );
};

const MonthBlock: React.FC<{
  data: MonthSummaryData;
  maxScale: number;
  onSelect: () => void;
}> = ({ data, maxScale, onSelect }) => {
  const net = data.incomeCents - data.expenseCents;
  const rate = data.incomeCents > 0 ? net / data.incomeCents : 0;
  const isInProgress = data.status === 'in_progress';

  return (
    <button
      type="button"
      onClick={onSelect}
      className="relative flex w-full cursor-pointer flex-col rounded-lg p-1.5 text-left transition-colors hover:bg-[var(--bg-surface)] sm:p-2.5"
    >
      {/* Header row: month + year | semantic status icon */}
      <div className="flex items-center justify-between gap-2">
        <div className="truncate text-sm font-semibold sm:text-[15px]" style={{ color: 'var(--text-primary)' }}>
          {data.label}
        </div>
        <span
          className="flex shrink-0 items-center justify-center"
          title={isInProgress ? 'Mese in corso' : 'Mese terminato'}
          aria-label={isInProgress ? 'Mese in corso' : 'Mese terminato'}
          style={{
            color: isInProgress ? 'var(--accent-primary)' : 'var(--semantic-positive)',
          }}
        >
          {isInProgress ? (
            <Hourglass size={16} strokeWidth={1.8} />
          ) : (
            <CheckCircle2 size={17} strokeWidth={1.85} />
          )}
        </span>
      </div>

      {/* Dual comparative horizontal bars (scaled across both months) */}
      <BalanceBars income={data.incomeCents} expense={data.expenseCents} maxScale={maxScale} />

      {/* Full-width aligned figures */}
      <div className="mt-1.5 space-y-0.5 text-[13px] tabular-nums sm:text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>Entrate</span>
          <span className="sm:hidden" style={{ color: 'var(--text-secondary)' }}>Entr.</span>
          <span className="truncate font-medium" style={{ color: 'var(--semantic-positive)' }}>
            {formatEur(data.incomeCents, { signed: true, compact: true })}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>Uscite</span>
          <span className="sm:hidden" style={{ color: 'var(--text-secondary)' }}>Usc.</span>
          <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
            -{formatEur(data.expenseCents, { compact: true })}
          </span>
        </div>
        <div className="hairline-t mt-1.5 flex items-center justify-between gap-1 pt-1.5 font-semibold">
          <span className="truncate" style={{ color: 'var(--text-primary)' }}>
            Totale{' '}
            <span className="hidden font-normal sm:inline" style={{ color: 'var(--text-muted)' }}>
              ({formatPct(rate, false)})
            </span>
          </span>
          <span
            className="truncate"
            style={{
              color: net >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
            }}
          >
            {formatEur(net, { signed: true, compact: true })}
          </span>
        </div>
      </div>
    </button>
  );
};

export const MonthCompareStrip: React.FC<MonthCompareStripProps> = ({
  current,
  previous,
  onOpenBudget,
}) => {
  const maxScale = Math.max(
    current.incomeCents,
    current.expenseCents,
    previous.incomeCents,
    previous.expenseCents,
    1
  );

  return (
    <section aria-label="Confronto bilancio mensile" className="hairline-t hairline-b py-3 sm:py-4">
      <div className="mb-1.5 flex items-baseline justify-between">
        <h2
          className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.1em]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span
            className="inline-block h-3.5 w-[3px] rounded-full"
            style={{ backgroundColor: 'var(--accent-primary)' }}
            aria-hidden="true"
          />
          Bilancio
        </h2>
        <button
          type="button"
          onClick={() => onOpenBudget(current.monthKey)}
          className="cursor-pointer text-[13px] font-medium hover:underline"
          style={{ color: 'var(--accent-primary)' }}
        >
          Dettaglio mensile
        </button>
      </div>

      <div className="grid grid-cols-2 gap-0">
        <div className="pr-2 sm:pr-6">
          <MonthBlock data={previous} maxScale={maxScale} onSelect={() => onOpenBudget(previous.monthKey)} />
        </div>
        <div className="hairline-l pl-2 sm:pl-6">
          <MonthBlock data={current} maxScale={maxScale} onSelect={() => onOpenBudget(current.monthKey)} />
        </div>
      </div>
    </section>
  );
};
