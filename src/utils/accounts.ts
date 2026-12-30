import type { Account, AccountType } from '../types';
import { normalizeInstitutionLabel, resolveBankLogoId } from './bankLogos.ts';

/** ADR-034: etichette leggibili dei tipi conto (fuori da AccountsView). */
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conto corrente',
  savings_deposit: 'Conto deposito',
  card: 'Carta',
  cash: 'Contanti',
};

export function normalizeAccountLabel(value?: string | null): string {
  return (value ?? '').trim().toLowerCase();
}

/**
 * ADR-088: confronta le etichette tenendo conto degli alias storici degli istituti
 * (es. nome conto "Buddybank" e istituto mostrato "buddy UniCredit" restano equivalenti).
 */
export function sameAccountLabel(a?: string | null, b?: string | null): boolean {
  const na = normalizeAccountLabel(normalizeInstitutionLabel(a));
  if (!na) return false;
  return na === normalizeAccountLabel(normalizeInstitutionLabel(b));
}

function accountLabelWords(value?: string | null): string[] {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * ADR-089: riconosce se il nome del conto menziona già l'istituto a livello di
 * parole intere (case/accenti/punteggiatura ignorati, alias storici inclusi).
 * Esempi: "BPER Conto" menziona "BPER" (nessun sottotitolo), "SuperBPER" no;
 * "Buddybank Conto" menziona "buddy UniCredit" tramite alias.
 */
export function accountNameMentionsInstitution(
  name?: string | null,
  institution?: string | null
): boolean {
  const institutionWords = accountLabelWords(normalizeInstitutionLabel(institution));
  if (institutionWords.length === 0) return false;
  const rawNameWords = accountLabelWords(name);
  if (rawNameWords.length === 0) return false;

  // Espande le parole del nome che sono alias noti (es. "Buddybank" → "buddy UniCredit")
  // così il confronto resta per parole intere anche con i nomi storici.
  const nameWords: string[] = [];
  for (const word of rawNameWords) {
    const normalizedWord = normalizeInstitutionLabel(word);
    const expanded = accountLabelWords(normalizedWord);
    if (expanded.length > 0) nameWords.push(...expanded);
  }

  for (let i = 0; i <= nameWords.length - institutionWords.length; i += 1) {
    let matches = true;
    for (let j = 0; j < institutionWords.length; j += 1) {
      if (nameWords[i + j] !== institutionWords[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

/**
 * ADR-034: sottotitolo di un conto senza ridondanze.
 * L'istituto compare solo se non è già menzionato nel nome del conto (ADR-089)
 * né coincide con il tipo (es. conto "Revolut" con istituto "Revolut" → solo "Conto deposito").
 */
export function getAccountSubtitleParts(acc: Account, typeLabel: string): string[] {
  const primary = acc.isBroker ? 'Broker' : typeLabel;
  const parts: string[] = [];
  if (primary && !sameAccountLabel(primary, acc.name)) parts.push(primary);
  const inst = normalizeInstitutionLabel(acc.institution);
  if (
    inst &&
    !accountNameMentionsInstitution(acc.name, inst) &&
    !sameAccountLabel(inst, primary)
  ) {
    parts.push(inst);
  }
  return parts;
}

export function getAccountSubtitle(acc: Account, typeLabel?: string): string {
  const label = acc.type === 'card' ? 'Carta' : typeLabel ?? ACCOUNT_TYPE_LABELS[acc.type] ?? 'Conto';
  return getAccountSubtitleParts(acc, label).join(' · ');
}

/**
 * ADR-042: conti selezionabili per un nuovo movimento.
 * Gli archiviati restano esclusi, salvo quelli già in uso (es. movimento in modifica).
 */
export function getSelectableAccounts(
  accounts: Account[],
  keepIds: Array<string | null | undefined> = []
): Account[] {
  const keep = new Set(keepIds.filter((id): id is string => Boolean(id)));
  return accounts.filter((a) => !a.isArchived || keep.has(a.id));
}

/** ADR-034: un conto è un Pocket se ha un conto genitore. */
export function isPocketAccount(acc: Pick<Account, 'parentAccountId'>): boolean {
  return Boolean(acc.parentAccountId);
}

export function getPocketChildren(accounts: Account[], parentId: string): Account[] {
  return accounts.filter((a) => a.parentAccountId === parentId);
}

/** ADR-034: id dei Pocket discendenti (un livello, con protezione anti-ciclo). */
export function getPocketDescendantIds(accounts: Account[], rootId: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>([rootId]);
  const visit = (parentId: string) => {
    for (const a of accounts) {
      if (a.parentAccountId === parentId && !seen.has(a.id)) {
        seen.add(a.id);
        result.push(a.id);
        visit(a.id);
      }
    }
  };
  visit(rootId);
  return result;
}

export interface HierarchicalAccount {
  account: Account;
  depth: number;
}

/**
 * ADR-034: ordina i conti mettendo ogni Pocket subito sotto il proprio genitore,
 * preservando l'ordine relativo originale. I conti orfani restano in prima posizione.
 */
export function orderAccountsHierarchically(accounts: Account[]): HierarchicalAccount[] {
  const idSet = new Set(accounts.map((a) => a.id));
  const ordered: HierarchicalAccount[] = [];
  const visited = new Set<string>();

  const visit = (acc: Account, depth: number) => {
    if (visited.has(acc.id)) return;
    visited.add(acc.id);
    ordered.push({ account: acc, depth });
    for (const child of accounts) {
      if (child.parentAccountId === acc.id) visit(child, depth + 1);
    }
  };

  for (const acc of accounts) {
    if (acc.parentAccountId && idSet.has(acc.parentAccountId)) continue;
    visit(acc, 0);
  }
  for (const acc of accounts) visit(acc, 0);
  return ordered;
}

/** ADR-034 / ADR-045: istituti che supportano i sottoconti Pocket. */
export const POCKET_CAPABLE_BANKS = new Set(['revolut', 'buddybank']);

/** Conti principali (Revolut / buddy UniCredit, non carte, non Pocket) disponibili come genitori. */
export function getRevolutPrimaryAccounts(
  accounts: Account[],
  options?: { excludeId?: string; includeAccountId?: string }
): Account[] {
  return accounts.filter((a) => {
    if (a.id === options?.excludeId) return false;
    if (a.type === 'card') return false;
    if (a.parentAccountId) return false;
    const bankId = resolveBankLogoId(a.institution);
    if (!bankId || !POCKET_CAPABLE_BANKS.has(bankId)) return false;
    if (!a.isArchived) return true;
    return a.id === options?.includeAccountId;
  });
}


function accountScopeSet(accounts: Account[], visibleIds?: Iterable<string>): Set<string> {
  return visibleIds ? new Set(visibleIds) : new Set(accounts.map((a) => a.id));
}

function replaceScopeOrder(
  accounts: Account[],
  scope: Set<string>,
  orderedScope: Account[]
): Account[] {
  const firstScopeIndex = accounts.findIndex((a) => scope.has(a.id));
  if (firstScopeIndex < 0) return accounts;
  const before = accounts.slice(0, firstScopeIndex).filter((a) => !scope.has(a.id));
  const after = accounts.slice(firstScopeIndex).filter((a) => !scope.has(a.id));
  return [...before, ...orderedScope, ...after];
}

function orderedScopeBlocks(
  accounts: Account[],
  roots: Account[],
  scope: Set<string>
): Account[] {
  const ordered: Account[] = [];
  const visited = new Set<string>();
  const visit = (acc: Account) => {
    if (visited.has(acc.id) || !scope.has(acc.id)) return;
    visited.add(acc.id);
    ordered.push(acc);
    for (const child of accounts) {
      if (child.parentAccountId === acc.id) visit(child);
    }
  };
  for (const root of roots) visit(root);
  for (const acc of accounts) {
    if (scope.has(acc.id) && !visited.has(acc.id)) visit(acc);
  }
  return ordered;
}

/**
 * Sposta un conto principale (insieme a tutti i suoi Pocket, atomico) di `delta`
 * posizioni tra i conti principali visibili. I conti fuori dallo scope (es. carte,
 * archiviati) restano nelle posizioni originali.
 */
export function moveAccountBlock(
  accounts: Account[],
  rootId: string,
  delta: number,
  visibleIds?: Iterable<string>
): Account[] {
  if (delta === 0) return accounts;
  const scope = accountScopeSet(accounts, visibleIds);
  if (!scope.has(rootId)) return accounts;
  const idSet = new Set(accounts.map((a) => a.id));
  const roots = accounts.filter(
    (a) =>
      scope.has(a.id) &&
      (!a.parentAccountId || !idSet.has(a.parentAccountId) || !scope.has(a.parentAccountId))
  );
  const index = roots.findIndex((a) => a.id === rootId);
  if (index < 0) return accounts;
  const target = index + delta;
  if (target < 0 || target >= roots.length) return accounts;
  const nextRoots = roots.slice();
  const [moved] = nextRoots.splice(index, 1);
  nextRoots.splice(target, 0, moved);
  const ordered = orderedScopeBlocks(accounts, nextRoots, scope);
  return replaceScopeOrder(accounts, scope, ordered);
}

/**
 * Sposta un Pocket di `delta` posizioni tra i fratelli dello stesso genitore,
 * lasciando intatto il resto dell'elenco conti.
 */
export function movePocketAccount(
  accounts: Account[],
  pocketId: string,
  delta: number,
  visibleIds?: Iterable<string>
): Account[] {
  if (delta === 0) return accounts;
  const scope = accountScopeSet(accounts, visibleIds);
  const pocket = accounts.find((a) => a.id === pocketId);
  if (!pocket?.parentAccountId || !scope.has(pocketId)) return accounts;
  const parentId = pocket.parentAccountId;
  const siblings = accounts.filter(
    (a) => a.parentAccountId === parentId && scope.has(a.id)
  );
  const index = siblings.findIndex((a) => a.id === pocketId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= siblings.length) return accounts;
  const orderedIds = siblings.map((a) => a.id);
  const [movedId] = orderedIds.splice(index, 1);
  orderedIds.splice(target, 0, movedId);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const nextSiblings = orderedIds.map((id) => byId.get(id)!);
  let cursor = 0;
  return accounts.map((a) =>
    a.parentAccountId === parentId && scope.has(a.id) ? nextSiblings[cursor++] : a
  );
}
