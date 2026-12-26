import type { Account, AccountType } from '../types';
import { resolveBankLogoId } from './bankLogos.ts';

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

export function sameAccountLabel(a?: string | null, b?: string | null): boolean {
  const na = normalizeAccountLabel(a);
  if (!na) return false;
  return na === normalizeAccountLabel(b);
}

/**
 * ADR-034: sottotitolo di un conto senza ridondanze.
 * L'istituto compare solo se non coincide con il nome del conto né con il tipo
 * (es. conto "Revolut" con istituto "Revolut" → solo "Conto deposito").
 */
export function getAccountSubtitleParts(acc: Account, typeLabel: string): string[] {
  const primary = acc.isBroker ? 'Broker' : typeLabel;
  const parts: string[] = [];
  if (primary && !sameAccountLabel(primary, acc.name)) parts.push(primary);
  const inst = acc.institution?.trim();
  if (inst && !sameAccountLabel(inst, acc.name) && !sameAccountLabel(inst, primary)) {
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

/** Conti principali (Revolut / Buddybank, non carte, non Pocket) disponibili come genitori. */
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
