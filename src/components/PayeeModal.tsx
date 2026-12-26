import React, { useEffect, useMemo, useState } from 'react';
import { Merge, Trash2, User, X } from 'lucide-react';
import type { Payee } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { ConfirmDialog } from './ConfirmDialog';
import { PickerSelect } from './PickerSelect';

interface PayeeModalProps {
  open: boolean;
  payee: Payee | null;
  payees: Payee[];
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onMerge: (sourceId: string, targetId: string) => void;
  onRequestDelete: (payee: Payee) => void;
}

/**
 * ADR-050: gestione beneficiario smartphone-first in bottom sheet.
 * Niente più tre icone compresse nella riga: rinomina, unione (con conferma)
 * ed eliminazione vivono qui, con target ≥44px e selettore custom.
 */
export const PayeeModal: React.FC<PayeeModalProps> = ({
  open,
  payee,
  payees,
  onClose,
  onRename,
  onMerge,
  onRequestDelete,
}) => {
  const [name, setName] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);

  const isOpen = open && Boolean(payee);
  useEffect(() => {
    if (!isOpen || !payee) return;
    setName(String(payee.name ?? ''));
    setMergeTargetId('');
    setError(null);
    setMergeConfirmOpen(false);
  }, [isOpen, payee]);

  useEffect(() => {
    if (!isOpen) return;
    const onBack = () => {
      if (mergeConfirmOpen) setMergeConfirmOpen(false);
      else onClose();
    };
    window.addEventListener('sentinel-close-payee-modal', onBack);
    return () => window.removeEventListener('sentinel-close-payee-modal', onBack);
  }, [isOpen, onClose, mergeConfirmOpen]);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen && !mergeConfirmOpen, onClose);

  const otherPayees = useMemo(
    () =>
      payees
        .filter((p) => p.id !== payee?.id)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'it')),
    [payees, payee?.id]
  );
  const mergeTarget = otherPayees.find((p) => p.id === mergeTargetId) ?? null;

  if (!isOpen || !payee) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Inserisci un nome valido.');
      return;
    }
    onRename(payee.id, clean);
    onClose();
  };

  const confirmMerge = () => {
    if (!mergeTarget) return;
    onMerge(payee.id, mergeTarget.id);
    setMergeConfirmOpen(false);
    onClose();
  };

  return (
    <>
      <div
        data-payee-modal="true"
        className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
        onClick={() => {
          if (!mergeConfirmOpen) onClose();
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={payee.name ? `Modifica beneficiario ${payee.name}` : 'Modifica beneficiario'}
          className="m3-sheet-enter max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex justify-center sm:hidden">
            <span
              className="h-1 w-9 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="mb-5 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                aria-hidden="true"
              >
                <User size={17} strokeWidth={1.6} />
              </span>
              <div className="min-w-0">
                <h2
                  className="truncate text-[15px] leading-tight font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Modifica beneficiario
                </h2>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {payee.usageCount} {payee.usageCount === 1 ? 'utilizzo' : 'utilizzi'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="m3-pressable flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={17} strokeWidth={1.5} />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-2">
            <label
              htmlFor="payee-modal-name"
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Nome beneficiario
            </label>
            <div className="flex items-center gap-2">
              <input
                id="payee-modal-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                className="min-h-11 min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                Salva
              </button>
            </div>
            {error && (
              <div role="alert" className="text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>
                {error}
              </div>
            )}
          </form>

          <div className="hairline-t mt-5 space-y-2.5 pt-5">
            <div className="flex items-center gap-2">
              <Merge size={14} strokeWidth={1.6} style={{ color: 'var(--accent-primary)' }} />
              <h3 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Unisci duplicato
              </h3>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              I movimenti e gli utilizzi di «{payee.name}» verranno spostati sul beneficiario scelto.
            </p>
            {otherPayees.length > 0 ? (
              <>
                <PickerSelect
                  ariaLabel="Unisci in"
                  title="Unisci in…"
                  value={mergeTargetId}
                  onChange={setMergeTargetId}
                  placeholder="Scegli beneficiario…"
                  searchable
                  searchPlaceholder="Cerca beneficiario…"
                  options={otherPayees.map((p) => ({ value: p.id, label: p.name }))}
                  triggerClassName="min-h-11 w-full px-3.5 py-2.5 text-sm"
                  triggerStyle={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  disabled={!mergeTarget}
                  onClick={() => setMergeConfirmOpen(true)}
                  className="m3-pressable inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <Merge size={14} strokeWidth={1.6} />
                  Unisci in {mergeTarget ? `«${mergeTarget.name}»` : 'un altro beneficiario'}
                </button>
              </>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Non ci sono altri beneficiari con cui unire questo.
              </div>
            )}
          </div>

          <div className="hairline-t mt-5 flex flex-wrap items-center justify-between gap-3 pt-5">
            <button
              type="button"
              onClick={() => {
                onRequestDelete(payee);
                onClose();
              }}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--semantic-negative)' }}
            >
              <Trash2 size={14} strokeWidth={1.5} />
              Sposta nel Cestino
            </button>
            <button
              type="button"
              onClick={onClose}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Chiudi
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={mergeConfirmOpen}
        title="Unire il beneficiario?"
        description={
          payee && mergeTarget ? (
            <>
              «{payee.name}» verrà unito a «{mergeTarget.name}». I movimenti e gli utilizzi verranno spostati
              sul beneficiario di destinazione. L’operazione non può essere annullata.
            </>
          ) : undefined
        }
        confirmLabel="Unisci"
        tone="danger"
        onCancel={() => setMergeConfirmOpen(false)}
        onConfirm={confirmMerge}
      />
    </>
  );
};
