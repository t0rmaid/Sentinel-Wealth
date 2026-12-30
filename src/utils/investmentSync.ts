import type { Account, AssetValuation, Broker, InvestmentAsset, Transaction } from '../types';
import { getCostBasisCents } from './format';
import { normalizeBrokerLabel } from './bankLogos';

/** ADR-074: un conto può essere collegato a un broker solo se esiste, non è una carta e non è archiviato. */
export function isEligibleBrokerLinkedAccount(account: Account | undefined | null): boolean {
  return Boolean(account && !account.isArchived && account.type !== 'card');
}

export function isDerivedInvestmentTransaction(tx: Pick<Transaction, 'isInvestmentMove'>): boolean {
  return Boolean(tx.isInvestmentMove);
}

/**
 * ADR-074: rimuove i collegamenti broker → conto diventati non validi
 * (conto eliminato, archiviato o non idoneo come una carta).
 */
export function sanitizeBrokerLinkedAccounts(
  brokers: Broker[],
  accounts: Account[]
): { brokers: Broker[]; changed: boolean } {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  let changed = false;
  const next = brokers.map((broker) => {
    if (!broker.linkedAccountId) return broker;
    if (isEligibleBrokerLinkedAccount(accountById.get(broker.linkedAccountId))) return broker;
    changed = true;
    return { ...broker, linkedAccountId: undefined };
  });
  return { brokers: changed ? next : brokers, changed };
}

function isSameGeneratedTransaction(prev: Transaction, next: Transaction): boolean {
  return (
    prev.id === next.id &&
    prev.date === next.date &&
    prev.amountCents === next.amountCents &&
    prev.kind === next.kind &&
    prev.accountId === next.accountId &&
    prev.toAccountId === next.toAccountId &&
    prev.categoryId === next.categoryId &&
    prev.category === next.category &&
    prev.payee === next.payee &&
    prev.isReimbursement === next.isReimbursement &&
    prev.note === next.note &&
    prev.recurringRuleId === next.recurringRuleId &&
    prev.createdAt === next.createdAt &&
    prev.isInvestmentMove === next.isInvestmentMove &&
    prev.investmentRefId === next.investmentRefId
  );
}

/**
 * ADR-073/074: sincronizza in modo idempotente i movimenti di acquisto investimenti
 * (ETF lots e BOT/Obbligazioni) sul conto liquidità collegato al broker.
 * - `kind: 'transfer'` con `isInvestmentMove: true` e `toAccountId: undefined`:
 *   scala il saldo del conto liquidità, NON entra mai nel Bilancio mensile (spese/entrate).
 * - Tutti i movimenti normali dell'utente restano intatti.
 * - I movimenti derivati vengono riallineati su tutti i campi e rimossi se il conto
 *   collegato non è più valido (assente, archiviato o carta) o se il lotto/asset sparisce.
 */
export function syncBrokerInvestmentTransactions(
  brokers: Broker[],
  assets: InvestmentAsset[],
  transactions: Transaction[],
  accounts?: Account[]
): { transactions: Transaction[]; changed: boolean } {
  const brokerById = new Map(brokers.map((b) => [b.id, b]));
  const accountById = accounts ? new Map(accounts.map((a) => [a.id, a])) : null;
  const existingInvByRef = new Map<string, Transaction>();
  const nonInvTransactions: Transaction[] = [];
  let derivedCount = 0;

  for (const tx of transactions) {
    if (tx.isInvestmentMove) {
      derivedCount += 1;
      if (tx.investmentRefId) existingInvByRef.set(tx.investmentRefId, tx);
    } else {
      nonInvTransactions.push(tx);
    }
  }

  const desired: Transaction[] = [];
  for (const asset of assets) {
    const broker = brokerById.get(asset.brokerId);
    const linkedAccountId = broker?.linkedAccountId;
    if (!linkedAccountId) continue;
    if (accountById && !isEligibleBrokerLinkedAccount(accountById.get(linkedAccountId))) continue;

    if (asset.assetClass === 'etf') {
      const lots = asset.lots ?? [];
      for (const lot of lots) {
        const amountCents = Math.round(lot.quantity * lot.unitPriceCents) + Math.max(0, lot.feesCents ?? 0);
        if (amountCents <= 0) continue;
        const refId = `lot:${asset.id}:${lot.id}`;
        const prev = existingInvByRef.get(refId);
        desired.push({
          id: prev?.id ?? `inv_${asset.id}_${lot.id}`,
          date: lot.date,
          amountCents,
          kind: 'transfer',
          accountId: linkedAccountId,
          category: 'Investimento',
          payee: asset.ticker,
          note: `Acquisto ${asset.ticker}${lot.note ? ` · ${lot.note}` : ''}`,
          isInvestmentMove: true,
          investmentRefId: refId,
          createdAt: prev?.createdAt ?? Date.now(),
        });
      }
    } else {
      const amountCents = asset.purchaseCostCents ?? getCostBasisCents(asset);
      if (amountCents <= 0) continue;
      const refId = `bond:${asset.id}`;
      const prev = existingInvByRef.get(refId);
      const label = asset.ticker?.trim() || asset.name;
      desired.push({
        id: prev?.id ?? `inv_bond_${asset.id}`,
        date: asset.purchaseDate || asset.lastValuedAt,
        amountCents,
        kind: 'transfer',
        accountId: linkedAccountId,
        category: 'Investimento',
        payee: label,
        note: `Acquisto ${label}`,
        isInvestmentMove: true,
        investmentRefId: refId,
        createdAt: prev?.createdAt ?? Date.now(),
      });
    }
  }

  // Controlla se è cambiato qualcosa rispetto ai movimenti derivati precedenti
  let changed =
    derivedCount !== existingInvByRef.size || desired.length !== existingInvByRef.size;
  if (!changed) {
    for (const next of desired) {
      const prev = existingInvByRef.get(next.investmentRefId!);
      if (!prev || !isSameGeneratedTransaction(prev, next)) {
        changed = true;
        break;
      }
    }
  }

  return {
    transactions: changed ? [...desired, ...nonInvTransactions] : transactions,
    changed,
  };
}

