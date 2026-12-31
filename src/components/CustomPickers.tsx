import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Landmark,
  Search,
  X,
} from 'lucide-react';
import type { Account, Category } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate } from '../utils/format';
import { accountNameMentionsInstitution } from '../utils/accounts';
import { normalizeInstitutionLabel } from '../utils/bankLogos';
import {
  buildAccountPickerTree,
  getAutoExpandedPocketParents,
  toggleExpandedPocketParent,
  type AccountPickerTreeNode,
} from '../utils/accountPicker';
import { AccountIcon } from './AccountIcon';
import { CategoryIcon } from './CategoryIcon';
import { useModalA11y } from '../hooks/useModalA11y';

const WEEKDAYS_SHORT = ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'];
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

/* ==========================================================================
   ADR-054: Shared mobile bottom sheet portal for CategorySelect & AccountSelect
   ========================================================================== */
function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

interface PickerSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const PickerSheet: React.FC<PickerSheetProps> = ({ open, title, onClose, children }) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  // Close IME keyboard when opening the sheet so options have full screen height.
  useEffect(() => {
    if (!open) return;
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [open]);

  // Android hardware/gesture Back closes only this picker sheet.
  useEffect(() => {
    if (!open) return;
    const onBack = () => onClose();
    window.addEventListener('sentinel-close-picker', onBack);
    return () => window.removeEventListener('sentinel-close-picker', onBack);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      data-picker-open="true"
      className="fixed inset-0 z-[100] flex items-end justify-center"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="m3-sheet-enter flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-[26px] px-4 pt-2 pb-4 outline-none"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ADR-090: picker senza titolo visibile — solo handle + X, lista subito sotto. */}
        <div className="relative mb-1.5 flex h-11 shrink-0 items-center justify-center sm:h-9">
          <div
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={`Chiudi ${title.toLowerCase()}`}
            className="absolute top-0 right-0 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/* ==========================================================================
   1. Custom CategorySelect (with Lucide icons & indented subcategories)
   ========================================================================== */
interface CategorySelectProps {
  value: string;
  categories: Category[];
  kind: 'income' | 'expense';
  onChange: (categoryId: string) => void;
  /** ADR-089: variante riga etichettata per QuickAdd (trigger a piena riga). */
  variant?: 'default' | 'row';
}

export const CategorySelect: React.FC<CategorySelectProps> = ({
  value,
  categories,
  kind,
  onChange,
  variant = 'default',
}) => {
  const isMobile = useIsMobileViewport();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Apertura verso l'alto e altezza massima calcolate sullo spazio reale del viewport
  // (la Categoria ora è più in basso nella scheda: evita dropdown tagliate su schermi bassi).
  const [dropUp, setDropUp] = useState(false);
  const [dropdownMaxHeight, setDropdownMaxHeight] = useState(288);

  useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  const kindCats = useMemo(() => categories.filter((c) => c.kind === kind), [categories, kind]);
  const parents = useMemo(() => kindCats.filter((c) => !c.parentId), [kindCats]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredParents = useMemo(() => {
    if (!normalizedSearch) return parents.map((p) => ({ parent: p, subs: kindCats.filter((c) => c.parentId === p.id) }));
    return parents
      .map((p) => {
        const subs = kindCats.filter((c) => c.parentId === p.id);
        const parentMatch = p.name.toLowerCase().includes(normalizedSearch);
        const matchedSubs = parentMatch ? subs : subs.filter((s) => s.name.toLowerCase().includes(normalizedSearch));
        if (!parentMatch && matchedSubs.length === 0) return null;
        return { parent: p, subs: matchedSubs };
      })
      .filter((entry): entry is { parent: Category; subs: Category[] } => entry !== null);
  }, [parents, kindCats, normalizedSearch]);

  const selected = categories.find((c) => c.id === value);
  const selectedParent = selected?.parentId
    ? categories.find((c) => c.id === selected.parentId)
    : undefined;
  const selectedIcon = selected?.icon ?? selectedParent?.icon;

  const handleToggle = () => {
    if (!open && !isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      // Preferisce il basso se c'è spazio sufficiente; altrimenti apre verso l'alto.
      const up = spaceBelow < 172 && spaceAbove > spaceBelow;
      setDropUp(up);
      setDropdownMaxHeight(Math.max(180, Math.min(360, up ? spaceAbove : spaceBelow)));
    }
    setOpen((o) => !o);
  };

  const renderCategoryOptions = (isSheet: boolean) => (
    <>
      {isSheet && kindCats.length > 6 && (
        <div className="relative mb-2.5">
          <Search
            size={15}
            strokeWidth={1.6}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtra categorie..."
            aria-label="Filtra categorie"
            className="min-h-11 w-full rounded-xl py-2 pr-3 pl-9 text-sm focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
        </div>
      )}
      {filteredParents.length === 0 ? (
        <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Nessuna categoria trovata.
        </div>
      ) : (
        filteredParents.map(({ parent: p, subs }) => {
          const hasChildren = subs.length > 0;
          const pActive = !hasChildren && value === p.id;
          return (
            <div key={p.id} className="mb-1.5 last:mb-0 sm:mb-1">
              {hasChildren ? (
                <div
                  role="presentation"
                  className={`flex w-full items-center gap-3 font-semibold select-none sm:gap-2.5 ${
                    isSheet
                      ? 'min-h-[40px] px-3 pt-2.5 pb-1 text-[13px] uppercase tracking-wide'
                      : 'px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide sm:px-2.5'
                  }`}
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>
                    <CategoryIcon name={p.icon} size={isSheet ? 16 : 14} />
                  </span>
                  <span className="truncate">{p.name}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 text-left font-semibold hover:bg-[var(--bg-surface)] ${
                    isSheet
                      ? 'min-h-[48px] rounded-xl px-3 py-2.5 text-sm'
                      : 'min-h-[44px] rounded-lg px-3 py-2.5 text-sm sm:min-h-0 sm:rounded-md sm:px-2.5 sm:py-1.5 sm:text-xs'
                  }`}
                  style={{
                    backgroundColor: pActive ? 'var(--accent-soft)' : 'transparent',
                    color: pActive ? 'var(--accent-primary)' : 'var(--text-primary)',
                  }}
                >
                  <span className="flex min-w-0 items-center gap-3 sm:gap-2.5">
                    <span style={{ color: pActive ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                      <CategoryIcon name={p.icon} size={isSheet ? 18 : 16} />
                    </span>
                    <span className="truncate">{p.name}</span>
                  </span>
                  {pActive && <Check size={16} strokeWidth={2} className="shrink-0" />}
                </button>
              )}

              {subs.length > 0 && (
                <div className="mt-0.5 space-y-0.5 pl-4">
                  {subs.map((s) => {
                    const sActive = value === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onChange(s.id);
                          setOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface)] ${
                          isSheet
                            ? 'min-h-[48px] rounded-xl px-3 py-2.5 text-sm'
                            : 'min-h-[42px] rounded-lg px-3 py-2.5 text-sm sm:min-h-0 sm:rounded-md sm:px-2.5 sm:py-1.5 sm:text-xs'
                        }`}
                        style={{
                          backgroundColor: sActive ? 'var(--accent-soft)' : 'transparent',
                          color: sActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          fontWeight: sActive ? 600 : 400,
                        }}
                      >
                        <span className="flex min-w-0 items-center gap-3 sm:gap-2.5">
                          <CategoryIcon name={s.icon || p.icon} size={isSheet ? 17 : 15} />
                          <span className="truncate">{s.name}</span>
                        </span>
                        {sActive && <Check size={16} strokeWidth={2} className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );

  const menuPositionClass =
    variant === 'row'
      ? dropUp
        ? 'bottom-[60px] sm:bottom-[54px]'
        : 'top-[60px] sm:top-[54px]'
      : dropUp
        ? 'bottom-[50px] sm:bottom-11'
        : 'top-[50px] sm:top-11';

  return (
    <div className={`relative min-w-0 ${variant === 'row' ? '' : 'flex-1'}`}>
      {variant === 'row' ? (
        <button
          ref={triggerRef}
          type="button"
          data-category-trigger={selected?.id ?? ''}
          data-field-row
          onClick={handleToggle}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="quickadd-row flex min-h-[58px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left sm:min-h-[52px] sm:px-3 sm:py-2"
        >
          <span
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
            style={{
              backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
              color: selected ? 'var(--accent-primary)' : 'var(--text-muted)',
            }}
            aria-hidden="true"
          >
            <CategoryIcon name={selectedIcon} size={16} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className="text-[11px] leading-tight font-semibold tracking-[0.065em] uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Categoria
            </span>
            {selected ? (
              <span className="flex min-w-0 items-center gap-1.5 text-[15px] leading-snug font-medium">
                {selectedParent && (
                  <>
                    <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      {selectedParent.name}
                    </span>
                    <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                      ›
                    </span>
                  </>
                )}
                <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                  {selected.name}
                </span>
              </span>
            ) : (
              <span
                className="truncate text-[15px] leading-snug font-normal"
                style={{ color: 'var(--text-muted)' }}
              >
                Scegli categoria
              </span>
            )}
          </span>
          <ChevronRight
            size={16}
            strokeWidth={1.6}
            className="shrink-0"
            style={{ color: 'var(--text-muted)', opacity: 0.82 }}
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={handleToggle}
          className="flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm sm:min-h-[38px] sm:px-3 sm:py-2"
          style={{
            backgroundColor: 'var(--bg-input)',
            border: `1px solid ${open ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-primary)',
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {selectedParent ? (
              <>
                <span style={{ color: 'var(--text-muted)' }}>{selectedParent.name}</span>
                <span style={{ color: 'var(--text-muted)' }}>/</span>
                <span className="truncate font-medium">{selected?.name}</span>
              </>
            ) : (
              <span className="truncate font-medium">{selected?.name ?? 'Scegli categoria'}</span>
            )}
          </span>
          <ChevronDown
            size={14}
            strokeWidth={1.5}
            className="shrink-0 transition-transform"
            style={{
              color: 'var(--text-muted)',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          />
        </button>
      )}

      {open &&
        (isMobile ? (
          <PickerSheet open={open} title="Scegli categoria" onClose={() => setOpen(false)}>
            {renderCategoryOptions(true)}
          </PickerSheet>
        ) : (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
            <div
              role="listbox"
              className={`fade-in absolute right-0 left-0 z-40 overflow-y-auto p-1.5 ${menuPositionClass}`}
              style={{
                maxHeight: dropdownMaxHeight,
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              {renderCategoryOptions(false)}
            </div>
          </>
        ))}
    </div>
  );
};

/* Helper export so QuickAddModal can show matching icon in the left icon column */
export function resolveCategoryIcon(categoryId: string, categories: Category[]): string | undefined {
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return undefined;
  if (cat.icon) return cat.icon;
  const parent = cat.parentId ? categories.find((c) => c.id === cat.parentId) : undefined;
  return parent?.icon;
}

/* ==========================================================================
   2. Custom AccountSelect (with icons & institution subtitle)
   ========================================================================== */
interface AccountSelectProps {
  value: string;
  accounts: Account[];
  onChange: (accountId: string) => void;
  compact?: boolean;
  /** ADR-042: saldi correnti mostrati accanto a ogni conto nella tendina. */
  balances?: ReadonlyMap<string, number>;
  /** ADR-042: maschera i saldi quando la privacy è attiva. */
  privacyMode?: boolean;
  /** ADR-042: allineamento del menu compatto (utile nelle card trasferimento affiancate). */
  menuAlign?: 'left' | 'right';
  /** ADR-088: raggruppa i Pocket sotto una riga dedicata espandibile (solo in QuickAddModal). */
  collapsiblePockets?: boolean;
  /** ADR-089: variante riga etichettata per QuickAdd (trigger a piena riga). */
  variant?: 'default' | 'row';
  /** Permette di deselezionare il conto (valore '') con una voce finale dedicata. */
  allowNone?: boolean;
  noneLabel?: string;
}

export const AccountSelect: React.FC<AccountSelectProps> = ({
  value,
  accounts,
  onChange,
  compact = false,
  balances,
  privacyMode = false,
  menuAlign = 'right',
  collapsiblePockets = false,
  variant = 'default',
  allowNone = false,
  noneLabel = 'Nessuno',
}) => {
  const isMobile = useIsMobileViewport();
  const [open, setOpen] = useState(false);
  const [expandedPocketParents, setExpandedPocketParents] = useState<Set<string>>(() => new Set());
  const instanceId = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const selected = accounts.find((a) => a.id === value);
  const compactMenuClass =
    menuAlign === 'left' ? 'left-0 min-w-[220px]' : 'right-0 min-w-[220px]';
  const accountTree = useMemo(() => buildAccountPickerTree(accounts), [accounts]);

  const handleToggleOpen = () => {
    if (!open) {
      // ADR-088: sempre chiusi all'apertura, salvo il genitore del Pocket selezionato.
      setExpandedPocketParents(getAutoExpandedPocketParents(accounts, value));
    }
    setOpen(!open);
  };

  const renderAccountOptions = (isSheet: boolean) => {
    const renderNode = (node: AccountPickerTreeNode): React.ReactNode => {
      const acc = node.account;
      const depth = node.depth;
      const active = acc.id === value;
      const isPocket = Boolean(acc.parentAccountId);
      const optionBalance =
        balances && balances.has(acc.id) ? balances.get(acc.id)! : null;
      // ADR-034/089: l'istituto non si ripete se è già menzionato nel nome del conto.
      // ADR-036: per i Pocket niente riga istituto (derivano dal genitore, c'è il badge Pocket).
      const institutionLabel = normalizeInstitutionLabel(acc.institution);
      const showInstitution =
        Boolean(institutionLabel) &&
        !accountNameMentionsInstitution(acc.name, institutionLabel) &&
        !isPocket;
      const hasChildren = node.children.length > 0;

      const accountButton = (
        <button
          key={acc.id}
          type="button"
          data-account-option={acc.id}
          data-account-selected={active ? 'true' : undefined}
          onClick={() => {
            onChange(acc.id);
            setOpen(false);
          }}
          className={`flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface)] ${
            isSheet
              ? 'min-h-[46px] rounded-xl px-3 py-1.5'
              : 'min-h-[44px] rounded-lg px-3 py-1.5 sm:min-h-[36px] sm:rounded-md sm:px-2.5 sm:py-1'
          }`}
          style={{
            backgroundColor: active ? 'var(--accent-fill)' : 'transparent',
            paddingLeft:
              depth > 0 && !collapsiblePockets ? 24 + (depth - 1) * 12 : undefined,
          }}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {depth > 0 && !collapsiblePockets && (
              <span
                aria-hidden="true"
                className="flex shrink-0 items-center"
                style={{ color: active ? 'var(--on-accent)' : 'var(--text-muted)' }}
              >
                <CornerDownRight size={13} strokeWidth={1.5} />
              </span>
            )}
            <span style={{ color: active ? 'var(--on-accent)' : 'var(--text-muted)' }}>
              <AccountIcon account={acc} size={isSheet ? 18 : 15} showBroker />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span
                  className={`truncate font-medium leading-tight ${isSheet ? 'text-sm' : 'text-sm sm:text-xs'}`}
                  style={{
                    color: active ? 'var(--on-accent)' : 'var(--text-primary)',
                    fontWeight: active ? 600 : undefined,
                  }}
                >
                  {acc.name}
                </span>
                {isPocket && (
                  <span
                    data-pocket-badge
                    className="shrink-0 rounded px-1.5 py-0.5 text-[10px] leading-none font-medium"
                    style={
                      active
                        ? { backgroundColor: 'rgba(248, 250, 252, 0.18)', color: 'var(--on-accent)' }
                        : { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }
                    }
                  >
                    Pocket
                  </span>
                )}
              </span>
              {showInstitution && (
                <span
                  className={`block truncate leading-tight ${isSheet ? 'text-xs' : 'text-[10px]'}`}
                  style={{
                    color: active ? 'var(--on-accent)' : 'var(--text-muted)',
                    opacity: active ? 0.78 : undefined,
                  }}
                >
                  {institutionLabel}
                </span>
              )}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              {optionBalance !== null && (
                <span
                  data-account-balance={acc.id}
                  className={`font-medium whitespace-nowrap tabular-nums leading-tight ${
                    isSheet ? 'text-[13px]' : 'text-[11px]'
                  }`}
                  style={{
                    color: privacyMode
                      ? active
                        ? 'var(--on-accent)'
                        : 'var(--text-secondary)'
                      : active
                      ? 'var(--on-accent)'
                      : optionBalance < 0
                      ? 'var(--semantic-negative)'
                      : optionBalance > 0
                      ? 'var(--semantic-positive)'
                      : 'var(--text-secondary)',
                    fontWeight: active ? 600 : undefined,
                  }}
                >
                  {formatEur(optionBalance, { masked: privacyMode })}
                </span>
              )}
            </span>
          </span>
        </button>
      );

      if (!hasChildren) return accountButton;

      if (!collapsiblePockets) {
        return (
          <React.Fragment key={acc.id}>
            {accountButton}
            {node.children.map(renderNode)}
          </React.Fragment>
        );
      }

      const groupExpanded = expandedPocketParents.has(acc.id);
      const controlsId = `${instanceId}-pockets-${acc.id}`;
      return (
        <React.Fragment key={acc.id}>
          {accountButton}
          {/* ADR-089: riga dedicata sotto il conto padre, più sottile di una riga conto
              (barra visibile 34px/30px) ma con area tattile ≥44px mobile / ≥36px desktop. */}
          <div className="ml-6 mr-1">
            <button
              type="button"
              data-pocket-group={acc.id}
              aria-expanded={groupExpanded}
              aria-controls={controlsId}
              onClick={() =>
                setExpandedPocketParents((prev) => toggleExpandedPocketParent(prev, acc.id))
              }
              className="pocket-toggle m3-pressable flex min-h-11 w-full cursor-pointer items-center border-0 bg-transparent px-0 py-[5px] text-left sm:min-h-9 sm:py-[3px]"
            >
              <span className="pocket-toggle-bar flex h-[34px] w-full items-center justify-between gap-2 rounded-[9px] px-2.5 sm:h-[30px] sm:px-2">
                <span className="flex min-w-0 items-center gap-1.5 text-xs leading-none font-semibold">
                  <CornerDownRight size={13} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">Pocket ({node.children.length})</span>
                </span>
                <ChevronDown
                  size={14}
                  strokeWidth={1.75}
                  className="shrink-0 transition-transform"
                  style={{ transform: groupExpanded ? 'rotate(180deg)' : 'none' }}
                  aria-hidden="true"
                />
              </span>
            </button>
          </div>
          {groupExpanded && (
            <div
              id={controlsId}
              role="group"
              aria-label={`Pocket di ${acc.name}`}
              className="ml-6 mr-1 mb-1 border-l pl-2"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              {node.children.map(renderNode)}
            </div>
          )}
        </React.Fragment>
      );
    };

    return (
      <>
        {accountTree.map(renderNode)}
        {allowNone && (
          <button
            type="button"
            data-account-option=""
            data-account-selected={value === '' ? 'true' : undefined}
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className={`mt-1 flex w-full cursor-pointer items-center justify-between gap-3 border-t text-left transition-colors hover:bg-[var(--bg-surface)] ${
              isSheet
                ? 'min-h-[46px] rounded-xl px-3 py-1.5'
                : 'min-h-[44px] rounded-lg px-3 py-1.5 sm:min-h-[36px] sm:rounded-md sm:px-2.5 sm:py-1'
            }`}
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: value === '' ? 'var(--accent-fill)' : 'transparent',
              color: value === '' ? 'var(--on-accent)' : 'var(--text-secondary)',
            }}
          >
            <span className={`truncate font-medium ${isSheet ? 'text-sm' : 'text-sm sm:text-xs'}`}>
              {noneLabel}
            </span>
          </button>
        )}
      </>
    );
  };

  const menuPositionClass =
    variant === 'row'
      ? 'top-[60px] sm:top-[54px]'
      : 'top-[50px] sm:top-11';

  return (
    <div className="relative min-w-0 flex-1">
      {variant === 'row' ? (
        <button
          type="button"
          onClick={handleToggleOpen}
          data-account-trigger={selected?.id ?? ''}
          data-field-row
          className="quickadd-row flex min-h-[58px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left sm:min-h-[52px] sm:px-3 sm:py-2"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
            aria-hidden="true"
          >
            {selected ? (
              <AccountIcon account={selected} size={16} showBroker />
            ) : (
              <Landmark size={16} strokeWidth={1.5} />
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className="text-[11px] leading-tight font-semibold tracking-[0.065em] uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Conto
            </span>
            <span
              className="flex min-w-0 items-center gap-1.5 text-[15px] leading-snug font-medium"
              style={{ color: selected ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              <span className="truncate">{selected?.name ?? 'Scegli conto'}</span>
              {selected?.parentAccountId && (
                <span
                  data-pocket-badge
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] leading-none font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  Pocket
                </span>
              )}
            </span>
          </span>
          <ChevronRight
            size={16}
            strokeWidth={1.6}
            className="shrink-0"
            style={{ color: 'var(--text-muted)', opacity: 0.82 }}
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleToggleOpen}
          data-account-trigger={selected?.id ?? ''}
          className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between text-left sm:min-h-9 ${
            compact ? 'gap-1.5 px-2.5 py-2 text-xs' : 'gap-2 px-3.5 py-2.5 text-sm sm:px-3 sm:py-2'
          }`}
          style={{
            backgroundColor: 'var(--bg-input)',
            border: `1px solid ${open ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-primary)',
          }}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected && (
              <span className="shrink-0" style={{ color: 'var(--text-primary)' }}>
                <AccountIcon account={selected} size={15} showBroker />
              </span>
            )}
            <span className="truncate font-medium">
              {selected?.name ?? (allowNone && value === '' ? noneLabel : 'Scegli conto')}
            </span>
            {selected?.parentAccountId && (
              <span
                data-pocket-badge
                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                Pocket
              </span>
            )}
          </span>
          <ChevronDown
            size={14}
            strokeWidth={1.5}
            className="shrink-0 transition-transform"
            style={{
              color: 'var(--text-muted)',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          />
        </button>
      )}

      {open &&
        (isMobile ? (
          <PickerSheet open={open} title="Scegli conto" onClose={() => setOpen(false)}>
            {renderAccountOptions(true)}
          </PickerSheet>
        ) : (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
            <div
              role="listbox"
              className={`fade-in absolute z-40 max-h-72 overflow-y-auto p-1.5 sm:max-h-60 ${menuPositionClass} ${
                compact ? compactMenuClass : 'right-0 left-0'
              }`}
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              {renderAccountOptions(false)}
            </div>
          </>
        ))}
    </div>
  );
};

/* ==========================================================================
   3. Custom DatePicker (dialog dedicato con calendario mensile, YYYY-MM-DD)
   ADR-052: non è più un popup assoluto dentro lo scroller del form (veniva
   tagliato e bloccava lo scroll); ora è un dialogo in portal con focus trap,
   chiusura con backdrop/Indietro Android e celle da 44px.
   ========================================================================== */
interface CustomDatePickerProps {
  value: string; // YYYY-MM-DD (vuoto = nessuna data selezionata)
  onChange: (isoDate: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Testo mostrato quando value è vuoto (es. data opzionale). */
  placeholder?: string;
  /** Mostra "Rimuovi" nel dialogo per svuotare la data (onChange('')). */
  clearable?: boolean;
  /** ADR-089: variante riga etichettata per QuickAdd (trigger a piena riga). */
  variant?: 'default' | 'row';
}

export const CustomDatePicker: React.FC<CustomDatePickerProps> = ({
  value,
  onChange,
  open,
  onOpenChange,
  placeholder,
  clearable = false,
  variant = 'default',
}) => {
  const [yInit, mInit] = value.split('-').map(Number);
  const [viewYear, setViewYear] = useState(() => yInit || Number(getLocalIsoDate().slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() =>
    Number.isFinite(mInit) && mInit >= 1 && mInit <= 12 ? mInit - 1 : Number(getLocalIsoDate().slice(5, 7)) - 1
  );

  const dialogRef = useModalA11y<HTMLDivElement>(open, () => onOpenChange(false));

  // Riallinea il mese mostrato alla data selezionata ogni volta che il dialogo si apre.
  useEffect(() => {
    if (!open) return;
    const [yy, mm] = value.split('-').map(Number);
    if (Number.isFinite(yy) && yy && Number.isFinite(mm) && mm >= 1 && mm <= 12) {
      setViewYear(yy);
      setViewMonth(mm - 1);
    }
  }, [open, value]);

  // Tasto Indietro Android: chiude solo il calendario (stesso evento dei PickerSelect).
  useEffect(() => {
    if (!open) return;
    const onBack = () => onOpenChange(false);
    window.addEventListener('sentinel-close-picker', onBack);
    return () => window.removeEventListener('sentinel-close-picker', onBack);
  }, [open, onOpenChange]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (string | null)[] = [];
    for (let i = 0; i < offset; i++) list.push(null);
    for (let d = 1; d <= days; d++) {
      list.push(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    // Altezza fissa a 6 righe (42 celle) così il calendario non salta cambiando mese.
    while (list.length < 42) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  };

  const todayIso = getLocalIsoDate();

  return (
    <div className={`relative min-w-0 ${variant === 'row' ? '' : 'flex-1'}`}>
      {variant === 'row' ? (
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          data-date-trigger={value || ''}
          data-field-row
          aria-haspopup="dialog"
          aria-expanded={open}
          className="quickadd-row flex min-h-[58px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left sm:min-h-[52px] sm:px-3 sm:py-2"
        >
          <span
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]"
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
            aria-hidden="true"
          >
            <Calendar size={15} strokeWidth={1.5} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className="text-[11px] leading-tight font-semibold tracking-[0.065em] uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Data
            </span>
            <span
              className="truncate text-[15px] leading-snug font-medium tabular-nums"
              style={{ color: value ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              {value ? formatDateFull(value) : placeholder ?? 'Seleziona data'}
            </span>
          </span>
          <ChevronRight
            size={16}
            strokeWidth={1.6}
            className="shrink-0"
            style={{ color: 'var(--text-muted)', opacity: 0.82 }}
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium tabular-nums sm:min-h-0"
          style={{
            backgroundColor: 'var(--bg-input)',
            border: `1px solid ${open ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
            borderRadius: 'var(--radius-sm)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="truncate" style={value ? undefined : { color: 'var(--text-muted)' }}>
            {value ? formatDateFull(value) : placeholder ?? 'Seleziona data'}
          </span>
          <Calendar
            size={15}
            strokeWidth={1.6}
            className="shrink-0"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
        </button>
      )}

      {open &&
        createPortal(
          <div
            data-picker-open="true"
            className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
            onClick={() => onOpenChange(false)}
          >
            <div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="Scegli data"
              className="m3-sheet-enter flex max-h-[92dvh] w-full max-w-[380px] flex-col rounded-t-[26px] p-4 pb-5 outline-none sm:rounded-[20px] sm:p-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="mx-auto mb-1 h-1 w-9 shrink-0 rounded-full sm:hidden"
                style={{ backgroundColor: 'var(--border-strong)' }}
              />
              {/* ADR-090: niente titolo "Scegli data"; X compatta nella riga del mese. */}
              <div className="mb-2 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-secondary)' }}
                  aria-label="Mese precedente"
                >
                  <ChevronLeft size={17} strokeWidth={1.75} />
                </button>
                <span
                  className="min-w-0 flex-1 text-center text-sm font-semibold tabular-nums"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {MONTHS_IT[viewMonth]} {viewYear}
                </span>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-secondary)' }}
                  aria-label="Mese successivo"
                >
                  <ChevronRight size={17} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Chiudi"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={17} strokeWidth={1.5} />
                </button>
              </div>

              <div
                className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium"
                style={{ color: 'var(--text-muted)' }}
              >
                {WEEKDAYS_SHORT.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {cells.map((iso, idx) => {
                  if (!iso) return <div key={`e-${idx}`} className="h-11" aria-hidden="true" />;
                  const isSelected = iso === value;
                  const isToday = iso === todayIso;
                  const dayNum = Number(iso.slice(8));
                  return (
                    <button
                      key={iso}
                      type="button"
                      data-autofocus={isSelected ? '' : undefined}
                      aria-pressed={isSelected}
                      aria-label={formatDateFull(iso)}
                      onClick={() => {
                        onChange(iso);
                        onOpenChange(false);
                      }}
                      className="flex h-11 w-full cursor-pointer items-center justify-center rounded-xl text-sm tabular-nums transition-colors hover:bg-[var(--bg-elevated)]"
                      style={{
                        backgroundColor: isSelected ? 'var(--accent-fill)' : isToday ? 'var(--accent-soft)' : 'transparent',
                        color: isSelected ? 'var(--on-accent)' : isToday ? 'var(--accent-primary)' : 'var(--text-primary)',
                        fontWeight: isSelected || isToday ? 600 : 400,
                      }}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>

              <div className="hairline-t mt-3 flex items-center justify-between gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayIso);
                    onOpenChange(false);
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Oggi
                </button>
                {clearable && value && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      onOpenChange(false);
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium hover:bg-[var(--semantic-negative-soft)]"
                    style={{ color: 'var(--semantic-negative)' }}
                  >
                    Rimuovi
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-xs font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  Annulla
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
