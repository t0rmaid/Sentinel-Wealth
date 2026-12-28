import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { VaultBackupReminderModal } from './VaultBackupReminderModal';
import { PickerSelect } from './PickerSelect';
import { AUTO_LOCK_OPTIONS, normalizeAutoLockMinutes } from '../utils/autoLock';

export interface VaultSecuritySectionProps {
  /** ADR-043: `true` quando il caveau è cifrato con una Master Password. */
  encrypted: boolean;
  /** ADR-043: minuti di inattività prima del blocco automatico (0 = mai). */
  autoLockMinutes: number;
  onChangeAutoLockMinutes: (minutes: number) => void;
  /** Esporta un backup cifrato del caveau (usato dal promemoria post-attivazione). */
  onExportBackup: () => void | Promise<unknown>;
  onEnable: (password: string) => Promise<void>;
  onChangePassword: (currentPassword: string, nextPassword: string) => Promise<void>;
  onDisable: (currentPassword: string) => Promise<void>;
  onLock: () => void | Promise<void>;
  /** ADR-065: toggle Android per anteprime multitasking e screenshot (default OFF = FLAG_SECURE). */
  taskSwitcherPreviewsSupported?: boolean;
  allowTaskSwitcherPreviews?: boolean;
  onToggleTaskSwitcherPreviews?: () => void;
}

interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: '', color: 'var(--text-muted)' };
  let variety = 0;
  if (/[a-z]/.test(password)) variety++;
  if (/[A-Z]/.test(password)) variety++;
  if (/\d/.test(password)) variety++;
  if (/[^A-Za-z0-9]/.test(password)) variety++;
  if (password.length < 8) {
    return { score: 1, label: 'Troppo corta (min. 8 caratteri)', color: 'var(--semantic-negative)' };
  }
  if (password.length >= 12 && variety >= 3) {
    return { score: 4, label: 'Forte', color: 'var(--semantic-positive)' };
  }
  if (password.length >= 10 && variety >= 2) {
    return { score: 3, label: 'Buona', color: 'var(--semantic-positive)' };
  }
  if ((password.length >= 10 && variety >= 1) || (password.length >= 8 && variety >= 3)) {
    return { score: 3, label: 'Buona', color: 'var(--semantic-positive)' };
  }
  return { score: 2, label: 'Media', color: 'var(--semantic-warning)' };
}

const inputStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  color: 'var(--text-primary)',
};

const PasswordField: React.FC<{
  id: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder: string;
  autoComplete?: string;
  show: boolean;
  onToggleShow: () => void;
  disabled?: boolean;
}> = ({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder,
  autoComplete = 'new-password',
  show,
  onToggleShow,
  disabled = false,
}) => {
  const [capsLockOn, setCapsLockOn] = useState(false);
  const syncCapsLock = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const on = typeof e.getModifierState === 'function' && e.getModifierState('CapsLock');
    setCapsLockOn(Boolean(on));
  };
  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={syncCapsLock}
          onKeyUp={syncCapsLock}
          onBlur={() => setCapsLockOn(false)}
          aria-label={ariaLabel}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          className="min-h-11 w-full rounded-xl py-2.5 pr-12 pl-3 text-sm focus:outline-none disabled:opacity-60"
          style={inputStyle}
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? `Nascondi ${ariaLabel}` : `Mostra ${ariaLabel}`}
          className="absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
          style={{ color: 'var(--text-muted)' }}
        >
          {show ? <EyeOff size={15} strokeWidth={1.5} /> : <Eye size={15} strokeWidth={1.5} />}
        </button>
      </div>
      {capsLockOn && !disabled && (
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
  );
};

const ErrorLine: React.FC<{ error: string | null; kind: string }> = ({ error, kind }) =>
  error ? (
    <div
      data-vault-error={kind}
      role="alert"
      className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
      style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
    >
      <AlertTriangle size={13} strokeWidth={1.75} className="shrink-0" />
      <span>{error}</span>
    </div>
  ) : null;

