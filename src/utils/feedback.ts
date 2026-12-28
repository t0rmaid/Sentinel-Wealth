/** Durata minima percepibile dello stato occupato per azioni quasi istantanee. */
export const MIN_BUSY_FEEDBACK_MS = 550;
/** Durata dello stato di conferma breve (es. Fatto ✓). */
export const SUCCESS_FEEDBACK_MS = 1400;

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, Math.max(0, ms));
  });
}

/**
 * Esegue un'azione asincrona mantenendo visibile lo stato occupato per almeno
 * `minMs` millisecondi, così il feedback (spinner) è percepibile anche se
 * l'operazione si conclude subito.
 */
export async function withMinimumBusyDuration<T>(
  task: () => Promise<T> | T,
  minMs: number = MIN_BUSY_FEEDBACK_MS
): Promise<T> {
  const startedAt = Date.now();
  try {
    return await task();
  } finally {
    const elapsed = Date.now() - startedAt;
    const remaining = minMs - elapsed;
    if (remaining > 0) await sleepMs(remaining);
  }
}
