/**
 * ADR-053 — Aggiornamenti online via GitHub Releases (manifest statico, zero API rate limit).
 * ADR-062 — App desktop Windows: controllo/download/installazione tramite Tauri updater plugin
 * (manifest `latest.json` firmato con chiave minisign).
 */

import { isTauriRuntime } from './nativeVault';

export const UPDATE_REPO = 't0rmaid/sentinel-wealth';
export const UPDATE_MANIFEST_URL = `https://github.com/${UPDATE_REPO}/releases/latest/download/update.json`;
export const UPDATE_RELEASES_PAGE_URL = `https://github.com/${UPDATE_REPO}/releases/latest`;
export const ALLOWED_APK_PREFIX = `https://github.com/${UPDATE_REPO}/releases/`;
const ALLOWED_APK_PREFIX_LOWER = ALLOWED_APK_PREFIX.toLowerCase();

export interface UpdateManifest {
  schemaVersion: 1;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  size: number;
  publishedAt: string;
  notes: string;
}

export interface AppVersionInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
}

export interface NativeUpdateStatus {
  state: 'idle' | 'downloading' | 'verifying' | 'ready' | 'error';
  progress: number; // 0..100
  downloadedBytes: number;
  totalBytes: number;
  error?: string;
}

export interface DesktopUpdateInfo {
  versionName: string;
  notes: string;
  date?: string;
  size?: number;
}

export interface UpdateCheckResult {
  status: 'up_to_date' | 'update_available' | 'error';
  currentVersion: AppVersionInfo;
  /** Manifest Android (`update.json`). */
  manifest?: UpdateManifest;
  /** Informazioni aggiornamento desktop (`latest.json` gestito dal plugin Tauri). */
  desktop?: DesktopUpdateInfo;
  error?: string;
}

export type UpdaterKind = 'android' | 'desktop' | 'web';

/** Piattaforma di aggiornamento attiva: bridge Android, plugin Tauri desktop o solo link web. */
export function getUpdaterKind(): UpdaterKind {
  if (hasNativeUpdater()) return 'android';
  if (isTauriRuntime()) return 'desktop';
  return 'web';
}

/** Normalizza la percentuale di avanzamento (0–100 intero) per label e barra del pulsante. */
export function normalizeUpdateProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress)));
}

function updaterErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err.trim();
  if (err instanceof Error) return err.message.trim();
  return '';
}

type DesktopUpdateHandle = import('@tauri-apps/plugin-updater').Update;
let pendingDesktopUpdate: DesktopUpdateHandle | null = null;

async function closePendingDesktopUpdate(): Promise<void> {
  const pending = pendingDesktopUpdate;
  pendingDesktopUpdate = null;
  if (!pending) return;
  try {
    await pending.close();
  } catch {
    // Risorsa già rilasciata o app in chiusura.
  }
}

export async function checkForDesktopAppUpdate(): Promise<UpdateCheckResult> {
  const currentVersion: AppVersionInfo = {
    versionCode: 0,
    versionName: 'Desktop',
    packageName: 'com.sentinelwealth.desktop',
  };
  if (!isTauriRuntime()) {
    return {
      status: 'error',
      currentVersion,
      error: 'Controllo aggiornamenti disponibile solo nell’app desktop.',
    };
  }
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    await closePendingDesktopUpdate();
    const update = await check();
    if (!update) {
      return { status: 'up_to_date', currentVersion };
    }
    pendingDesktopUpdate = update;
    currentVersion.versionName = update.currentVersion || 'Desktop';
    return {
      status: 'update_available',
      currentVersion,
      desktop: {
        versionName: update.version.replace(/^v/i, ''),
        notes: update.body ?? '',
        date: update.date,
      },
    };
  } catch (err) {
    const msg = updaterErrorMessage(err);
    return {
      status: 'error',
      currentVersion,
      error: msg || 'Impossibile controllare gli aggiornamenti desktop.',
    };
  }
}

