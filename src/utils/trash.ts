import type { Account, RecurringRule, Transaction, TrashEntry } from '../types';
import { getPocketDescendantIds } from './accounts.ts';
import { newId } from './ids.ts';

/** ADR-033: giorni di conservazione nel Cestino prima della rimozione definitiva. */
export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = TRASH_RETENTION_DAYS * DAY_MS;

export function makeTrashEntryId(): string {
  return newId('trash');
}

/** Rimuove le voci scadute (oltre 30 giorni). */
export function purgeExpiredTrash(trash: TrashEntry[], now: Date = new Date()): TrashEntry[] {
  const cutoff = now.getTime() - RETENTION_MS;
  return trash.filter((entry) => {
    const t = new Date(entry.deletedAt).getTime();
    return Number.isFinite(t) && t >= cutoff;
  });
}

/** Giorni mancanti alla rimozione definitiva (0 = scade oggi). */
export function trashDaysRemaining(deletedAt: string, now: Date = new Date()): number {
  const t = new Date(deletedAt).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.ceil((t + RETENTION_MS - now.getTime()) / DAY_MS));
}

/** Movimenti e pianificate che dipendono da un conto (da cestinare/ripristinare in blocco). */
export function collectAccountBundle(
  accountId: string,
  transactions: Transaction[],
  recurringRules: RecurringRule[]
): { transactions: Transaction[]; recurringRules: RecurringRule[] } {
  return {
    transactions: transactions.filter((t) => t.accountId === accountId || t.toAccountId === accountId),
    recurringRules: recurringRules.filter((r) => r.accountId === accountId || r.toAccountId === accountId),
  };
}

/**
 * ADR-034: bundle atomico esteso del conto genitore con gli eventuali Pocket Revolut:
 * conto + Pocket discendenti + movimenti/pianificate di tutti gli account coinvolti.
 */
export function collectAccountBundleWithPockets(
  rootAccount: Account,
  accounts: Account[],
  transactions: Transaction[],
  recurringRules: RecurringRule[]
): {
  accounts: Account[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
} {
  const pocketIds = getPocketDescendantIds(accounts, rootAccount.id);
  const pockets = pocketIds
    .map((id) => accounts.find((a) => a.id === id))
    .filter((a): a is Account => Boolean(a));
  const ids = new Set<string>([rootAccount.id, ...pocketIds]);
  return {
    accounts: pockets,
    transactions: transactions.filter(
      (t) => ids.has(t.accountId) || (t.toAccountId ? ids.has(t.toAccountId) : false)
    ),
    recurringRules: recurringRules.filter(
      (r) => ids.has(r.accountId) || (r.toAccountId ? ids.has(r.toAccountId) : false)
    ),
  };
}

/**
 * ADR-088: etichetta categoria di un movimento nel Cestino.
 * "Trasferimento" solo per i trasferimenti; spese/entrate senza categoria → "Senza categoria".
 */
export function getTrashTransactionCategory(
  tx: Pick<Transaction, 'kind'> & { category?: string | null }
): string {
  const raw = (tx.category ?? '').trim();
  if (tx.kind === 'transfer') return raw || 'Trasferimento';
  return raw || 'Senza categoria';
}

/** Saldo del conto calcolato sul bundle al momento della cestinazione. */
export function computeAccountBundleBalanceCents(account: Account, transactions: Transaction[]): number {
  let balance = account.initialBalanceCents;
  for (const tx of transactions) {
    if (tx.kind === 'income' && tx.accountId === account.id) {
      balance += tx.amountCents;
    } else if (tx.kind === 'expense' && tx.accountId === account.id) {
      balance -= tx.amountCents;
    } else if (tx.kind === 'transfer') {
      if (tx.accountId === account.id) balance -= tx.amountCents;
      if (tx.toAccountId === account.id) balance += tx.amountCents;
    }
  }
  return balance;
}
