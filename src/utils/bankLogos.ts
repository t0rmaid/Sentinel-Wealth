/**
 * ADR-032: loghi minimal monocromatici degli istituti riconosciuti.
 * L'identità del logo è SEMPRE l'istituto (campo `institution` di conti/carte,
 * `name` per i broker), mai il nome personalizzato del conto.
 */
export type BankLogoId = 'revolut' | 'bper' | 'directa' | 'buddybank' | 'cryptocom' | 'paypal';

export const BANK_LOGO_LABELS: Record<BankLogoId, string> = {
  revolut: 'Revolut',
  bper: 'BPER',
  directa: 'Directa',
  buddybank: 'Buddybank',
  cryptocom: 'Crypto.com',
  paypal: 'PayPal',
};

/** Voci proposte dal picker "Banca / Istituto" (ordinate alfabeticamente). */
export const BANK_INSTITUTION_OPTIONS: string[] = [
  'BPER',
  'Buddybank',
  'Crypto.com',
  'Directa',
  'PayPal',
  'Revolut',
].sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }));

function normalizeInstitution(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Riconosce l'istituto a partire dal testo libero del campo Banca / Istituto.
 * Case-insensitive, ignora spazi/punteggiatura e accenti (es. "Buddy Bank" → buddybank,
 * "BPER Banca" → bper, "Directa SIM" → directa).
 */
export function resolveBankLogoId(institution?: string | null): BankLogoId | null {
  if (!institution) return null;
  const normalized = normalizeInstitution(institution);
  if (!normalized) return null;
  if (normalized.includes('revolut')) return 'revolut';
  if (normalized.includes('bper')) return 'bper';
  if (normalized.includes('directa')) return 'directa';
  if (normalized.includes('buddybank')) return 'buddybank';
  if (normalized.includes('cryptocom') || normalized === 'crypto') return 'cryptocom';
  if (normalized.includes('paypal')) return 'paypal';
  return null;
}
