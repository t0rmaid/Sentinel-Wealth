import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Convert Uint8Array to base64 safely in chunks so multi-MB `.vault` files
 * never overflow the call stack.
 */
function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export const NATIVE_VAULT_FOLDER = 'SentinelWealth';

interface NativeSaveResponse {
  ok?: boolean;
  uri?: string;
  displayName?: string;
  relativePath?: string;
  size?: number;
  error?: string;
}

interface NativeListResponse {
  ok?: boolean;
  files?: Array<{ name?: unknown; size?: unknown; mtime?: unknown }>;
  error?: string;
}

interface NativeDeleteResponse {
  ok?: boolean;
  error?: string;
}

/** ADR-060: voce della cartella `Documents/SentinelWealth/` restituita dal bridge nativo. */
export interface NativeListedFile {
  name: string;
  size?: number;
  /** Ultima modifica in millisecondi epoch (se disponibile). */
  mtime?: number;
}

interface SentinelNativeBridge {
  setTheme?: (darkTheme: boolean) => void;
  /**
   * ADR-048: salva un file nella cartella pubblica `Documents/SentinelWealth/`
   * tramite MediaStore (Android 10+) e ritorna una stringa JSON con l'esito.
   */
  saveToDocuments?: (filename: string, base64: string, mimeType: string) => string;
  /** ADR-060: elenca i file in `Documents/SentinelWealth/` (stringa JSON). */
  listDocuments?: () => string;
  /** ADR-060: elimina un backup automatico in `Documents/SentinelWealth/` (stringa JSON). */
  deleteDocument?: (filename: string) => string;
}

function getNativeBridge(): SentinelNativeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { SentinelNative?: SentinelNativeBridge }).SentinelNative;
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * ADR-060: i backup automatici richiedono il bridge nativo completo (salvataggio,
 * elenco e cancellazione in `Documents/SentinelWealth/`). Su web/dev restano disattivati.
 */
export function isAutoBackupSupported(): boolean {
  if (!Capacitor.isNativePlatform()) return false;
  const bridge = getNativeBridge();
  return Boolean(bridge?.saveToDocuments && bridge?.listDocuments && bridge?.deleteDocument);
}

/** ADR-060: elenca i file presenti in `Documents/SentinelWealth/` (solo Android nativo). */
export async function listVaultDocuments(): Promise<NativeListedFile[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const bridge = getNativeBridge();
  if (!bridge?.listDocuments) {
    throw new Error('Elenco dei backup non disponibile in questa build dell’app.');
  }
  let raw: string;
  try {
    raw = bridge.listDocuments();
  } catch (err) {
    throw new Error(
      `Il sistema non ha letto la cartella Documenti${err instanceof Error && err.message ? `: ${err.message}` : '.'}`
    );
  }
  let parsed: NativeListResponse | null = null;
  try {
    parsed = JSON.parse(raw) as NativeListResponse;
  } catch {
    throw new Error('Risposta nativa non valida durante la lettura dei backup.');
  }
  if (!parsed?.ok) {
    throw new Error(parsed?.error || 'Impossibile leggere la cartella Documenti.');
  }
  const rawFiles = Array.isArray(parsed.files) ? parsed.files : [];
  const files: NativeListedFile[] = [];
  for (const item of rawFiles) {
    if (!item || typeof item.name !== 'string') continue;
    const name = item.name.trim();
    if (!name) continue;
    files.push({
      name,
      size: typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : undefined,
      mtime: typeof item.mtime === 'number' && Number.isFinite(item.mtime) ? item.mtime : undefined,
    });
  }
  return files;
}

/** ADR-060: elimina un backup automatico da `Documents/SentinelWealth/` (solo Android nativo). */
export async function deleteVaultDocument(filename: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Eliminazione disponibile solo nell’app.');
  }
  const bridge = getNativeBridge();
  if (!bridge?.deleteDocument) {
    throw new Error('Eliminazione dei backup non disponibile in questa build dell’app.');
  }
  let raw: string;
  try {
    raw = bridge.deleteDocument(filename);
  } catch (err) {
    throw new Error(
      `Il sistema non ha eliminato il file${err instanceof Error && err.message ? `: ${err.message}` : '.'}`
    );
  }
  let parsed: NativeDeleteResponse | null = null;
  try {
    parsed = JSON.parse(raw) as NativeDeleteResponse;
  } catch {
    throw new Error('Risposta nativa non valida durante l’eliminazione.');
  }
  if (!parsed?.ok) {
    throw new Error(parsed?.error || 'Eliminazione del file non riuscita.');
  }
}

