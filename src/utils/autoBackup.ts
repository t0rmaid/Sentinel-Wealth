import {
  parseAutoBackupFilename,
  type BackupKind,
} from './backupNaming';

/**
 * ADR-060 — Backup automatici giornalieri (logica pura + persistenza leggera).
 *
 * - Impostazioni e metadati stanno in `localStorage` (non nel caveau cifrato: servono
 *   anche prima di decifrare per capire se il backup del giorno è già stato fatto).
 * - La rotazione tocca SOLO i file con prefisso automatico `sentinel-…-auto-`;
 *   backup manuali, copie esterne e nomi anomali non vengono mai eliminati.
 * - La conservazione è separata per tipo (caveau `.vault` e investimenti `.json`).
 */

export interface AutoBackupSettings {
  enabled: boolean;
  /** Numero di copie automatiche da conservare per tipo (1–365). */
  retention: number;
  /** Include anche l'export JSON degli investimenti (in chiaro), opt-in. */
  includeInvestmentsJson: boolean;
}

export interface AutoBackupMeta {
  /** Giorno locale (YYYY-MM-DD) dell'ultimo backup riuscito: base del catch-up giornaliero. */
  lastSuccessDate?: string;
  /** ISO dell'ultimo backup riuscito. */
  lastSuccessAt?: string;
  /** ISO dell'ultimo tentativo (riuscito o fallito). */
  lastAttemptAt?: string;
  lastVaultFilename?: string;
  lastInvestmentsFilename?: string;
  /** Errore dell'ultimo tentativo fallito (mantiene il backup del giorno come "da fare"). */
  lastError?: string;
  /** Avviso non bloccante: pulizia/rotazione non riuscita. */
  lastPruneWarning?: string;
  /** Avviso non bloccante: export investimenti automatico non riuscito. */
  lastInvestmentsWarning?: string;
}

export interface BackupStorageEntry {
  name: string;
  size?: number;
  mtime?: number;
}

export const AUTO_BACKUP_SETTINGS_KEY = 'pw_auto_backup_settings_v1';
export const AUTO_BACKUP_META_KEY = 'pw_auto_backup_meta_v1';

export const DEFAULT_AUTO_BACKUP_RETENTION = 30;
export const MIN_AUTO_BACKUP_RETENTION = 1;
export const MAX_AUTO_BACKUP_RETENTION = 365;

export const DEFAULT_AUTO_BACKUP_SETTINGS: AutoBackupSettings = {
  enabled: true,
  retention: DEFAULT_AUTO_BACKUP_RETENTION,
  includeInvestmentsJson: false,
};

/** Numero intero 1–365, altrimenti `null` (per la validazione dell'input). */
export function parseRetentionInput(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return null;
  if (value < MIN_AUTO_BACKUP_RETENTION || value > MAX_AUTO_BACKUP_RETENTION) return null;
  return value;
}

/** Normalizza un valore salvato: intero arrotondato e limitato a 1–365, default 30. */
export function normalizeAutoBackupRetention(raw: unknown): number {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : Number.NaN;
  if (!Number.isFinite(num)) return DEFAULT_AUTO_BACKUP_RETENTION;
  const rounded = Math.round(num);
  if (rounded < MIN_AUTO_BACKUP_RETENTION) return MIN_AUTO_BACKUP_RETENTION;
  if (rounded > MAX_AUTO_BACKUP_RETENTION) return MAX_AUTO_BACKUP_RETENTION;
  return rounded;
}

export function normalizeAutoBackupSettings(raw: unknown): AutoBackupSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_AUTO_BACKUP_SETTINGS.enabled,
    retention: normalizeAutoBackupRetention(src.retention),
    includeInvestmentsJson:
      typeof src.includeInvestmentsJson === 'boolean'
        ? src.includeInvestmentsJson
        : DEFAULT_AUTO_BACKUP_SETTINGS.includeInvestmentsJson,
  };
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeAutoBackupMeta(raw: unknown): AutoBackupMeta {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const str = (key: keyof AutoBackupMeta): string | undefined => {
    const v = src[key];
    if (typeof v !== 'string') return undefined;
    const trimmed = v.trim();
    return trimmed ? trimmed : undefined;
  };
  const lastSuccessDate = str('lastSuccessDate');
  return {
    lastSuccessDate:
      lastSuccessDate && DAY_KEY_PATTERN.test(lastSuccessDate) ? lastSuccessDate : undefined,
    lastSuccessAt: str('lastSuccessAt'),
    lastAttemptAt: str('lastAttemptAt'),
    lastVaultFilename: str('lastVaultFilename'),
    lastInvestmentsFilename: str('lastInvestmentsFilename'),
    lastError: str('lastError'),
    lastPruneWarning: str('lastPruneWarning'),
    lastInvestmentsWarning: str('lastInvestmentsWarning'),
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadAutoBackupSettings(): AutoBackupSettings {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_AUTO_BACKUP_SETTINGS };
  try {
    const raw = storage.getItem(AUTO_BACKUP_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_AUTO_BACKUP_SETTINGS };
    return normalizeAutoBackupSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUTO_BACKUP_SETTINGS };
  }
}

