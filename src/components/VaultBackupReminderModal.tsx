import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

interface VaultBackupReminderModalProps {
  open: boolean;
  /** Esporta il backup cifrato del caveau. */
  onExportBackup: () => void | Promise<unknown>;
  onClose: () => void;
}

/**
 * ADR-043: promemoria mostrato solo dopo la prima attivazione della Master Password.
 * La checkbox di presa d'atto è obbligatoria; il backup non è obbligatorio.
 */
export const VaultBackupReminderModal: React.FC<VaultBackupReminderModalProps> = ({
  open,
  onExportBackup,
  onClose,
}) => {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose, { closeOnEscape: checked });

  if (!open) return null;

  const handleExport = async () => {
    if (!checked) return;
    onClose();
    await onExportBackup();
  };

  return (
    <div
      data-vault-reminder
      className="fixed inset-0 z-[75] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Password attivata"
        className="m3-sheet-enter w-full max-w-[420px] rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}
      >
        <div className="mb-3 flex items-start gap-3">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--semantic-warning-soft)', color: 'var(--semantic-warning)' }}
            aria-hidden="true"
          >
            <AlertTriangle size={17} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
              Password attivata
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Se dimentichi la password o perdi il dispositivo, senza un backup i dati non sono recuperabili.
            </p>
          </div>
        </div>

        <label
          className="flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <input
            type="checkbox"
            data-vault-reminder-check
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            aria-label="Ho compreso: senza password o backup posso perdere i dati"
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
            style={{ accentColor: 'var(--accent-primary)' }}
          />
          <span className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Ho compreso: senza password o backup posso perdere i dati.
          </span>
        </label>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            data-vault-reminder-export
            onClick={handleExport}
            disabled={!checked}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
            style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
          >
            <Download size={13} strokeWidth={1.8} />
            Esporta backup
          </button>
          <button
            type="button"
            data-vault-reminder-ack
            onClick={onClose}
            disabled={!checked}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
            style={{ backgroundColor: 'var(--semantic-positive-fill)', color: 'var(--on-accent)' }}
          >
            Ho capito
          </button>
        </div>
      </div>
    </div>
  );
};
