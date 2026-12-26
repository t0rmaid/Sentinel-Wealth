import React, { useState } from 'react';
import {
  ArchiveRestore,
  ArrowLeftRight,
  Banknote,
  Briefcase,
  CreditCard,
  Landmark,
  PiggyBank,
  Repeat,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import type { TrashEntry } from '../types';
import { formatDateFull, formatEur } from '../utils/format';
import { resolveBankLogoId } from '../utils/bankLogos';
import { getAccountSubtitle } from '../utils/accounts';
import { computeAccountBundleBalanceCents, TRASH_RETENTION_DAYS, trashDaysRemaining } from '../utils/trash';
import { BankLogo } from './BankLogo';
import { ConfirmDialog } from './ConfirmDialog';

interface TrashSectionProps {
  trash: TrashEntry[];
  showBankLogos: boolean;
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
      return `${entry.asset.ticker} · ${entry.asset.name}`;
  }
}

function entrySubtitle(entry: TrashEntry): string {
  switch (entry.kind) {
    case 'account': {
      const balance = computeAccountBundleBalanceCents(entry.account, entry.transactions);
      const baseType = entry.account.type === 'card' ? 'Carta' : entry.account.isBroker ? 'Broker' : 'Conto';
      const subtitle = getAccountSubtitle(entry.account, baseType) || baseType;
      const pocketsCount = entry.accounts?.length ?? 0;
      const pocketsLabel = pocketsCount > 0 ? ` · ${pocketsCount} Pocket inclus${pocketsCount === 1 ? 'o' : 'i'}` : '';
      return `${subtitle}${pocketsLabel} · Saldo ${formatEur(balance, { signed: true })} · ${entry.transactions.length} movimenti`;
    }
    case 'transaction': {
      const tx = entry.transaction;
      const kindLabel = tx.kind === 'income' ? 'Entrata' : tx.kind === 'expense' ? 'Spesa' : 'Trasferimento';
      const sign = tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '-' : '';
      const cat = tx.category && tx.category !== 'Trasferimento' ? ` · ${tx.category}` : '';
      return `${kindLabel}${cat} · ${sign}${formatEur(tx.amountCents)} · ${formatDateFull(tx.date)}`;
    }
    case 'recurring':
      return `Pianificata · ${formatEur(entry.recurringRule.amountCents)}`;
    case 'debt_credit': {
      const dc = entry.debtCredit;
      const remaining = Math.max(0, dc.principalCents - dc.settledCents);
      return `${dc.direction === 'credit' ? 'Credito' : 'Debito'} · ${formatEur(remaining)} · ${formatDateFull(dc.date)}`;
    }
    case 'payee':
      return `Beneficiario · ${entry.payee.usageCount} usi`;
    case 'broker':
      return `Broker${entry.broker.note ? ` · ${entry.broker.note}` : ''} · gli strumenti collegati non sono inclusi`;
    case 'asset':
      return `${entry.asset.assetClass === 'etf' ? 'ETF' : 'Obbligazione/BOT'} · ${entry.asset.isin} · Valore ${formatEur(entry.asset.currentValueCents)}`;
  }
}

function entryTypeLabel(entry: TrashEntry): string {
  switch (entry.kind) {
    case 'account':
      return entry.account.type === 'card' ? 'Carta' : 'Conto';
    case 'transaction':
      return 'Movimento';
    case 'recurring':
      return 'Pianificata';
    case 'debt_credit':
      return 'Credito / Debito';
    case 'payee':
      return 'Beneficiario';
    case 'broker':
      return 'Broker';
    case 'asset':
      return 'Strumento';
  }
}

function entryIcon(entry: TrashEntry, showBankLogos: boolean): React.ReactNode {
  if (entry.kind === 'account') {
    const logoId = showBankLogos ? resolveBankLogoId(entry.account.institution) : null;
    if (logoId) return <BankLogo id={logoId} size={17} />;
    if (entry.account.type === 'card') return <CreditCard size={16} strokeWidth={1.5} />;
    if (entry.account.isBroker) return <TrendingUp size={16} strokeWidth={1.5} />;
    if (entry.account.type === 'savings_deposit') return <PiggyBank size={16} strokeWidth={1.5} />;
    if (entry.account.type === 'cash') return <Banknote size={16} strokeWidth={1.5} />;
    return <Landmark size={16} strokeWidth={1.5} />;
  }
  if (entry.kind === 'transaction') return <ArrowLeftRight size={16} strokeWidth={1.5} />;
  if (entry.kind === 'recurring') return <Repeat size={16} strokeWidth={1.5} />;
  if (entry.kind === 'debt_credit') return <Users size={16} strokeWidth={1.5} />;
  if (entry.kind === 'broker') return <Briefcase size={16} strokeWidth={1.5} />;
  if (entry.kind === 'asset') {
    return entry.asset.assetClass === 'etf' ? (
      <TrendingUp size={16} strokeWidth={1.5} />
    ) : (
      <Landmark size={16} strokeWidth={1.5} />
    );
  }
  return <UserRound size={16} strokeWidth={1.5} />;
}

export const TrashSection: React.FC<TrashSectionProps> = ({
  trash,
  showBankLogos,
  onRestore,
  onPurge,
  onEmpty,
}) => {
  const [purgeTarget, setPurgeTarget] = useState<TrashEntry | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  return (
    <section className="hairline-b space-y-3 pb-8" aria-label="Cestino">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trash2 size={16} strokeWidth={1.5} style={{ color: 'var(--accent-primary)' }} />
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Cestino
          </h2>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums"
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
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
        >
          <Trash2 size={13} strokeWidth={1.5} />
          Svuota cestino
        </button>
      </div>

      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        Conti, movimenti, pianificate, crediti/debiti, beneficiari, broker e strumenti eliminati restano qui per{' '}
        {TRASH_RETENTION_DAYS} giorni, poi vengono rimossi definitivamente. Puoi ripristinarli in qualsiasi momento.
      </p>

      {trash.length === 0 ? (
        <div
          className="rounded-xl px-4 py-5 text-center text-xs"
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
          className="overflow-hidden rounded-xl"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)' }}
        >
          {trash.map((entry) => {
            const title = entryTitle(entry);
            const days = trashDaysRemaining(entry.deletedAt);
            return (
              <div
                key={entry.id}
                data-trash-entry={entry.kind}
                className="hairline-b flex flex-col gap-2 p-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                  >
                    {entryIcon(entry, showBankLogos)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        {title}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                        style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
                      >
                        {entryTypeLabel(entry)}
                      </span>
                      {entry.kind === 'account' && entry.account.parentAccountId && (
                        <span
                          data-pocket-badge
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          Pocket
                        </span>
                      )}
                      {entry.kind === 'account' && (entry.accounts?.length ?? 0) > 0 && (
                        <span
                          data-pocket-badge
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          {entry.accounts!.length} Pocket
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {entrySubtitle(entry)}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Eliminato il {formatDateFull(entry.deletedAt.slice(0, 10))} ·{' '}
                      {days === 0 ? 'scade oggi' : `tra ${days} giorn${days === 1 ? 'o' : 'i'}`}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onRestore(entry.id)}
                    aria-label={`Ripristina ${title}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                    style={{ border: '1px solid var(--border-hairline)', color: 'var(--accent-primary)' }}
                  >
                    <ArchiveRestore size={13} strokeWidth={1.5} />
                    Ripristina
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurgeTarget(entry)}
                    aria-label={`Elimina definitivamente ${title}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                    style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
                  >
                    <Trash2 size={13} strokeWidth={1.5} />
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
