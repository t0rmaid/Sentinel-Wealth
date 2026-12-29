import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  UPDATE_RELEASES_PAGE_URL,
  canInstallUnknownApps,
  checkForAppUpdate,
  checkForDesktopAppUpdate,
  downloadDesktopAppUpdate,
  getInstalledAppVersion,
  getUpdaterKind,
  installDesktopAppUpdate,
  normalizeUpdateProgress,
  openInstallPermissionSettings,
  pollNativeUpdateStatus,
  startNativeUpdateDownload,
  triggerNativeInstall,
  type NativeUpdateStatus,
  type UpdateCheckResult,
} from '../utils/appUpdater';
import { getDesktopAppVersion } from '../utils/nativeVault';
import { formatFileSize } from '../utils/format';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  SettingsBadge,
  SettingsCard,
  SettingsNotice,
  SettingsRow,
  SettingsSection,
} from './settings/SettingsUI';

function parseReleaseNotesBullets(notes: string): string[] {
  const trimmed = notes.trim();
  if (!trimmed) return [];
  const rawLines = trimmed
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
  if (rawLines.length > 1) return rawLines;
  // Single-line comma/semicolon summary → clean bullet list
  return trimmed
    .split(/[;]|,\s+(?=[A-Za-zÀ-ÿ0-9])/)
    .map((s) => s.replace(/\.$/, '').trim())
    .filter(Boolean);
}

const MAX_INLINE_NOTES = 3;
const IDLE_STATUS: NativeUpdateStatus = {
  state: 'idle',
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
};

/**
 * ADR-053 / ADR-062: card "Aggiornamenti" dentro `Impostazioni → Generale`.
 * Controllo esclusivamente manuale: bridge nativo Android (`update.json`) o
 * plugin Tauri updater su desktop (`latest.json` firmato). Il pulsante stesso
 * fa da barra di avanzamento durante download/verifica e diventa `Installa`.
 */
