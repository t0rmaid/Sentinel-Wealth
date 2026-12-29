import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { VaultBackupReminderModal } from './VaultBackupReminderModal';
import { PickerSelect } from './PickerSelect';
import { AUTO_LOCK_OPTIONS, normalizeAutoLockMinutes } from '../utils/autoLock';
import {
  SettingsBadge,
  SettingsButton,
  SettingsCard,
  SettingsNotice,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
  settingsTriggerClass,
  settingsTriggerStyle,
} from './settings/SettingsUI';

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
    <div role="alert" data-vault-error={kind}>
      <SettingsNotice
        tone="negative"
        icon={<AlertTriangle size={14} strokeWidth={1.75} />}
      >
        <span className="font-medium">{error}</span>
      </SettingsNotice>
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
    <>
      <div data-vault-security className="space-y-5 sm:space-y-6">
        {/* Stato del caveau */}
        <SettingsSection
          icon={
            encrypted ? (
              <ShieldCheck size={16} strokeWidth={1.7} />
            ) : (
              <ShieldOff size={16} strokeWidth={1.7} />
            )
          }
          title="Master Password"
          meta={
            <SettingsBadge
              tone={encrypted ? 'positive' : 'neutral'}
              dataAttrs={{ 'data-vault-status': encrypted ? 'on' : 'off' }}
            >
              {encrypted ? (
                <Lock size={10} strokeWidth={1.9} />
              ) : (
                <ShieldOff size={10} strokeWidth={1.9} />
              )}
              {encrypted ? 'Attiva' : 'Non attiva'}
            </SettingsBadge>
          }
        >
          <SettingsCard className="space-y-4 p-4 sm:p-5">
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {encrypted
                ? 'Database e backup cifrati con AES-256-GCM.'
                : 'Database in chiaro: attiva una password per cifrarlo.'}
            </p>

            <SettingsNotice
              tone="warning"
              icon={
                <AlertTriangle
                  size={15}
                  strokeWidth={1.8}
                  style={{ color: 'var(--semantic-warning)' }}
                />
              }
            >
              Password dimenticata = dati{' '}
              <strong style={{ color: 'var(--text-primary)' }}>non recuperabili</strong>. Esporta
              un backup.
            </SettingsNotice>

            {encrypted && (
              <div
                className="flex items-center justify-between gap-3 border-t pt-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <label htmlFor="vault-auto-lock" className="min-w-0">
                  <span
                    className="block text-[14px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Blocco automatico
                  </span>
                  <span className="mt-0.5 block text-[12px]" style={{ color: 'var(--text-muted)' }}>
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
                  triggerClassName={settingsTriggerClass}
                  triggerStyle={settingsTriggerStyle}
                />
              </div>
            )}

            {encrypted && (
              <div
                className="flex justify-end border-t pt-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <SettingsButton
                  variant="primary"
                  dataAttrs={{ 'data-vault-lock-button': '' }}
                  onClick={handleLock}
                  disabled={lockBusy}
                  title="Blocca ora il caveau"
                >
                  <Lock size={13} strokeWidth={1.7} />
                  {lockBusy ? 'Blocco…' : 'Blocca ora'}
                </SettingsButton>
              </div>
            )}
          </SettingsCard>
        </SettingsSection>

        {/* Anteprime multitasking (ADR-065) */}
        {taskSwitcherPreviewsSupported && (
          <SettingsSection
            icon={<Smartphone size={16} strokeWidth={1.7} />}
            title="Anteprime multitasking"
            dataAttrs={{ 'data-task-switcher-preview-section': '' }}
          >
            <SettingsCard divided>
              <SettingsRow
                title="Consenti anteprime e screenshot"
                description="Consente screenshot e anteprime nell’elenco app recenti."
                trailing={
                  <SettingsSwitch
                    checked={Boolean(allowTaskSwitcherPreviews)}
                    onChange={() => onToggleTaskSwitcherPreviews?.()}
                    label="Consenti anteprime multitasking"
                    dataAttrs={{ 'data-task-switcher-previews-toggle': '' }}
                  />
                }
              />
              <div className="p-3.5">
                <SettingsNotice
                  tone={allowTaskSwitcherPreviews ? 'warning' : 'neutral'}
                  icon={
                    <AlertTriangle
                      size={14}
                      strokeWidth={1.8}
                      style={{
                        color: allowTaskSwitcherPreviews
                          ? 'var(--semantic-warning)'
                          : 'var(--text-muted)',
                      }}
                    />
                  }
                >
                  {allowTaskSwitcherPreviews
                    ? 'Anteprime e screenshot visibili ad altri.'
                    : 'Protezione attiva: anteprime e screenshot bloccati.'}
                </SettingsNotice>
              </div>
            </SettingsCard>
          </SettingsSection>
        )}

        {/* Attivazione password */}
        {!encrypted && (
          <SettingsSection
            icon={<KeyRound size={16} strokeWidth={1.7} />}
            title="Attiva la protezione"
            description="Minimo 8 caratteri · non viene salvata"
          >
            <SettingsCard className="p-4 sm:p-5">
              <form onSubmit={handleEnable} className="space-y-4" noValidate>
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
                  <SettingsButton
                    type="submit"
                    variant="primary"
                    dataAttrs={{ 'data-vault-enable-button': '' }}
                    disabled={enableBusy}
                  >
                    <KeyRound size={14} strokeWidth={1.7} />
                    {enableBusy ? 'Cifratura in corso…' : 'Attiva password'}
                  </SettingsButton>
                </div>
              </form>
            </SettingsCard>
          </SettingsSection>
        )}

        {/* Cambio password */}
        {encrypted && (
          <SettingsSection
            icon={<KeyRound size={16} strokeWidth={1.7} />}
            title="Cambia password"
            description="Sostituisce subito la password attuale"
          >
            <SettingsCard className="p-4 sm:p-5">
              <form onSubmit={handleChange} className="space-y-4" noValidate>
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
                  <SettingsButton
                    type="submit"
                    variant="primary"
                    dataAttrs={{ 'data-vault-change-button': '' }}
                    disabled={changeBusy}
                  >
                    <KeyRound size={14} strokeWidth={1.7} />
                    {changeBusy ? 'Aggiornamento…' : 'Cambia password'}
                  </SettingsButton>
                </div>
              </form>
            </SettingsCard>
          </SettingsSection>
        )}

        {/* Disattivazione password */}
        {encrypted && (
          <SettingsSection
            icon={<ShieldOff size={16} strokeWidth={1.7} />}
            title="Disattiva password"
            description="Il database tornerà in chiaro"
          >
            <SettingsCard className="p-4 sm:p-5">
              <div className="space-y-4">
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
                  <SettingsButton
                    variant="danger"
                    dataAttrs={{ 'data-vault-disable-button': '' }}
                    onClick={requestDisable}
                    disabled={disableBusy}
                  >
                    <ShieldOff size={14} strokeWidth={1.7} />
                    {disableBusy ? 'Disattivazione…' : 'Disattiva password'}
                  </SettingsButton>
                </div>

                <ErrorLine error={disableError} kind="disable" />
              </div>
            </SettingsCard>
          </SettingsSection>
        )}

        {/* Nota tecnica */}
        <SettingsNotice tone="neutral" dataAttrs={{ 'data-vault-tech-details': '' }}>
          <div className="space-y-0.5 text-[11px] leading-relaxed">
            <p>AES-256-GCM · PBKDF2-SHA256 600.000 iterazioni.</p>
            <p>Chiave solo in memoria; IV nuovo a ogni salvataggio.</p>
          </div>
        </SettingsNotice>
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
    </>
  );
};