/**
 * Scarica e verifica (firma minisign) l'aggiornamento desktop già trovato con
 * `checkForDesktopAppUpdate`, notificando l'avanzamento alla UI.
 */
export async function downloadDesktopAppUpdate(
  onStatus: (status: NativeUpdateStatus) => void
): Promise<void> {
  const update = pendingDesktopUpdate;
  if (!update) {
    throw new Error('Nessun aggiornamento pronto per il download.');
  }
  onStatus({ state: 'downloading', progress: 0, downloadedBytes: 0, totalBytes: 0 });
  let totalBytes = 0;
  let downloadedBytes = 0;
  let lastProgress = -1;
  await update.download((event) => {
    if (event.event === 'Started') {
      totalBytes =
        typeof event.data.contentLength === 'number' && event.data.contentLength > 0
          ? event.data.contentLength
          : 0;
      onStatus({
        state: 'downloading',
        progress: 0,
        downloadedBytes,
        totalBytes,
      });
    } else if (event.event === 'Progress') {
      downloadedBytes += Math.max(0, event.data.chunkLength || 0);
      const pct = normalizeUpdateProgress(
        totalBytes > 0 ? (downloadedBytes / totalBytes) * 100 : 0
      );
      if (pct !== lastProgress) {
        lastProgress = pct;
        onStatus({
          state: 'downloading',
          progress: pct,
          downloadedBytes,
          totalBytes,
        });
      }
    } else if (event.event === 'Finished') {
      onStatus({
        state: 'verifying',
        progress: 100,
        downloadedBytes,
        totalBytes,
      });
    }
  });
  onStatus({
    state: 'ready',
    progress: 100,
    downloadedBytes,
    totalBytes,
  });
}

/** Installa l'aggiornamento desktop già scaricato e verificato (su Windows riavvia l'app). */
export async function installDesktopAppUpdate(): Promise<void> {
  const update = pendingDesktopUpdate;
  if (!update) {
    throw new Error('Nessun aggiornamento pronto per l’installazione.');
  }
  try {
    await update.install({ restartAfterInstall: true });
  } catch (err) {
    const msg = updaterErrorMessage(err);
    throw new Error(msg || 'Impossibile installare l’aggiornamento.');
  }
  pendingDesktopUpdate = null;
  // Su Windows install() termina il processo e l'installer riavvia l'app.
  // Sulle altre piattaforme rilanciamo esplicitamente.
  const isWindows = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);
  if (!isWindows) {
    try {
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch {
      // L'installazione è già avvenuta; il riavvio manuale resta possibile.
    }
  }
}

const SHA256_RE = /^[a-f0-9]{64}$/i;

export function parseUpdateManifest(raw: unknown): UpdateManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Manifest aggiornamento non valido.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    throw new Error('Versione schema aggiornamento non supportata.');
  }
  if (typeof obj.versionCode !== 'number' || !Number.isInteger(obj.versionCode) || obj.versionCode < 1) {
    throw new Error('versionCode non valido nel manifest.');
  }
  if (typeof obj.versionName !== 'string' || !obj.versionName.trim()) {
    throw new Error('versionName non valido nel manifest.');
  }
  if (
    typeof obj.apkUrl !== 'string' ||
    !obj.apkUrl.toLowerCase().startsWith(ALLOWED_APK_PREFIX_LOWER) ||
    !obj.apkUrl.endsWith('.apk')
  ) {
    throw new Error('URL APK non valido o non consentito.');
  }
  if (typeof obj.sha256 !== 'string' || !SHA256_RE.test(obj.sha256.trim())) {
    throw new Error('SHA-256 non valido nel manifest.');
  }
  if (typeof obj.size !== 'number' || !Number.isFinite(obj.size) || obj.size < 1024) {
    throw new Error('Dimensione APK non valida nel manifest.');
  }
  return {
    schemaVersion: 1,
    versionCode: obj.versionCode,
    versionName: obj.versionName.trim(),
    apkUrl: obj.apkUrl.trim(),
    sha256: obj.sha256.trim().toLowerCase(),
    size: Math.round(obj.size),
    publishedAt: typeof obj.publishedAt === 'string' ? obj.publishedAt.trim() : '',
    notes: typeof obj.notes === 'string' ? obj.notes.trim() : '',
  };
}

