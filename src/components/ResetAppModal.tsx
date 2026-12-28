import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

interface ResetAppModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * ADR-043: bottom sheet di conferma per `Reset totale app`.
 * Checkbox obbligatoria cliccabile su tutta la riga; `Annulla` a sinistra,
 * `Conferma reset` rosso a destra. Renderizzata in portal su document.body
 * così non risente di trasformazioni/overflow della vista Impostazioni.
 */
export const ResetAppModal: React.FC<ResetAppModalProps> = ({ open, onCancel, onConfirm }) => {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onCancel);

  if (!open) return null;

  return createPortal(
    <div
      data-reset-app-modal
      className="fixed inset-0 z-[75] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label="Reset totale app"
        className="m3-sheet-enter w-full max-w-[420px] rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full sm:hidden" style={{ backgroundColor: 'var(--border-strong)' }} />

        <div className="mb-4 flex items-start gap-3">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
            aria-hidden="true"
          >
            <AlertTriangle size={17} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
              Reset totale app
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Verranno eliminati tutti i dati dell’app: movimenti, conti, categorie, pianificate, investimenti, Cestino e
              preferenze. La Master Password resta attiva. L’operazione non può essere annullata.
            </p>
          </div>
        </div>

        <label
          data-reset-app-check-row
          className="flex min-h-12 w-full cursor-pointer items-start gap-3 rounded-xl px-3.5 py-3 transition-colors active:bg-[var(--bg-elevated)]"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <input
            type="checkbox"
            data-reset-app-check
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            aria-label="Ho compreso: tutti i dati verranno eliminati definitivamente"
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer"
            style={{ accentColor: 'var(--semantic-negative)' }}
          />
          <span className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Ho compreso: tutti i dati verranno eliminati definitivamente.
          </span>
        </label>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            data-reset-cancel
            onClick={onCancel}
            className="m3-pressable inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
            style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
          >
            Annulla
          </button>
          <button
            type="button"
            data-reset-confirm
            onClick={onConfirm}
            disabled={!checked}
            className="m3-pressable inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
            style={{ backgroundColor: 'var(--semantic-negative-fill)', color: 'var(--on-accent)' }}
          >
            Conferma reset
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
