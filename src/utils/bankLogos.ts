/**
 * ADR-032: loghi minimal monocromatici degli istituti riconosciuti.
 * L'identità del logo è SEMPRE l'istituto (campo `institution` di conti/carte,
 * `name` per i broker), mai il nome personalizzato del conto.
 */
export type BankLogoId = 'revolut' | 'bper' | 'directa' | 'buddybank' | 'cryptocom' | 'paypal';

export const BANK_LOGO_LABELS: Record<BankLogoId, string> = {
  revolut: 'Revolut',
  bper: 'BPER',
  directa: 'Directa SIM',
  buddybank: 'buddy UniCredit',
  cryptocom: 'Crypto.com',
  paypal: 'PayPal',
};

/** Voci proposte dal picker "Fornitore conto" (ordinate alfabeticamente). */
export const BANK_INSTITUTION_OPTIONS: string[] = [
  'BPER',
  'buddy UniCredit',
  'Crypto.com',
  'Directa SIM',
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
 * ADR-088: alias storici dei nomi istituto/broker mostrati con il nome ufficiale attuale.
 * La mappa scatta solo su corrispondenza esatta (normalizzata): valori più specifici
 * come "Directa Investimenti" o "Buddybank Business" restano invariati.
 */
const LEGACY_LABEL_ALIASES: Record<string, string> = {
  buddybank: 'buddy UniCredit',
  buddyunicredit: 'buddy UniCredit',
  buddy: 'buddy UniCredit',
  directa: 'Directa SIM',
  directasim: 'Directa SIM',
};

/**
 * ADR-088: normalizza in visualizzazione un nome istituto/broker noto
 * (es. "Buddybank" → "buddy UniCredit", "Directa" → "Directa SIM").
 * Il valore salvato nel vault non viene riscritto finché il conto non viene salvato.
 */
export function normalizeInstitutionLabel(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const canonical = LEGACY_LABEL_ALIASES[normalizeInstitution(trimmed)];
  return canonical ?? trimmed;
}

/** Alias semantico per i nomi broker (stessa mappa degli istituti). */
export function normalizeBrokerLabel(raw?: string | null): string {
  return normalizeInstitutionLabel(raw);
}

/**
 * Riconosce l'istituto a partire dal testo libero del campo Fornitore conto.
 * Case-insensitive, ignora spazi/punteggiatura e accenti (es. "Buddy Bank" → buddybank,
 * "buddy UniCredit" → buddybank, "BPER Banca" → bper, "Directa SIM" → directa).
 */
export function resolveBankLogoId(institution?: string | null): BankLogoId | null {
  if (!institution) return null;
  const normalized = normalizeInstitution(institution);
  if (!normalized) return null;
  if (normalized.includes('revolut')) return 'revolut';
  if (normalized.includes('bper')) return 'bper';
  if (normalized.includes('directa')) return 'directa';
  if (normalized.includes('buddyunicredit') || normalized.includes('buddybank') || normalized === 'buddy') {
    return 'buddybank';
  }
  if (normalized.includes('cryptocom') || normalized === 'crypto') return 'cryptocom';
  if (normalized.includes('paypal')) return 'paypal';
  return null;
}
