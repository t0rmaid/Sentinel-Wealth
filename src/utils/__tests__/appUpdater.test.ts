import { describe, expect, it } from 'vitest';
import {
  UPDATE_MANIFEST_URL,
  isNewerVersion,
  parseUpdateManifest,
} from '../appUpdater';

const VALID_SHA = 'f03deb1e98bb680aa0c6d2b29771c0108b800750226927f82c36476561cbdacd';
const VALID_APK_URL =
  'https://github.com/t0rmaid/Sentinel-Wealth/releases/latest/download/SentinelWealth-release.apk';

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
      'https://github.com/t0rmaid/Sentinel-Wealth/releases/latest/download/update.json'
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
        apkUrl: 'https://github.com/t0rmaid/Sentinel-Wealth/releases/latest/download/update.json',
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
});
