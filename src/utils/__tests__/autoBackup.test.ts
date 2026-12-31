import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_BACKUP_META_KEY,
  AUTO_BACKUP_SETTINGS_KEY,
  DEFAULT_AUTO_BACKUP_SETTINGS,
  getLocalDayKey,
  isAutoBackupDue,
  loadAutoBackupMeta,
  loadAutoBackupSettings,
  normalizeAutoBackupMeta,
  normalizeAutoBackupRetention,
  normalizeAutoBackupSettings,
  parseRetentionInput,
  saveAutoBackupMeta,
  saveAutoBackupSettings,
  selectAutoBackupsToPrune,
  sortAutoBackupsNewestFirst,
} from '../autoBackup';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  } as Storage;
}

const autoVault = (stamp: string, dup = 0) =>
  `sentinel-wealth-auto-${stamp}${dup ? ` (${dup})` : ''}.vault`;
const autoInv = (stamp: string, dup = 0) =>
  `sentinel-investimenti-auto-${stamp}${dup ? ` (${dup})` : ''}.json`;

describe('backup automatici: impostazioni e catch-up (ADR-060)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('default: attivo, ogni 12h, salva in uscita se modificato, 30 copie, investimenti JSON disattivati', () => {
    expect(DEFAULT_AUTO_BACKUP_SETTINGS).toEqual({
      enabled: true,
      frequency: '12h',
      backupOnExitIfChanged: true,
      retention: 30,
      includeInvestmentsJson: false,
    });
  });

  it('valida l’input conservazione solo interi 1–365', () => {
    expect(parseRetentionInput('1')).toBe(1);
    expect(parseRetentionInput('30')).toBe(30);
    expect(parseRetentionInput('365')).toBe(365);
    expect(parseRetentionInput(' 12 ')).toBe(12);
    for (const bad of ['', '0', '366', '-1', '1.5', 'abc', '12a', null, undefined]) {
      expect(parseRetentionInput(bad as string | null | undefined), String(bad)).toBeNull();
    }
  });

  it('normalizza valori salvati fuori range o corrotti', () => {
    expect(normalizeAutoBackupRetention(undefined)).toBe(30);
    expect(normalizeAutoBackupRetention('abc')).toBe(30);
    expect(normalizeAutoBackupRetention(0)).toBe(1);
    expect(normalizeAutoBackupRetention(-5)).toBe(1);
    expect(normalizeAutoBackupRetention(999)).toBe(365);
    expect(normalizeAutoBackupRetention('45')).toBe(45);
    expect(normalizeAutoBackupRetention(12.6)).toBe(13);
    expect(
      normalizeAutoBackupSettings({ enabled: 'sì', retention: 0, includeInvestmentsJson: 1 })
    ).toEqual({
      enabled: true,
      frequency: '12h',
      backupOnExitIfChanged: true,
      retention: 1,
      includeInvestmentsJson: false,
    });
    expect(
      normalizeAutoBackupSettings({
        enabled: false,
        frequency: '6h',
        backupOnExitIfChanged: false,
        retention: 90,
        includeInvestmentsJson: true,
      })
    ).toEqual({
      enabled: false,
      frequency: '6h',
      backupOnExitIfChanged: false,
      retention: 90,
      includeInvestmentsJson: true,
    });
  });

  it('normalizza i metadati scartando date non valide e campi non stringa', () => {
    expect(normalizeAutoBackupMeta(null)).toEqual({
      lastSuccessDate: undefined,
      lastSuccessAt: undefined,
      lastAttemptAt: undefined,
      lastVaultFilename: undefined,
      lastInvestmentsFilename: undefined,
      lastError: undefined,
      lastPruneWarning: undefined,
      lastInvestmentsWarning: undefined,
    });
    expect(
      normalizeAutoBackupMeta({
        lastSuccessDate: '27-12-2026',
        lastError: '  errore  ',
        lastPruneWarning: 123,
      })
    ).toMatchObject({ lastSuccessDate: undefined, lastError: 'errore', lastPruneWarning: undefined });
  });

  it('persiste impostazioni e metadati in localStorage con chiavi versionate', () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    saveAutoBackupSettings({
      enabled: false,
      frequency: 'daily',
      backupOnExitIfChanged: false,
      retention: 500,
      includeInvestmentsJson: true,
    });
    expect(JSON.parse(storage.getItem(AUTO_BACKUP_SETTINGS_KEY)!).retention).toBe(365);
    expect(loadAutoBackupSettings()).toEqual({
      enabled: false,
      frequency: 'daily',
      backupOnExitIfChanged: false,
      retention: 365,
      includeInvestmentsJson: true,
    });
    storage.setItem(AUTO_BACKUP_SETTINGS_KEY, '{rotto');
    expect(loadAutoBackupSettings()).toEqual(DEFAULT_AUTO_BACKUP_SETTINGS);

    saveAutoBackupMeta({ lastSuccessDate: '2026-12-27', lastVaultFilename: 'x.vault' });
    expect(loadAutoBackupMeta().lastSuccessDate).toBe('2026-12-27');
    storage.setItem(AUTO_BACKUP_META_KEY, 'non-json');
    expect(loadAutoBackupMeta()).toEqual({});
  });

  it('calcola il giorno locale e il catch-up giornaliero', () => {
    const local = new Date(2026, 11, 27, 23, 59, 0);
    expect(getLocalDayKey(local)).toBe('2026-12-27');
    expect(getLocalDayKey(new Date(2026, 0, 1, 0, 0, 0))).toBe('2026-01-01');
    expect(isAutoBackupDue({}, local)).toBe(true);
    expect(isAutoBackupDue({ lastSuccessDate: '2026-12-26' }, local)).toBe(true);
    expect(isAutoBackupDue({ lastSuccessDate: '2026-12-27' }, local)).toBe(false);
    expect(isAutoBackupDue({ lastSuccessDate: '2026-12-27' }, new Date(2026, 11, 28, 0, 0, 1))).toBe(
      true
    );
    // Intervalli orari 12h e 6h
    const base = new Date('2026-12-31T08:00:00.000Z');
    expect(isAutoBackupDue({}, base, '12h')).toBe(true);
    expect(
      isAutoBackupDue({ lastSuccessAt: '2026-12-31T00:00:00.000Z' }, base, '12h')
    ).toBe(false);
    expect(
      isAutoBackupDue({ lastSuccessAt: '2026-12-30T19:00:00.000Z' }, base, '12h')
    ).toBe(true);
    expect(
      isAutoBackupDue({ lastSuccessAt: '2026-12-31T03:00:00.000Z' }, base, '6h')
    ).toBe(false);
    expect(
      isAutoBackupDue({ lastSuccessAt: '2026-12-31T01:30:00.000Z' }, base, '6h')
    ).toBe(true);
  });
});

