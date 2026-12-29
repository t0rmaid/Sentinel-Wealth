import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, Download, LoaderCircle, Minus, Plus } from 'lucide-react';
import {
  MAX_AUTO_BACKUP_RETENTION,
  MIN_AUTO_BACKUP_RETENTION,
  parseRetentionInput,
  type AutoBackupMeta,
  type AutoBackupSettings,
} from '../utils/autoBackup';
import { formatDateFull, getLocalIsoDate } from '../utils/format';

interface BackupAutomaticiSectionProps {
  /** Bridge nativo con elenco/cancellazione disponibile (solo app Android). */
  available: boolean;
  isDemoMode: boolean;
  investmentsEnabled: boolean;
  settings: AutoBackupSettings;
  meta: AutoBackupMeta;
  busy: boolean;
  /** ADR-065: feedback percepibile del backup manuale (durata minima + esito breve). */
  manualFeedback?: 'idle' | 'running' | 'success';
  onChangeSettings: (patch: Partial<AutoBackupSettings>) => void;
  onRunNow: () => void;
}

function formatLocalDateTime(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const date = formatDateFull(getLocalIsoDate(d));
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${date} alle ${hh}:${mm}`;
}

const BackupSwitch: React.FC<{
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}> = ({ checked, onChange, disabled = false, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40"
  >
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)',
        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
      }}
    >
      <span
        className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
        style={{
          backgroundColor: checked ? '#F8FAFC' : 'var(--text-secondary)',
          transform: checked ? 'translateX(17px)' : 'translateX(2px)',
        }}
      />
    </span>
  </button>
);

/**
 * Pannello «Backup automatici» ridisegnato:
 * - Tipografia leggibile (14-15px titoli, 12-13px descrizioni).
 * - Stepper copie da conservare allineato a destra sulla stessa riga.
 * - Riquadro dedicato per lo stato dell'ultimo backup, ben distinto dal resto.
 */
export const BackupAutomaticiSection: React.FC<BackupAutomaticiSectionProps> = ({
  available,
  isDemoMode,
  investmentsEnabled,
  settings,
  meta,
  busy,
  manualFeedback = 'idle',
  onChangeSettings,
  onRunNow,
}) => {
  const showBusy = busy || manualFeedback === 'running';
  const showSuccess = !showBusy && manualFeedback === 'success';
  const [retentionDraft, setRetentionDraft] = useState(String(settings.retention));
  const [retentionError, setRetentionError] = useState<string | null>(null);

  useEffect(() => {
    setRetentionDraft(String(settings.retention));
    setRetentionError(null);
  }, [settings.retention]);

  const retentionMessage = `Inserisci un numero tra ${MIN_AUTO_BACKUP_RETENTION} e ${MAX_AUTO_BACKUP_RETENTION}.`;

  const handleRetentionInput = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 3);
    setRetentionDraft(digits);
    const parsed = parseRetentionInput(digits);
    if (parsed === null) {
      setRetentionError(retentionMessage);
      return;
    }
    setRetentionError(null);
    if (parsed !== settings.retention) onChangeSettings({ retention: parsed });
  };

  const handleRetentionBlur = () => {
    if (parseRetentionInput(retentionDraft) === null) {
      setRetentionDraft(String(settings.retention));
      setRetentionError(null);
    }
  };

  const stepRetention = (delta: number) => {
    const base = parseRetentionInput(retentionDraft) ?? settings.retention;
    const next = Math.min(
      MAX_AUTO_BACKUP_RETENTION,
      Math.max(MIN_AUTO_BACKUP_RETENTION, base + delta)
    );
    setRetentionDraft(String(next));
    setRetentionError(null);
    if (next !== settings.retention) onChangeSettings({ retention: next });
  };

  const lastSuccessLabel = formatLocalDateTime(meta.lastSuccessAt);
  const badgeLabel = !available
    ? 'Non disponibile'
    : isDemoMode
      ? 'Solo dati reali'
      : settings.enabled
        ? 'Attivi'
        : 'Disattivati';
  const badgeActive = available && !isDemoMode && settings.enabled;

  const fieldStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-input)',
    border: `1px solid ${retentionError ? 'var(--semantic-negative)' : 'var(--border-hairline)'}`,
    color: 'var(--text-primary)',
  };

  return (
    <section className="hairline-b space-y-2.5 pb-4" data-auto-backup-section>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Clock size={16} strokeWidth={1.7} style={{ color: 'var(--accent-primary)' }} />
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Backup automatici
          </h2>
        </div>
        <span
          data-auto-backup-badge
          className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: badgeActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
            color: badgeActive ? 'var(--accent-primary)' : 'var(--text-muted)',
            border: `1px solid ${badgeActive ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
          }}
        >
          {badgeLabel}
        </span>
      </div>

      <div
        className="space-y-3 rounded-2xl p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {/* Riga 1: switch giornaliero */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Backup giornaliero
            </div>
            <p className="mt-0.5 truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Documents/SentinelWealth
            </p>
          </div>
          <BackupSwitch
            checked={settings.enabled}
            onChange={() => onChangeSettings({ enabled: !settings.enabled })}
            disabled={!available}
            label="Backup automatici"
          />
        </div>

        {/* Riga 2: Copie da conservare con stepper a destra sulla stessa riga */}
        <div
          className="space-y-1.5 pt-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <div className="flex flex-nowrap items-center justify-between gap-2">
            <div className="min-w-0">
              <label
                htmlFor="auto-backup-retention"
                className="block truncate text-[14px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Copie da conservare
              </label>
              <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>
                {MIN_AUTO_BACKUP_RETENTION}–{MAX_AUTO_BACKUP_RETENTION} per tipo
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-auto-backup-retention-dec
                aria-label="Riduci copie da conservare"
                onClick={() => stepRetention(-1)}
                disabled={!available || settings.retention <= MIN_AUTO_BACKUP_RETENTION}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                style={{ border: '1px solid var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Minus size={15} strokeWidth={2} />
              </button>
              <input
                id="auto-backup-retention"
                data-auto-backup-retention-input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                value={retentionDraft}
                onChange={(e) => handleRetentionInput(e.target.value)}
                onBlur={handleRetentionBlur}
                disabled={!available}
                aria-invalid={Boolean(retentionError)}
                aria-describedby={retentionError ? 'auto-backup-retention-error' : undefined}
                className="h-9 w-12 rounded-lg px-1 text-center text-[14px] font-semibold tabular-nums disabled:opacity-50"
                style={fieldStyle}
              />
              <button
                type="button"
                data-auto-backup-retention-inc
                aria-label="Aumenta copie da conservare"
                onClick={() => stepRetention(1)}
                disabled={!available || settings.retention >= MAX_AUTO_BACKUP_RETENTION}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                style={{ border: '1px solid var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Plus size={15} strokeWidth={2} />
              </button>
            </div>
          </div>
          {retentionError && (
            <div
              id="auto-backup-retention-error"
              role="alert"
              data-auto-backup-retention-error
              className="text-[12px] font-medium"
              style={{ color: 'var(--semantic-negative)' }}
            >
              {retentionError}
            </div>
          )}
        </div>

        {/* Riga 3: Investimenti JSON (nota singola chiara) */}
        {investmentsEnabled && (
          <div
            className="pt-3"
            style={{ borderTop: '1px solid var(--border-hairline)' }}
          >
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                data-auto-backup-investments
                checked={settings.includeInvestmentsJson}
                onChange={(e) => onChangeSettings({ includeInvestmentsJson: e.target.checked })}
                disabled={!available}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--accent-primary)] disabled:opacity-40"
              />
              <span className="min-w-0">
                <span
                  className="block text-[14px] font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Includi investimenti (.json)
                </span>
                <span
                  data-auto-backup-plaintext-warning
                  className="mt-0.5 block text-[12px]"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  Salvato in chiaro (solo broker e strumenti).
                </span>
              </span>
            </label>
          </div>
        )}

        {/* Riquadro stato dedicato, ben separato */}
        <div
          className="rounded-xl px-3 py-2.5 text-[13px] leading-snug"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
          }}
          data-auto-backup-status
          aria-live="polite"
        >
          {!available && (
            <div className="flex items-start gap-2" data-auto-backup-unavailable>
              <AlertTriangle
                size={15}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <div className="min-w-0">
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Disponibile nell'app Android
                </div>
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Sul web usa «Esporta DB».
                </div>
              </div>
            </div>
          )}

          {available && showBusy && (
            <div
              data-auto-backup-running
              role="status"
              className="flex items-center gap-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              <LoaderCircle size={15} strokeWidth={1.8} className="animate-spin" />
              <span>Backup in corso…</span>
            </div>
          )}

          {available && showSuccess && (
            <div
              data-auto-backup-success
              role="status"
              className="flex items-center gap-2 font-semibold"
              style={{ color: 'var(--semantic-positive)' }}
            >
              <Check size={15} strokeWidth={2.2} />
              <span>Backup completato.</span>
            </div>
          )}

          {available && !showBusy && !showSuccess && isDemoMode && (
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              I backup automatici partono solo con dati reali.
            </div>
          )}

          {available && !showBusy && !showSuccess && !isDemoMode && (
            <div className="space-y-1">
              {meta.lastError && (
                <div
                  data-auto-backup-error
                  className="flex items-start gap-2 text-[12px] font-medium"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <AlertTriangle size={14} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    Ultimo errore: {meta.lastError}
                  </span>
                </div>
              )}

              {lastSuccessLabel ? (
                <div data-auto-backup-last-success>
                  <div
                    className="text-[11px] font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Ultimo backup riuscito
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {lastSuccessLabel}
                  </div>
                  {meta.lastVaultFilename && (
                    <div
                      className="mt-0.5 truncate text-[12px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {meta.lastVaultFilename}
                    </div>
                  )}
                </div>
              ) : (
                !meta.lastError && (
                  <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Nessun backup automatico ancora eseguito.
                  </div>
                )
              )}

              {meta.lastInvestmentsWarning && (
                <div
                  data-auto-backup-investments-warning
                  className="flex items-start gap-1.5 text-[12px]"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  <AlertTriangle size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">{meta.lastInvestmentsWarning}</span>
                </div>
              )}

              {meta.lastPruneWarning && (
                <div
                  data-auto-backup-prune-warning
                  className="flex items-start gap-1.5 text-[12px]"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  <AlertTriangle size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">{meta.lastPruneWarning}</span>
                </div>
              )}

              {!settings.enabled && (
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Backup automatici disattivati.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Riga azione finale */}
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Manuali mai eliminati
          </span>
          <button
            type="button"
            data-auto-backup-now
            onClick={onRunNow}
            disabled={!available || showBusy || isDemoMode}
            aria-busy={showBusy || undefined}
            className="m3-pressable inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              backgroundColor: showSuccess
                ? 'var(--semantic-positive-soft)'
                : 'var(--accent-soft)',
              border: `1px solid ${showSuccess ? 'var(--semantic-positive)' : 'var(--accent-primary)'}`,
              color: showSuccess ? 'var(--semantic-positive)' : 'var(--accent-primary)',
            }}
          >
            {showBusy ? (
              <LoaderCircle size={14} strokeWidth={1.9} className="animate-spin" />
            ) : showSuccess ? (
              <Check size={14} strokeWidth={2.2} />
            ) : (
              <Download size={14} strokeWidth={1.9} />
            )}
            {showBusy ? 'Backup…' : showSuccess ? 'Fatto' : meta.lastError ? 'Riprova' : 'Backup ora'}
          </button>
        </div>
      </div>
    </section>
  );
};