/**
 * ADR-060: adattatore di archiviazione per i backup automatici.
 * Oggi è il bridge Android (`Documents/SentinelWealth/`); in futuro potrà essere
 * sostituito dall'adattatore Tauri senza toccare la logica di backup/rotazione.
 */
export interface AutoBackupStorageAdapter {
  save(bytes: Uint8Array, filename: string, mimeType: string): Promise<SavedVaultFile>;
  list(): Promise<NativeListedFile[]>;
  remove(filename: string): Promise<void>;
}

export function getAutoBackupStorageAdapter(): AutoBackupStorageAdapter | null {
  if (!isAutoBackupSupported()) return null;
  return {
    save: (bytes, filename, mimeType) => saveVaultFile(bytes, filename, mimeType),
    list: () => listVaultDocuments(),
    remove: (filename) => deleteVaultDocument(filename),
  };
}

export interface SavedVaultFile {
  mode: 'native' | 'web';
  /** Nome effettivo del file salvato (può essere deduplicato dal sistema). */
  filename: string;
  /** Cartella pubblica, es. `Documents/SentinelWealth` (solo nativo). */
  location?: string;
  /** Percorso relativo completo, es. `Documents/SentinelWealth/nome.vault` (solo nativo). */
  path?: string;
  sizeBytes: number;
  uri?: string;
}

/**
 * ADR-046 / ADR-048: salva un backup `.vault` / `.json`:
 * - Su Android nativo scrive in `Documents/SentinelWealth/<filename>` tramite il bridge
 *   nativo (`MediaStore` su Android 10+), così il file è visibile in File/Documenti e
 *   sincronizzabile da Synology Drive. Il vecchio `Filesystem.writeFile` con
 *   `Directory.Documents` falliva con scoped storage (targetSdk 37).
 * - Sul web avvia il download classico del browser.
 */
export async function saveVaultFile(
  bytes: Uint8Array,
  filename: string,
  mimeType = 'application/octet-stream'
): Promise<SavedVaultFile> {
  if (Capacitor.isNativePlatform()) {
    const bridge = getNativeBridge();
    if (!bridge?.saveToDocuments) {
      throw new Error('Salvataggio su Documenti non disponibile in questa build dell’app.');
    }
    let raw: string;
    try {
      raw = bridge.saveToDocuments(filename, uint8ToBase64(bytes), mimeType);
    } catch (err) {
      throw new Error(
        `Il sistema non ha completato il salvataggio${err instanceof Error && err.message ? `: ${err.message}` : '.'}`
      );
    }
    let parsed: NativeSaveResponse | null = null;
    try {
      parsed = JSON.parse(raw) as NativeSaveResponse;
    } catch {
      throw new Error('Risposta nativa non valida durante il salvataggio.');
    }
    if (!parsed?.ok) {
      throw new Error(parsed?.error || 'Salvataggio non riuscito nella cartella Documenti.');
    }
    const displayName = parsed.displayName?.trim() || filename;
    const location = (parsed.relativePath || `Documents/${NATIVE_VAULT_FOLDER}`)
      .replace(/\/+$/, '')
      .replace(/\\/g, '/');
    return {
      mode: 'native',
      filename: displayName,
      location,
      path: `${location}/${displayName}`,
      sizeBytes: typeof parsed.size === 'number' && parsed.size > 0 ? parsed.size : bytes.byteLength,
      uri: parsed.uri,
    };
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { mode: 'web', filename, sizeBytes: bytes.byteLength };
}

/**
 * ADR-048: apre il foglio di condivisione Android con una copia temporanea del file
 * esportato (cache dell'app + FileProvider del plugin Share), così l'utente può
 * inviarlo subito a Synology Drive, Files o altre app.
 */
export async function shareVaultFile(bytes: Uint8Array, filename: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const written = await Filesystem.writeFile({
    path: filename,
    data: uint8ToBase64(bytes),
    directory: Directory.Cache,
    recursive: true,
  });
  let uri = written.uri;
  if (!uri || !uri.startsWith('file://')) {
    const resolved = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    uri = resolved.uri;
  }
  if (!uri || !uri.startsWith('file://')) {
    throw new Error('File temporaneo non condivisibile.');
  }
  await Share.share({
    title: filename,
    dialogTitle: 'Condividi backup',
    files: [uri],
  });
}
