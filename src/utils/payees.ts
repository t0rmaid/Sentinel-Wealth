import type { Payee } from '../types';

/**
 * Normalizza un nome beneficiario per il rilevamento duplicati:
 * minuscole, senza accenti, punteggiatura/spazi ripetuti rimossi.
 */
export function normalizePayeeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export interface DuplicatePayeeGroup {
  key: string;
  payees: Payee[];
}

const PAYEE_SUFFIX_TOKENS = new Set([
  'it',
  'com',
  'net',
  'org',
  'eu',
  'srl',
  'srls',
  'spa',
  'snc',
  'sas',
  'sapa',
  'scarl',
  'ltd',
  'limited',
  'inc',
  'llc',
  'gmbh',
  'sarl',
]);

/**
 * Chiave di raggruppamento: nome normalizzato senza suffissi societari/dominio
 * finali (es. "Amazon.it" o "Amazon S.r.l." → "amazon"). Serve solo a proporre
 * possibili duplicati; non altera il nome mostrato né unisce nulla da solo.
 */
function payeeGroupKey(name: string): string {
  const tokens = normalizePayeeName(name).split(' ').filter(Boolean);
  let changed = true;
  while (changed && tokens.length > 1) {
    changed = false;
    const last = tokens[tokens.length - 1];
    if (PAYEE_SUFFIX_TOKENS.has(last)) {
      tokens.pop();
      changed = true;
      continue;
    }
    // "S.r.l." / "S.p.A." vengono spezzati in singole lettere da normalizePayeeName.
    if (tokens.length >= 3) {
      const tail = tokens.slice(-3);
      if (tail.every((t) => t.length === 1) && PAYEE_SUFFIX_TOKENS.has(tail.join(''))) {
        tokens.splice(tokens.length - 3, 3);
        changed = true;
      }
    }
  }
  return tokens.join(' ');
}

/**
 * Raggruppa i beneficiari con lo stesso nome normalizzato (solo gruppi con >= 2 voci).
 * Non unisce nulla automaticamente: la fusione resta manuale.
 */
export function findDuplicatePayeeGroups(payees: Payee[]): DuplicatePayeeGroup[] {
  const groups = new Map<string, Payee[]>();
  for (const payee of payees) {
    const key = payeeGroupKey(payee.name);
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(payee);
    else groups.set(key, [payee]);
  }
  return Array.from(groups.entries())
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => ({
      key,
      payees: list.slice().sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name, 'it')),
    }))
    .sort((a, b) => a.payees[0].name.localeCompare(b.payees[0].name, 'it'));
}

/** Sceglie il beneficiario da mantenere in un gruppo di duplicati (più usato, poi nome più corto). */
export function pickPreferredPayee(group: Payee[]): Payee {
  return group
    .slice()
    .sort(
      (a, b) =>
        b.usageCount - a.usageCount ||
        a.name.trim().length - b.name.trim().length ||
        a.name.localeCompare(b.name, 'it')
    )[0];
}
