/**
 * ADR-060 — Nomi dei file di backup (automatici e manuali) e validazione del nome personalizzato.
 *
 * Formati:
 * - manuale `.vault`: `sentinel-wealth-YYYY-MM-DD_HHmmss.vault` (o `<nome>.vault`)
 * - automatico `.vault`: `sentinel-wealth-auto-YYYY-MM-DD_HHmmss.vault`
 * - manuale investimenti `.json`: `sentinel-investimenti-YYYY-MM-DD_HHmmss.json`
 * - automatico investimenti `.json`: `sentinel-investimenti-auto-YYYY-MM-DD_HHmmss.json`
 *
 * I prefissi `sentinel-…-auto-` sono riservati alla rotazione automatica: un export manuale
 * non può usarli, così la pulizia non può mai confondere o cancellare un backup manuale.
 */

export type BackupKind = 'vault' | 'investments';
export type BackupVariant = 'manual' | 'auto';

export const BACKUP_EXTENSION: Record<BackupKind, string> = {
  vault: '.vault',
  investments: '.json',
};

export const AUTO_BACKUP_PREFIX: Record<BackupKind, string> = {
  vault: 'sentinel-wealth-auto-',
  investments: 'sentinel-investimenti-auto-',
};

export const MANUAL_BACKUP_PREFIX: Record<BackupKind, string> = {
  vault: 'sentinel-wealth-',
  investments: 'sentinel-investimenti-',
};

export const MAX_EXPORT_FILENAME_LENGTH = 80;

export interface AutoBackupFileInfo {
  kind: BackupKind;
  /** Timestamp locale `YYYY-MM-DD_HHmmss` estratto dal nome. */
  stamp: string;
  /** Suffisso di deduplicazione del sistema (es. `2` per `nome (2).ext`), 0 se assente. */
  duplicateIndex: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Timestamp locale `YYYY-MM-DD_HHmmss` (mai UTC). */
export function formatBackupStamp(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}_${pad2(
    date.getHours()
  )}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

export function buildBackupFilename(
  kind: BackupKind,
  date: Date = new Date(),
  variant: BackupVariant = 'manual'
): string {
  const prefix = variant === 'auto' ? AUTO_BACKUP_PREFIX[kind] : MANUAL_BACKUP_PREFIX[kind];
  return `${prefix}${formatBackupStamp(date)}${BACKUP_EXTENSION[kind]}`;
}

export type ExportNameResolution =
  | { ok: true; filename: string; isCustom: boolean }
  | { ok: false; error: string };

const FORBIDDEN_CHARS = /[\\/:*?"<>|\u0000-\u001f\u007f]/;
const WINDOWS_RESERVED_DEVICE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const RESERVED_AUTO_PREFIXES = [AUTO_BACKUP_PREFIX.vault, AUTO_BACKUP_PREFIX.investments];

/**
 * Risolve il nome effettivo di un export manuale.
 * - Input vuoto (o soli spazi) → nome automatico con data/ora locale.
 * - Input personalizzato → `<nome><estensione>`; se l'utente ha già scritto l'estensione
 *   corretta non viene raddoppiata. Caratteri vietati, nomi riservati Windows, prefisso
 *   automatico riservato e nomi troppo lunghi vengono rifiutati con un messaggio leggibile.
 */
export function resolveManualExportFilename(
  rawName: string | null | undefined,
  kind: BackupKind,
  date: Date = new Date()
): ExportNameResolution {
  const ext = BACKUP_EXTENSION[kind];
  const trimmed = (rawName ?? '').trim();
  if (!trimmed) {
    return { ok: true, filename: buildBackupFilename(kind, date, 'manual'), isCustom: false };
  }

  let base = trimmed;
  if (base.toLowerCase().endsWith(ext)) {
    base = base.slice(0, -ext.length);
  }
  // Windows non ammette punti/spazi finali nel nome base; li rimuoviamo prima di aggiungere l'estensione.
  base = base.replace(/[ .]+$/g, '').trim();

  if (!base) {
    return { ok: false, error: 'Inserisci un nome valido per il file.' };
  }
  if (FORBIDDEN_CHARS.test(base)) {
    return { ok: false, error: 'Il nome non può contenere \\ / : * ? " < > |.' };
  }
  if (base === '.' || base === '..') {
    return { ok: false, error: 'Inserisci un nome valido per il file.' };
  }
  const lowerBase = base.toLowerCase();
  if (RESERVED_AUTO_PREFIXES.some((prefix) => lowerBase.startsWith(prefix))) {
    return {
      ok: false,
      error: 'Il prefisso sentinel-…-auto- è riservato ai backup automatici.',
    };
  }
  const firstSegment = base.split('.')[0]?.trim() ?? '';
  if (WINDOWS_RESERVED_DEVICE.test(firstSegment)) {
    return { ok: false, error: 'Questo nome è riservato da Windows.' };
  }

  const filename = `${base}${ext}`;
  if (filename.length > MAX_EXPORT_FILENAME_LENGTH) {
    return {
      ok: false,
      error: `Il nome è troppo lungo (massimo ${MAX_EXPORT_FILENAME_LENGTH} caratteri).`,
    };
  }
  return { ok: true, filename, isCustom: true };
}

/**
 * Riconosce un file di backup automatico generato dall'app (inclusi eventuali duplicati
 * rinominati dal sistema come `nome (1).vault`). Qualsiasi altro file (manuale, esterno,
 * con estensione o data non valida) restituisce `null` e non viene mai toccato dalla rotazione.
 */
export function parseAutoBackupFilename(name: string): AutoBackupFileInfo | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  for (const kind of ['vault', 'investments'] as const) {
    const prefix = AUTO_BACKUP_PREFIX[kind];
    const ext = BACKUP_EXTENSION[kind];
    if (!trimmed.startsWith(prefix) || !trimmed.toLowerCase().endsWith(ext)) continue;
    const middle = trimmed.slice(prefix.length, trimmed.length - ext.length);
    const match = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})(?: \((\d+)\))?$/.exec(middle);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    const seconds = Number(match[6]);
    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hours > 23 ||
      minutes > 59 ||
      seconds > 59
    ) {
      return null;
    }
    const check = new Date(year, month - 1, day, hours, minutes, seconds);
    if (
      check.getFullYear() !== year ||
      check.getMonth() !== month - 1 ||
      check.getDate() !== day ||
      check.getHours() !== hours ||
      check.getMinutes() !== minutes ||
      check.getSeconds() !== seconds
    ) {
      return null;
    }
    const duplicateIndex = match[7] ? Number(match[7]) : 0;
    const stamp = `${match[1]}-${match[2]}-${match[3]}_${match[4]}${match[5]}${match[6]}`;
    return { kind, stamp, duplicateIndex };
  }
  return null;
}
