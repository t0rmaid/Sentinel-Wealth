import React, { useState } from 'react';
import { Check, Plus, Trash2, Users } from 'lucide-react';
import type { DebtCredit } from '../types';
import { formatDateFull, formatEur, parseItalianAmountToCents } from '../utils/format';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { ConfirmDialog } from './ConfirmDialog';

interface DebtsCreditsViewProps {
  debtsCredits: DebtCredit[];
  onOpenNew: () => void;
  onSettleDebt: (id: string, addSettledCents: number) => void;
  onDeleteDebt: (id: string) => void;
}

export const DebtsCreditsView: React.FC<DebtsCreditsViewProps> = ({
  debtsCredits,
  onOpenNew,
  onSettleDebt,
  onDeleteDebt,
}) => {
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleText, setSettleText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<DebtCredit | null>(null);

  const creditsNet = debtsCredits.reduce((s, dc) => {
    const remaining = Math.max(0, dc.principalCents - dc.settledCents);
    return s + (dc.direction === 'credit' ? remaining : -remaining);
  }, 0);

  return (
    <>
    <div className="fade-in space-y-6">
      <div className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Users size={16} strokeWidth={1.5} style={{ color: 'var(--semantic-credit)' }} />
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Saldo Crediti e Debiti
            </h2>
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Separati dalle spese personali reali, sommati al Patrimonio Netto.
          </p>
          <div
            className="mt-2 text-2xl font-semibold tabular-nums"
            style={{
              color:
                creditsNet > 0
                  ? 'var(--semantic-positive)'
                  : creditsNet < 0
                  ? 'var(--semantic-negative)'
                  : 'var(--text-primary)',
            }}
          >
            {formatEur(creditsNet, { signed: true })}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenNew}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
        >
          <Plus size={14} strokeWidth={2} />
          Nuovo credito / debito
        </button>
      </div>

      {debtsCredits.length === 0 ? (
        <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Nessun credito o debito aperto.
        </div>
      ) : (
        <div>
          {debtsCredits.map((dc) => {
            const remaining = Math.max(0, dc.principalCents - dc.settledCents);
            const isSettled = remaining === 0;
            const isCredit = dc.direction === 'credit';
            const isSettling = settlingId === dc.id;

            return (
              <div
                key={dc.id}
                className={`hairline-b py-3.5 transition-colors hover:bg-[var(--bg-surface)] ${isSettled ? 'opacity-55' : ''}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        {dc.personName}
                      </span>
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: isCredit ? 'var(--semantic-credit)' : 'var(--semantic-negative)' }}
                      >
                        {isSettled ? 'Saldato' : isCredit ? 'Credito' : 'Debito'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {dc.note} · {formatDateFull(dc.date)}
                      {dc.dueDate ? ` · scad. ${formatDateFull(dc.dueDate)}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isSettled && !isSettling && (
                      <button
                        type="button"
                        onClick={() => {
                          setSettlingId(dc.id);
                          setSettleText((remaining / 100).toFixed(2).replace('.', ','));
                        }}
                        className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        Registra saldo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDelete(dc)}
                      className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] hover:text-[var(--semantic-negative)] sm:h-8 sm:w-8 sm:rounded"
                      style={{ color: 'var(--text-muted)' }}
                      aria-label={`Elimina ${dc.personName}`}
                    >
                      <Trash2 size={17} strokeWidth={1.6} className="sm:h-[13px] sm:w-[13px]" />
                    </button>
                    <div className="min-w-[80px] text-right tabular-nums">
                      <div
                        className="text-sm font-semibold"
                        style={{ color: isSettled ? 'var(--text-muted)' : isCredit ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                      >
                        {isSettled ? '€ 0,00' : `${isCredit ? '+' : '-'}${formatEur(remaining)}`}
                      </div>
                      {dc.settledCents > 0 && (
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          di {formatEur(dc.principalCents)}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {isSettling && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={settleText}
                      onChange={(e) => setSettleText(e.target.value)}
                      className="min-h-10 w-32 px-3 py-2 text-sm tabular-nums sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-xs"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        border: '1px solid var(--accent-primary)',
                        borderRadius: '6px',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cents = parseItalianAmountToCents(settleText);
                        if (cents) onSettleDebt(dc.id, cents);
                        setSettlingId(null);
                      }}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium sm:min-h-0 sm:rounded-md sm:px-2.5 sm:py-1 sm:text-xs"
                      style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                    >
                      <Check size={14} strokeWidth={2} />
                      Conferma
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettlingId(null)}
                      className="min-h-10 cursor-pointer rounded-lg px-3 py-2 text-sm sm:min-h-0 sm:rounded-md sm:px-2 sm:py-1 sm:text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Annulla
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>

    <ConfirmDialog
      open={Boolean(pendingDelete)}
      title="Spostare la voce nel Cestino?"
      description={
        <>
          {pendingDelete
            ? `${pendingDelete.direction === 'credit' ? 'Il credito' : 'Il debito'} di «${pendingDelete.personName}»`
            : 'La voce'}{' '}
          verrà spostato nel Cestino e potrà essere ripristinato entro {TRASH_RETENTION_DAYS} giorni.
        </>
      }
      confirmLabel="Sposta nel Cestino"
      tone="danger"
      onCancel={() => setPendingDelete(null)}
      onConfirm={() => {
        if (pendingDelete) onDeleteDebt(pendingDelete.id);
        setPendingDelete(null);
      }}
    >
      {pendingDelete && (
        <div
          className="flex items-center justify-between gap-3 rounded-xl p-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <span style={{ color: 'var(--text-muted)' }}>
            {pendingDelete.direction === 'credit' ? 'Credito' : 'Debito'} · {formatDateFull(pendingDelete.date)}
          </span>
          <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatEur(Math.max(0, pendingDelete.principalCents - pendingDelete.settledCents))}
          </span>
        </div>
      )}
    </ConfirmDialog>
    </>
  );
};