export const UpdateSection: React.FC = () => {
  const updaterKind = getUpdaterKind();
  const native = updaterKind === 'android';
  const desktop = updaterKind === 'desktop';
  const supported = native || desktop;
  const [installed] = useState(() => getInstalledAppVersion());
  const [desktopVersion, setDesktopVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<UpdateCheckResult | null>(null);
  const [dlStatus, setDlStatus] = useState<NativeUpdateStatus>(IDLE_STATUS);
  const [installing, setInstalling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [canInstall, setCanInstall] = useState<boolean>(() =>
    native ? canInstallUnknownApps() : desktop
  );
  const [notesModalOpen, setNotesModalOpen] = useState(false);
  const notesDialogRef = useModalA11y<HTMLDivElement>(notesModalOpen, () => setNotesModalOpen(false));

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void getDesktopAppVersion().then((version) => {
      if (active && version) setDesktopVersion(version);
    });
    return () => {
      active = false;
    };
  }, [desktop]);

  useEffect(() => {
    if (!native) return;
    const onFocus = () => setCanInstall(canInstallUnknownApps());
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [native]);

  useEffect(() => {
    if (!native) return;
    if (dlStatus.state !== 'downloading' && dlStatus.state !== 'verifying') return;
    const id = window.setInterval(() => {
      const next = pollNativeUpdateStatus();
      setDlStatus(next);
      if (next.state === 'error' && next.error) {
        setActionError(next.error);
      }
      if (next.state === 'ready') {
        setCanInstall(canInstallUnknownApps());
      }
    }, 300);
    return () => window.clearInterval(id);
  }, [native, dlStatus.state]);

  const manifest = checkResult?.manifest;
  const desktopInfo = checkResult?.desktop;
  const availableVersion = desktopInfo?.versionName ?? manifest?.versionName;
  const availableNotes = desktopInfo?.notes ?? manifest?.notes ?? '';
  const availableSize =
    native && manifest && manifest.size > 0 ? manifest.size : desktopInfo?.size;

  const isDownloading = dlStatus.state === 'downloading';
  const isVerifying = dlStatus.state === 'verifying';
  const isReady = dlStatus.state === 'ready';
  const inProgress = isDownloading || isVerifying;
  const busy = inProgress || installing;
  const hasUpdate = checkResult?.status === 'update_available' && Boolean(availableVersion);
  const progress = normalizeUpdateProgress(dlStatus.progress);
  const fillWidth = isVerifying ? 100 : isDownloading ? progress : 0;

  const handleCheck = async () => {
    if (checking || busy) return;
    setActionError(null);
    setDlStatus(IDLE_STATUS);
    setInstalling(false);
    setChecking(true);
    try {
      const res = desktop ? await checkForDesktopAppUpdate() : await checkForAppUpdate();
      setCheckResult(res);
      if (res.status === 'error') {
        setActionError(res.error ?? 'Impossibile controllare gli aggiornamenti.');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDownload = () => {
    if (checking || busy) return;
    setActionError(null);
    if (desktop) {
      void downloadDesktopAppUpdate((status) => setDlStatus(status)).catch((err) => {
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : '';
        setActionError(msg || 'Download aggiornamento non riuscito. Riprova.');
        setDlStatus(IDLE_STATUS);
      });
      return;
    }
    if (!manifest) return;
    const res = startNativeUpdateDownload(manifest);
    if (!res.ok) {
      setActionError(res.error ?? 'Impossibile avviare il download.');
      return;
    }
    setDlStatus({
      state: 'downloading',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: manifest.size,
    });
  };

  const handleInstall = () => {
    if (checking || busy) return;
    setActionError(null);
    if (desktop) {
      setInstalling(true);
      void installDesktopAppUpdate()
        .then(() => {
          setInstalling(false);
        })
        .catch((err) => {
          setInstalling(false);
          const msg =
            err instanceof Error
              ? err.message
              : typeof err === 'string'
                ? err
                : '';
          setActionError(msg || 'Impossibile installare l’aggiornamento. Riprova.');
        });
      return;
    }
    if (!canInstallUnknownApps()) {
      setCanInstall(false);
      openInstallPermissionSettings();
      return;
    }
    const res = triggerNativeInstall();
    if (!res.ok) {
      setActionError(res.error ?? "Impossibile avviare l'installer Android.");
    }
  };

  const handlePrimaryAction = () => {
    if (checking || busy) return;
    if (isReady) {
      handleInstall();
      return;
    }
    if (hasUpdate) {
      handleDownload();
      return;
    }
    void handleCheck();
  };

  let primaryLabel: string;
  if (installing) {
    primaryLabel = 'Installo…';
  } else if (isReady) {
    primaryLabel = native && !canInstall ? 'Consenti' : 'Installa';
  } else if (isVerifying) {
    primaryLabel = 'Verifica…';
  } else if (isDownloading) {
    primaryLabel = progress > 0 ? `Scarica ${progress}%` : 'Scarica…';
  } else if (checking) {
    primaryLabel = 'Controllo…';
  } else if (hasUpdate) {
    primaryLabel = actionError ? 'Riprova' : 'Scarica';
  } else {
    primaryLabel = 'Update';
  }

  const primaryState = installing
    ? 'installing'
    : isReady
      ? 'ready'
      : isVerifying
        ? 'verifying'
        : isDownloading
          ? 'downloading'
          : checking
            ? 'checking'
            : hasUpdate
              ? 'available'
              : 'idle';

  const liveMessage = installing
    ? 'Installazione aggiornamento in corso.'
    : isVerifying
      ? 'Verifica aggiornamento in corso.'
      : isDownloading
        ? 'Download aggiornamento in corso.'
        : isReady
          ? native && !canInstall
            ? 'Serve il permesso per installare aggiornamenti.'
            : 'Aggiornamento pronto per l’installazione.'
          : checking
            ? 'Controllo aggiornamenti in corso.'
            : '';

  const buttonStyle: React.CSSProperties = isReady
    ? { backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }
    : hasUpdate && !busy
      ? { backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }
      : inProgress
        ? {
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--accent-primary)',
            color: 'var(--text-primary)',
          }
        : {
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
          };

  const subtitle = native
    ? `Versione ${installed.versionName} (build ${installed.versionCode})`
    : desktop
      ? desktopVersion
        ? `Versione ${desktopVersion} (desktop)`
        : 'App desktop'
      : 'Disponibile nell’app Android o desktop.';

  const notesBullets = availableNotes ? parseReleaseNotesBullets(availableNotes) : [];
  const hasMoreNotes = notesBullets.length > MAX_INLINE_NOTES;
  const visibleNotes = hasMoreNotes ? notesBullets.slice(0, MAX_INLINE_NOTES) : notesBullets;

  return (
    <>
      <SettingsSection
        icon={<RefreshCw size={16} strokeWidth={1.7} />}
        title="Aggiornamenti"
        description={subtitle}
        dataAttrs={{ 'data-updates-section': '', 'data-updater-kind': updaterKind }}
        action={
          supported ? (
            <button
              type="button"
              data-check-update
              data-update-state={primaryState}
              data-update-progress={inProgress ? progress : undefined}
              aria-busy={busy || checking || undefined}
              aria-disabled={checking || busy || undefined}
              aria-live="off"
              onClick={handlePrimaryAction}
              className={`m3-pressable relative inline-flex h-11 w-[144px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl px-3 text-sm font-semibold whitespace-nowrap sm:h-9 sm:w-[128px] sm:text-xs ${
                busy || checking ? 'cursor-progress' : ''
              }`}
              style={buttonStyle}
            >
              {inProgress && (
                <span
                  aria-hidden="true"
                  data-update-fill
                  className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-200 ease-linear motion-reduce:transition-none"
                  style={{
                    width: `${fillWidth}%`,
                    backgroundColor: 'var(--accent-soft)',
                    boxShadow:
                      fillWidth > 0 && fillWidth < 100
                        ? 'inset -2px 0 0 var(--accent-primary)'
                        : undefined,
                  }}
                />
              )}
              <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-nowrap">
                {installing || isVerifying || checking ? (
                  <LoaderCircle
                    size={14}
                    strokeWidth={1.8}
                    className="shrink-0 animate-spin motion-reduce:animate-none"
                  />
                ) : isReady || hasUpdate ? (
                  <Download size={14} strokeWidth={1.9} className="shrink-0" />
                ) : (
                  <RefreshCw size={14} strokeWidth={1.7} className="shrink-0" />
                )}
                <span>{primaryLabel}</span>
              </span>
              {inProgress && (
                <span
                  role="progressbar"
                  aria-label={isVerifying ? 'Verifica aggiornamento' : 'Download aggiornamento'}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress}
                  className="sr-only"
                />
              )}
            </button>
          ) : (
            <a
              href={UPDATE_RELEASES_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="m3-pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold hover:bg-[var(--bg-elevated)] sm:min-h-9"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
                color: 'var(--accent-primary)',
              }}
            >
              <ExternalLink size={13} strokeWidth={1.7} />
              GitHub
            </a>
          )
        }
      >
        <span role="status" aria-live="polite" data-update-live className="sr-only">
          {liveMessage}
        </span>

        <SettingsCard divided>
          {!checkResult && !actionError && (
            <SettingsRow
              title="Controllo aggiornamenti"
              description="Nessun controllo automatico all’avvio: verifica solo su richiesta."
              trailing={<SettingsBadge>Manuale</SettingsBadge>}
            />
          )}

          {checkResult?.status === 'up_to_date' && (
              <div className="p-4">
                <SettingsNotice
                  tone="positive"
                  icon={<CheckCircle2 size={15} strokeWidth={1.8} />}
                  dataAttrs={{ 'data-update-status': 'up_to_date' }}
                >
                  <span className="font-medium">L’app è già aggiornata.</span>
                </SettingsNotice>
              </div>
            )}

            {hasUpdate && availableVersion && (
              <div className="space-y-3 p-4" data-update-status="available">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div
                    className="text-[14px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Disponibile: {availableVersion}
                  </div>
                  {availableSize ? (
                    <span
                      className="text-[12px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {formatFileSize(availableSize)}
                    </span>
                  ) : null}
                </div>

                {notesBullets.length > 0 && (
                  <div className="space-y-1.5">
                    <ul
                      className="list-disc space-y-1 pl-4 text-[12px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {visibleNotes.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                    {hasMoreNotes && (
                      <button
                        type="button"
                        data-expand-release-notes
                        onClick={() => setNotesModalOpen(true)}
                        className="inline-flex min-h-11 cursor-pointer items-center text-[12px] font-medium hover:underline sm:min-h-0"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        Vedi tutte le modifiche ({notesBullets.length})
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <div className="p-4">
                <SettingsNotice
                  tone="negative"
                  icon={<ShieldAlert size={15} strokeWidth={1.7} />}
                  dataAttrs={{ 'data-update-error': '' }}
                >
                  <span role="alert" className="font-medium">
                    {actionError}
                  </span>
                </SettingsNotice>
              </div>
            )}
        </SettingsCard>
      </SettingsSection>

      {notesModalOpen &&
        availableVersion &&
        createPortal(
          <div
            data-picker-open="true"
            className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
            onClick={() => setNotesModalOpen(false)}
          >
            <div
              ref={notesDialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={`Novità versione ${availableVersion}`}
              className="m3-sheet-enter flex max-h-[82dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[26px] px-5 pt-3 pb-5 outline-none sm:rounded-[20px] sm:p-6"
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
              <div className="hairline-b mb-3 flex shrink-0 items-center justify-between gap-2 pb-2.5">
                <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Novità versione {availableVersion}
                </h2>
                <button
                  type="button"
                  onClick={() => setNotesModalOpen(false)}
                  aria-label="Chiudi novità"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-10 sm:w-10"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={18} strokeWidth={1.6} />
                </button>
              </div>
              <ul
                className="min-h-0 flex-1 list-disc space-y-2 overflow-y-auto overscroll-contain pl-5 text-sm leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {notesBullets.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
