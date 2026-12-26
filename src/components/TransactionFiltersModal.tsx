import React, { useEffect, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import type { Category } from '../types';
import { CustomDatePicker } from './CustomPickers';
import { PickerSelect } from './PickerSelect';
import { useModalA11y } from '../hooks/useModalA11y';
import { CategoryIcon } from './CategoryIcon';

export type PeriodPreset =
  | 'custom'
  | 'last_7'
  | 'this_month'
  | 'last_31'
  | 'last_month'
  | 'this_year'
  | 'last_365'
  | 'last_year';

export interface TransactionFiltersState {
  categoryEnabled: boolean;
  categoryId: string;
  periodEnabled: boolean;
  periodPreset: PeriodPreset;
  dateFrom: string;
  dateTo: string;
  valueEnabled: boolean;
  valueMinText: string;
  valueMaxText: string;
}

export const EMPTY_TX_FILTERS: TransactionFiltersState = {
  categoryEnabled: false,
  categoryId: '',
  periodEnabled: false,
  periodPreset: 'last_31',
  dateFrom: '',
  dateTo: '',
  valueEnabled: false,
  valueMinText: '',
  valueMaxText: '',
};

const PRESET_OPTIONS: { id: PeriodPreset; label: string }[] = [
  { id: 'custom', label: 'Personalizzato' },
  { id: 'last_7', label: 'Ultimi 7 giorni' },
  { id: 'this_month', label: 'Questo mese' },
  { id: 'last_31', label: 'Ultimi 31 giorni' },
  { id: 'last_month', label: 'Mese scorso' },
  { id: 'this_year', label: "Quest'anno" },
  { id: 'last_365', label: 'Ultimi 365 giorni' },
  { id: 'last_year', label: 'Anno scorso' },
];

function toIso(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function computePresetRange(preset: PeriodPreset, todayIso: string): { from: string; to: string } {
  const [y, m, d] = todayIso.split('-').map(Number);
  const today = new Date(y, m - 1, d);
  if (preset === 'last_7') {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { from: toIso(start), to: todayIso };
  }
  if (preset === 'this_month') {
    return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: todayIso };
  }
  if (preset === 'last_31') {
    const start = new Date(today);
    start.setDate(start.getDate() - 30);
    return { from: toIso(start), to: todayIso };
  }
  if (preset === 'last_month') {
    const first = new Date(y, m - 2, 1);
    const last = new Date(y, m - 1, 0);
    return { from: toIso(first), to: toIso(last) };
  }
  if (preset === 'this_year') {
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
  if (preset === 'last_365') {
    const start = new Date(today);
    start.setDate(start.getDate() - 364);
    return { from: toIso(start), to: todayIso };
  }
  if (preset === 'last_year') {
    return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  }
  return { from: todayIso, to: todayIso };
}

interface TransactionFiltersModalProps {
  open: boolean;
  todayIso: string;
  filters: TransactionFiltersState;
  categories: Category[];
  onClose: () => void;
  onApply: (next: TransactionFiltersState) => void;
  onReset: () => void;
}

export const TransactionFiltersModal: React.FC<TransactionFiltersModalProps> = ({
  open,
  todayIso,
  filters,
  categories,
  onClose,
  onApply,
  onReset,
}) => {
  const [draft, setDraft] = useState<TransactionFiltersState>(filters);
  const [catOpen, setCatOpen] = useState(false);
  const [fromOpen, setFromOpen] = useState(false);
  const [toOpen, setToOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base = { ...filters };
    if (!base.dateFrom || !base.dateTo) {
      const r = computePresetRange(base.periodPreset === 'custom' ? 'last_31' : base.periodPreset, todayIso);
      base.dateFrom = base.dateFrom || r.from;
      base.dateTo = base.dateTo || r.to;
    }
    if (!base.categoryId) {
      base.categoryId = categories[0]?.id ?? '';
    }
    setDraft(base);
    setCatOpen(false);
    setFromOpen(false);
    setToOpen(false);
  }, [open, filters, todayIso, categories]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const expenseParents = categories.filter((c) => c.kind === 'expense' && !c.parentId);
  const incomeParents = categories.filter((c) => c.kind === 'income' && !c.parentId);
  const selectedCat = categories.find((c) => c.id === draft.categoryId);

  const fieldStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-input)',
    border: '1px solid var(--border-hairline)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--text-primary)',
  };

  const renderCatGroup = (label: string, parents: Category[]) => (
    <div className="mb-2.5 last:mb-0">
      <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      {parents.map((p) => {
        const subs = categories.filter((c) => c.parentId === p.id);
        const pActive = draft.categoryId === p.id;
        return (
          <div key={p.id}>
            <button
              type="button"
              onClick={() => {
                setDraft((d) => ({ ...d, categoryId: p.id }));
                setCatOpen(false);
              }}
              className="flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--bg-surface)] sm:min-h-0 sm:rounded-md sm:px-2.5 sm:py-1.5 sm:text-xs"
              style={{
                backgroundColor: pActive ? 'var(--accent-soft)' : 'transparent',
                color: pActive ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
            >
              <CategoryIcon name={p.icon} size={16} />
              <span className="truncate">{p.name}</span>
            </button>
            {subs.length > 0 && (
              <div className="pl-4">
                {subs.map((s) => {
                  const sActive = draft.categoryId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setDraft((d) => ({ ...d, categoryId: s.id }));
                        setCatOpen(false);
                      }}
                      className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-surface)] sm:min-h-0 sm:rounded-md sm:px-2.5 sm:py-1 sm:text-xs"
                      style={{
                        backgroundColor: sActive ? 'var(--accent-soft)' : 'transparent',
                        color: sActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      <CategoryIcon name={s.icon || p.icon} size={15} />
                      <span className="truncate">{s.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end p-0 sm:items-center sm:justify-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Filtri transazioni"
        className="m3-sheet-enter flex max-h-[90dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-4 outline-none sm:max-h-[88dvh] sm:rounded-[18px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* M3 Expressive drag handle on mobile */}
        <div className="mx-auto mb-2.5 h-1 w-10 shrink-0 rounded-full sm:hidden" style={{ backgroundColor: 'var(--border-strong)' }} />

        <div className="hairline-b mb-4 flex shrink-0 items-center justify-between pb-3">
          <h2
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span
              className="inline-block h-3.5 w-[3px] rounded-full"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            Filtri avanzati
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi filtri"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-8 sm:w-8"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-0.5">
          {/* 1. CATEGORIA */}
          <div className="hairline-b pb-4">
            <label className="mb-2.5 inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-medium sm:min-h-0 sm:text-xs sm:font-semibold sm:uppercase sm:tracking-wider">
              <input
                type="checkbox"
                checked={draft.categoryEnabled}
                onChange={(e) => setDraft((d) => ({ ...d, categoryEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent-primary)] sm:h-3.5 sm:w-3.5"
              />
              <span style={{ color: draft.categoryEnabled ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                Categoria
              </span>
            </label>

            <div className={`relative ${draft.categoryEnabled ? '' : 'pointer-events-none opacity-40'}`}>
              <button
                type="button"
                onClick={() => setCatOpen((o) => !o)}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm sm:min-h-9 sm:px-3 sm:py-2"
                style={{
                  ...fieldStyle,
                  borderColor: catOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
                }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <CategoryIcon name={selectedCat?.icon} size={17} />
                  <span className="truncate font-medium">{selectedCat?.name ?? 'Tutte le categorie'}</span>
                </span>
                <ChevronDown size={16} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
              </button>

              {catOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setCatOpen(false)} />
                  <div
                    className="fade-in absolute top-[50px] right-0 left-0 z-40 max-h-72 overflow-y-auto p-1.5 sm:top-11 sm:max-h-60"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    {renderCatGroup('Spese', expenseParents)}
                    {renderCatGroup('Guadagni', incomeParents)}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 2. PERIODO */}
          <div className="hairline-b pb-4">
            <label className="mb-2.5 inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-medium sm:min-h-0 sm:text-xs sm:font-semibold sm:uppercase sm:tracking-wider">
              <input
                type="checkbox"
                checked={draft.periodEnabled}
                onChange={(e) => setDraft((d) => ({ ...d, periodEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent-primary)] sm:h-3.5 sm:w-3.5"
              />
              <span style={{ color: draft.periodEnabled ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                Periodo
              </span>
            </label>

            <div className={`space-y-3 ${draft.periodEnabled ? '' : 'pointer-events-none opacity-40'}`}>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="mb-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Dal</div>
                  <CustomDatePicker
                    value={draft.dateFrom || todayIso}
                    onChange={(iso) => setDraft((d) => ({ ...d, dateFrom: iso, periodPreset: 'custom' }))}
                    open={fromOpen}
                    onOpenChange={setFromOpen}
                  />
                </div>
                <div>
                  <div className="mb-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Al</div>
                  <CustomDatePicker
                    value={draft.dateTo || todayIso}
                    onChange={(iso) => setDraft((d) => ({ ...d, dateTo: iso, periodPreset: 'custom' }))}
                    open={toOpen}
                    onOpenChange={setToOpen}
                  />
                </div>
              </div>

              <div>
                <PickerSelect
                  ariaLabel="Periodo"
                  title="Periodo"
                  value={draft.periodPreset}
                  onChange={(value) => {
                    const preset = value as PeriodPreset;
                    if (preset === 'custom') {
                      setDraft((d) => ({ ...d, periodPreset: preset }));
                    } else {
                      const r = computePresetRange(preset, todayIso);
                      setDraft((d) => ({
                        ...d,
                        periodPreset: preset,
                        dateFrom: r.from,
                        dateTo: r.to,
                      }));
                    }
                  }}
                  options={PRESET_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
                  triggerClassName="min-h-[46px] w-full py-2.5 pl-3.5 text-sm font-medium sm:min-h-9 sm:py-2 sm:pl-3 sm:text-xs"
                  triggerStyle={fieldStyle}
                />
              </div>
            </div>
          </div>

          {/* 3. VALORE */}
          <div className="pb-1">
            <label className="mb-2.5 inline-flex min-h-9 cursor-pointer items-center gap-2.5 text-sm font-medium sm:min-h-0 sm:text-xs sm:font-semibold sm:uppercase sm:tracking-wider">
              <input
                type="checkbox"
                checked={draft.valueEnabled}
                onChange={(e) => setDraft((d) => ({ ...d, valueEnabled: e.target.checked }))}
                className="h-4 w-4 accent-[var(--accent-primary)] sm:h-3.5 sm:w-3.5"
              />
              <span style={{ color: draft.valueEnabled ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                Valore
              </span>
            </label>

            <div className={`grid grid-cols-2 gap-3 sm:gap-2.5 ${draft.valueEnabled ? '' : 'pointer-events-none opacity-40'}`}>
              <div>
                <div className="mb-1 text-xs" style={{ color: 'var(--text-secondary)' }}>Da (€)</div>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="es. 39,00"
                  value={draft.valueMinText}
                  onChange={(e) => setDraft((d) => ({ ...d, valueMinText: e.target.value }))}
                  className="min-h-[46px] w-full px-3.5 py-2.5 text-sm tabular-nums sm:min-h-9 sm:px-3 sm:py-2"
                  style={fieldStyle}
                />
              </div>
              <div>
                <div className="mb-1 text-xs" style={{ color: 'var(--text-secondary)' }}>A (€)</div>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="es. 99,00"
                  value={draft.valueMaxText}
                  onChange={(e) => setDraft((d) => ({ ...d, valueMaxText: e.target.value }))}
                  className="min-h-[46px] w-full px-3.5 py-2.5 text-sm tabular-nums sm:min-h-9 sm:px-3 sm:py-2"
                  style={fieldStyle}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="hairline-t mt-4 flex shrink-0 items-center justify-between gap-2 pt-3.5">
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="m3-pressable min-h-11 cursor-pointer rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            Azzera filtri
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="m3-pressable min-h-11 cursor-pointer rounded-xl px-3.5 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Annulla
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="m3-pressable min-h-11 cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold sm:min-h-0 sm:px-4 sm:text-xs sm:font-medium"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              Applica
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
