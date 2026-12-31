import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { DebtCredit } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { useModalA11y } from '../hooks/useModalA11y';
import { ConfirmDialog } from './ConfirmDialog';

interface DebtsCreditsViewProps {
  debtsCredits: DebtCredit[];
  todayIso?: string;
  onOpenNew: () => void;
  onSettleDebt: (id: string, addSettledCents: number) => void;
  onDeleteDebt: (id: string) => void;
}

type DebtFilter = 'all' | 'credit' | 'debit';

function diffDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const b = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((b - a) / 86_400_000);
}

const DueBadge: React.FC<{ dueDate?: string; isSettled: boolean; todayIso: string }> = ({
  dueDate,
  isSettled,
  todayIso,
}) => {
  if (isSettled || !dueDate) return null;
  const diff = diffDays(todayIso, dueDate);

  if (diff < 0) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-negative-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-negative) 35%, transparent)',
          color: 'var(--semantic-negative)',
        }}
      >
        Scaduta da {Math.abs(diff)} gg
      </span>
    );
  }
  if (diff === 0) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-warning-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-warning) 35%, transparent)',
          color: 'var(--semantic-warning)',
        }}
      >
        Scade oggi
      </span>
    );
  }
  if (diff <= 7) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-warning-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-warning) 35%, transparent)',
          color: 'var(--semantic-warning)',
        }}
      >
        Tra {diff} gg
      </span>
    );
  }
  return (
    <span className="shrink-0 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
      Scad. {formatDateFull(dueDate)}
    </span>
  );
};

/**
 * Redesign mobile-first stile Fast Budget, omologato a Pianificate, Conti e docs/04_DESIGN_GUIDELINES.md:
 * - Header compatto (icona accent + titolo + spiegone su una riga + tasto soft "+ Nuova").
 * - Card KPI unica con Saldo netto, Crediti da ricevere (verde) e Debiti da restituire (rosso).
 * - Filtri full-width con contatori (Tutti | Crediti | Debiti) e touch target ≥44px su mobile.
 * - Schede voce dentro una card superficie unica (divide-y) con barra di progresso, % e scadenza.
 * - Sezione "Saldati" collassabile di default (coerente con Archiviati / In pausa).
 * - Dettaglio e registrazione rimborsi in bottom sheet dedicata (zero controlli affollati in riga).
 */
