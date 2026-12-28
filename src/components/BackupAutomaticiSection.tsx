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
 * ADR-060: pannello «Backup automatici» in Impostazioni → Database e Cestino.
 * Switch giornaliero, conservazione 1–365 con stepper, export investimenti JSON opt-in
 * (in chiaro, con avviso), stato ultimo backup e pulsante «Backup ora»/«Riprova».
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
    <section className="hairline-b space-y-4 pb-8" data-auto-backup-section>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Clock size={16} strokeWidth={1.5} style={{ color: 'var(--accent-primary)' }} />
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Backup automatici
          </h2>
        </div>
        <span
          data-auto-backup-badge
          className="shrink-0 rounded px-2 py-0.5 text-[10px] font-medium"
          style={{
            backgroundColor: badgeActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
            color: badgeActive ? 'var(--accent-primary)' : 'var(--text-muted)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {badgeLabel}
        </span>
      </div>

      <div
        className="space-y-4 rounded-xl p-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
          borderRadius: 'var(--radius-md)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Backup giornaliero
            </div>
            <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Al primo avvio di ogni giorno salva una copia completa in{' '}
              <span className="break-all">Documents/SentinelWealth</span>, sincronizzata da Synology
              Drive.
            </p>
          </div>
          <BackupSwitch
            checked={settings.enabled}
            onChange={() => onChangeSettings({ enabled: !settings.enabled })}
            disabled={!available}
            label="Backup automatici"
          />
        </div>

        <div
          className="space-y-2 pt-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="min-w-0 flex-1 basis-40">
              <label
                htmlFor="auto-backup-retention"
                className="text-xs font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Copie da conservare
              </label>
              <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Da {MIN_AUTO_BACKUP_RETENTION} a {MAX_AUTO_BACKUP_RETENTION} per ogni tipo. Applicato
                subito ai backup automatici meno recenti.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-auto-backup-retention-dec
                aria-label="Riduci copie da conservare"
                onClick={() => stepRetention(-1)}
                disabled={!available || settings.retention <= MIN_AUTO_BACKUP_RETENTION}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                <Minus size={15} strokeWidth={1.8} />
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
                className="h-11 w-14 rounded-lg px-1 text-center text-sm font-semibold tabular-nums disabled:opacity-50"
                style={fieldStyle}
              />
              <button
                type="button"
                data-auto-backup-retention-inc
                aria-label="Aumenta copie da conservare"
                onClick={() => stepRetention(1)}
                disabled={!available || settings.retention >= MAX_AUTO_BACKUP_RETENTION}
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                <Plus size={15} strokeWidth={1.8} />
              </button>
            </div>
          </div>
          {retentionError && (
            <div
              id="auto-backup-retention-error"
              role="alert"
              data-auto-backup-retention-error
              className="text-[11px] font-medium"
              style={{ color: 'var(--semantic-negative)' }}
            >
              {retentionError}
            </div>
          )}
        </div>

        {investmentsEnabled && (
          <div
            className="space-y-2 pt-3"
            style={{ borderTop: '1px solid var(--border-hairline)' }}
          >
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 sm:min-h-0">
              <input
                type="checkbox"
                data-auto-backup-investments
                checked={settings.includeInvestmentsJson}
                onChange={(e) => onChangeSettings({ includeInvestmentsJson: e.target.checked })}
                disabled={!available}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-primary)] disabled:opacity-40"
              />
              <span className="min-w-0">
                <span
                  className="block text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Includi anche gli investimenti (.json)
                </span>
                <span
                  className="mt-0.5 block text-[11px] leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Crea ogni giorno un file JSON con broker e strumenti, con la stessa conservazione.
                </span>
              </span>
            </label>
            <div className="flex items-stretch gap-2" data-auto-backup-plaintext-warning>
              <span
                aria-hidden="true"
                className="w-[3px] shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--semantic-warning)' }}
              />
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Il file JSON degli investimenti è in chiaro, anche con la Master Password attiva:
                contiene solo broker e strumenti, non conti o movimenti.
              </p>
            </div>
          </div>
        )}

        <div
          className="space-y-1.5 pt-3 text-[11px] leading-relaxed"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
          data-auto-backup-status
          aria-live="polite"
        >
          {!available && (
            <div className="flex items-start gap-2" data-auto-backup-unavailable>
              <AlertTriangle
                size={14}
                strokeWidth={1.7}
                className="mt-0.5 shrink-0"
                style={{ color: 'var(--text-muted)' }}
              />
              <div className="min-w-0">
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Disponibile nell'app
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  I backup automatici funzionano solo nell'app Android o desktop; sul web puoi usare
                  Esporta DB.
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
              <LoaderCircle size={13} strokeWidth={1.8} className="animate-spin" />
              <span>Backup in corso…</span>
            </div>
          )}

          {available && showSuccess && (
            <div
              data-auto-backup-success
              role="status"
              className="flex items-center gap-2 font-medium"
              style={{ color: 'var(--semantic-positive)' }}
            >
              <Check size={14} strokeWidth={2} />
              <span>Backup completato.</span>
            </div>
          )}

          {available && !showBusy && !showSuccess && isDemoMode && (
            <div style={{ color: 'var(--text-secondary)' }}>
              I backup automatici partono solo con dati reali.
            </div>
          )}

          {available && !showBusy && !showSuccess && !isDemoMode && (
            <>
              {meta.lastError && (
                <div
                  data-auto-backup-error
                  className="flex items-start gap-2 font-medium"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <AlertTriangle size={14} strokeWidth={1.7} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    Ultimo tentativo non riuscito: {meta.lastError}
                  </span>
                </div>
              )}
              {lastSuccessLabel ? (
                <div data-auto-backup-last-success style={{ color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--text-primary)' }}>Ultimo backup riuscito:</span>{' '}
                  {lastSuccessLabel}
                  {meta.lastVaultFilename && (
                    <span
                      className="mt-0.5 block text-[10px] break-all"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {meta.lastVaultFilename}
                    </span>
                  )}
                </div>
              ) : (
                !meta.lastError && (
                  <div style={{ color: 'var(--text-muted)' }}>
                    Nessun backup automatico ancora eseguito.
                  </div>
                )
              )}
              {meta.lastInvestmentsWarning && (
                <div
                  data-auto-backup-investments-warning
                  className="flex items-start gap-2"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  <AlertTriangle size={14} strokeWidth={1.7} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">{meta.lastInvestmentsWarning}</span>
                </div>
              )}
              {meta.lastPruneWarning && (
                <div
                  data-auto-backup-prune-warning
                  className="flex items-start gap-2"
                  style={{ color: 'var(--semantic-warning)' }}
                >
                  <AlertTriangle size={14} strokeWidth={1.7} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">{meta.lastPruneWarning}</span>
                </div>
              )}
              {!settings.enabled && (
                <div style={{ color: 'var(--text-muted)' }}>
                  Backup automatici disattivati: nessuna nuova copia verrà creata.
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="min-w-0 flex-1 basis-44 text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            I backup manuali (Esporta DB, Esporta investimenti) non vengono mai ruotati né eliminati.
          </p>
          <button
            type="button"
            data-auto-backup-now
            onClick={onRunNow}
            disabled={!available || showBusy || isDemoMode}
            aria-busy={showBusy || undefined}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
            style={{
              border: `1px solid ${showSuccess ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
              color: showSuccess ? 'var(--semantic-positive)' : 'var(--text-primary)',
            }}
          >
            {showBusy ? (
              <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
            ) : showSuccess ? (
              <Check size={13} strokeWidth={2.2} />
            ) : (
              <Download size={13} strokeWidth={1.5} />
            )}
            {showBusy ? 'Backup…' : showSuccess ? 'Fatto ✓' : meta.lastError ? 'Riprova' : 'Backup ora'}
          </button>
        </div>
      </div>
    </section>
  );
};
