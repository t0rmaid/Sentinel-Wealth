import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Lock, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';

interface VaultLockScreenProps {
  /** Verifica la password e prepara lo stato; restituisce `null` se corretta, altrimenti il messaggio di errore. */
  onSubmit: (password: string) => Promise<string | null>;
  /** Chiamato al termine dell'animazione di sblocco per entrare nell'app. */
  onUnlocked: () => void;
  /** ADR-047: ripristina un backup `.vault` senza conoscere la password corrente. */
  onRestoreBackup?: (bytes: Uint8Array) => Promise<string | null>;
  /** ADR-047: azzera il caveau locale dopo conferma esplicita. */
  onWipeVault?: () => Promise<string | null>;
}

type LockPhase = 'idle' | 'checking' | 'success';

/**
 * ADR-043: schermata di sblocco mostrata all'avvio (o dopo "Blocca ora")
 * quando il caveau è cifrato con Master Password.
 * ADR-047: consente anche di ripristinare un backup o azzerare i dati con conferma.
 */
export const VaultLockScreen: React.FC<VaultLockScreenProps> = ({
  onSubmit,
  onUnlocked,
  onRestoreBackup,
  onWipeVault,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phase, setPhase] = useState<LockPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [wipeChecked, setWipeChecked] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [wipeError, setWipeError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const successTimerRef = useRef<number | null>(null);

  const busy = phase !== 'idle' || restoring || wiping;
  const success = phase === 'success';

  useEffect(
    () => () => {
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    },
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) {
      setError('Inserisci la password.');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setRestoreError(null);
    setWipeError(null);
    setPhase('checking');
    try {
      const err = await onSubmit(password);
      if (err) {
        setError(err);
        setPassword('');
        setPhase('idle');
        window.setTimeout(() => inputRef.current?.focus(), 0);
        return;
      }
      setPhase('success');
      const reduceMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      successTimerRef.current = window.setTimeout(() => {
        successTimerRef.current = null;
        onUnlocked();
      }, reduceMotion ? 250 : 700);
    } catch {
      setError('Impossibile sbloccare il caveau.');
      setPassword('');
      setPhase('idle');
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const syncCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const on = typeof e.getModifierState === 'function' && e.getModifierState('CapsLock');
    setCapsLockOn(Boolean(on));
  };

  const handlePickBackup = () => {
    if (busy || !onRestoreBackup) return;
    setRestoreError(null);
    setWipeError(null);
    setError(null);
    fileInputRef.current?.click();
  };

  const handleBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onRestoreBackup || busy) return;
    setRestoring(true);
    setRestoreError(null);
    setError(null);
    try {
      const buffer = await file.arrayBuffer();
      const err = await onRestoreBackup(new Uint8Array(buffer));
      if (err) setRestoreError(err);
    } catch {
      setRestoreError('Impossibile leggere il file di backup.');
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmWipe = async () => {
    if (wiping || !wipeChecked || !onWipeVault) return;
    setWiping(true);
    setWipeError(null);
    setRestoreError(null);
    try {
      const err = await onWipeVault();
      if (err) {
        setWipeError(err);
        setConfirmWipeOpen(false);
        setWipeChecked(false);
      }
      // In caso di successo l'App sostituisce questa schermata con il nuovo caveau.
    } catch {
      setWipeError('Impossibile azzerare il caveau. Riprova.');
      setConfirmWipeOpen(false);
      setWipeChecked(false);
    } finally {
      setWiping(false);
    }
  };

  return (
    <>
      <div
        data-vault-lock-screen
        data-vault-phase={phase}
        className="flex min-h-screen w-full items-center justify-center p-4"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div
          className="m3-sheet-enter max-h-[calc(100dvh-2rem)] w-full max-w-[400px] overflow-y-auto overscroll-contain rounded-[22px] p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          }}
        >
          {/* Scudo (o spunta) + titolo in linea */}
          <div className="flex items-center gap-3">
            <span
              data-vault-state-icon
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                phase === 'checking' ? 'vault-lock-pulse' : success ? 'vault-success-pop' : ''
              }`}
              style={{
                backgroundColor: success ? 'var(--semantic-positive-soft)' : 'var(--accent-soft)',
                color: success ? 'var(--semantic-positive)' : 'var(--accent-primary)',
                transition:
                  'background-color 220ms var(--ease-standard), color 220ms var(--ease-standard)',
              }}
              aria-hidden="true"
            >
              {success ? (
                <Check size={22} strokeWidth={2.1} className="vault-check-in" />
              ) : (
                <ShieldCheck size={24} strokeWidth={1.6} />
              )}
            </span>
            <h1
              className="min-w-0 text-[21px] leading-tight font-semibold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {success ? 'Caveau sbloccato' : 'Caveau bloccato'}
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-3" noValidate>
            <div>
              <p className="mb-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {phase === 'checking'
                  ? 'Verifica della password…'
                  : success
                  ? 'Accesso in corso…'
                  : 'Inserisci la Master Password per proseguire.'}
              </p>
              <div className="relative">
                <input
                  ref={inputRef}
                  id="vault-lock-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={syncCapsLock}
                  onKeyUp={syncCapsLock}
                  onBlur={() => setCapsLockOn(false)}
                  aria-label="Password"
                  autoComplete="current-password"
                  autoFocus
                  disabled={busy}
                  placeholder="Inserisci la password"
                  className="min-h-11 w-full rounded-xl py-2.5 pr-12 pl-3 text-sm focus:outline-none disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: `1px solid ${error ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                  aria-pressed={showPassword}
                  disabled={busy}
                  className="absolute top-1/2 right-0.5 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showPassword ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
                </button>
              </div>
              {capsLockOn && !busy && (
                <div
                  data-capslock-warning
                  role="status"
                  className="mt-1.5 text-[11px] font-medium"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  Blocco maiuscole attivo
                </div>
              )}
            </div>

            {error && (
              <div
                data-vault-lock-error
                role="alert"
                className="rounded-xl px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
              >
                {error}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                data-vault-unlock
                disabled={busy}
                className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:cursor-wait"
                style={{
                  backgroundColor: success ? 'var(--semantic-positive-fill)' : 'var(--accent-fill)',
                  color: 'var(--on-accent)',
                  transition: 'background-color 220ms var(--ease-standard)',
                }}
              >
                {success ? (
                  <Check size={15} strokeWidth={2} />
                ) : (
                  <Lock size={15} strokeWidth={1.7} />
                )}
                {success ? 'Sbloccato' : phase === 'checking' ? 'Sblocco…' : 'Sblocca'}
              </button>
            </div>
          </form>

          <div
            data-vault-forgot-note
            className="mt-4 flex items-stretch gap-2.5"
            role="note"
          >
            <span
              aria-hidden="true"
              className="w-[3px] shrink-0 rounded-full"
              style={{ backgroundColor: 'var(--semantic-warning)' }}
            />
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              La password non è recuperabile. Puoi ripristinare un backup con una password conosciuta oppure azzerare i
              dati.
            </p>
          </div>

          {(onRestoreBackup || onWipeVault) && (
            <div className="hairline-t mt-4 space-y-2 pt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".vault,application/octet-stream"
                tabIndex={-1}
                aria-hidden="true"
                data-vault-restore-input
                className="hidden"
                onChange={(e) => void handleBackupFile(e)}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {onRestoreBackup && (
                  <button
                    type="button"
                    data-vault-restore
                    onClick={handlePickBackup}
                    disabled={busy}
                    className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
                    style={{
                      color: 'var(--accent-primary)',
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <Upload size={14} strokeWidth={1.7} />
                    {restoring ? 'Ripristino…' : 'Ripristina backup'}
                  </button>
                )}
                {onWipeVault && (
                  <button
                    type="button"
                    data-vault-wipe
                    onClick={() => {
                      setWipeChecked(false);
                      setWipeError(null);
                      setConfirmWipeOpen(true);
                    }}
                    disabled={busy}
                    className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
                    style={{
                      color: 'var(--semantic-negative)',
                      border: '1px solid var(--semantic-negative)',
                      backgroundColor: 'transparent',
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.7} />
                    Azzera dati
                  </button>
                )}
              </div>
              {restoreError && (
                <div
                  role="alert"
                  data-vault-restore-error
                  className="rounded-xl px-3 py-2 text-xs font-medium"
                  style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
                >
                  {restoreError}
                </div>
              )}
              {wipeError && (
                <div
                  role="alert"
                  data-vault-wipe-error
                  className="rounded-xl px-3 py-2 text-xs font-medium"
                  style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
                >
                  {wipeError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmWipeOpen}
        title="Azzerare tutti i dati?"
        description="Verranno eliminati il caveau cifrato e tutti i dati locali, compresa la Master Password. Potrai poi ripristinare un backup .vault o iniziare da zero. L’operazione non può essere annullata."
        confirmLabel={wiping ? 'Azzeramento…' : 'Conferma azzeramento'}
        confirmDisabled={!wipeChecked || wiping}
        busy={wiping}
        tone="danger"
        onConfirm={() => void handleConfirmWipe()}
        onCancel={() => {
          if (!wiping) setConfirmWipeOpen(false);
        }}
      >
        <label
          className="flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <input
            type="checkbox"
            data-vault-wipe-check
            checked={wipeChecked}
            onChange={(e) => setWipeChecked(e.target.checked)}
            disabled={wiping}
            aria-label="Ho compreso: tutti i dati locali verranno eliminati definitivamente"
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
            style={{ accentColor: 'var(--semantic-negative)' }}
          />
          <span className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Ho compreso: tutti i dati locali e la Master Password verranno eliminati definitivamente.
          </span>
        </label>
      </ConfirmDialog>
    </>
  );
};