export function saveAutoBackupSettings(settings: AutoBackupSettings): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(AUTO_BACKUP_SETTINGS_KEY, JSON.stringify(normalizeAutoBackupSettings(settings)));
  } catch {
    // Spazio esaurito o storage non disponibile: le impostazioni restano valide in memoria.
  }
}

export function loadAutoBackupMeta(): AutoBackupMeta {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(AUTO_BACKUP_META_KEY);
    if (!raw) return {};
    return normalizeAutoBackupMeta(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveAutoBackupMeta(meta: AutoBackupMeta): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(AUTO_BACKUP_META_KEY, JSON.stringify(normalizeAutoBackupMeta(meta)));
  } catch {
    // Best effort: il catch-up riproverà al prossimo avvio.
  }
}

/** Giorno locale `YYYY-MM-DD` (mai UTC, così il cambio giorno segue l'ora dell'utente). */
export function getLocalDayKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Catch-up giornaliero: il backup è dovuto se oggi (locale) non c'è ancora un successo. */
export function isAutoBackupDue(meta: AutoBackupMeta, date: Date = new Date()): boolean {
  return meta.lastSuccessDate !== getLocalDayKey(date);
}

export interface AutoBackupCandidate {
  name: string;
  kind: BackupKind;
  stamp: string;
  duplicateIndex: number;
}

/**
 * Ordina i backup automatici dal più recente al più vecchio.
 * Lo `stamp` è `YYYY-MM-DD_HHmmss`: il confronto lessicografico equivale a quello cronologico.
 * A parità di secondo, l'indice di duplicazione più alto è la copia più recente.
 */
export function sortAutoBackupsNewestFirst(entries: ReadonlyArray<BackupStorageEntry>): AutoBackupCandidate[] {
  const parsed: AutoBackupCandidate[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry.name !== 'string') continue;
    const info = parseAutoBackupFilename(entry.name);
    if (!info) continue;
    parsed.push({
      name: entry.name,
      kind: info.kind,
      stamp: info.stamp,
      duplicateIndex: info.duplicateIndex,
    });
  }
  parsed.sort((a, b) => {
    if (a.stamp !== b.stamp) return a.stamp < b.stamp ? 1 : -1;
    if (a.duplicateIndex !== b.duplicateIndex) return b.duplicateIndex - a.duplicateIndex;
    return b.name.localeCompare(a.name);
  });
  return parsed;
}

/**
 * Nomi dei backup automatici da eliminare per rispettare la conservazione.
 * - Filtra solo i file riconosciuti come automatici (prefisso + estensione + data valida);
 *   backup manuali, esterni e nomi anomali restano intatti.
 * - La conservazione si applica separatamente a `.vault` e `.json`.
 * - L'export investimenti viene ruotato solo se `includeInvestmentsJson` è attivo e
 *   il modulo investimenti è abilitato (`investmentsActive`, default true): disattivarlo
 *   non cancella le copie esistenti.
 */
export function selectAutoBackupsToPrune(
  entries: ReadonlyArray<BackupStorageEntry>,
  settings: Pick<AutoBackupSettings, 'retention' | 'includeInvestmentsJson'>,
  options?: { investmentsActive?: boolean }
): string[] {
  const retention = normalizeAutoBackupRetention(settings.retention);
  const investmentsActive = Boolean(settings.includeInvestmentsJson) && (options?.investmentsActive ?? true);
  const sorted = sortAutoBackupsNewestFirst(entries);
  const toDelete: string[] = [];
  const pruneKind = (kind: BackupKind) => {
    const items = sorted.filter((item) => item.kind === kind);
    for (const item of items.slice(retention)) toDelete.push(item.name);
  };
  pruneKind('vault');
  if (investmentsActive) pruneKind('investments');
  return toDelete;
}
