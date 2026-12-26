import { describe, expect, it } from 'vitest';
import {
  getAutoLockTimeoutMs,
  isAutoLockElapsed,
  normalizeAutoLockMinutes,
} from '../autoLock';

describe('blocco automatico (ADR-043/047)', () => {
  it('accetta solo valori previsti e degrada a 0', () => {
    expect(normalizeAutoLockMinutes(0)).toBe(0);
    expect(normalizeAutoLockMinutes(5)).toBe(5);
    expect(normalizeAutoLockMinutes('15')).toBe(15);
    expect(normalizeAutoLockMinutes(7)).toBe(0);
    expect(normalizeAutoLockMinutes(-1)).toBe(0);
    expect(normalizeAutoLockMinutes(undefined)).toBe(0);
  });

  it('calcola il timeout in millisecondi', () => {
    expect(getAutoLockTimeoutMs(0)).toBe(0);
    expect(getAutoLockTimeoutMs(5)).toBe(300_000);
    expect(getAutoLockTimeoutMs(999)).toBe(0);
  });

  it('scatta esattamente alla scadenza e mai con timeout disattivato', () => {
    expect(isAutoLockElapsed(1_000, 1_000 + 59_999, 1)).toBe(false);
    expect(isAutoLockElapsed(1_000, 1_000 + 60_000, 1)).toBe(true);
    expect(isAutoLockElapsed(0, 10_000_000, 0)).toBe(false);
    expect(isAutoLockElapsed(0, 10_000_000, 999)).toBe(false);
  });
});
