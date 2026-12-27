import { describe, expect, it } from 'vitest';
import {
  buildBackupFilename,
  formatBackupStamp,
  parseAutoBackupFilename,
  resolveManualExportFilename,
} from '../backupNaming';

const FIXED = new Date(2026, 11, 27, 9, 5, 7);

describe('nomi backup (ADR-060)', () => {
  it('usa timestamp locale e prefissi/estensioni corretti', () => {
    expect(formatBackupStamp(FIXED)).toBe('2026-12-27_090507');
    expect(buildBackupFilename('vault', FIXED, 'manual')).toBe(
      'sentinel-wealth-2026-12-27_090507.vault'
    );
    expect(buildBackupFilename('vault', FIXED, 'auto')).toBe(
      'sentinel-wealth-auto-2026-12-27_090507.vault'
    );
    expect(buildBackupFilename('investments', FIXED, 'manual')).toBe(
      'sentinel-investimenti-2026-12-27_090507.json'
    );
    expect(buildBackupFilename('investments', FIXED, 'auto')).toBe(
      'sentinel-investimenti-auto-2026-12-27_090507.json'
    );
  });

  it('vuoto o soli spazi → nome automatico con data/ora', () => {
    const r1 = resolveManualExportFilename('', 'vault', FIXED);
    expect(r1).toEqual({
      ok: true,
      filename: 'sentinel-wealth-2026-12-27_090507.vault',
      isCustom: false,
    });
    const r2 = resolveManualExportFilename('   ', 'investments', FIXED);
    expect(r2).toEqual({
      ok: true,
      filename: 'sentinel-investimenti-2026-12-27_090507.json',
      isCustom: false,
    });
  });

  it('nome personalizzato: aggiunge l’estensione senza raddoppiarla', () => {
    expect(resolveManualExportFilename('backup-gennaio', 'vault', FIXED)).toEqual({
      ok: true,
      filename: 'backup-gennaio.vault',
      isCustom: true,
    });
    expect(resolveManualExportFilename('backup-gennaio.vault', 'vault', FIXED)).toEqual({
      ok: true,
      filename: 'backup-gennaio.vault',
      isCustom: true,
    });
    expect(resolveManualExportFilename('BACKUP.VAULT', 'vault', FIXED)).toEqual({
      ok: true,
      filename: 'BACKUP.vault',
      isCustom: true,
    });
    expect(resolveManualExportFilename('investimenti 2026', 'investments', FIXED)).toEqual({
      ok: true,
      filename: 'investimenti 2026.json',
      isCustom: true,
    });
    expect(resolveManualExportFilename('investimenti.JSON', 'investments', FIXED)).toEqual({
      ok: true,
      filename: 'investimenti.json',
      isCustom: true,
    });
  });

  it('rimuove spazi/punti finali e spazi esterni', () => {
    expect(resolveManualExportFilename('  mio-backup...  ', 'vault', FIXED)).toEqual({
      ok: true,
      filename: 'mio-backup.vault',
      isCustom: true,
    });
  });

  it('rifiuta caratteri vietati, nomi riservati e prefisso automatico', () => {
    for (const bad of ['a/b', 'a\\b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', 'a\nb']) {
      const r = resolveManualExportFilename(bad, 'vault', FIXED);
      expect(r.ok, bad).toBe(false);
    }
    for (const reserved of ['CON', 'con', 'NUL', 'nul.txt', 'COM1', 'lpt9', 'PRN', 'AUX']) {
      const r = resolveManualExportFilename(reserved, 'vault', FIXED);
      expect(r.ok, reserved).toBe(false);
    }
    for (const prefix of [
      'sentinel-wealth-auto-2026-12-27_090507',
      'SENTINEL-WEALTH-AUTO-test',
      'sentinel-investimenti-auto-x',
    ]) {
      const r = resolveManualExportFilename(prefix, 'vault', FIXED);
      expect(r.ok, prefix).toBe(false);
    }
    for (const empty of ['.', '..', '.vault', ' .vault ']) {
      const r = resolveManualExportFilename(empty, 'vault', FIXED);
      expect(r.ok, empty).toBe(false);
    }
  });

  it('limita la lunghezza massima del nome finale', () => {
    const maxBase = 'a'.repeat(80 - '.vault'.length);
    expect(resolveManualExportFilename(maxBase, 'vault', FIXED).ok).toBe(true);
    const tooLong = resolveManualExportFilename(`${maxBase}b`, 'vault', FIXED);
    expect(tooLong.ok).toBe(false);
  });

  it('riconosce solo i backup automatici validi', () => {
    expect(parseAutoBackupFilename('sentinel-wealth-auto-2026-12-27_090507.vault')).toEqual({
      kind: 'vault',
      stamp: '2026-12-27_090507',
      duplicateIndex: 0,
    });
    expect(
      parseAutoBackupFilename('sentinel-investimenti-auto-2024-02-29_235959 (2).json')
    ).toEqual({
      kind: 'investments',
      stamp: '2024-02-29_235959',
      duplicateIndex: 2,
    });
    const invalids = [
      'sentinel-wealth-2026-12-27_090507.vault',
      'sentinel-investimenti-2026-12-27_090507.json',
      'sentinel-wealth-corrotta-2026-12-27.vault',
      'sentinel-wealth-auto-2026-02-30_090507.vault',
      'sentinel-wealth-auto-2026-12-27_240000.vault',
      'sentinel-wealth-auto-2026-12-27_090060.vault',
      'sentinel-wealth-auto-2026-13-27_090507.vault',
      'sentinel-wealth-auto-2026-12-27_090507.json',
      'sentinel-investimenti-auto-2026-12-27_090507.vault',
      'sentinel-wealth-auto-2026-12-27_090507.vault.bak',
      'sentinel-wealth-auto-2026-12-27_090507 (x).vault',
      'altro-sentinel-wealth-auto-2026-12-27_090507.vault',
      '',
    ];
    for (const name of invalids) {
      expect(parseAutoBackupFilename(name), name).toBeNull();
    }
    expect(parseAutoBackupFilename(null as unknown as string)).toBeNull();
  });
});
