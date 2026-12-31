import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ListFilter } from 'lucide-react';
import type { Category, Transaction, TransactionKind } from '../types';
import { formatEur, formatPct, getLocalIsoDate } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface BudgetViewProps {
  transactions: Transaction[];
  categories: Category[];
  initialMonthKey?: string | null;
  onClearInitialMonth?: () => void;
  onOpenMonthMovements?: (monthKey: string, kind: 'all' | TransactionKind) => void;
}

const MONTH_NAMES = [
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

const BAR_PALETTE = [
  'var(--accent-primary)',
  'var(--chart-investments)',
  'var(--semantic-positive)',
  'var(--semantic-credit)',
  'var(--semantic-negative)',
  'var(--semantic-neutral)',
];

export const BudgetView: React.FC<BudgetViewProps> = ({
  transactions,
  categories,
  initialMonthKey = null,
  onClearInitialMonth,
  onOpenMonthMovements,
}) => {
  const currentYear = Number(getLocalIsoDate().slice(0, 4));
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    initialMonthKey ? Number(initialMonthKey.slice(0, 4)) : Number(getLocalIsoDate().slice(0, 4))
  );
  const [sortDesc, setSortDesc] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pw_budget_sort_desc') === 'true';
    } catch {
      return false;
    }
  });
  const [detailMonthKey, setDetailMonthKey] = useState<string | null>(initialMonthKey);
  const [txMenuOpen, setTxMenuOpen] = useState<boolean>(false);

  const toggleSortDesc = () => {
    setSortDesc((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pw_budget_sort_desc', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  // All categories start expanded by default; clicking adds/removes from collapsed set
  const [collapsedCatIds, setCollapsedCatIds] = useState<Set<string>>(() => new Set());

  const toggleCategory = (catId: string) => {
    setCollapsedCatIds((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  useEffect(() => {
    if (initialMonthKey) {
      setSelectedYear(Number(initialMonthKey.slice(0, 4)));
      setDetailMonthKey(initialMonthKey);
      setCollapsedCatIds(new Set());
    } else {
      setDetailMonthKey(null);
    }
  }, [initialMonthKey]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isFinite(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => a - b);
  }, [transactions, currentYear]);

  const minYear = availableYears[0];
  const maxYear = availableYears[availableYears.length - 1];

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const yearMonths = useMemo(() => {
    return MONTH_NAMES.map((name, idx) => {
      const key = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;
      let inc = 0;
      let exp = 0;
      let count = 0;
      for (const tx of transactions) {
        if (!tx.date.startsWith(key)) continue;
        if (tx.isDebtCreditMove) continue;
        count += 1;
        if (tx.kind === 'income' && tx.isReimbursement) {
          exp -= tx.amountCents;
        } else if (tx.kind === 'income') {
          inc += tx.amountCents;
        } else if (tx.kind === 'expense') {
          exp += tx.amountCents;
        }
      }
      return {
        key,
        name,
        monthIndex: idx,
        incomeCents: inc,
        expenseCents: exp,
        netCents: inc - exp,
        hasData: count > 0 || inc > 0 || exp > 0,
      };
    });
  }, [transactions, selectedYear]);

  // ADR-050: recap complessivo dell'anno selezionato (stesse regole del dettaglio mese).
  const yearTotals = useMemo(() => {
    const incomeCents = yearMonths.reduce((s, m) => s + m.incomeCents, 0);
    const expenseCents = yearMonths.reduce((s, m) => s + m.expenseCents, 0);
    const netCents = incomeCents - expenseCents;
    const savingsRate = incomeCents > 0 ? netCents / incomeCents : 0;
    return { incomeCents, expenseCents, netCents, savingsRate };
  }, [yearMonths]);

  const activeMonth = detailMonthKey
    ? yearMonths.find((m) => m.key === detailMonthKey) ?? null
    : null;

  // Expense breakdown for the dedicated month detail page
  const parentBreakdown = useMemo(() => {
    if (!activeMonth) return [];
    const groups = new Map<
      string,
      {
        parent: Category;
        totalCents: number;
        subs: Map<string, { cat: Category; totalCents: number }>;
      }
    >();

    for (const tx of transactions) {
      if (!tx.date.startsWith(activeMonth.key)) continue;
      if (tx.isDebtCreditMove) continue;
      const isOffset = tx.kind === 'income' && tx.isReimbursement;
      if (tx.kind !== 'expense' && !isOffset) continue;
      const signedDelta = isOffset ? -tx.amountCents : tx.amountCents;
      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      if (!cat) continue;
      const parent = cat.parentId ? categoryMap.get(cat.parentId) ?? cat : cat;

      if (!groups.has(parent.id)) {
        groups.set(parent.id, { parent, totalCents: 0, subs: new Map() });
      }
      const g = groups.get(parent.id)!;
      g.totalCents += signedDelta;

      if (cat.parentId) {
        if (!g.subs.has(cat.id)) {
          g.subs.set(cat.id, { cat, totalCents: 0 });
        }
        g.subs.get(cat.id)!.totalCents += signedDelta;
      }
    }

    return Array.from(groups.values())
      .map((g) => ({
        parent: g.parent,
        totalCents: g.totalCents,
        subs: Array.from(g.subs.values()).sort((a, b) => b.totalCents - a.totalCents),
      }))
      .sort((a, b) => b.totalCents - a.totalCents);
  }, [transactions, activeMonth, categoryMap]);

  const positiveTotalForBar = parentBreakdown.reduce((s, g) => s + Math.max(0, g.totalCents), 0);

  const displayMonths = useMemo(
    () => (sortDesc ? [...yearMonths].reverse() : yearMonths),
    [yearMonths, sortDesc]
  );

  // =========================================================================
  // LEVEL 2: DEDICATED MONTH DETAIL PAGE
  // =========================================================================
  if (activeMonth) {
    const savingsRate =
      activeMonth.incomeCents > 0 ? activeMonth.netCents / activeMonth.incomeCents : 0;
    const prevIdx = activeMonth.monthIndex - 1;
    const nextIdx = activeMonth.monthIndex + 1;

    return (
      <div className="fade-in space-y-6">
        {/* Back button + month quick navigation */}
        <div className="hairline-b flex flex-wrap items-center justify-between gap-3 pb-4">
          <button
            type="button"
            onClick={() => {
              setDetailMonthKey(null);
              onClearInitialMonth?.();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium hover:bg-[var(--bg-surface)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronLeft size={14} strokeWidth={1.75} />
            Torna al {selectedYear}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={prevIdx < 0}
              onClick={() => {
                setDetailMonthKey(`${selectedYear}-${String(prevIdx + 1).padStart(2, '0')}`);
                setCollapsedCatIds(new Set());
              }}
              aria-label="Mese precedente"
              className="cursor-pointer rounded-md p-1 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-30"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronLeft size={16} strokeWidth={1.5} />
            </button>
            <h2 className="min-w-[140px] text-center text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {activeMonth.name} {selectedYear}
            </h2>
            <button
              type="button"
              disabled={nextIdx > 11}
              onClick={() => {
                setDetailMonthKey(`${selectedYear}-${String(nextIdx + 1).padStart(2, '0')}`);
                setCollapsedCatIds(new Set());
              }}
              aria-label="Mese successivo"
              className="cursor-pointer rounded-md p-1 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-30"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ChevronRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Summary KPIs + prominent "Vedi movimenti" dropdown button */}
        <div className="hairline-b flex flex-col gap-4 pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 tabular-nums sm:grid-cols-3 sm:gap-4">
            <div className="min-w-0">
              <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>Entrate</div>
              <div className="mt-0.5 truncate text-base font-semibold sm:text-lg" style={{ color: 'var(--semantic-positive)' }}>
                {formatEur(activeMonth.incomeCents, { signed: true })}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>Uscite</div>
              <div className="mt-0.5 truncate text-base font-semibold sm:text-lg" style={{ color: 'var(--text-primary)' }}>
                -{formatEur(activeMonth.expenseCents)}
              </div>
            </div>
            <div className="border-t col-span-2 min-w-0 pt-2.5 sm:col-span-1 sm:border-t-0 sm:pt-0">
              <div className="flex items-baseline justify-between sm:block">
                <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Totale ({formatPct(savingsRate, false)})
                </div>
                <div
                  className="mt-0.5 truncate text-base font-semibold sm:text-lg"
                  style={{ color: activeMonth.netCents >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                >
                  {formatEur(activeMonth.netCents, { signed: true })}
                </div>
              </div>
            </div>
          </div>

          {onOpenMonthMovements && (
            <div className="relative w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setTxMenuOpen((o) => !o)}
                className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium sm:min-h-0 sm:w-auto"
                style={{
                  backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
                }}
              >
                <ListFilter size={14} strokeWidth={1.75} />
                <span>Movimenti del mese</span>
                <ChevronDown size={13} strokeWidth={2} />
              </button>

              {txMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setTxMenuOpen(false)} />
                  <div
                    className="fade-in absolute top-11 right-0 z-30 w-44 overflow-hidden py-1"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    {(
                      [
                        { id: 'expense', label: 'Spese', color: 'var(--semantic-negative)' },
                        { id: 'income', label: 'Guadagni', color: 'var(--semantic-positive)' },
                        { id: 'all', label: 'Tutto', color: 'var(--text-primary)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTxMenuOpen(false);
                          onOpenMonthMovements(activeMonth.key, opt.id);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-surface)]"
                      >
                        <span
                          className="inline-block h-2 w-2 rounded-full"
                          style={{ backgroundColor: opt.color }}
                        />
                        <span style={{ color: 'var(--text-primary)' }}>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Linear Stacked Incidence Bar Chart */}
        {positiveTotalForBar > 0 && (
          <div className="space-y-3">
            <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Incidenza categorie sul totale uscite
            </div>
            <div
              className="flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
              role="img"
              aria-label="Grafico lineare di incidenza delle categorie di spesa"
            >
              {parentBreakdown.map((g, idx) => {
                if (g.totalCents <= 0) return null;
                const pct = (g.totalCents / positiveTotalForBar) * 100;
                const color = BAR_PALETTE[idx % BAR_PALETTE.length];
                return (
                  <div
                    key={g.parent.id}
                    title={`${g.parent.name}: ${formatEur(g.totalCents)} (${pct.toFixed(1).replace('.', ',')}%)`}
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
              {parentBreakdown.map((g, idx) => {
                if (g.totalCents <= 0) return null;
                const pct = g.totalCents / positiveTotalForBar;
                const color = BAR_PALETTE[idx % BAR_PALETTE.length];
                return (
                  <button
                    key={g.parent.id}
                    type="button"
                    onClick={() => toggleCategory(g.parent.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 hover:opacity-80"
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    <span style={{ color: 'var(--text-secondary)' }}>{g.parent.name}</span>
                    <span className="tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>
                      {formatPct(pct, false)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Categories & Subcategories Detail List */}
        <div>
          <div className="mb-2 text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Dettaglio categorie e sottocategorie
          </div>
          {parentBreakdown.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Nessuna uscita registrata per {activeMonth.name} {selectedYear}.
            </div>
          ) : (
            <div>
              {parentBreakdown.map(({ parent, totalCents, subs }, idx) => {
                const share = positiveTotalForBar > 0 ? Math.max(0, totalCents) / positiveTotalForBar : 0;
                const expanded = !collapsedCatIds.has(parent.id);
                const hasSubs = subs.length > 0;
                const barColor = BAR_PALETTE[idx % BAR_PALETTE.length];

                return (
                  <div key={parent.id} className="hairline-b">
                    <button
                      type="button"
                      onClick={() => hasSubs && toggleCategory(parent.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-4 shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {hasSubs ? (
                            expanded ? <ChevronUp size={14} strokeWidth={1.5} /> : <ChevronDown size={14} strokeWidth={1.5} />
                          ) : null}
                        </span>
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                          style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                        >
                          <CategoryIcon name={parent.icon} size={14} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                            {parent.name}
                          </div>
                          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatPct(share, false)} delle uscite
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <div className="whitespace-nowrap text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                          -{formatEur(totalCents)}
                        </div>
                        <div className="mt-1 ml-auto h-1 w-20 overflow-hidden rounded-full sm:w-24" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.min(100, share * 100)}%`, backgroundColor: barColor }}
                          />
                        </div>
                      </div>
                    </button>

                    {expanded && hasSubs && (
                      <div className="space-y-1 pb-3 pl-12 pr-1">
                        {subs.map((s) => (
                          <div key={s.cat.id} className="flex items-center justify-between py-1 text-xs">
                            <span className="flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                              <CategoryIcon name={s.cat.icon} size={13} />
                              {s.cat.name}
                            </span>
                            <span className="tabular-nums font-medium" style={{ color: 'var(--text-secondary)' }}>
                              -{formatEur(s.totalCents)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: YEAR OVERVIEW WITH CENTERED YEAR SWITCHER + 12 MONTH BALANCES
  // =========================================================================
  return (
    <div className="fade-in space-y-6">
      {/* Header row: centered year switcher + right sort toggle */}
      <div className="grid grid-cols-3 items-center py-1">
        <div />

        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={selectedYear <= minYear}
            onClick={() => setSelectedYear((y) => y - 1)}
            aria-label="Anno precedente"
            className="cursor-pointer rounded-md p-1.5 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-25"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronLeft size={18} strokeWidth={1.75} />
          </button>

          <h2
            className="min-w-[64px] text-center text-xl font-semibold tracking-tight tabular-nums"
            style={{ color: 'var(--text-primary)' }}
          >
            {selectedYear}
          </h2>

          <button
            type="button"
            disabled={selectedYear >= maxYear}
            onClick={() => setSelectedYear((y) => y + 1)}
            aria-label="Anno successivo"
            className="cursor-pointer rounded-md p-1.5 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-25"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronRight size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleSortDesc}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-surface)]"
            style={{
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
            title="Inverti ordine mesi"
          >
            <ArrowDownUp size={13} strokeWidth={1.5} />
            <span className="hidden sm:inline">{sortDesc ? 'Dic → Gen' : 'Gen → Dic'}</span>
          </button>
        </div>
      </div>

      {/* ADR-050: recap Totale per l'anno selezionato */}
      <div className="hairline-b pb-5">
        <div
          className="mb-2 text-[11px] font-semibold tracking-[0.1em] uppercase"
          style={{ color: 'var(--text-muted)' }}
        >
          Totale {selectedYear}
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 tabular-nums sm:grid-cols-3 sm:gap-4">
          <div className="min-w-0">
            <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Entrate
            </div>
            <div
              className="mt-0.5 truncate text-base font-semibold sm:text-lg"
              style={{ color: 'var(--semantic-positive)' }}
            >
              {formatEur(yearTotals.incomeCents, { signed: true })}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Uscite
            </div>
            <div
              className="mt-0.5 truncate text-base font-semibold sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              -{formatEur(yearTotals.expenseCents)}
            </div>
          </div>
          <div className="border-t col-span-2 min-w-0 pt-2.5 sm:col-span-1 sm:border-t-0 sm:pt-0">
            <div className="flex items-baseline justify-between gap-3 sm:block">
              <div className="text-xs sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Totale ({formatPct(yearTotals.savingsRate, false)})
              </div>
              <div
                className="mt-0.5 truncate text-base font-semibold sm:text-lg"
                style={{
                  color:
                    yearTotals.netCents >= 0
                      ? 'var(--semantic-positive)'
                      : 'var(--semantic-negative)',
                }}
              >
                {formatEur(yearTotals.netCents, { signed: true })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean 12-Month Grid (dual comparative bars scaled across the year) */}
      <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {(() => {
          const maxYearScale = Math.max(
            ...displayMonths.map((m) => Math.max(m.incomeCents, m.expenseCents)),
            1
          );
          return displayMonths.map((m) => {
            const incPct = m.incomeCents > 0 ? Math.max(4, Math.min(100, (m.incomeCents / maxYearScale) * 100)) : 0;
            const expPct = m.expenseCents > 0 ? Math.max(4, Math.min(100, (m.expenseCents / maxYearScale) * 100)) : 0;

            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setDetailMonthKey(m.key);
                  setCollapsedCatIds(new Set());
                }}
                className={`hairline-b flex w-full cursor-pointer flex-col py-3.5 text-left transition-colors hover:bg-[var(--bg-surface)] ${
                  m.hasData ? '' : 'opacity-45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {m.name}
                  </div>
                  {m.hasData && (
                    <span
                      className="text-xs font-semibold tabular-nums"
                      style={{ color: m.netCents >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                    >
                      {formatEur(m.netCents, { signed: true, compact: true })}
                    </span>
                  )}
                </div>

                {m.hasData ? (
                  <>
                    <div className="mt-2 space-y-1.5" aria-hidden="true">
                      <div className="h-[6px] w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${incPct}%`, backgroundColor: 'var(--semantic-positive)' }}
                        />
                      </div>
                      <div className="h-[6px] w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${expPct}%`, backgroundColor: 'var(--semantic-negative)' }}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-3 text-xs tabular-nums">
                      <span style={{ color: 'var(--semantic-positive)' }}>
                        +{formatEur(m.incomeCents, { compact: true })}
                      </span>
                      <span style={{ color: 'var(--text-secondary)' }}>
                        -{formatEur(m.expenseCents, { compact: true })}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Nessun movimento
                  </div>
                )}
              </button>
            );
          });
        })()}
      </div>
    </div>
  );
};
