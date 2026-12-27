import { describe, expect, it } from 'vitest';
import {
  UPDATE_MANIFEST_URL,
  checkForDesktopAppUpdate,
  getUpdaterKind,
  isNewerVersion,
  normalizeUpdateProgress,
  parseUpdateManifest,
} from '../appUpdater';

const VALID_SHA = 'f03deb1e98bb680aa0c6d2b29771c0108b800750226927f82c36476561cbdacd';
const VALID_APK_URL =
  'https://github.com/t0rmaid/sentinel-wealth/releases/latest/download/SentinelWealth-release.apk';

const validManifest = {
  schemaVersion: 1,
  versionCode: 3,
  versionName: '1.2',
  apkUrl: VALID_APK_URL,
  sha256: VALID_SHA,
  size: 2304310,
  publishedAt: '2026-12-26T15:00:00Z',
  notes: 'Sheet picker Categoria e Conto + updater GitHub.',
};

describe('appUpdater (ADR-053)', () => {
  it('uses the static GitHub Releases latest manifest URL', () => {
    expect(UPDATE_MANIFEST_URL).toBe(
      'https://github.com/t0rmaid/sentinel-wealth/releases/latest/download/update.json'
    );
  });

  it('parses a valid manifest and normalizes sha256 to lowercase', () => {
    const parsed = parseUpdateManifest({
      ...validManifest,
      sha256: VALID_SHA.toUpperCase(),
    });
    expect(parsed.versionCode).toBe(3);
    expect(parsed.versionName).toBe('1.2');
    expect(parsed.sha256).toBe(VALID_SHA);
    expect(parsed.notes).toContain('Sheet picker');
  });

  it('rejects unsupported schema versions', () => {
    expect(() => parseUpdateManifest({ ...validManifest, schemaVersion: 2 })).toThrow();
  });

  it('rejects untrusted or non-APK URLs', () => {
    expect(() =>
      parseUpdateManifest({ ...validManifest, apkUrl: 'https://evil.example/app.apk' })
    ).toThrow();
    expect(() =>
      parseUpdateManifest({
        ...validManifest,
        apkUrl: 'https://github.com/t0rmaid/sentinel-wealth/releases/latest/download/update.json',
      })
    ).toThrow();
  });

  it('rejects malformed sha256 digests and invalid sizes', () => {
    expect(() => parseUpdateManifest({ ...validManifest, sha256: 'abc123' })).toThrow();
    expect(() => parseUpdateManifest({ ...validManifest, size: 10 })).toThrow();
  });

  it('compares versionCode accurately', () => {
    const parsed = parseUpdateManifest(validManifest);
    expect(isNewerVersion(2, parsed)).toBe(true);
    expect(isNewerVersion(3, parsed)).toBe(false);
    expect(isNewerVersion(4, parsed)).toBe(false);
  });

  it('normalizza la percentuale del pulsante progresso tra 0 e 100', () => {
    expect(normalizeUpdateProgress(-5)).toBe(0);
    expect(normalizeUpdateProgress(0)).toBe(0);
    expect(normalizeUpdateProgress(41.4)).toBe(41);
    expect(normalizeUpdateProgress(99.6)).toBe(100);
    expect(normalizeUpdateProgress(150)).toBe(100);
    expect(normalizeUpdateProgress(Number.NaN)).toBe(0);
    expect(normalizeUpdateProgress(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('riconosce il tipo updater e rifiuta il controllo desktop fuori da Tauri', async () => {
    expect(getUpdaterKind()).toBe('web');
    const res = await checkForDesktopAppUpdate();
    expect(res.status).toBe('error');
    expect(res.error).toContain('app desktop');
  });
});
