import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, ExternalLink, RefreshCw, ShieldAlert, X } from 'lucide-react';
import {
  UPDATE_RELEASES_PAGE_URL,
  canInstallUnknownApps,
  checkForAppUpdate,
  getInstalledAppVersion,
  hasNativeUpdater,
  openInstallPermissionSettings,
  pollNativeUpdateStatus,
  startNativeUpdateDownload,
  triggerNativeInstall,
  type NativeUpdateStatus,
  type UpdateCheckResult,
} from '../utils/appUpdater';
import { formatFileSize } from '../utils/format';
import { useModalA11y } from '../hooks/useModalA11y';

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

/**
 * ADR-053: card "Aggiornamenti" dentro `Impostazioni → Generale`.
 * Controllo esclusivamente manuale via manifest statico GitHub Releases.
 */
export const UpdateSection: React.FC = () => {
  const native = hasNativeUpdater();
  const [installed] = useState(() => getInstalledAppVersion());
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<UpdateCheckResult | null>(null);
  const [dlStatus, setDlStatus] = useState<NativeUpdateStatus>({
    state: 'idle',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [canInstall, setCanInstall] = useState<boolean>(() => (native ? canInstallUnknownApps() : false));
  const [notesModalOpen, setNotesModalOpen] = useState(false);
  const notesDialogRef = useModalA11y<HTMLDivElement>(notesModalOpen, () => setNotesModalOpen(false));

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

  const handleCheck = async () => {
    if (checking) return;
    setActionError(null);
    setChecking(true);
    try {
      const res = await checkForAppUpdate();
      setCheckResult(res);
      if (res.status === 'error') {
        setActionError(res.error ?? 'Impossibile controllare gli aggiornamenti.');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDownload = () => {
    const manifest = checkResult?.manifest;
    if (!manifest) return;
    setActionError(null);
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
    setActionError(null);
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

  const manifest = checkResult?.manifest;
  const busy = dlStatus.state === 'downloading' || dlStatus.state === 'verifying';
  const isReady = dlStatus.state === 'ready';
  const hasUpdate = checkResult?.status === 'update_available' && Boolean(manifest);

  const handlePrimaryAction = () => {
    if (isReady) {
      handleInstall();
      return;
    }
    if (hasUpdate && manifest) {
      handleDownload();
      return;
    }
    void handleCheck();
  };

  return (
    <div className="space-y-3" data-updates-section>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            Aggiornamenti
          </div>
          <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {native
              ? `Versione ${installed.versionName} (build ${installed.versionCode})`
              : 'Disponibile nell’app Android.'}
          </div>
        </div>

        {native ? (
          <button
            type="button"
            data-check-update
            onClick={handlePrimaryAction}
            disabled={checking || busy}
            className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 sm:min-h-9 sm:px-3.5 sm:py-1.5 sm:text-xs"
            style={
              isReady
                ? { backgroundColor: 'var(--semantic-positive-fill)', color: 'var(--on-accent)' }
                : hasUpdate
                ? { backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text-primary)',
                  }
            }
          >
            {isReady ? (
              <Download size={14} strokeWidth={1.9} />
            ) : (
              <RefreshCw size={14} strokeWidth={1.7} className={checking || busy ? 'animate-spin' : ''} />
            )}
            {isReady
              ? canInstall
                ? 'Installa'
                : 'Consenti'
              : busy
              ? 'Attendere…'
              : checking
              ? 'Controllo…'
              : hasUpdate
              ? 'Scarica'
              : 'Update'}
          </button>
        ) : (
          <a
            href={UPDATE_RELEASES_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="m3-pressable inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              color: 'var(--accent-primary)',
            }}
          >
            <ExternalLink size={13} strokeWidth={1.7} />
            GitHub
          </a>
        )}
      </div>

      {hasUpdate && manifest && (
        <div data-update-progress-slot aria-live="polite" className="flex h-10 items-center">
          {busy && (
            <div className="w-full space-y-1.5">
              <div
                className="flex items-center justify-between text-xs tabular-nums"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>{dlStatus.state === 'verifying' ? 'Verifica SHA-256 e firma…' : 'Download…'}</span>
                <span>{dlStatus.progress}%</span>
              </div>
              <div
                role="progressbar"
                aria-label={dlStatus.state === 'verifying' ? 'Verifica aggiornamento' : 'Download aggiornamento'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(dlStatus.progress)}
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${dlStatus.progress}%`, backgroundColor: 'var(--accent-primary)' }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {checkResult?.status === 'up_to_date' && (
        <div
          data-update-status="up_to_date"
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--semantic-positive-soft)',
            color: 'var(--semantic-positive)',
          }}
        >
          <CheckCircle2 size={15} strokeWidth={1.8} className="shrink-0" />
          <span>L’app è già aggiornata.</span>
        </div>
      )}

      {hasUpdate && manifest && (
        <div
          data-update-status="available"
          className="space-y-2.5 rounded-xl p-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Disponibile: {manifest.versionName}
            </div>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {formatFileSize(manifest.size)}
            </span>
          </div>

          {manifest.notes && (() => {
            const bullets = parseReleaseNotesBullets(manifest.notes);
            const hasMore = bullets.length > MAX_INLINE_NOTES;
            const visible = hasMore ? bullets.slice(0, MAX_INLINE_NOTES) : bullets;
            return (
              <div className="space-y-1.5">
                <ul className="space-y-1 pl-4 text-xs leading-relaxed list-disc" style={{ color: 'var(--text-secondary)' }}>
                  {visible.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
                {hasMore && (
                  <button
                    type="button"
                    data-expand-release-notes
                    onClick={() => setNotesModalOpen(true)}
                    className="cursor-pointer text-xs font-medium hover:underline"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Vedi tutte le modifiche ({bullets.length})
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          data-update-error
          className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--semantic-negative-soft)',
            color: 'var(--semantic-negative)',
          }}
        >
          <ShieldAlert size={15} strokeWidth={1.7} className="mt-0.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {notesModalOpen && manifest &&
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
              aria-label={`Novità versione ${manifest.versionName}`}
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
                  Novità versione {manifest.versionName}
                </h2>
                <button
                  type="button"
                  onClick={() => setNotesModalOpen(false)}
                  aria-label="Chiudi novità"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={18} strokeWidth={1.6} />
                </button>
              </div>
              <ul
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pl-5 text-sm leading-relaxed list-disc"
                style={{ color: 'var(--text-secondary)' }}
              >
                {parseReleaseNotesBullets(manifest.notes).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