export function isNewerVersion(currentVersionCode: number, manifest: UpdateManifest): boolean {
  return manifest.versionCode > currentVersionCode;
}

interface SentinelNativeUpdaterBridge {
  getAppVersion?: () => string;
  startUpdateCheck?: (url: string) => string;
  getUpdateCheckStatus?: () => string;
  fetchUpdateManifest?: (url: string) => string;
  startUpdateDownload?: (apkUrl: string, expectedSha256: string, expectedSize: number, expectedVersionCode: number) => string;
  getUpdateStatus?: () => string;
  canInstallPackages?: () => boolean;
  openInstallPermissionSettings?: () => void;
  installDownloadedUpdate?: () => string;
}

function getBridge(): SentinelNativeUpdaterBridge | null {
  const win = typeof window !== 'undefined' ? (window as unknown as { SentinelNative?: SentinelNativeUpdaterBridge }) : null;
  return win?.SentinelNative ?? null;
}

export function hasNativeUpdater(): boolean {
  const bridge = getBridge();
  return Boolean(
    bridge &&
      typeof bridge.getAppVersion === 'function' &&
      typeof bridge.fetchUpdateManifest === 'function' &&
      typeof bridge.startUpdateDownload === 'function' &&
      typeof bridge.getUpdateStatus === 'function' &&
      typeof bridge.installDownloadedUpdate === 'function'
  );
}

export function getInstalledAppVersion(): AppVersionInfo {
  const bridge = getBridge();
  if (bridge && typeof bridge.getAppVersion === 'function') {
    try {
      const parsed = JSON.parse(bridge.getAppVersion()) as Partial<AppVersionInfo>;
      if (typeof parsed.versionCode === 'number' && typeof parsed.versionName === 'string') {
        return {
          versionCode: parsed.versionCode,
          versionName: parsed.versionName,
          packageName: typeof parsed.packageName === 'string' ? parsed.packageName : 'com.sentinelwealth.app',
        };
      }
    } catch {
      // fall through
    }
  }
  return { versionCode: 0, versionName: 'Web', packageName: 'web' };
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = getInstalledAppVersion();
  const bridge = getBridge();
  if (!bridge || (typeof bridge.startUpdateCheck !== 'function' && typeof bridge.fetchUpdateManifest !== 'function')) {
    return {
      status: 'error',
      currentVersion,
      error: 'Controllo aggiornamenti disponibile solo nell’app Android.',
    };
  }
  try {
    let parsedRes: { ok?: boolean; body?: string; error?: string };
    if (typeof bridge.startUpdateCheck === 'function' && typeof bridge.getUpdateCheckStatus === 'function') {
      const startRaw = JSON.parse(bridge.startUpdateCheck(UPDATE_MANIFEST_URL)) as { ok?: boolean; error?: string };
      if (!startRaw.ok) {
        return { status: 'error', currentVersion, error: startRaw.error || 'Impossibile avviare il controllo.' };
      }
      // Async polling on background Java thread so React immediately paints the spinner!
      parsedRes = await new Promise<{ ok?: boolean; body?: string; error?: string }>((resolve) => {
        const startTime = Date.now();
        const timer = window.setInterval(() => {
          try {
            const st = JSON.parse(bridge.getUpdateCheckStatus!()) as {
              state?: string;
              ok?: boolean;
              body?: string;
              error?: string;
            };
            if (st.state === 'done') {
              window.clearInterval(timer);
              resolve({ ok: true, body: st.body });
            } else if (st.state === 'error') {
              window.clearInterval(timer);
              resolve({ ok: false, error: st.error || 'Impossibile controllare gli aggiornamenti.' });
            } else if (Date.now() - startTime > 20_000) {
              window.clearInterval(timer);
              resolve({ ok: false, error: 'Timeout controllo aggiornamenti.' });
            }
          } catch {
            window.clearInterval(timer);
            resolve({ ok: false, error: 'Risposta aggiornamento non valida.' });
          }
        }, 120);
      });
    } else {
      parsedRes = JSON.parse(bridge.fetchUpdateManifest!(UPDATE_MANIFEST_URL)) as {
        ok?: boolean;
        body?: string;
        error?: string;
      };
    }

    if (!parsedRes.ok || typeof parsedRes.body !== 'string') {
      return {
        status: 'error',
        currentVersion,
        error: parsedRes.error || 'Impossibile controllare gli aggiornamenti.',
      };
    }
    const manifest = parseUpdateManifest(JSON.parse(parsedRes.body));
    return {
      status: isNewerVersion(currentVersion.versionCode, manifest) ? 'update_available' : 'up_to_date',
      currentVersion,
      manifest,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      error: err instanceof Error ? err.message : 'Risposta aggiornamento non valida.',
    };
  }
}

