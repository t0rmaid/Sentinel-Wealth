import React, { useState } from 'react';
import {
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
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
import {
  SettingsBadge,
  SettingsButton,
  SettingsCard,
  SettingsEmptyState,
  SettingsIconTile,
  SettingsRow,
  SettingsSection,
  type SettingsTone,
} from './settings/SettingsUI';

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

function entryMeta(entry: TrashEntry, title: string): string {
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
      // Evita di ripetere la categoria se è già usata come titolo (nessun beneficiario).
      if (
        tx.category &&
        tx.category !== 'Trasferimento' &&
        tx.category.trim().toLowerCase() !== title.trim().toLowerCase()
      ) {
        parts.push(tx.category);
      }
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

function entryIconMeta(entry: TrashEntry): {
  node: React.ReactNode;
  tone: SettingsTone | 'transfer';
} {
  if (entry.kind === 'account') {
    return {
      node: <AccountIcon account={entry.account} size={17} showBroker />,
      tone: 'neutral',
    };
  }
  if (entry.kind === 'transaction') {
    if (entry.transaction.kind === 'income') {
      return { node: <ArrowDownLeft size={16} strokeWidth={2} />, tone: 'positive' };
    }
    if (entry.transaction.kind === 'transfer') {
      return { node: <ArrowLeftRight size={16} strokeWidth={2} />, tone: 'transfer' };
    }
    return { node: <ArrowUpRight size={16} strokeWidth={2} />, tone: 'negative' };
  }
  if (entry.kind === 'recurring') {
    return { node: <Repeat size={16} strokeWidth={1.7} />, tone: 'neutral' };
  }
  if (entry.kind === 'debt_credit') {
    return { node: <Users size={16} strokeWidth={1.7} />, tone: 'neutral' };
  }
  if (entry.kind === 'broker') {
    return { node: <Briefcase size={16} strokeWidth={1.7} />, tone: 'neutral' };
  }
  if (entry.kind === 'asset') {
    return {
      node:
        entry.asset.assetClass === 'etf' ? (
          <TrendingUp size={16} strokeWidth={1.7} />
        ) : (
          <Landmark size={16} strokeWidth={1.7} />
        ),
      tone: 'accent',
    };
  }
  return { node: <UserRound size={16} strokeWidth={1.7} />, tone: 'neutral' };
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
    <>
      <SettingsSection
        icon={<Trash2 size={16} strokeWidth={1.7} />}
        title="Cestino"
        description={`Elementi eliminati conservati per ${TRASH_RETENTION_DAYS} giorni.`}
        meta={<SettingsBadge>{trash.length}</SettingsBadge>}
        action={
          <SettingsButton
            variant="danger"
            size="sm"
            onClick={() => setConfirmEmpty(true)}
            disabled={trash.length === 0}
          >
            <Trash2 size={13} strokeWidth={1.7} />
            Svuota
          </SettingsButton>
        }
        dataAttrs={{ 'data-trash-section': '' }}
      >
        {trash.length === 0 ? (
          <SettingsEmptyState>Gli elementi eliminati compariranno qui.</SettingsEmptyState>
        ) : (
          <SettingsCard divided>
            {trash.map((entry) => {
              const title = entryTitle(entry);
              const meta = entryMeta(entry, title);
              const amount = entryAmount(entry);
              const iconMeta = entryIconMeta(entry);
              const days = trashDaysRemaining(entry.deletedAt);
              const expiringSoon = days <= 3;

              const isTx = entry.kind === 'transaction';
              const txPayee = isTx ? entry.transaction.payee?.trim() : '';
              const txCategory = isTx
                ? entry.transaction.category && entry.transaction.category !== 'Trasferimento'
                  ? entry.transaction.category
                  : 'Trasferimento'
                : '';
              const txDateLabel = isTx ? formatDateFull(entry.transaction.date) : '';

              return (
                <SettingsRow
                  key={entry.id}
                  dataAttrs={{ 'data-trash-entry': entry.kind }}
                  leading={<SettingsIconTile tone={iconMeta.tone}>{iconMeta.node}</SettingsIconTile>}
                  title={
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{isTx ? txPayee || txCategory : title}</span>
                      {expiringSoon && (
                        <SettingsBadge tone="warning">
                          {days === 0 ? 'Oggi' : `${days} gg`}
                        </SettingsBadge>
                      )}
                    </span>
                  }
                  description={
                    isTx ? (
                      txPayee ? (
                        <span className="block min-w-0">
                          <span className="block truncate">{txCategory}</span>
                          <span
                            className="block truncate tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {txDateLabel}
                          </span>
                        </span>
                      ) : (
                        <span
                          className="block truncate tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {txDateLabel}
                        </span>
                      )
                    ) : (
                      <span className="block truncate">{meta}</span>
                    )
                  }
                  trailing={
                    <div className="flex shrink-0 items-center gap-2">
                      {amount && (
                        <span
                          className="shrink-0 text-[14px] font-semibold whitespace-nowrap tabular-nums"
                          style={{ color: amount.color }}
                        >
                          {amount.text}
                        </span>
                      )}
                      <div className="flex items-center gap-1.5">
                        <SettingsButton
                          variant="soft"
                          size="icon"
                          shape="circle"
                          onClick={() => onRestore(entry.id)}
                          aria-label={`Ripristina ${title}`}
                          title="Ripristina"
                        >
                          <ArchiveRestore size={15} strokeWidth={1.9} />
                        </SettingsButton>
                        <SettingsButton
                          variant="danger"
                          size="icon"
                          shape="circle"
                          onClick={() => setPurgeTarget(entry)}
                          aria-label={`Elimina definitivamente ${title}`}
                          title="Elimina definitivamente"
                        >
                          <Trash2 size={15} strokeWidth={1.9} />
                        </SettingsButton>
                      </div>
                    </div>
                  }
                />
              );
            })}
          </SettingsCard>
        )}
      </SettingsSection>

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
    </>
  );
};
