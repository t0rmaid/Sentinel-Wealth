import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

interface BackupPasswordModalProps {
  open: boolean;
  busy?: boolean;
  error?: string | null;
  onSubmit: (password: string) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * ADR-043: chiede la password quando si ripristina un backup `.vault` cifrato.
 */
export const BackupPasswordModal: React.FC<BackupPasswordModalProps> = ({
  open,
  busy = false,
  error = null,
  onSubmit,
  onCancel,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setPassword('');
    setShowPassword(false);
    setLocalError(null);
  }, [open]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onCancel, { closeOnEscape: !busy });

  if (!open) return null;

  const displayError = localError ?? error;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) {
      setLocalError('Inserisci la password del backup.');
      inputRef.current?.focus();
      return;
    }
    setLocalError(null);
    await onSubmit(password);
  };

  return (
    <div
      data-backup-password-modal
      className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Backup protetto da password"
        className="m3-sheet-enter max-h-[92dvh] w-full max-w-[400px] overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              aria-hidden="true"
            >
              <KeyRound size={17} strokeWidth={1.6} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
                Backup protetto da password
              </h2>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Inserisci la password usata per cifrare questo backup. Serve solo per decifrarlo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Chiudi"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] disabled:opacity-40 sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
          <div className="relative">
            <input
              ref={inputRef}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (localError) setLocalError(null);
              }}
              aria-label="Password backup"
              autoComplete="off"
              autoFocus
              disabled={busy}
              placeholder="Password del backup"
              className="min-h-11 w-full rounded-xl py-2.5 pr-12 pl-3 text-sm focus:outline-none disabled:opacity-60"
              style={{
                backgroundColor: 'var(--bg-input)',
                border: `1px solid ${displayError ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Nascondi password backup' : 'Mostra password backup'}
              className="absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
              style={{ color: 'var(--text-muted)' }}
            >
              {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
            </button>
          </div>

          {displayError && (
            <div
              data-backup-password-error
              role="alert"
              className="rounded-xl px-3 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
            >
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-50 sm:min-h-9"
              style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
            >
              Annulla
            </button>
            <button
              type="submit"
              data-backup-password-submit
              disabled={busy}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 sm:min-h-9"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              {busy ? 'Decifratura…' : 'Sblocca backup'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