export function startNativeUpdateDownload(manifest: UpdateManifest): { ok: boolean; error?: string } {
  const bridge = getBridge();
  if (!bridge || typeof bridge.startUpdateDownload !== 'function') {
    return { ok: false, error: 'Download aggiornamenti non disponibile.' };
  }
  try {
    const res = JSON.parse(
      bridge.startUpdateDownload(manifest.apkUrl, manifest.sha256, manifest.size, manifest.versionCode)
    ) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok), error: res.error };
  } catch {
    return { ok: false, error: 'Avvio download non riuscito.' };
  }
}

export function pollNativeUpdateStatus(): NativeUpdateStatus {
  const bridge = getBridge();
  if (!bridge || typeof bridge.getUpdateStatus !== 'function') {
    return { state: 'idle', progress: 0, downloadedBytes: 0, totalBytes: 0 };
  }
  try {
    const s = JSON.parse(bridge.getUpdateStatus()) as Partial<NativeUpdateStatus>;
    return {
      state:
        s.state === 'downloading' || s.state === 'verifying' || s.state === 'ready' || s.state === 'error'
          ? s.state
          : 'idle',
      progress: typeof s.progress === 'number' ? Math.max(0, Math.min(100, s.progress)) : 0,
      downloadedBytes: typeof s.downloadedBytes === 'number' ? s.downloadedBytes : 0,
      totalBytes: typeof s.totalBytes === 'number' ? s.totalBytes : 0,
      error: typeof s.error === 'string' ? s.error : undefined,
    };
  } catch {
    return { state: 'idle', progress: 0, downloadedBytes: 0, totalBytes: 0 };
  }
}

export function canInstallUnknownApps(): boolean {
  const bridge = getBridge();
  if (!bridge || typeof bridge.canInstallPackages !== 'function') return false;
  try {
    return Boolean(bridge.canInstallPackages());
  } catch {
    return false;
  }
}

export function openInstallPermissionSettings(): void {
  const bridge = getBridge();
  if (bridge && typeof bridge.openInstallPermissionSettings === 'function') {
    bridge.openInstallPermissionSettings();
  }
}

export function triggerNativeInstall(): { ok: boolean; error?: string } {
  const bridge = getBridge();
  if (!bridge || typeof bridge.installDownloadedUpdate !== 'function') {
    return { ok: false, error: 'Installazione non disponibile.' };
  }
  try {
    const res = JSON.parse(bridge.installDownloadedUpdate()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok), error: res.error };
  } catch {
    return { ok: false, error: 'Impossibile avviare l’installer Android.' };
  }
}
