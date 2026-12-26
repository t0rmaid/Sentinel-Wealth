/**
 * Genera un identificativo univoco con prefisso.
 * Usa `crypto.randomUUID()` quando disponibile (WebView moderni, browser, Node 19+)
 * con fallback per ambienti senza Web Crypto.
 */
export function newId(prefix: string): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    return `${prefix}-${c.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