describe('backup automatici: rotazione e conservazione', () => {
  it('ordina dal più recente e gestisce i duplicati del sistema', () => {
    const sorted = sortAutoBackupsNewestFirst([
      { name: autoVault('2026-12-25_080000') },
      { name: autoVault('2026-12-27_080000') },
      { name: autoVault('2026-12-26_080000', 2) },
      { name: autoVault('2026-12-26_080000', 1) },
      { name: autoVault('2026-12-26_080000') },
    ]);
    expect(sorted.map((s) => s.name)).toEqual([
      autoVault('2026-12-27_080000'),
      autoVault('2026-12-26_080000', 2),
      autoVault('2026-12-26_080000', 1),
      autoVault('2026-12-26_080000'),
      autoVault('2026-12-25_080000'),
    ]);
  });

  it('elimina solo gli automatici oltre la soglia e non tocca i manuali', () => {
    const entries = [
      { name: autoVault('2026-12-27_080000') },
      { name: autoVault('2026-12-26_080000') },
      { name: autoVault('2026-12-25_080000') },
      { name: autoVault('2026-12-24_080000') },
      { name: 'sentinel-wealth-2026-12-01_080000.vault' },
      { name: 'sentinel-wealth-2020-01-01_080000.vault' },
      { name: 'mio-backup.vault' },
      { name: 'sentinel-wealth-auto-2026-02-30_080000.vault' },
      { name: 'sentinel-wealth-auto-2026-12-20_080000.vault.bak' },
      { name: autoInv('2026-12-27_080000') },
      { name: 'sentinel-investimenti-2020-01-01_080000.json' },
    ];
    const toDelete = selectAutoBackupsToPrune(entries, {
      retention: 2,
      includeInvestmentsJson: false,
    });
    expect(toDelete).toEqual([autoVault('2026-12-25_080000'), autoVault('2026-12-24_080000')]);
  });

  it('applica la conservazione separatamente a vault e investimenti JSON', () => {
    const entries = [
      { name: autoVault('2026-12-27_080000') },
      { name: autoVault('2026-12-26_080000') },
      { name: autoVault('2026-12-25_080000') },
      { name: autoInv('2026-12-27_080000') },
      { name: autoInv('2026-12-26_080000') },
      { name: autoInv('2026-12-25_080000') },
    ];
    const withInvestments = selectAutoBackupsToPrune(entries, {
      retention: 2,
      includeInvestmentsJson: true,
    });
    expect(withInvestments.sort()).toEqual(
      [autoVault('2026-12-25_080000'), autoInv('2026-12-25_080000')].sort()
    );
    const moduleOff = selectAutoBackupsToPrune(
      entries,
      { retention: 2, includeInvestmentsJson: true },
      { investmentsActive: false }
    );
    expect(moduleOff).toEqual([autoVault('2026-12-25_080000')]);
    const investmentsDisabled = selectAutoBackupsToPrune(entries, {
      retention: 2,
      includeInvestmentsJson: false,
    });
    expect(investmentsDisabled).toEqual([autoVault('2026-12-25_080000')]);
  });

  it('conserva 1 copia per tipo e non elimina nulla se sotto soglia', () => {
    const entries = [
      { name: autoVault('2026-12-27_080000') },
      { name: autoVault('2026-12-27_080000', 1) },
    ];
    expect(
      selectAutoBackupsToPrune(entries, { retention: 1, includeInvestmentsJson: false })
    ).toEqual([autoVault('2026-12-27_080000')]);
    expect(
      selectAutoBackupsToPrune(entries, { retention: 365, includeInvestmentsJson: false })
    ).toEqual([]);
  });

  it('normalizza valori anomali di conservazione durante la rotazione', () => {
    const entries = [
      { name: autoVault('2026-12-27_080000') },
      { name: autoVault('2026-12-26_080000') },
    ];
    expect(
      selectAutoBackupsToPrune(entries, { retention: 0, includeInvestmentsJson: false })
    ).toEqual([autoVault('2026-12-26_080000')]);
    expect(
      selectAutoBackupsToPrune(entries, { retention: 9999, includeInvestmentsJson: false })
    ).toEqual([]);
  });
});
