import React from 'react';
import { createPortal } from 'react-dom';
import { Building2, Check, X } from 'lucide-react';
import { BANK_INSTITUTION_OPTIONS, normalizeInstitutionLabel, resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';
import { useModalA11y } from '../hooks/useModalA11y';

interface InstitutionPickerModalProps {
  open: boolean;
  value: string;
  onSelect: (institution: string) => void;
  onClose: () => void;
}

/** ADR-068: scelta fornitore conto in modale (niente dropdown durante la digitazione). */
export const InstitutionPickerModal: React.FC<InstitutionPickerModalProps> = ({
  open,
  value,
  onSelect,
  onClose,
}) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;

  const current = normalizeInstitutionLabel(value.trim());
  const known = BANK_INSTITUTION_OPTIONS;
  const extra = current && !known.some((opt) => opt.toLowerCase() === current.toLowerCase()) ? [current] : [];
  const options = [...extra, ...known].sort((a, b) =>
    a.localeCompare(b, 'it', { sensitivity: 'base' })
  );

  return createPortal(
    <div
      data-institution-picker
      className="fixed inset-0 z-[75] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Scegli fornitore conto"
        className="m3-sheet-enter flex max-h-[84dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-5 outline-none sm:max-h-[80dvh] sm:rounded-[20px] sm:p-6"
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
            Fornitore conto
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scelta fornitore conto"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-0.5">
          <button
            type="button"
            data-institution-option="none"
            onClick={() => onSelect('')}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
            style={{
              backgroundColor: !current ? 'var(--accent-soft)' : 'transparent',
              color: !current ? 'var(--accent-primary)' : 'var(--text-primary)',
            }}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
              >
                <Building2 size={16} strokeWidth={1.5} />
              </span>
              <span className="truncate text-sm font-medium">Nessuna banca</span>
            </span>
            {!current && <Check size={16} strokeWidth={2} className="shrink-0" />}
          </button>

          {options.map((opt) => {
            const logoId = resolveBankLogoId(opt);
            const selected = current.toLowerCase() === opt.toLowerCase();
            return (
              <button
                key={opt}
                type="button"
                data-institution-option={opt}
                onClick={() => onSelect(opt)}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                style={{
                  backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                  color: selected ? 'var(--accent-primary)' : 'var(--text-primary)',
                }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      color: selected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {logoId ? <BankLogo id={logoId} size={18} labeled={false} /> : <Building2 size={16} strokeWidth={1.5} />}
                  </span>
                  <span className="truncate text-sm font-medium">{opt}</span>
                </span>
                {selected && <Check size={16} strokeWidth={2} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};
