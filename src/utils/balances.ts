import type { Account, Transaction, TransactionKind } from '../types';

/** ADR-042: forma minima di un movimento per applicarne l'effetto su un saldo. */
export type BalanceDeltaTx = Pick<
  Transaction,
  'kind' | 'amountCents' | 'accountId' | 'toAccountId' | 'isInvestmentMove'
>;

/**
 * Applica (+1) o annulla (-1) l'effetto di un movimento sui saldi.
 * Unica regola contabile condivisa da Home, Conti, Carte, QuickAdd e Pianificate.
 */
export function applyTransactionDelta(
  balances: Map<string, number>,
  tx: BalanceDeltaTx,
  sign: 1 | -1 = 1
): void {
  const amount = tx.amountCents * sign;
  if (tx.kind === 'income') {
    balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) + amount);
  } else if (tx.kind === 'expense') {
    balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - amount);
  } else if (tx.kind === 'transfer' && (tx.toAccountId || tx.isInvestmentMove)) {
    balances.set(tx.accountId, (balances.get(tx.accountId) ?? 0) - amount);
    if (tx.toAccountId) {
      balances.set(tx.toAccountId, (balances.get(tx.toAccountId) ?? 0) + amount);
    }
  }
}

/** ADR-042: calcola il saldo corrente di tutti i conti (saldo iniziale + movimenti). */
export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const acc of accounts) balances.set(acc.id, acc.initialBalanceCents);
  for (const tx of transactions) applyTransactionDelta(balances, tx, 1);
  return balances;
}

export interface BalanceProjectionInput {
  kind: TransactionKind;
  /** Importo in centesimi, oppure null se il campo è vuoto/non valido. */
  amountCents: number | null;
  accountId: string;
  toAccountId?: string;
  /** Movimento in modifica: il suo effetto viene annullato prima di applicare il nuovo. */
  editingTransaction?: Transaction | null;
}

export interface BalanceProjection {
  /** Saldo attuale mostrato nell'app (include l'eventuale movimento in modifica). */
  sourceBeforeCents: number | null;
  destBeforeCents: number | null;
  /** Saldo dopo il salvataggio (null se l'importo non è valido). */
  sourceAfterCents: number | null;
  destAfterCents: number | null;
}

/**
 * ADR-042: proiezione del saldo per l'anteprima in QuickAdd/Pianificate.
 * - Nuovo movimento: saldo attuale ± importo.
 * - Modifica: si annulla prima il vecchio movimento, poi si applica quello nuovo.
 * - Importo vuoto/non valido: nessuna proiezione inventata (solo saldo attuale).
 */
export function projectBalances(
  balances: ReadonlyMap<string, number>,
  input: BalanceProjectionInput
): BalanceProjection {
  const { kind, amountCents, accountId, toAccountId, editingTransaction } = input;
  const sourceBeforeCents =
    accountId && balances.has(accountId) ? balances.get(accountId)! : null;
  const isTransfer = kind === 'transfer' && Boolean(toAccountId);
  const destBeforeCents =
    isTransfer && toAccountId && balances.has(toAccountId)
      ? balances.get(toAccountId)!
      : null;

  if (!accountId || amountCents === null || !Number.isFinite(amountCents) || amountCents <= 0) {
    return { sourceBeforeCents, destBeforeCents, sourceAfterCents: null, destAfterCents: null };
  }

  const working = new Map(balances);
  if (editingTransaction) applyTransactionDelta(working, editingTransaction, -1);
  applyTransactionDelta(
    working,
    {
      kind,
      amountCents,
      accountId,
      toAccountId: isTransfer ? toAccountId : undefined,
    },
    1
  );

  return {
    sourceBeforeCents,
    destBeforeCents,
    sourceAfterCents: working.get(accountId) ?? null,
    destAfterCents: isTransfer && toAccountId ? working.get(toAccountId) ?? null : null,
  };
}

/**
 * ADR-042: l'avviso "saldo insufficiente" è solo per uscite da conti non-carta.
 * Le carte di credito hanno saldo negativo fisiologico e non devono allarmare.
 */
export function shouldWarnInsufficientBalance(
  account: Pick<Account, 'type'> | undefined | null,
  kind: TransactionKind,
  afterCents: number | null
): boolean {
  if (!account || afterCents === null) return false;
  if (account.type === 'card') return false;
  if (kind === 'income') return false;
  return afterCents < 0;
}
