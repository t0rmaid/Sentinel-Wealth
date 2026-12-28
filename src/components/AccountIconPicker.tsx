import React from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import { useModalA11y } from '../hooks/useModalA11y';

export const ACCOUNT_ICON_OPTIONS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'wallet', label: 'Portafoglio' },
  { key: 'piggy-bank', label: 'Risparmio' },
  { key: 'banknote', label: 'Contanti' },
  { key: 'coins', label: 'Monete' },
  { key: 'landmark', label: 'Banca' },
  { key: 'credit-card', label: 'Carta' },
  { key: 'trending-up', label: 'Investimenti' },
  { key: 'hand-coins', label: 'Entrate' },
  { key: 'receipt', label: 'Spese' },
  { key: 'home', label: 'Casa' },
  { key: 'car', label: 'Auto' },
  { key: 'plane', label: 'Viaggi' },
  { key: 'shield', label: 'Assicurazioni' },
  { key: 'gift', label: 'Regali' },
  { key: 'briefcase', label: 'Lavoro' },
  { key: 'gem', label: 'Gioielli' },
  { key: 'heart', label: 'Personale' },
  { key: 'book', label: 'Studio' },
  { key: 'smartphone', label: 'Digitale' },
  { key: 'shopping-bag', label: 'Shopping' },
];

interface AccountIconPickerProps {
  open: boolean;
  value?: string;
  onSelect: (iconKey: string) => void;
  onClear: () => void;
  onClose: () => void;
}

/** ADR-068: selettore icona personalizzata del conto (include Portafoglio). */
export const AccountIconPicker: React.FC<AccountIconPickerProps> = ({
  open,
  value,
  onSelect,
  onClear,
  onClose,
}) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;

  return createPortal(
    <div
      data-account-icon-picker
      className="fixed inset-0 z-[75] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Scegli icona conto"
        className="m3-sheet-enter flex max-h-[86dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-5 outline-none sm:max-h-[84dvh] sm:rounded-[20px] sm:p-6"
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
        <div className="hairline-b mb-3 flex shrink-0 items-center justify-between gap-2 pb-2.5">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Icona conto
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scelta icona conto"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {ACCOUNT_ICON_OPTIONS.map((opt) => {
              const active = value === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  data-account-icon-option={opt.key}
                  onClick={() => onSelect(opt.key)}
                  className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-center transition-colors hover:bg-[var(--bg-elevated)]"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    border: `1px solid ${active ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                  }}
                >
                  <span className="relative flex h-8 w-8 items-center justify-center">
                    <CategoryIcon name={opt.key} size={20} strokeWidth={1.6} />
                    {active && (
                      <span
                        className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full"
                        style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                      >
                        <Check size={10} strokeWidth={2.4} />
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] leading-tight font-medium">{opt.label}</span>
                </button>
              );
            })}
          </div>
          {value && (
            <button
              type="button"
              data-account-icon-clear
              onClick={onClear}
              className="mt-3 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              Rimuovi icona personalizzata
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
