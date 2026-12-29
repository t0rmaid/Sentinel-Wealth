import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

export interface PickerOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

interface PickerSelectProps {
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  id?: string;
  /** Titolo mostrato nella bottom sheet mobile. */
  title?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  triggerClassName?: string;
  triggerStyle?: React.CSSProperties;
  dataAttrs?: Record<string, string>;
}

interface PopoverPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const DEFAULT_TRIGGER_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

/**
 * ADR-050: sostituisce i <select> nativi (su WebView Android aprivano un
 * dialog di sistema fuori stile). Desktop: popover ancorato al trigger;
 * mobile (<640px): bottom sheet con opzioni da 48px, stessi token delle modali.
 * Supporta tastiera, ARIA listbox, ricerca opzionale e chiusura con tasto
 * Indietro Android tramite l'evento `sentinel-close-picker`.
 */
export const PickerSelect: React.FC<PickerSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  title,
  placeholder = 'Scegli…',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Cerca…',
  className,
  triggerClassName,
  triggerStyle,
  dataAttrs,
}) => {
  const [open, setOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState(false);
  const [query, setQuery] = useState('');
  const [popover, setPopover] = useState<PopoverPosition>({
    top: 0,
    left: 0,
    width: 220,
    maxHeight: 320,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const sheetRef = useModalA11y<HTMLDivElement>(open && sheetMode, () => close(true), {
    closeOnEscape: true,
  });

  const selected = options.find((opt) => opt.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) =>
      `${opt.label} ${opt.description ?? ''}`.toLowerCase().includes(q)
    );
  }, [options, query]);

  function focusOption(target: 'selected' | 'first' | 'search') {
    window.setTimeout(() => {
      if (target === 'search') {
        const search = listRef.current?.querySelector<HTMLInputElement>('[data-picker-search]');
        if (search) {
          search.focus({ preventScroll: true });
          return;
        }
      }
      const selectedIdx = filtered.findIndex((opt) => opt.value === value);
      const el =
        target === 'selected' && selectedIdx >= 0
          ? optionRefs.current[selectedIdx]
          : optionRefs.current[0];
      el?.focus({ preventScroll: true });
    }, 30);
  }

  function openMenu() {
    if (disabled) return;
    const isMobile =
      typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;
    setSheetMode(isMobile);
    setQuery('');
    if (!isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
      const width = Math.min(Math.max(rect.width, 190), window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const maxHeight = Math.max(160, Math.min(340, openUp ? spaceAbove : spaceBelow));
      setPopover({
        top: openUp ? Math.max(8, rect.top - maxHeight - 6) : rect.bottom + 6,
        left,
        width,
        maxHeight,
      });
    }
    setOpen(true);
  }

  function close(returnFocus = false) {
    setOpen(false);
    setQuery('');
    if (returnFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }

  // Tastiera (desktop), chiusura su resize/scroll e tasto Indietro Android.
  useEffect(() => {
    if (!open) return;
    const onBack = () => close(true);
    window.addEventListener('sentinel-close-picker', onBack);
    const onKeyDown = (e: KeyboardEvent) => {
      if (sheetMode) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    if (!sheetMode) window.addEventListener('keydown', onKeyDown, true);
    const onResize = () => {
      if (!sheetMode) close(false);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('sentinel-close-picker', onBack);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sheetMode]);

  // Focus iniziale su ricerca (se attiva) oppure sull'opzione selezionata/prima.
  useEffect(() => {
    if (!open) return;
    focusOption(searchable ? 'search' : 'selected');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sheetMode]);

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]')
    );
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[Math.min(items.length - 1, idx + 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[Math.max(0, idx - 1)]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  const selectValue = (val: string) => {
    onChange(val);
    close(true);
  };

  const renderOption = (opt: PickerOption, idx: number, mobile: boolean) => {
    const active = opt.value === value;
    return (
      <button
        key={opt.value || '__empty__'}
        ref={(el) => {
          optionRefs.current[idx] = el;
        }}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => selectValue(opt.value)}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl text-left transition-colors hover:bg-[var(--bg-surface)] ${
          mobile
            ? 'min-h-[48px] px-3 py-2.5 text-sm'
            : 'min-h-[38px] px-2.5 py-2 text-xs'
        }`}
        style={{
          backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
          color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
          fontWeight: active ? 600 : 400,
        }}
      >
        {opt.icon && <span className="shrink-0">{opt.icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate">{opt.label}</span>
          {opt.description && (
            <span
              className="mt-0.5 block truncate text-[11px] font-normal"
              style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            >
              {opt.description}
            </span>
          )}
        </span>
        {active && <Check size={15} strokeWidth={2} className="shrink-0" />}
      </button>
    );
  };

  const searchInput = (
    <div className="relative mb-2">
      <Search
        size={13}
        strokeWidth={1.5}
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
        style={{ color: 'var(--text-muted)' }}
      />
      <input
        type="text"
        data-picker-search
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            optionRefs.current[0]?.focus();
          }
        }}
        className="w-full rounded-lg py-2 pr-3 pl-8 text-xs outline-none focus:border-[var(--accent-primary)]"
        style={{
          backgroundColor: 'var(--bg-input)',
          border: '1px solid var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      />
    </div>
  );

  const emptyState = (
    <div className="px-3 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
      Nessun risultato
    </div>
  );

  return (
    <>
      <div className={className}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => (open ? close(false) : openMenu())}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 text-left outline-none transition-colors focus-visible:border-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${
            triggerClassName
              ? /\b(?:px|p)-\S+/.test(triggerClassName)
                ? triggerClassName
                : `px-3.5 py-2.5 sm:px-3 sm:py-2 ${triggerClassName}`
              : 'min-h-[46px] px-3.5 py-2.5 text-sm sm:min-h-[38px] sm:px-3 sm:py-2'
          }`}
          style={{ ...DEFAULT_TRIGGER_STYLE, ...triggerStyle }}
          {...dataAttrs}
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
            <span className="truncate font-medium">{selected?.label ?? placeholder}</span>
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
      </div>

      {open &&
        sheetMode &&
        createPortal(
          <div
            data-picker-open="true"
            className="fixed inset-0 z-[100] flex items-end justify-center"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
            onClick={() => close(true)}
          >
            <div
              ref={sheetRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={title || ariaLabel || 'Seleziona'}
              className="m3-sheet-enter flex max-h-[82dvh] w-full max-w-[460px] flex-col rounded-t-[26px] p-5 pb-6 outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex justify-center">
                <span
                  className="h-1 w-9 rounded-full"
                  style={{ backgroundColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2
                  className="min-w-0 truncate text-[15px] font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {title || ariaLabel || 'Scegli'}
                </h2>
                <button
                  type="button"
                  onClick={() => close(true)}
                  aria-label="Chiudi"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={17} strokeWidth={1.5} />
                </button>
              </div>
              {searchable && searchInput}
              <div
                ref={listRef}
                role="listbox"
                aria-label={ariaLabel}
                onKeyDown={handleListKeyDown}
                className="min-h-0 flex-1 space-y-0.5 overflow-y-auto"
              >
                {filtered.length === 0
                  ? emptyState
                  : filtered.map((opt, idx) => renderOption(opt, idx, true))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {open &&
        !sheetMode &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[99]"
              onClick={() => close(true)}
              aria-hidden="true"
            />
            <div
              data-picker-open="true"
              ref={listRef}
              role="listbox"
              aria-label={ariaLabel}
              onKeyDown={handleListKeyDown}
              className="fade-in fixed z-[100] overflow-y-auto rounded-xl p-1.5"
              style={{
                top: popover.top,
                left: popover.left,
                width: popover.width,
                maxHeight: popover.maxHeight,
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
              }}
            >
              {searchable && searchInput}
              {filtered.length === 0
                ? emptyState
                : filtered.map((opt, idx) => renderOption(opt, idx, false))}
            </div>
          </>,
          document.body
        )}
    </>
  );
};
