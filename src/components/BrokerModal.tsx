import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, X } from 'lucide-react';
import type { Broker } from '../types';
import { newId } from '../utils/ids';
import { useModalA11y } from '../hooks/useModalA11y';
import { resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';

interface BrokerModalProps {
  open: boolean;
  editingBroker?: Broker | null;
  assetCount?: number;
  onClose: () => void;
  onSave: (broker: Broker) => void;
  onAddAsset?: (brokerId: string) => void;
  onDeleteBroker?: (broker: Broker) => void;
}

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

/** ADR-069: creazione/gestione broker in stile Conti (+ Nuovo strumento e cestino interni). */
export const BrokerModal: React.FC<BrokerModalProps> = ({
  open,
  editingBroker,
  assetCount = 0,
  onClose,
  onSave,
  onAddAsset,
  onDeleteBroker,
}) => {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingBroker?.name ?? '');
    setNote(editingBroker?.note ?? '');
    setError(null);
  }, [open, editingBroker]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const logoId = resolveBankLogoId(name || editingBroker?.name);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Inserisci il nome del broker.');
      return;
    }
    onSave({
      id: editingBroker?.id ?? newId('br'),
      name: cleanName,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={editingBroker ? 'Gestisci broker' : 'Nuovo broker'}
        data-broker-modal
        className="m3-sheet-enter max-h-[92dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mb-3 h-1 w-10 rounded-full sm:hidden"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />

        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {logoId && (
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
              >
                <BankLogo id={logoId} size={18} />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {editingBroker ? editingBroker.name : 'Nuovo broker'}
              </h2>
              {editingBroker && (
                <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {assetCount === 0
                    ? 'Nessuno strumento'
                    : assetCount === 1
                    ? '1 strumento collegato'
                    : `${assetCount} strumenti collegati`}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Chiudi"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Prima azione primaria in cima: aggiungi strumento direttamente dal broker */}
        {editingBroker && onAddAsset && (
          <button
            type="button"
            data-broker-add-asset
            onClick={() => {
              const id = editingBroker.id;
              onClose();
              onAddAsset(id);
            }}
            className="m3-pressable mb-5 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            <Plus size={18} strokeWidth={2} />
            Nuovo strumento
          </button>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Nome broker
            </label>
            <input
              type="text"
              aria-label="Nome broker"
              placeholder="Es. Directa, Fineco"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[46px] w-full px-3.5 py-2.5 text-[16px]"
              style={fieldStyle}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Nota (opzionale)
            </label>
            <input
              type="text"
              aria-label="Nota broker"
              placeholder="Es. ETF e obbligazioni"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[46px] w-full px-3.5 py-2.5 text-[16px]"
              style={fieldStyle}
            />
          </div>

          {error && (
            <div role="alert" className="text-[13px] font-medium" style={{ color: 'var(--semantic-negative)' }}>
              {error}
            </div>
          )}

          <div className="hairline-t flex flex-col-reverse gap-2.5 pt-4 sm:flex-row sm:items-center sm:justify-between">
            {editingBroker && onDeleteBroker ? (
              <button
                type="button"
                data-broker-delete
                onClick={() => {
                  const target = editingBroker;
                  onClose();
                  onDeleteBroker(target);
                }}
                className="m3-pressable inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-[14px] font-medium hover:bg-[var(--semantic-negative-soft)]"
                style={{
                  color: 'var(--semantic-negative)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <Trash2 size={17} strokeWidth={1.7} />
                Elimina broker
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="m3-pressable flex-1 cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium hover:bg-[var(--bg-elevated)] sm:flex-none min-h-[46px]"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                className="m3-pressable flex-1 cursor-pointer rounded-xl px-5 py-2.5 text-[14px] font-semibold sm:flex-none min-h-[46px]"
                style={{
                  backgroundColor: editingBroker ? 'var(--bg-elevated)' : 'var(--accent-fill)',
                  color: editingBroker ? 'var(--text-primary)' : 'var(--on-accent)',
                  border: editingBroker ? '1px solid var(--border-strong)' : undefined,
                }}
              >
                {editingBroker ? 'Salva' : 'Aggiungi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
