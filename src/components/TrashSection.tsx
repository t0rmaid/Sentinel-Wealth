import React, { useState } from 'react';
import {
  ArchiveRestore,
  ArrowLeftRight,
  Briefcase,
  Landmark,
  Repeat,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import type { TrashEntry } from '../types';
import { formatDateFull, formatEur } from '../utils/format';
import { getAccountSubtitle } from '../utils/accounts';
import { computeAccountBundleBalanceCents, TRASH_RETENTION_DAYS, trashDaysRemaining } from '../utils/trash';
import { AccountIcon } from './AccountIcon';
import { ConfirmDialog } from './ConfirmDialog';

interface TrashSectionProps {
  trash: TrashEntry[];
  onRestore: (entryId: string) => void;
  onPurge: (entryId: string) => void;
  onEmpty: () => void;
}

function entryTitle(entry: TrashEntry): string {
  switch (entry.kind) {
    case 'account':
      return entry.account.name;
    case 'transaction':
      return entry.transaction.payee?.trim() || entry.transaction.category || 'Movimento';
    case 'recurring':
      return entry.recurringRule.title;
    case 'debt_credit':
      return entry.debtCredit.personName;
    case 'payee':
      return entry.payee.name;
    case 'broker':
      return entry.broker.name;
    case 'asset':
      return entry.asset.ticker?.trim() || entry.asset.name;
  }
}

function entryAmount(entry: TrashEntry): { text: string; color: string } | null {
  switch (entry.kind) {
    case 'account': {
      const balance = computeAccountBundleBalanceCents(entry.account, entry.transactions);
      return {
        text: formatEur(balance, { signed: true }),
        color:
          balance > 0
            ? 'var(--semantic-positive)'
            : balance < 0
            ? 'var(--semantic-negative)'
            : 'var(--text-primary)',
      };
    }
    case 'transaction': {
      const tx = entry.transaction;
      if (tx.kind === 'income') {
        return { text: `+${formatEur(tx.amountCents)}`, color: 'var(--semantic-positive)' };
      }
      if (tx.kind === 'transfer') {
        return { text: formatEur(tx.amountCents), color: 'var(--semantic-transfer)' };
      }
      return { text: `−${formatEur(tx.amountCents)}`, color: 'var(--text-primary)' };
    }
    case 'recurring':
      return { text: formatEur(entry.recurringRule.amountCents), color: 'var(--text-primary)' };
    case 'debt_credit': {
      const dc = entry.debtCredit;
      const remaining = Math.max(0, dc.principalCents - dc.settledCents);
      return {
        text: formatEur(remaining),
        color: dc.direction === 'credit' ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
      };
    }
    case 'asset':
      return { text: formatEur(entry.asset.currentValueCents), color: 'var(--text-primary)' };
    default:
      return null;
  }
}

function entryMeta(entry: TrashEntry): string {
  switch (entry.kind) {
    case 'account': {
      const baseType = entry.account.type === 'card' ? 'Carta' : entry.account.isBroker ? 'Broker' : 'Conto';
      const subtitle = getAccountSubtitle(entry.account, baseType) || baseType;
      const txCount = entry.transactions.length;
      return txCount > 0 ? `${subtitle} · ${txCount} mov.` : subtitle;
    }
    case 'transaction': {
      const tx = entry.transaction;
      const parts: string[] = [];
      if (tx.category && tx.category !== 'Trasferimento') parts.push(tx.category);
      parts.push(formatDateFull(tx.date));
      return parts.join(' · ');
    }
    case 'recurring':
      return `Prossima ${formatDateFull(entry.recurringRule.nextRunDate)}`;
    case 'debt_credit':
      return formatDateFull(entry.debtCredit.date);
    case 'payee':
      return `${entry.payee.usageCount} utilizz${entry.payee.usageCount === 1 ? 'o' : 'i'}`;
    case 'broker':
      return entry.broker.note?.trim() || 'Strumenti non inclusi';
    case 'asset':
      return entry.asset.name;
  }
}

function entryTypeLabel(entry: TrashEntry): string {
  switch (entry.kind) {
    case 'account':
      return entry.account.type === 'card' ? 'Carta' : 'Conto';
    case 'transaction':
      return entry.transaction.kind === 'income'
        ? 'Entrata'
        : entry.transaction.kind === 'transfer'
        ? 'Trasf.'
        : 'Spesa';
    case 'recurring':
      return 'Pianificata';
    case 'debt_credit':
      return entry.debtCredit.direction === 'credit' ? 'Credito' : 'Debito';
    case 'payee':
      return 'Beneficiario';
    case 'broker':
      return 'Broker';
    case 'asset':
      return entry.asset.assetClass === 'etf' ? 'ETF' : 'Obbl.';
  }
}

function entryIcon(entry: TrashEntry): React.ReactNode {
  if (entry.kind === 'account') {
    return <AccountIcon account={entry.account} size={17} showBroker />;
  }
  if (entry.kind === 'transaction') return <ArrowLeftRight size={16} strokeWidth={1.7} />;
  if (entry.kind === 'recurring') return <Repeat size={16} strokeWidth={1.7} />;
  if (entry.kind === 'debt_credit') return <Users size={16} strokeWidth={1.7} />;
  if (entry.kind === 'broker') return <Briefcase size={16} strokeWidth={1.7} />;
  if (entry.kind === 'asset') {
    return entry.asset.assetClass === 'etf' ? (
      <TrendingUp size={16} strokeWidth={1.7} />
    ) : (
      <Landmark size={16} strokeWidth={1.7} />
    );
  }
  return <UserRound size={16} strokeWidth={1.7} />;
}

export const TrashSection: React.FC<TrashSectionProps> = ({
  trash,
  onRestore,
  onPurge,
  onEmpty,
}) => {
  const [purgeTarget, setPurgeTarget] = useState<TrashEntry | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  return (
    <section className="hairline-b space-y-2.5 pb-4" aria-label="Cestino">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Trash2 size={16} strokeWidth={1.7} style={{ color: 'var(--accent-primary)' }} />
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Cestino
          </h2>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {trash.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setConfirmEmpty(true)}
          disabled={trash.length === 0}
          className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            border: '1px solid var(--border-hairline)',
            color: 'var(--semantic-negative)',
          }}
        >
          <Trash2 size={13} strokeWidth={1.7} />
          Svuota
        </button>
      </div>

      <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
        Elementi eliminati conservati per {TRASH_RETENTION_DAYS} giorni.
      </p>

      {trash.length === 0 ? (
        <div
          className="rounded-2xl px-4 py-4 text-center text-[13px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          Gli elementi eliminati compariranno qui.
        </div>
      ) : (
        <div
          className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)' }}
        >
          {trash.map((entry) => {
            const title = entryTitle(entry);
            const amount = entryAmount(entry);
            const days = trashDaysRemaining(entry.deletedAt);
            return (
              <div
                key={entry.id}
                data-trash-entry={entry.kind}
                className="space-y-2 p-3.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    >
                      {entryIcon(entry)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="truncate text-[15px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {title}
                        </span>
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                        >
                          {entryTypeLabel(entry)}
                        </span>
                      </div>
                      <div className="truncate text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                        {entryMeta(entry)}
                      </div>
                      <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {days === 0 ? 'Scade oggi' : `Scade tra ${days} giorn${days === 1 ? 'o' : 'i'}`}
                      </div>
                    </div>
                  </div>

                  {amount && (
                    <span
                      className="shrink-0 text-[15px] font-semibold whitespace-nowrap tabular-nums"
                      style={{ color: amount.color }}
                    >
                      {amount.text}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onRestore(entry.id)}
                    aria-label={`Ripristina ${title}`}
                    className="m3-pressable inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      border: '1px solid var(--accent-primary)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <ArchiveRestore size={14} strokeWidth={1.8} />
                    Ripristina
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurgeTarget(entry)}
                    aria-label={`Elimina definitivamente ${title}`}
                    className="m3-pressable inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium hover:bg-[var(--bg-elevated)]"
                    style={{
                      border: '1px solid var(--border-strong)',
                      color: 'var(--semantic-negative)',
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.8} />
                    Elimina
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(purgeTarget)}
        title="Eliminare definitivamente?"
        description={
          purgeTarget
            ? `«${entryTitle(purgeTarget)}» verrà rimosso per sempre. L'operazione non può essere annullata.`
            : undefined
        }
        confirmLabel="Elimina definitivamente"
        tone="danger"
        onCancel={() => setPurgeTarget(null)}
        onConfirm={() => {
          if (purgeTarget) onPurge(purgeTarget.id);
          setPurgeTarget(null);
        }}
      />

      <ConfirmDialog
        open={confirmEmpty}
        title="Svuotare il Cestino?"
        description={`Verranno eliminati definitivamente ${trash.length} element${trash.length === 1 ? 'o' : 'i'}. L'operazione non può essere annullata.`}
        confirmLabel="Svuota cestino"
        tone="danger"
        onCancel={() => setConfirmEmpty(false)}
        onConfirm={() => {
          onEmpty();
          setConfirmEmpty(false);
        }}
      />
    </section>
  );
};