export const DebtsCreditsView: React.FC<DebtsCreditsViewProps> = ({
  debtsCredits,
  todayIso,
  onOpenNew,
  onSettleDebt,
  onDeleteDebt,
}) => {
  const refToday = todayIso ?? getLocalIsoDate();
  const [filter, setFilter] = useState<DebtFilter>('all');
  const [settledOpen, setSettledOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [repayText, setRepayText] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DebtCredit | null>(null);

  const openItems = useMemo(
    () => debtsCredits.filter((dc) => dc.principalCents - dc.settledCents > 0),
    [debtsCredits]
  );
  const settledItems = useMemo(
    () => debtsCredits.filter((dc) => dc.principalCents - dc.settledCents <= 0),
    [debtsCredits]
  );

  const creditsOpen = useMemo(
    () =>
      openItems
        .filter((dc) => dc.direction === 'credit')
        .reduce((s, dc) => s + Math.max(0, dc.principalCents - dc.settledCents), 0),
    [openItems]
  );
  const debitsOpen = useMemo(
    () =>
      openItems
        .filter((dc) => dc.direction === 'debit')
        .reduce((s, dc) => s + Math.max(0, dc.principalCents - dc.settledCents), 0),
    [openItems]
  );
  const creditsNet = creditsOpen - debitsOpen;

  const filteredOpen = useMemo(() => {
    if (filter === 'all') return openItems;
    return openItems.filter((dc) => dc.direction === filter);
  }, [openItems, filter]);

  const selectedItem = useMemo(
    () => (selectedId ? debtsCredits.find((dc) => dc.id === selectedId) ?? null : null),
    [debtsCredits, selectedId]
  );

  const closeDetail = () => {
    setSelectedId(null);
    setRepayText('');
    setRepayError(null);
  };

  const detailDialogRef = useModalA11y<HTMLDivElement>(Boolean(selectedItem), closeDetail);

  const applyRepayment = (item: DebtCredit, cents: number) => {
    if (!Number.isFinite(cents) || cents <= 0) {
      setRepayError('Inserisci un importo valido maggiore di zero.');
      return;
    }
    setRepayError(null);
    onSettleDebt(item.id, cents);
    setRepayText('');
  };

  const renderRow = (dc: DebtCredit) => {
    const remaining = Math.max(0, dc.principalCents - dc.settledCents);
    const isSettled = remaining === 0;
    const isCredit = dc.direction === 'credit';
    const pct =
      dc.principalCents > 0
        ? Math.min(100, Math.round((dc.settledCents / dc.principalCents) * 100))
        : 100;
    const accentColor = isSettled
      ? 'var(--text-muted)'
      : isCredit
      ? 'var(--semantic-positive)'
      : 'var(--semantic-negative)';
    const softColor = isSettled
      ? 'var(--bg-elevated)'
      : isCredit
      ? 'var(--semantic-positive-soft)'
      : 'var(--semantic-negative-soft)';
    const dirLabel = isCredit ? `Tu → ${dc.personName}` : `${dc.personName} → Tu`;

    return (
      <button
        key={dc.id}
        type="button"
        data-debt-row={dc.id}
        onClick={() => {
          setSelectedId(dc.id);
          setRepayText('');
          setRepayError(null);
        }}
        className={`w-full cursor-pointer p-4 text-left transition-colors hover:bg-[var(--bg-elevated)]/40 ${
          isSettled ? 'opacity-65' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: softColor,
                border: '1px solid var(--border-hairline)',
                color: accentColor,
              }}
              aria-hidden="true"
            >
              {isCredit ? (
                <ArrowDownLeft size={17} strokeWidth={1.9} />
              ) : (
                <ArrowUpRight size={17} strokeWidth={1.9} />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="truncate text-[14px] font-semibold leading-snug"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {dc.personName}
                </span>
                <span
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
                  style={{ backgroundColor: softColor, color: accentColor }}
                >
                  {isSettled ? 'Saldato' : isCredit ? 'Credito' : 'Debito'}
                </span>
              </div>
              <div
                className="mt-0.5 truncate text-[12px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                {dirLabel}
                {dc.note ? ` · ${dc.note}` : ''}
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right tabular-nums">
            <div className="text-[14px] font-semibold" style={{ color: accentColor }}>
              {isSettled ? '€ 0,00' : `${isCredit ? '+' : '−'}${formatEur(remaining)}`}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              di {formatEur(dc.principalCents)}
            </div>
          </div>
        </div>

        {/* Barra di progresso stile Fast Budget */}
        <div className="mt-3 space-y-1.5 pl-12">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: isSettled ? 'var(--semantic-positive)' : accentColor,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Saldato {formatEur(dc.settledCents)} ·{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{pct}%</strong>
            </span>
            <DueBadge dueDate={dc.dueDate} isSettled={isSettled} todayIso={refToday} />
          </div>
        </div>
      </button>
    );
  };

  const tabs: { id: DebtFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Tutti', count: openItems.length },
    { id: 'credit', label: 'Crediti', count: openItems.filter((i) => i.direction === 'credit').length },
    { id: 'debit', label: 'Debiti', count: openItems.filter((i) => i.direction === 'debit').length },
  ];

  const selectedRemaining = selectedItem
    ? Math.max(0, selectedItem.principalCents - selectedItem.settledCents)
    : 0;
  const selectedIsSettled = selectedRemaining === 0;
  const selectedIsCredit = selectedItem?.direction === 'credit';
  const selectedPct =
    selectedItem && selectedItem.principalCents > 0
      ? Math.min(100, Math.round((selectedItem.settledCents / selectedItem.principalCents) * 100))
      : 100;
  const selectedColor = selectedIsSettled
    ? 'var(--semantic-positive)'
    : selectedIsCredit
    ? 'var(--semantic-positive)'
    : 'var(--semantic-negative)';
  const selectedSoft = selectedIsSettled
    ? 'var(--semantic-positive-soft)'
    : selectedIsCredit
    ? 'var(--semantic-positive-soft)'
    : 'var(--semantic-negative-soft)';

  return (
    <>
      <div className="fade-in max-w-2xl space-y-5">
        {/* Header sezione + KPI compatto */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Users
                  size={16}
                  strokeWidth={1.7}
                  className="shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <h2
                  className="text-[15px] font-semibold leading-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Saldo Crediti e Debiti
                </h2>
              </div>
              <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Separati dal bilancio mensile, sommati al patrimonio netto.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNew}
              data-debt-new
              className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[12px] font-semibold sm:min-h-9"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-primary)',
              }}
            >
              <Plus size={14} strokeWidth={2.2} />
              Nuova
            </button>
          </div>

          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Saldo netto
              </span>
              <span
                data-debt-net
                className="text-2xl font-semibold tabular-nums"
                style={{
                  color:
                    creditsNet > 0
                      ? 'var(--semantic-positive)'
                      : creditsNet < 0
                      ? 'var(--semantic-negative)'
                      : 'var(--text-primary)',
                }}
              >
                {formatEur(creditsNet, { signed: true })}
              </span>
            </div>

            <div
              className="mt-3 grid grid-cols-2 gap-3 border-t pt-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div
                className="rounded-xl px-3 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Crediti da ricevere
                </div>
                <div
                  className="mt-0.5 text-[14px] font-semibold tabular-nums"
                  style={{ color: 'var(--semantic-positive)' }}
                >
                  {formatEur(creditsOpen)}
                </div>
              </div>
              <div
                className="rounded-xl px-3 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Debiti da restituire
                </div>
                <div
                  className="mt-0.5 text-[14px] font-semibold tabular-nums"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  {formatEur(debitsOpen)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Barra filtri full-width */}
        <div
          role="tablist"
          aria-label="Filtra crediti e debiti"
          className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5"
        >
          {tabs.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-debt-filter={t.id}
                onClick={() => setFilter(t.id)}
                className="min-h-11 flex-1 shrink-0 cursor-pointer rounded-xl px-3 text-[12px] font-semibold whitespace-nowrap transition-colors sm:min-h-9"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  border: `1px solid ${active ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                {t.label} <span className="tabular-nums opacity-75">({t.count})</span>
              </button>
            );
          })}
        </div>

        {/* Elenco voci aperte */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span
              className="text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Voci aperte
            </span>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {filteredOpen.length} {filteredOpen.length === 1 ? 'voce' : 'voci'}
            </span>
          </div>

          <div
            className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {filteredOpen.length === 0 ? (
              <div className="p-8 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                {debtsCredits.length === 0
                  ? 'Nessun credito o debito registrato.'
                  : 'Nessuna voce aperta in questo filtro.'}
              </div>
            ) : (
              filteredOpen.map(renderRow)
            )}
          </div>
        </div>

        {/* Sezione collassabile Saldati */}
        {settledItems.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              aria-expanded={settledOpen}
              data-debt-settled-toggle
              onClick={() => setSettledOpen((v) => !v)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-1 text-left transition-colors hover:bg-[var(--bg-surface)] sm:min-h-9"
            >
              <span
                className="flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                <ChevronRight
                  size={14}
                  strokeWidth={2}
                  className="transition-transform"
                  style={{ transform: settledOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                />
                Saldati
              </span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                {settledItems.length}
              </span>
            </button>

            {settledOpen && (
              <div
                className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {settledItems.map(renderRow)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom sheet dettaglio / rimborso */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
          onClick={closeDetail}
        >
          <div
            ref={detailDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={selectedItem.personName}
            data-debt-detail-modal
            className="m3-sheet-enter flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] outline-none sm:rounded-[20px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header fisso */}
            <div className="shrink-0 px-5 pt-3.5 pb-3" style={{ borderBottom: '1px solid var(--border-hairline)' }}>
              <div className="mb-2.5 flex justify-center sm:hidden">
                <span
                  className="h-1 w-9 rounded-full"
                  style={{ backgroundColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span
                    className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold"
                    style={{ backgroundColor: selectedSoft, color: selectedColor }}
                  >
                    {selectedIsSettled
                      ? 'Saldato'
                      : selectedIsCredit
                      ? `Credito · Tu → ${selectedItem.personName}`
                      : `Debito · ${selectedItem.personName} → Tu`}
                  </span>
                  <h3
                    className="mt-1.5 truncate text-[16px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedItem.personName}
                  </h3>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {selectedItem.note || 'Nessuna nota'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="Chiudi"
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={16} strokeWidth={1.8} />
                </button>
              </div>
            </div>

            {/* Corpo scrollabile */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
              {/* Riepilogo progresso */}
              <div
                className="space-y-2.5 rounded-xl p-3.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Residuo
                  </span>
                  <span
                    className="text-xl font-semibold tabular-nums"
                    style={{ color: selectedColor }}
                  >
                    {formatEur(selectedRemaining)}
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--border-hairline)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${selectedPct}%`, backgroundColor: selectedColor }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-[12px] tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    Saldato {formatEur(selectedItem.settledCents)} di{' '}
                    {formatEur(selectedItem.principalCents)}
                  </span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {selectedPct}%
                  </span>
                </div>
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[12px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>Registrato il {formatDateFull(selectedItem.date)}</span>
                  <DueBadge
                    dueDate={selectedItem.dueDate}
                    isSettled={selectedIsSettled}
                    todayIso={refToday}
                  />
                </div>
              </div>

              {/* Registra rimborso */}
              {!selectedIsSettled && (
                <div className="space-y-2.5">
                  <label
                    htmlFor="debt-repay-input"
                    className="block text-[12px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Registra rimborso parziale o totale
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <span
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[14px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        €
                      </span>
                      <input
                        id="debt-repay-input"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={repayText}
                        onChange={(e) => {
                          setRepayText(e.target.value);
                          if (repayError) setRepayError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const cents = parseItalianAmountToCents(repayText);
                            applyRepayment(selectedItem, cents ?? 0);
                          }
                        }}
                        className="min-h-11 w-full rounded-xl py-2 pr-3 pl-7 text-[15px] font-medium tabular-nums outline-none focus:border-[var(--accent-primary)]"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      data-debt-repay-submit
                      onClick={() => {
                        const cents = parseItalianAmountToCents(repayText);
                        applyRepayment(selectedItem, cents ?? 0);
                      }}
                      className="m3-pressable min-h-11 shrink-0 cursor-pointer rounded-xl px-4 text-[13px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-fill)',
                        color: 'var(--on-accent)',
                      }}
                    >
                      Registra
                    </button>
                  </div>

                  {repayError && (
                    <div
                      role="alert"
                      className="text-[12px] font-medium"
                      style={{ color: 'var(--semantic-negative)' }}
                    >
                      {repayError}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {[25, 50, 100].map((eur) => (
                      <button
                        key={eur}
                        type="button"
                        onClick={() => applyRepayment(selectedItem, eur * 100)}
                        className="m3-pressable min-h-10 cursor-pointer rounded-lg px-3 text-[12px] font-semibold tabular-nums hover:bg-[var(--bg-elevated)] sm:min-h-9"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        +{eur} €
                      </button>
                    ))}
                    <button
                      type="button"
                      data-debt-settle-all
                      onClick={() => applyRepayment(selectedItem, selectedRemaining)}
                      className="m3-pressable min-h-10 cursor-pointer rounded-lg px-3 text-[12px] font-semibold sm:min-h-9"
                      style={{
                        backgroundColor: 'var(--semantic-positive-soft)',
                        border: '1px solid var(--semantic-positive)',
                        color: 'var(--semantic-positive)',
                      }}
                    >
                      Salda tutto
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer fisso */}
            <div
              className="flex shrink-0 items-center justify-between gap-2 px-5 pt-3 pb-5"
              style={{ borderTop: '1px solid var(--border-hairline)' }}
            >
              <button
                type="button"
                data-debt-detail-delete
                onClick={() => setPendingDelete(selectedItem)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold hover:bg-[var(--semantic-negative-soft)] sm:min-h-9"
                style={{ color: 'var(--semantic-negative)' }}
              >
                <Trash2 size={15} strokeWidth={1.8} />
                Elimina
              </button>
              <button
                type="button"
                onClick={closeDetail}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 text-[13px] font-semibold hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conferma eliminazione */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Spostare la voce nel Cestino?"
        description={
          <>
            {pendingDelete
              ? `${pendingDelete.direction === 'credit' ? 'Il credito' : 'Il debito'} di «${pendingDelete.personName}»`
              : 'La voce'}{' '}
            verrà spostato nel Cestino e potrà essere ripristinato entro {TRASH_RETENTION_DAYS} giorni.
          </>
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteDebt(pendingDelete.id);
            if (selectedId === pendingDelete.id) closeDetail();
          }
          setPendingDelete(null);
        }}
      >
        {pendingDelete && (
          <div
            className="flex items-center justify-between gap-3 rounded-xl p-3 text-xs"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span style={{ color: 'var(--text-muted)' }}>
              {pendingDelete.direction === 'credit' ? 'Credito' : 'Debito'} ·{' '}
              {formatDateFull(pendingDelete.date)}
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatEur(Math.max(0, pendingDelete.principalCents - pendingDelete.settledCents))}
            </span>
          </div>
        )}
      </ConfirmDialog>
    </>
  );
};
