/** Opzioni del blocco automatico del caveau (minuti; 0 = solo manuale). */
export const AUTO_LOCK_OPTIONS = [
  { value: 0, label: 'Mai' },
  { value: 1, label: '1 minuto' },
  { value: 5, label: '5 minuti' },
  { value: 15, label: '15 minuti' },
  { value: 30, label: '30 minuti' },
  { value: 60, label: '1 ora' },
] as const;

export function normalizeAutoLockMinutes(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return AUTO_LOCK_OPTIONS.some((o) => o.value === n) ? n : 0;
}

export function getAutoLockTimeoutMs(minutes: number): number {
  const normalized = normalizeAutoLockMinutes(minutes);
  return normalized > 0 ? normalized * 60_000 : 0;
}

export function isAutoLockElapsed(lastActivityAt: number, now: number, minutes: number): boolean {
  const timeout = getAutoLockTimeoutMs(minutes);
  if (timeout <= 0) return false;
  return now - lastActivityAt >= timeout;
}
