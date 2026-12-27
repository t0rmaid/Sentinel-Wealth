import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICONS,
  CategoryIcon,
} from './CategoryIcon';

interface CategoryIconPickerProps {
  open: boolean;
  value: string;
  onSelect: (iconKey: string) => void;
  onClose: () => void;
}

/**
 * Selettore icone categoria raggruppato per ambito con ricerca testuale.
 * Bottom sheet su mobile, dialog centrato su desktop; chiude con backdrop, X o Escape.
 */
export const CategoryIconPicker: React.FC<CategoryIconPickerProps> = ({
  open,
  value,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const allEntries = useMemo(() => Object.entries(CATEGORY_ICONS), []);
  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_ICON_GROUPS.map((group) => ({
      ...group,
      entries: allEntries.filter(([key, entry]) => {
        if (entry.group !== group.id) return false;
        if (!q) return true;
        return (
          entry.label.toLowerCase().includes(q) ||
          group.label.toLowerCase().includes(q) ||
          key.toLowerCase().includes(q)
        );
      }),
    })).filter((group) => group.entries.length > 0);
  }, [allEntries, query]);

  if (!open) return null;

  const resultCount = filteredGroups.reduce((sum, g) => sum + g.entries.length, 0);

  return createPortal(
    <div
      data-category-icon-picker
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Scegli icona categoria"
        className="m3-sheet-enter flex max-h-[86dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-5 outline-none sm:max-h-[84dvh] sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mb-2.5 h-1 w-10 shrink-0 rounded-full sm:hidden"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />

        <div className="hairline-b mb-3 flex shrink-0 items-center justify-between gap-2 pb-3">
          <h2
            className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.08em] uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span
              className="inline-block h-3.5 w-[3px] shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            Scegli icona
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scelta icona"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="relative mb-3 shrink-0">
          <Search
            size={15}
            strokeWidth={1.5}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            data-category-icon-search
            aria-label="Cerca icona"
            placeholder="Cerca icona (es. casa, sport, banca...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="min-h-11 w-full rounded-lg py-2 pr-9 pl-9 text-[13px] sm:min-h-10"
            style={{
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Cancella ricerca"
              className="absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={14} strokeWidth={1.7} />
            </button>
          )}
        </div>

        <div
          data-category-icon-list
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1"
        >
          {resultCount === 0 ? (
            <div className="py-8 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
              Nessuna icona trovata.
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.id} data-icon-group={group.id}>
                <div
                  className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-[3px] shrink-0 rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                  <span>{group.label}</span>
                  <span
                    className="font-normal tracking-normal normal-case"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    ({group.entries.length})
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {group.entries.map(([key, entry]) => {
                    const active = value === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        data-category-icon-option={key}
                        title={entry.label}
                        aria-label={`${entry.label} (${group.label})`}
                        aria-pressed={active}
                        onClick={() => onSelect(key)}
                        className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-center"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                          border: `1px solid ${active ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        <CategoryIcon name={key} size={20} strokeWidth={1.6} />
                        <span
                          className="w-full text-[11px] leading-tight font-medium"
                          style={{
                            color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {entry.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
