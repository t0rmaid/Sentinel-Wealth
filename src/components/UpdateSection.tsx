import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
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

  return (
    <div className="space-y-3" data-updates-section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            Aggiornamenti
          </div>
          <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {native
              ? `Versione installata: ${installed.versionName} (build ${installed.versionCode})`
              : 'Controllo in-app disponibile nell’APK Android.'}
          </div>
        </div>

        {native ? (
          <button
            type="button"
            data-check-update
            onClick={handleCheck}
            disabled={checking || busy}
            className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-50 sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw size={14} strokeWidth={1.7} className={checking ? 'animate-spin' : ''} />
            {checking ? 'Controllo…' : 'Controlla aggiornamenti'}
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
            GitHub Releases
          </a>
        )}
      </div>

      {checkResult?.status === 'up_to_date' && (
        <div
          data-update-status="up_to_date"
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--semantic-positive-soft)',
            color: 'var(--semantic-positive)',
          }}
        >
          <CheckCircle2 size={15} strokeWidth={1.8} className="shrink-0" />
          <span>L’app è già aggiornata all’ultima versione ({checkResult.currentVersion.versionName}).</span>
        </div>
      )}

      {checkResult?.status === 'update_available' && manifest && (
        <div
          data-update-status="available"
          className="space-y-3 rounded-xl p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Nuova versione disponibile: {manifest.versionName}
            </div>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {formatFileSize(manifest.size)}
            </span>
          </div>

          {manifest.notes && (
            <p className="whitespace-pre-line text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {manifest.notes}
            </p>
          )}

          {busy && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                <span>{dlStatus.state === 'verifying' ? 'Verifica firma e SHA-256…' : 'Download in corso…'}</span>
                <span>{dlStatus.progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${dlStatus.progress}%`, backgroundColor: 'var(--accent-primary)' }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {dlStatus.state === 'ready' ? (
              <button
                type="button"
                data-install-update
                onClick={handleInstall}
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold sm:min-h-9 sm:text-xs"
                style={{ backgroundColor: 'var(--semantic-positive-fill)', color: 'var(--on-accent)' }}
              >
                <Download size={14} strokeWidth={1.9} />
                {canInstall ? 'Installa aggiornamento' : 'Consenti installazione'}
              </button>
            ) : (
              <button
                type="button"
                data-download-update
                onClick={handleDownload}
                disabled={busy}
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 sm:min-h-9 sm:text-xs"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                <Download size={14} strokeWidth={1.9} />
                {busy ? 'Attendere…' : `Scarica ${manifest.versionName}`}
              </button>
            )}
          </div>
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
    </div>
  );
};
