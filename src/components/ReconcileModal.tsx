import React, { useEffect, useState } from 'react';
import { Scale, X } from 'lucide-react';
import type { Account, Category, TransactionKind } from '../types';
import { formatEur } from '../utils/format';
import { CategorySelect } from './CustomPickers';
import { useModalA11y } from '../hooks/useModalA11y';

interface ReconcileModalProps {
  open: boolean;
  account: Account | null;
  currentBalanceCents: number;
  categories: Category[];
  onClose: () => void;
  onConfirm: (payload: {
    accountId: string;
    deltaCents: number;
    kind: TransactionKind;
    isReimbursement?: boolean;
    categoryId: string;
    categoryName: string;
    note: string;
  }) => void;
}

/**
 * Honest Balance Reconciliation dialog (ADR-023):
 * - Missing money (delta < 0) => records a REAL EXPENSE (default: "Rettifica saldo")
 * - Extra money (delta > 0)   => records a REIMBURSEMENT (default: "Rettifica saldo") so monthly income is NOT inflated!
 */
export const ReconcileModal: React.FC<ReconcileModalProps> = ({
  open,
  account,
  currentBalanceCents,
  categories,
  onClose,
  onConfirm,
}) => {
  const [realText, setRealText] = useState('');
  const [categoryId, setCategoryId] = useState('cat-reconcile');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open || !account) return;
    setRealText((currentBalanceCents / 100).toFixed(2).replace('.', ','));
    const recCat = categories.find((c) => c.name.toLowerCase() === 'rettifica saldo' && c.kind === 'expense');
    setCategoryId(recCat?.id ?? categories.find((c) => c.kind === 'expense')?.id ?? '');
    setNote('');
  }, [open, account, currentBalanceCents, categories]);

  const dialogRef = useModalA11y<HTMLDivElement>(open && Boolean(account), onClose);

  if (!open || !account) return null;

  const parseSignedCents = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const neg = trimmed.startsWith('-');
    const cleaned = trimmed.replace(/^-/, '').replace(/\s/g, '').replace('€', '').replace(/\./g, '').replace(',', '.');
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return null;
    const cents = Math.round(num * 100);
    return neg ? -cents : cents;
  };

  const targetCents = parseSignedCents(realText);
  const deltaCents = targetCents !== null ? targetCents - currentBalanceCents : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetCents === null || deltaCents === 0) {
      onClose();
      return;
    }
    const chosen = categories.find((c) => c.id === categoryId);
    const isSurplus = deltaCents > 0;
    onConfirm({
      accountId: account.id,
      deltaCents,
      kind: isSurplus ? 'income' : 'expense',
      isReimbursement: isSurplus ? true : undefined,
      categoryId,
      categoryName: chosen?.name ?? 'Rettifica saldo',
      note: note.trim() || `Riallineamento saldo (${formatEur(currentBalanceCents)} → ${formatEur(targetCents)})`,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="fade-in max-h-[92dvh] w-full max-w-[420px] overflow-y-auto overscroll-contain p-5 outline-none sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale size={16} strokeWidth={1.5} style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Riallinea saldo · {account.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1 hover:bg-[var(--bg-elevated)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="mb-4 flex items-center justify-between rounded-lg px-3 py-2 text-xs tabular-nums" style={{ backgroundColor: 'var(--bg-canvas)' }}>
          <span style={{ color: 'var(--text-secondary)' }}>Saldo attuale registrato</span>
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {formatEur(currentBalanceCents)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
              Saldo reale effettivo (EUR)
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={realText}
              onChange={(e) => setRealText(e.target.value)}
              className="w-full px-3 py-2 text-xl font-semibold tabular-nums"
              style={{
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {deltaCents !== 0 && (
            <div
              className="rounded-lg px-3 py-2.5 text-xs"
              style={{
                backgroundColor: deltaCents < 0 ? 'var(--semantic-negative-soft)' : 'var(--accent-soft)',
                color: deltaCents < 0 ? 'var(--semantic-negative)' : 'var(--accent-primary)',
              }}
            >
              Differenza:{' '}
              <strong className="tabular-nums">{formatEur(deltaCents, { signed: true })}</strong> → registrata come{' '}
              <strong>{deltaCents < 0 ? 'Spesa reale' : 'Rimborso (non gonfia le Entrate)'}</strong>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs" style={{ color: 'var(--text-secondary)' }}>
              Categoria
            </label>
            <CategorySelect
              value={categoryId}
              categories={categories}
              kind="expense"
              onChange={setCategoryId}
            />
          </div>

          <input
            type="text"
            placeholder="Note (opzionale)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full px-3 py-2 text-sm"
            style={{
              backgroundColor: 'var(--bg-input)',
              border: '1px solid var(--border-hairline)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-primary)',
            }}
          />

          <div className="hairline-t mt-4 flex justify-end gap-2 pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={targetCents === null || deltaCents === 0}
              className="cursor-pointer rounded-lg px-4 py-2 text-xs font-medium disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              Applica rettifica
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
