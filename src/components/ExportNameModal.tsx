import React, { useEffect, useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  BACKUP_EXTENSION,
  resolveManualExportFilename,
  type BackupKind,
} from '../utils/backupNaming';

interface ExportNameModalProps {
  open: boolean;
  kind: BackupKind;
  onClose: () => void;
  /** Riceve il nome personalizzato grezzo (vuoto = nome automatico con data/ora). */
  onConfirm: (customName: string) => void;
}

/**
 * ADR-060: modale per il nome file facoltativo degli export manuali
 * (`Esporta DB` → `.vault`, `Esporta investimenti` → `.json`).
 * Anteprima dal vivo del nome finale, validazione inline, mobile bottom sheet.
 */
export const ExportNameModal: React.FC<ExportNameModalProps> = ({
  open,
  kind,
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState('');
  const [previewDate, setPreviewDate] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!open) return;
    setName('');
    setPreviewDate(new Date());
  }, [open, kind]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  const resolution = useMemo(
    () => resolveManualExportFilename(name, kind, previewDate),
    [name, kind, previewDate]
  );

  if (!open) return null;

  const isVault = kind === 'vault';
  const title = isVault ? 'Esporta database' : 'Esporta investimenti';
  const ext = BACKUP_EXTENSION[kind];
  const description = isVault
    ? 'Backup completo di conti, movimenti, categorie e investimenti.'
    : 'File JSON con broker e strumenti.';
  const placeholder = isVault ? 'es. backup-gennaio' : 'es. investimenti-gennaio';
  const inputId = 'export-name-input';
  const previewId = 'export-name-preview';
  const errorId = 'export-name-error';
  const error = resolution.ok ? null : resolution.error;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolution.ok) return;
    onConfirm(name.trim());
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-end p-0 sm:items-center sm:justify-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-export-name-modal={kind}
        className="m3-sheet-enter flex max-h-[90dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2.5 pb-5 outline-none sm:max-h-[88dvh] sm:rounded-[20px] sm:p-6"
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

        <div className="hairline-b mb-4 flex shrink-0 items-center justify-between gap-2 pb-3">
          <h2
            className="flex min-w-0 items-center gap-2 text-xs font-semibold tracking-[0.1em] uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span
              className="inline-block h-3.5 w-[3px] shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              aria-hidden="true"
            />
            <span className="truncate">{title}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-8 sm:w-8"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-0.5">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {description}
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Nome file <span className="font-normal" style={{ color: 'var(--text-muted)' }}>(facoltativo)</span>
            </label>
            <div className="relative">
              <input
                id={inputId}
                data-export-name-input
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={placeholder}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${errorId} ${previewId}` : previewId}
                className="min-h-[46px] w-full px-3.5 py-2.5 pr-[62px] text-sm sm:min-h-11 sm:px-3 sm:py-2"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: `1px solid ${error ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {ext}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Lascia vuoto per usare il nome con data e ora. Se scrivi un nome, l’estensione{' '}
              <span className="tabular-nums">{ext}</span> viene aggiunta automaticamente.
            </p>
          </div>

          <div
            className="space-y-1 rounded-xl px-3.5 py-3"
            style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
          >
            <div
              className="text-[11px] font-medium tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              File di destinazione
            </div>
            <div
              id={previewId}
              data-export-name-preview
              className="text-xs font-medium break-all"
              style={{ color: resolution.ok ? 'var(--text-primary)' : 'var(--text-muted)' }}
            >
              {resolution.ok ? resolution.filename : '—'}
            </div>
          </div>

          {error && (
            <div
              id={errorId}
              role="alert"
              data-export-name-error
              className="text-xs font-medium"
              style={{ color: 'var(--semantic-negative)' }}
            >
              {error}
            </div>
          )}

          <div className="hairline-t flex shrink-0 items-center justify-end gap-2 pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="m3-pressable min-h-11 cursor-pointer rounded-xl px-3.5 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Annulla
            </button>
            <button
              type="submit"
              data-export-name-confirm
              disabled={!resolution.ok}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9 sm:px-4 sm:text-xs sm:font-medium"
              style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              <Download size={14} strokeWidth={1.75} />
              Esporta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
