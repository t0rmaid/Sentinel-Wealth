import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  confirmDisabled?: boolean;
  busy?: boolean;
  secondaryAction?: {
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
  };
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * ADR-033: dialog di conferma riutilizzabile per azioni distruttive (cestinazione,
 * eliminazione definitiva, svuota cestino). Usa role="alertdialog" così non si
 * confonde con le modali role="dialog" sottostanti.
 *
 * ADR-047: focus trap, ripristino focus e Escape gestiti da `useModalA11y`.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = 'Annulla',
  tone = 'danger',
  confirmDisabled = false,
  busy = false,
  secondaryAction,
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onCancel, { closeOnEscape: !busy });

  if (!open) return null;

  const danger = tone === 'danger';

  return createPortal(
    <div
      data-confirm-dialog
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        aria-busy={busy || undefined}
        className="m3-sheet-enter w-full max-w-[400px] rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start gap-3">
          <span
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: danger ? 'var(--bg-elevated)' : 'var(--accent-soft)',
              color: danger ? 'var(--semantic-negative)' : 'var(--accent-primary)',
            }}
            aria-hidden="true"
          >
            <AlertTriangle size={16} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {description}
              </p>
            )}
          </div>
        </div>

        {children}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              disabled={busy}
              className="m3-pressable mr-auto inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
            >
              {secondaryAction.icon}
              {secondaryAction.label}
            </button>
          )}
          <button
            type="button"
            data-confirm-cancel
            onClick={onCancel}
            disabled={busy}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-50"
            style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-confirm-action
            onClick={onConfirm}
            disabled={confirmDisabled || busy}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              backgroundColor: danger ? 'var(--semantic-negative-fill)' : 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
