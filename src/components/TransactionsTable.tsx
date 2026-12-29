import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';
import type { Account, Category, PeriodGrouping, TableDensity, Transaction } from '../types';
import { formatDateFull, formatEur, formatMonthLabel } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionsTableProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  density?: TableDensity;
  /** ADR-047: prima tranche visibile; il totale dei gruppi resta calcolato sull'intero insieme. */
  limit?: number;
  groupBy?: PeriodGrouping;
  showHeader?: boolean;
  /** ADR-047: mostra il pulsante "Mostra altri" quando la lista è troncata (default true). */
  showMore?: boolean;
  onSelectTransaction?: (tx: Transaction) => void;
}

const MONTHS_SHORT = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
const MONTHS_FULL = [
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

function splitDateBadge(iso: string): { dayMonth: string; year: string } {
  const [y, m, d] = iso.split('-');
  const mIdx = Math.max(0, Math.min(11, Number(m) - 1));
  return {
    dayMonth: `${d ?? '--'} ${MONTHS_SHORT[mIdx] ?? ''}`,
    year: y ?? '',
  };
}

function getGroupKey(iso: string, mode: PeriodGrouping): string {
  if (mode === 'day') return iso;
  if (mode === 'month') return iso.slice(0, 7);
  return 'all';
}

function getGroupLabel(key: string, mode: PeriodGrouping): string {
  if (mode === 'month') return formatMonthLabel(key);
  if (mode === 'day') {
    const [y, m, d] = key.split('-');
    const idx = Math.max(0, Math.min(11, Number(m) - 1));
    return `${Number(d)} ${MONTHS_FULL[idx]} ${y}`;
  }
  return '';
}

interface TransactionGroup {
  key: string;
  label: string;
  netCents: number;
  items: Transaction[];
}

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  accounts,
  categories,
  limit,
  groupBy = 'none',
  showMore = true,
  onSelectTransaction,
}) => {
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const baseLimit = limit && limit > 0 ? limit : null;
  const [visibleCount, setVisibleCount] = useState<number>(() => baseLimit ?? transactions.length);

  // ADR-047: se cambia la dimensione della pagina (es. limite Home) riparte dalla prima tranche.
  useEffect(() => {
    setVisibleCount(baseLimit ?? transactions.length);
  }, [baseLimit]);

  const effectiveLimit = baseLimit ? Math.min(transactions.length, Math.max(baseLimit, visibleCount)) : transactions.length;
  const visibleRows = useMemo(
    () => transactions.slice(0, effectiveLimit),
    [transactions, effectiveLimit]
  );
  const visibleIds = useMemo(() => new Set(visibleRows.map((t) => t.id)), [visibleRows]);

  // ADR-047: i totali di gruppo sono calcolati sull'intero insieme, non solo sulla pagina visibile.
  const groups = useMemo<TransactionGroup[]>(() => {
    if (transactions.length === 0) return [];
    if (groupBy === 'none') {
      return [{ key: 'all', label: '', netCents: 0, items: visibleRows }];
    }
    const map = new Map<string, TransactionGroup>();
    for (const tx of transactions) {
      const k = getGroupKey(tx.date, groupBy);
      let group = map.get(k);
      if (!group) {
        group = { key: k, label: getGroupLabel(k, groupBy), netCents: 0, items: [] };
        map.set(k, group);
      }
      if (tx.kind === 'income') group.netCents += tx.amountCents;
      else if (tx.kind === 'expense') group.netCents -= tx.amountCents;
      if (visibleIds.has(tx.id)) group.items.push(tx);
    }
    return Array.from(map.values()).filter((g) => g.items.length > 0);
  }, [transactions, visibleRows, visibleIds, groupBy]);

  const getCategoryDisplay = (tx: Transaction) => {
    if (tx.kind === 'transfer') return { label: 'Trasferimento', icon: 'transfer' as const };
    const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    if (!cat) return { label: tx.category || 'Altro', icon: undefined };
    const parent = cat.parentId ? categoryMap.get(cat.parentId) : undefined;
    return { label: cat.name, icon: cat.icon || parent?.icon };
  };

  if (transactions.length === 0) {
    return (
      <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        Nessuna transazione trovata con i filtri attuali.
      </div>
    );
  }

  const remaining = Math.max(0, transactions.length - effectiveLimit);
  const canShowMore = Boolean(showMore && baseLimit && remaining > 0);

  return (
    <div className="w-full">
      {groups.map((group) => (
        <div key={group.key} className={groupBy !== 'none' ? 'mb-4 last:mb-0' : ''}>
          {groupBy !== 'none' && group.label && (
            <div
              className="hairline-b flex items-center justify-between px-0.5 py-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{group.label}</span>
              <span
                className="tabular-nums font-medium"
                style={{
                  color:
                    group.netCents > 0
                      ? 'var(--semantic-positive)'
                      : group.netCents < 0
                      ? 'var(--text-secondary)'
                      : 'var(--text-muted)',
                }}
              >
                {group.netCents !== 0 ? formatEur(group.netCents, { signed: true }) : ''}
              </span>
            </div>
          )}

          {group.items.map((tx) => {
            const { label: categoryLabel, icon } = getCategoryDisplay(tx);
            const { dayMonth, year } = splitDateBadge(tx.date);
            const fromAcc = accountMap.get(tx.accountId) ?? 'Conto';
            const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) ?? 'Conto' : null;
            const accountLabel = tx.kind === 'transfer' && toAcc ? `${fromAcc} → ${toAcc}` : fromAcc;

            const amountColor =
              tx.kind === 'income'
                ? 'var(--semantic-positive)'
                : tx.kind === 'transfer'
                ? 'var(--semantic-neutral)'
                : 'var(--text-primary)';

            const barColor =
              tx.kind === 'income'
                ? 'var(--semantic-positive)'
                : tx.kind === 'transfer'
                ? 'var(--semantic-transfer)'
                : 'var(--semantic-negative)';

            return (
              <button
                key={tx.id}
                type="button"
                data-transaction-row={tx.id}
                disabled={!onSelectTransaction}
                onClick={() => onSelectTransaction?.(tx)}
                aria-label={`${categoryLabel}${tx.isInvestmentMove ? ' automatico' : ''}, ${formatDateFull(tx.date)}, ${accountLabel}, ${formatEur(tx.amountCents)}`}
                className={`m3-pressable hairline-b flex w-full items-center gap-3 overflow-hidden py-2.5 text-left hover:bg-[var(--bg-surface)] focus-visible:outline-offset-[-2px] disabled:cursor-default disabled:opacity-100 ${
                  onSelectTransaction ? 'cursor-pointer active:bg-[var(--bg-surface)]' : ''
                }`}
                style={{ backgroundColor: 'transparent', color: 'var(--text-primary)' }}
              >
                <div className="flex w-[52px] shrink-0 flex-col items-end leading-tight tabular-nums sm:w-[46px]">
                  <span className="text-[13px] font-semibold whitespace-nowrap sm:text-[11px] sm:font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {dayMonth}
                  </span>
                  <span className="text-[11px] sm:text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {year}
                  </span>
                </div>

                <span
                  className="h-9 w-[3px] shrink-0 rounded-full sm:h-8"
                  style={{ backgroundColor: barColor }}
                  aria-hidden="true"
                />

                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color:
                      tx.kind === 'income'
                        ? 'var(--semantic-positive)'
                        : tx.kind === 'transfer'
                        ? 'var(--semantic-transfer)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {icon === 'transfer' ? (
                    <ArrowLeftRight size={19} strokeWidth={1.6} />
                  ) : (
                    <CategoryIcon name={icon} size={19} />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[15px] font-medium sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                      {categoryLabel}
                    </span>
                    {tx.isInvestmentMove && (
                      <span
                        title="Generato automaticamente dall'acquisto in Investimenti"
                        className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        Auto
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[13px] sm:text-xs" style={{ color: 'var(--text-muted)' }}>
                    {accountLabel}
                  </div>
                </div>

                <div
                  className="shrink-0 pl-2 text-right text-[15px] font-semibold tabular-nums whitespace-nowrap sm:text-sm"
                  style={{ color: amountColor }}
                >
                  {tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '-' : ''}
                  {formatEur(tx.amountCents)}
                </div>
              </button>
            );
          })}
        </div>
      ))}

      {canShowMore && baseLimit && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            data-tx-show-more
            onClick={() => setVisibleCount((count) => Math.max(baseLimit, count) + baseLimit)}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold sm:min-h-9"
            style={{
              color: 'var(--text-secondary)',
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <ChevronDown size={14} strokeWidth={1.7} />
            Mostra altri ({remaining} rimanent{remaining === 1 ? 'e' : 'i'})
          </button>
        </div>
      )}
    </div>
  );
};
