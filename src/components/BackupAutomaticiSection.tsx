import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Clock, Download, LoaderCircle, Minus, Plus } from 'lucide-react';
import {
  AUTO_BACKUP_FREQUENCY_OPTIONS,
  MAX_AUTO_BACKUP_RETENTION,
  MIN_AUTO_BACKUP_RETENTION,
  parseRetentionInput,
  type AutoBackupFrequency,
  type AutoBackupMeta,
  type AutoBackupSettings,
} from '../utils/autoBackup';
import { formatDateFull, getLocalIsoDate } from '../utils/format';
import {
  SettingsBadge,
  SettingsButton,
  SettingsCard,
  SettingsNotice,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSwitch,
} from './settings/SettingsUI';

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

/**
 * ADR-060 / ADR-082: sezione «Backup automatici» in Impostazioni → Database e Cestino.
 * Usa il linguaggio condiviso `SettingsSection` + `SettingsCard` + `SettingsRow`.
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
    <SettingsSection
      icon={<Clock size={16} strokeWidth={1.7} />}
      title="Backup automatici"
      meta={
        <SettingsBadge
          tone={badgeActive ? 'accent' : 'neutral'}
          dataAttrs={{ 'data-auto-backup-badge': '' }}
        >
          {badgeLabel}
        </SettingsBadge>
      }
      dataAttrs={{ 'data-auto-backup-section': '' }}
    >
      <SettingsCard divided>
        <SettingsRow
          title="Backup automatici"
          description="Documents/SentinelWealth"
          trailing={
            <SettingsSwitch
              checked={settings.enabled}
              onChange={() => onChangeSettings({ enabled: !settings.enabled })}
              disabled={!available}
              label="Backup automatici"
            />
          }
        />

        <SettingsRow
          title="Frequenza"
          description="Controllata all’apertura o al rientro in app."
        >
          <div
            className={
              !available || !settings.enabled ? 'pointer-events-none opacity-50' : undefined
            }
          >
            <SettingsSegmented<AutoBackupFrequency>
              value={settings.frequency}
              onChange={(frequency) => onChangeSettings({ frequency })}
              ariaLabel="Frequenza backup automatici"
              options={AUTO_BACKUP_FREQUENCY_OPTIONS.map((o) => ({
                id: o.value,
                label: o.label,
              }))}
            />
          </div>
        </SettingsRow>

        <SettingsRow
          title="Salva in uscita se modificato"
          description="Backup rapido quando chiudi o metti l’app in background dopo una modifica."
          trailing={
            <SettingsSwitch
              checked={settings.backupOnExitIfChanged}
              onChange={() =>
                onChangeSettings({ backupOnExitIfChanged: !settings.backupOnExitIfChanged })
              }
              disabled={!available || !settings.enabled}
              label="Salva in uscita se modificato"
            />
          }
        />

        <SettingsRow
          title="Copie da conservare"
          description={`${MIN_AUTO_BACKUP_RETENTION}–${MAX_AUTO_BACKUP_RETENTION} per tipo`}
          trailing={
            <div className="flex items-center gap-1">
              <SettingsButton
                variant="outline"
                size="icon"
                shape="rounded"
                dataAttrs={{ 'data-auto-backup-retention-dec': '' }}
                aria-label="Riduci copie da conservare"
                onClick={() => stepRetention(-1)}
                disabled={!available || settings.retention <= MIN_AUTO_BACKUP_RETENTION}
              >
                <Minus size={15} strokeWidth={2} />
              </SettingsButton>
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
                className="h-11 w-12 rounded-xl px-1 text-center text-[14px] font-semibold tabular-nums disabled:opacity-50 sm:h-9"
                style={fieldStyle}
              />
              <SettingsButton
                variant="outline"
                size="icon"
                shape="rounded"
                dataAttrs={{ 'data-auto-backup-retention-inc': '' }}
                aria-label="Aumenta copie da conservare"
                onClick={() => stepRetention(1)}
                disabled={!available || settings.retention >= MAX_AUTO_BACKUP_RETENTION}
              >
                <Plus size={15} strokeWidth={2} />
              </SettingsButton>
            </div>
          }
        >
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
        </SettingsRow>

        {investmentsEnabled && (
          <SettingsRow
            title="Includi investimenti (.json)"
            description={
              <span data-auto-backup-plaintext-warning>
                Salvato in chiaro (solo broker e strumenti).
              </span>
            }
            descriptionTone="warning"
            trailing={
              <SettingsSwitch
                checked={settings.includeInvestmentsJson}
                onChange={() =>
                  onChangeSettings({ includeInvestmentsJson: !settings.includeInvestmentsJson })
                }
                disabled={!available}
                label="Includi investimenti (.json)"
                dataAttrs={{ 'data-auto-backup-investments': '' }}
              />
            }
          />
        )}

        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <span className="min-w-0 truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Manuali mai eliminati
          </span>
          <SettingsButton
            variant={showSuccess ? 'positive' : 'soft'}
            dataAttrs={{ 'data-auto-backup-now': '' }}
            onClick={onRunNow}
            disabled={!available || showBusy || isDemoMode}
            aria-busy={showBusy || undefined}
          >
            {showBusy ? (
              <LoaderCircle size={14} strokeWidth={1.9} className="animate-spin" />
            ) : showSuccess ? (
              <Check size={14} strokeWidth={2.2} />
            ) : (
              <Download size={14} strokeWidth={1.9} />
            )}
            {showBusy ? 'Backup…' : showSuccess ? 'Fatto' : meta.lastError ? 'Riprova' : 'Backup ora'}
          </SettingsButton>
        </div>

        <div className="p-3.5" data-auto-backup-status aria-live="polite">
          <SettingsNotice
            tone={
              showSuccess || (!meta.lastError && Boolean(lastSuccessLabel) && available && !isDemoMode)
                ? 'positive'
                : meta.lastError && available && !isDemoMode
                  ? 'negative'
                  : 'neutral'
            }
          >
            {!available && (
              <div className="min-w-0" data-auto-backup-unavailable>
                <div className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Disponibile nell'app Android
                </div>
                <div className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  Sul web usa «Esporta DB».
                </div>
              </div>
            )}

            {available && showBusy && (
              <div data-auto-backup-running role="status" className="font-medium">
                Backup in corso…
              </div>
            )}

            {available && showSuccess && (
              <div data-auto-backup-success role="status" className="font-semibold">
                Backup completato.
              </div>
            )}

            {available && !showBusy && !showSuccess && isDemoMode && (
              <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                I backup automatici partono solo con dati reali.
              </div>
            )}

            {available && !showBusy && !showSuccess && !isDemoMode && (
              <div className="space-y-2">
                {meta.lastError && (
                  <div
                    data-auto-backup-error
                    className="text-[12px] font-medium"
                    style={{ color: 'var(--semantic-negative)' }}
                  >
                    Ultimo errore: {meta.lastError}
                  </div>
                )}

                {lastSuccessLabel ? (
                  <div data-auto-backup-last-success>
                    <div
                      className="text-[10px] font-semibold tracking-wider uppercase"
                      style={{
                        color: meta.lastError
                          ? 'var(--semantic-warning)'
                          : 'var(--semantic-positive)',
                      }}
                    >
                      Ultimo backup
                    </div>
                    <div
                      className="mt-0.5 text-[13px] font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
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
          </SettingsNotice>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
};