/**
 * ADR-073: serie storica investimenti con backfill basato sulle DATE DI ACQUISTO reali.
 * - Per le date >= prima valutazione reale dell'asset: usa carry-forward di `asset_valuations`.
 * - Per le date precedenti: somma il costo dei lotti ETF (con `lot.date <= giorno`)
 *   o il costo del BOT (se `(purchaseDate || lastValuedAt) <= giorno`).
 */
export function buildInvestmentsHistoryWithBackfill(
  valuations: AssetValuation[],
  assets: InvestmentAsset[],
  dates: string[]
): number[] {
  const byAsset = new Map<string, AssetValuation[]>();
  for (const a of assets) byAsset.set(a.id, []);
  for (const v of valuations) {
    const list = byAsset.get(v.assetId);
    if (list) list.push(v);
  }
  for (const list of byAsset.values()) {
    list.sort((a, b) => a.valuedAt.slice(0, 10).localeCompare(b.valuedAt.slice(0, 10)));
  }

  return dates.map((date) => {
    const day = date.slice(0, 10);
    let total = 0;

    for (const asset of assets) {
      const list = byAsset.get(asset.id) ?? [];
      let latestVal: AssetValuation | undefined;
      for (const v of list) {
        if (v.valuedAt.slice(0, 10) <= day) latestVal = v;
        else break;
      }
      if (latestVal) {
        total += latestVal.valueCents;
        continue;
      }

      // Backfill onesto dal costo storico alla data
      if (asset.assetClass === 'etf') {
        for (const lot of asset.lots ?? []) {
          if (lot.date.slice(0, 10) <= day) {
            total += Math.round(lot.quantity * lot.unitPriceCents) + Math.max(0, lot.feesCents ?? 0);
          }
        }
      } else {
        const buyDay = (asset.purchaseDate || asset.lastValuedAt).slice(0, 10);
        if (buyDay <= day) {
          total += asset.purchaseCostCents ?? getCostBasisCents(asset);
        }
      }
    }

    return total;
  });
}

export type InvestmentLedgerEntry =
  | {
      id: string;
      kind: 'buy_etf';
      date: string;
      title: string;
      subtitle: string;
      amountCents: number; // positivo (visualizzato come −€ per l'uscita liquidità)
      asset: InvestmentAsset;
    }
  | {
      id: string;
      kind: 'buy_bond';
      date: string;
      title: string;
      subtitle: string;
      amountCents: number;
      asset: InvestmentAsset;
    }
  | {
      id: string;
      kind: 'transfer_in' | 'transfer_out';
      date: string;
      title: string;
      subtitle: string;
      amountCents: number;
      transaction: Transaction;
    };

/**
 * ADR-073: registro cronologico unico dello storico Investimenti (derivato, zero duplicazioni).
 */
export function buildInvestmentLedgerEntries(
  brokers: Broker[],
  assets: InvestmentAsset[],
  accounts: Account[],
  transactions: Transaction[]
): InvestmentLedgerEntry[] {
  const brokerById = new Map(brokers.map((b) => [b.id, b]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const linkedAccountIds = new Set(
    brokers.map((b) => b.linkedAccountId).filter((id): id is string => Boolean(id))
  );

  const entries: InvestmentLedgerEntry[] = [];

  for (const asset of assets) {
    const rawBrokerName = brokerById.get(asset.brokerId)?.name;
    const brokerName = rawBrokerName ? normalizeBrokerLabel(rawBrokerName) : 'Broker';
    if (asset.assetClass === 'etf') {
      for (const lot of asset.lots ?? []) {
        const cost = Math.round(lot.quantity * lot.unitPriceCents) + Math.max(0, lot.feesCents ?? 0);
        entries.push({
          id: `etf:${asset.id}:${lot.id}`,
          kind: 'buy_etf',
          date: lot.date,
          title: `Acquisto ${asset.ticker}`,
          subtitle: `${brokerName} · ${lot.quantity} quote`,
          amountCents: cost,
          asset,
        });
      }
    } else {
      const cost = asset.purchaseCostCents ?? getCostBasisCents(asset);
      const label = asset.ticker?.trim() || asset.name;
      entries.push({
        id: `bond:${asset.id}`,
        kind: 'buy_bond',
        date: asset.purchaseDate || asset.lastValuedAt,
        title: `Acquisto ${label}`,
        subtitle: `${brokerName} · Obbligazione`,
        amountCents: cost,
        asset,
      });
    }
  }

  for (const tx of transactions) {
    if (tx.kind !== 'transfer' || tx.isInvestmentMove || !tx.toAccountId) continue;
    const fromLinked = linkedAccountIds.has(tx.accountId);
    const toLinked = linkedAccountIds.has(tx.toAccountId);
    if (!fromLinked && !toLinked) continue;
    const fromName = accountById.get(tx.accountId)?.name ?? 'Conto';
    const toName = accountById.get(tx.toAccountId)?.name ?? 'Conto';
    entries.push({
      id: `tx:${tx.id}`,
      kind: toLinked ? 'transfer_in' : 'transfer_out',
      date: tx.date,
      title: toLinked ? 'Versamento su broker' : 'Prelievo da broker',
      subtitle: `${fromName} → ${toName}`,
      amountCents: tx.amountCents,
      transaction: tx,
    });
  }

  return entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
}
