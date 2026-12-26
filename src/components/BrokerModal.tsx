import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Broker } from '../types';
import { newId } from '../utils/ids';
import { useModalA11y } from '../hooks/useModalA11y';

interface BrokerModalProps {
  open: boolean;
  editingBroker?: Broker | null;
  onClose: () => void;
  onSave: (broker: Broker) => void;
}

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

/** ADR-037: creazione/rinomina broker del modulo Investimenti. */
export const BrokerModal: React.FC<BrokerModalProps> = ({ open, editingBroker, onClose, onSave }) => {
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
        aria-label={editingBroker ? 'Modifica broker' : 'Nuovo broker'}
        data-broker-modal
        className="fade-in max-h-[92dvh] w-full max-w-[420px] overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {editingBroker ? 'Rinomina broker' : 'Nuovo broker'}
          </h2>
          <button type="button" onClick={onClose} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9" style={{ color: 'var(--text-muted)' }} aria-label="Chiudi">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Nome broker
            </label>
            <input
              type="text"
              autoFocus
              aria-label="Nome broker"
              placeholder="Es. Directa, Fineco"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm"
              style={fieldStyle}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Nota (opzionale)
            </label>
            <input
              type="text"
              aria-label="Nota broker"
              placeholder="Es. Obbligazioni e liquidità"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm"
              style={fieldStyle}
            />
          </div>

          {error && (
            <div role="alert" className="text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="m3-pressable cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
            >
              Annulla
            </button>
            <button
              type="submit"
              className="m3-pressable cursor-pointer rounded-xl px-4 py-2 text-xs font-medium"
              style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
            >
              {editingBroker ? 'Salva broker' : 'Aggiungi broker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