const StrengthMeter: React.FC<{ password: string }> = ({ password }) => {
  if (!password) return null;
  const strength = getPasswordStrength(password);
  const segments = [1, 2, 3, 4];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        {segments.map((n) => (
          <span
            key={n}
            className="h-1.5 flex-1 rounded-full transition-colors"
            style={{
              backgroundColor: n <= strength.score ? strength.color : 'var(--bg-elevated)',
            }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span style={{ color: 'var(--text-muted)' }}>Forza password</span>
        <span data-password-strength className="font-semibold" style={{ color: strength.color }}>
          {strength.label}
        </span>
      </div>
    </div>
  );
};

/**
 * ADR-043: sezione `Impostazioni → Sicurezza` per attivare, cambiare o disattivare
 * la Master Password del caveau (AES-256-GCM + PBKDF2-SHA256).
 */
export const VaultSecuritySection: React.FC<VaultSecuritySectionProps> = ({
  encrypted,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onExportBackup,
  onEnable,
  onChangePassword,
  onDisable,
  onLock,
  taskSwitcherPreviewsSupported = false,
  allowTaskSwitcherPreviews = false,
  onToggleTaskSwitcherPreviews,
}) => {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [enablePassword, setEnablePassword] = useState('');
  const [enableConfirm, setEnableConfirm] = useState('');
  const [showEnable, setShowEnable] = useState(false);
  const [enableError, setEnableError] = useState<string | null>(null);
  const [enableBusy, setEnableBusy] = useState(false);

  const [changeCurrent, setChangeCurrent] = useState('');
  const [changeNew, setChangeNew] = useState('');
  const [changeConfirm, setChangeConfirm] = useState('');
  const [showChangeCurrent, setShowChangeCurrent] = useState(false);
  const [showChangeNew, setShowChangeNew] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [changeBusy, setChangeBusy] = useState(false);

  const [disableCurrent, setDisableCurrent] = useState('');
  const [showDisable, setShowDisable] = useState(false);
  const [disableError, setDisableError] = useState<string | null>(null);
  const [disableBusy, setDisableBusy] = useState(false);
  const [confirmDisableOpen, setConfirmDisableOpen] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);

  useEffect(() => {
    setEnablePassword('');
    setEnableConfirm('');
    setEnableError(null);
    setShowEnable(false);
    setChangeCurrent('');
    setChangeNew('');
    setChangeConfirm('');
    setChangeError(null);
    setShowChangeCurrent(false);
    setShowChangeNew(false);
    setDisableCurrent('');
    setDisableError(null);
    setShowDisable(false);
    setConfirmDisableOpen(false);
  }, [encrypted]);

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enableBusy) return;
    setEnableError(null);
    if (enablePassword.length < 8) {
      setEnableError('La password deve avere almeno 8 caratteri.');
      return;
    }
    if (enablePassword !== enableConfirm) {
      setEnableError('Le due password non coincidono.');
      return;
    }
    setEnableBusy(true);
    try {
      await onEnable(enablePassword);
      setEnablePassword('');
      setEnableConfirm('');
      setShowEnable(false);
      setReminderOpen(true);
    } catch (err) {
      setEnableError(err instanceof Error ? err.message : 'Impossibile attivare la password.');
    } finally {
      setEnableBusy(false);
    }
  };

  const handleChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (changeBusy) return;
    setChangeError(null);
    if (!changeCurrent) {
      setChangeError('Inserisci la password attuale.');
      return;
    }
    if (changeNew.length < 8) {
      setChangeError('La nuova password deve avere almeno 8 caratteri.');
      return;
    }
    if (changeNew !== changeConfirm) {
      setChangeError('Le due nuove password non coincidono.');
      return;
    }
    setChangeBusy(true);
    try {
      await onChangePassword(changeCurrent, changeNew);
      setChangeCurrent('');
      setChangeNew('');
      setChangeConfirm('');
      setShowChangeCurrent(false);
      setShowChangeNew(false);
    } catch (err) {
      setChangeError(err instanceof Error ? err.message : 'Impossibile cambiare la password.');
    } finally {
      setChangeBusy(false);
    }
  };

  const requestDisable = () => {
    setDisableError(null);
    if (!disableCurrent) {
      setDisableError('Inserisci la password attuale per disattivarla.');
      return;
    }
    setConfirmDisableOpen(true);
  };

  const confirmDisable = async () => {
    if (disableBusy) return;
    setDisableBusy(true);
    setDisableError(null);
    try {
      await onDisable(disableCurrent);
      setDisableCurrent('');
      setShowDisable(false);
      setConfirmDisableOpen(false);
    } catch (err) {
      setDisableError(err instanceof Error ? err.message : 'Impossibile disattivare la password.');
      setConfirmDisableOpen(false);
    } finally {
      setDisableBusy(false);
    }
  };

  const handleLock = async () => {
    if (lockBusy) return;
    setLockBusy(true);
    try {
      await onLock();
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <section data-vault-security className="space-y-6">
      {/* Stato del caveau: badge accanto al titolo, azioni a destra */}
      <div
        className="rounded-2xl p-4 sm:p-5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: `1px solid ${encrypted ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9"
              style={{
                backgroundColor: encrypted ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: encrypted ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
              aria-hidden="true"
            >
              {encrypted ? <ShieldCheck size={17} strokeWidth={1.6} /> : <ShieldOff size={17} strokeWidth={1.6} />}
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-[15px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
                Master Password
              </h2>
              <span
                data-vault-status={encrypted ? 'on' : 'off'}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] leading-none font-semibold tracking-wider uppercase"
                style={{
                  backgroundColor: encrypted ? 'var(--semantic-positive-soft)' : 'var(--bg-canvas)',
                  color: encrypted ? 'var(--semantic-positive)' : 'var(--text-muted)',
                  border: `1px solid ${encrypted ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                }}
              >
                {encrypted ? (
                  <Lock size={10} strokeWidth={1.9} />
                ) : (
                  <ShieldOff size={10} strokeWidth={1.9} />
                )}
                {encrypted ? 'Attiva' : 'Non attiva'}
              </span>
            </div>
          </div>

          {encrypted && (
            <button
              type="button"
              data-vault-lock-button
              onClick={handleLock}
              disabled={lockBusy}
              title="Blocca ora il caveau"
              className="m3-pressable ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-60 sm:min-h-9 sm:px-4 sm:py-1.5"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              <Lock size={13} strokeWidth={1.7} />
              {lockBusy ? 'Blocco…' : 'Blocca ora'}
            </button>
          )}
        </div>

        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {encrypted
            ? 'Database e backup sono protetti con AES-256-GCM.'
            : 'Database in chiaro su questo dispositivo. Attiva una password per cifrarlo con AES-256-GCM.'}
        </p>

        <div
          className="mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
        >
          <AlertTriangle size={13} strokeWidth={1.6} className="mt-0.5 shrink-0" style={{ color: 'var(--semantic-warning)' }} />
          <span>
            Se dimentichi la password i dati cifrati <strong style={{ color: 'var(--text-primary)' }}>non sono recuperabili</strong>. Esporta un backup.
          </span>
        </div>

        {encrypted && (
          <div
            className="mt-3 flex items-center justify-between gap-3 pt-3"
            style={{ borderTop: '1px solid var(--border-hairline)' }}
          >
            <label htmlFor="vault-auto-lock" className="min-w-0">
              <span className="block text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                Blocco automatico
              </span>
              <span className="block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Dopo inattività o in background
              </span>
            </label>
            <PickerSelect
              id="vault-auto-lock"
              dataAttrs={{ 'data-auto-lock-select': '' }}
              ariaLabel="Blocco automatico"
              title="Blocco automatico"
              className="w-[152px] shrink-0"
              value={String(normalizeAutoLockMinutes(autoLockMinutes))}
              onChange={(v) => onChangeAutoLockMinutes(normalizeAutoLockMinutes(v))}
              options={AUTO_LOCK_OPTIONS.map((opt) => ({
                value: String(opt.value),
                label: opt.label,
              }))}
              triggerClassName="min-h-11 w-full px-3 py-2 text-xs font-medium sm:min-h-9 sm:px-2.5 sm:py-1.5"
              triggerStyle={{
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        )}
      </div>

      {/* ADR-065: opzione Android anteprime multitasking (default OFF = FLAG_SECURE attivo) */}
      {taskSwitcherPreviewsSupported && (
        <div
          data-task-switcher-preview-section
          className="rounded-2xl p-4 sm:p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Anteprime multitasking
              </h3>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Di default l’app blocca screenshot e anteprime nell’elenco delle app recenti. Attivando
                questa opzione l’app può comparire nell’anteprima multitasking e consentire gli screenshot.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowTaskSwitcherPreviews}
              aria-label="Consenti anteprime multitasking"
              data-task-switcher-previews-toggle
              onClick={onToggleTaskSwitcherPreviews}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl"
            >
              <span
                aria-hidden="true"
                className="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors"
                style={{
                  backgroundColor: allowTaskSwitcherPreviews ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                  borderColor: allowTaskSwitcherPreviews ? 'var(--accent-primary)' : 'var(--border-strong)',
                }}
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
                  style={{
                    backgroundColor: allowTaskSwitcherPreviews ? '#F8FAFC' : 'var(--text-secondary)',
                    transform: allowTaskSwitcherPreviews ? 'translateX(17px)' : 'translateX(2px)',
                  }}
                />
              </span>
            </button>
          </div>
          <div
            className="mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
            style={{
              backgroundColor: allowTaskSwitcherPreviews
                ? 'var(--semantic-warning-soft)'
                : 'var(--bg-canvas)',
              color: 'var(--text-secondary)',
            }}
          >
            <AlertTriangle
              size={13}
              strokeWidth={1.6}
              className="mt-0.5 shrink-0"
              style={{
                color: allowTaskSwitcherPreviews ? 'var(--semantic-warning)' : 'var(--text-muted)',
              }}
            />
            <span>
              {allowTaskSwitcherPreviews
                ? 'Anteprime e screenshot visibili: chi guarda il multitasking o riceve uno screenshot può vedere i contenuti dell’app.'
                : 'Protezione attiva: anteprime nell’elenco app recenti e screenshot sono bloccati.'}
            </span>
          </div>
        </div>
      )}

      {/* Attivazione password */}
      {!encrypted && (
        <form onSubmit={handleEnable} className="hairline-t space-y-4 pt-6" noValidate>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Attiva la protezione
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Minimo 8 caratteri · la password non viene salvata
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="vault-enable-password"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Nuova password
              </label>
              <PasswordField
                id="vault-enable-password"
                value={enablePassword}
                onChange={(v) => {
                  setEnablePassword(v);
                  if (enableError) setEnableError(null);
                }}
                ariaLabel="Nuova password"
                placeholder="Almeno 8 caratteri"
                show={showEnable}
                onToggleShow={() => setShowEnable((s) => !s)}
                disabled={enableBusy}
              />
            </div>
            <div>
              <label
                htmlFor="vault-enable-confirm"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Conferma password
              </label>
              <PasswordField
                id="vault-enable-confirm"
                value={enableConfirm}
                onChange={(v) => {
                  setEnableConfirm(v);
                  if (enableError) setEnableError(null);
                }}
                ariaLabel="Conferma password"
                placeholder="Ripeti la password"
                show={showEnable}
                onToggleShow={() => setShowEnable((s) => !s)}
                disabled={enableBusy}
              />
            </div>
          </div>

          <StrengthMeter password={enablePassword} />
          <ErrorLine error={enableError} kind="enable" />

          <div className="flex justify-end">
            <button
              type="submit"
              data-vault-enable-button
              disabled={enableBusy}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 sm:min-h-9 sm:py-1.5"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              <KeyRound size={14} strokeWidth={1.7} />
              {enableBusy ? 'Cifratura in corso…' : 'Attiva password'}
            </button>
          </div>
        </form>
      )}

      {/* Cambio password */}
      {encrypted && (
        <form onSubmit={handleChange} className="hairline-t space-y-4 pt-6" noValidate>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Cambia password
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Sostituisce subito la password attuale
            </span>
          </div>

          <div>
            <label
              htmlFor="vault-change-current"
              className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Password attuale
            </label>
            <PasswordField
              id="vault-change-current"
              value={changeCurrent}
              onChange={(v) => {
                setChangeCurrent(v);
                if (changeError) setChangeError(null);
              }}
              ariaLabel="Password attuale"
              placeholder="Password attuale"
              autoComplete="current-password"
              show={showChangeCurrent}
              onToggleShow={() => setShowChangeCurrent((s) => !s)}
              disabled={changeBusy}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="vault-change-new"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Nuova password
              </label>
              <PasswordField
                id="vault-change-new"
                value={changeNew}
                onChange={(v) => {
                  setChangeNew(v);
                  if (changeError) setChangeError(null);
                }}
                ariaLabel="Nuova password"
                placeholder="Almeno 8 caratteri"
                show={showChangeNew}
                onToggleShow={() => setShowChangeNew((s) => !s)}
                disabled={changeBusy}
              />
            </div>
            <div>
              <label
                htmlFor="vault-change-confirm"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Conferma nuova password
              </label>
              <PasswordField
                id="vault-change-confirm"
                value={changeConfirm}
                onChange={(v) => {
                  setChangeConfirm(v);
                  if (changeError) setChangeError(null);
                }}
                ariaLabel="Conferma nuova password"
                placeholder="Ripeti la nuova password"
                show={showChangeNew}
                onToggleShow={() => setShowChangeNew((s) => !s)}
                disabled={changeBusy}
              />
            </div>
          </div>

          <StrengthMeter password={changeNew} />
          <ErrorLine error={changeError} kind="change" />

          <div className="flex justify-end">
            <button
              type="submit"
              data-vault-change-button
              disabled={changeBusy}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 sm:min-h-9 sm:py-1.5"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              <KeyRound size={14} strokeWidth={1.7} />
              {changeBusy ? 'Aggiornamento…' : 'Cambia password'}
            </button>
          </div>
        </form>
      )}

      {/* Disattivazione password */}
      {encrypted && (
        <div className="hairline-t space-y-4 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Disattiva password
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Il database tornerà salvato in chiaro su questo dispositivo
            </span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="vault-disable-current"
                className="mb-1.5 block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Password attuale
              </label>
              <PasswordField
                id="vault-disable-current"
                value={disableCurrent}
                onChange={(v) => {
                  setDisableCurrent(v);
                  if (disableError) setDisableError(null);
                }}
                ariaLabel="Password attuale (disattiva)"
                placeholder="Inserisci la password attuale"
                autoComplete="current-password"
                show={showDisable}
                onToggleShow={() => setShowDisable((s) => !s)}
                disabled={disableBusy}
              />
            </div>
            <button
              type="button"
              data-vault-disable-button
              onClick={requestDisable}
              disabled={disableBusy}
              className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 self-end rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 sm:min-h-9 sm:py-1.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--semantic-negative)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <ShieldOff size={14} strokeWidth={1.7} />
              {disableBusy ? 'Disattivazione…' : 'Disattiva password'}
            </button>
          </div>

          <ErrorLine error={disableError} kind="disable" />
        </div>
      )}

      <div data-vault-tech-details className="flex items-stretch gap-2.5">
        <span
          aria-hidden="true"
          className="w-[3px] shrink-0 rounded-full"
          style={{ backgroundColor: 'var(--semantic-warning)' }}
        />
        <div className="space-y-0.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <p>AES-256-GCM · PBKDF2-SHA256 600.000 iterazioni · salt 16 byte.</p>
          <p>IV rigenerato a ogni salvataggio; la chiave resta solo in memoria durante la sessione.</p>
        </div>
      </div>

      <VaultBackupReminderModal
        open={reminderOpen}
        onExportBackup={onExportBackup}
        onClose={() => setReminderOpen(false)}
      />

      <ConfirmDialog
        open={confirmDisableOpen}
        title="Disattivare la Master Password?"
        description="Senza password il database verrà salvato in chiaro su questo dispositivo e non sarà più protetto all’apertura. I backup già esportati restano cifrati. Potrai riattivarla in qualsiasi momento."
        confirmLabel="Disattiva password"
        cancelLabel="Annulla"
        tone="danger"
        onConfirm={confirmDisable}
        onCancel={() => {
          if (!disableBusy) setConfirmDisableOpen(false);
        }}
      />
    </section>
  );
};
