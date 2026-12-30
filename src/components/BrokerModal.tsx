import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, X } from 'lucide-react';
import type { Account, Broker } from '../types';
import { newId } from '../utils/ids';
import { useModalA11y } from '../hooks/useModalA11y';
import { normalizeBrokerLabel, resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';
import { PickerSelect } from './PickerSelect';

interface BrokerModalProps {
  open: boolean;
  editingBroker?: Broker | null;
  accounts?: Account[];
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

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
  >
    <span className="text-[14px] font-medium" style={{ color: 'var(--text-primary)' }}>
      {label}
    </span>
    <span
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
      style={{
        backgroundColor: checked ? 'var(--accent-fill)' : 'var(--bg-elevated)',
        border: `1px solid ${checked ? 'var(--accent-fill)' : 'var(--border-strong)'}`,
      }}
    >
      <span
        className="inline-block h-4 w-4 rounded-full transition-transform"
        style={{
          backgroundColor: checked ? 'var(--on-accent)' : 'var(--text-muted)',
          transform: checked ? 'translateX(22px)' : 'translateX(3px)',
        }}
      />
    </span>
  </button>
);

/** ADR-069/072: creazione/gestione broker con toggle visibilità per singolo broker. */
export const BrokerModal: React.FC<BrokerModalProps> = ({
  open,
  editingBroker,
  accounts = [],
  assetCount = 0,
  onClose,
  onSave,
  onAddAsset,
  onDeleteBroker,
}) => {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [showBrokerLogo, setShowBrokerLogo] = useState(true);
  const [showAssetLogos, setShowAssetLogos] = useState(true);
  const [showAssetNames, setShowAssetNames] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingBroker ? normalizeBrokerLabel(editingBroker.name) : '');
    setNote(editingBroker?.note ?? '');
    setLinkedAccountId(editingBroker?.linkedAccountId ?? '');
    setShowBrokerLogo(editingBroker?.showBrokerLogo !== false);
    setShowAssetLogos(editingBroker?.showAssetLogos !== false);
    setShowAssetNames(editingBroker?.showAssetNames !== false);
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
      linkedAccountId: linkedAccountId || undefined,
      showBrokerLogo,
      showAssetLogos,
      showAssetNames,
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
            {logoId && showBrokerLogo && (
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
              >
                <BankLogo id={logoId} size={18} />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {editingBroker ? normalizeBrokerLabel(editingBroker.name) : 'Nuovo broker'}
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
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[46px] w-full px-3.5 py-2.5 text-[16px]"
              style={fieldStyle}
            />
          </div>

          {accounts.length > 0 && (
            <div>
              <label className="mb-1.5 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                Conto liquidità collegato
              </label>
              <PickerSelect
                value={linkedAccountId}
                onChange={setLinkedAccountId}
                title="Conto liquidità broker"
                options={[
                  { value: '', label: 'Nessun conto collegato' },
                  ...accounts
                    .filter((a) => !a.isArchived && a.type !== 'card')
                    .map((a) => ({
                      value: a.id,
                      label: a.isBroker ? `${a.name} (Broker)` : a.name,
                    })),
                ]}
                triggerClassName="min-h-[46px] text-[15px]"
              />
              <p className="mt-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Scala automaticamente gli acquisti ETF/BOT da questo conto (escluso dal Bilancio).
              </p>
            </div>
          )}

          {/* Toggle visualizzazione per singolo broker */}
          <div
            className="space-y-0.5 rounded-2xl p-1.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div
              className="px-3 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--text-muted)' }}
            >
              Visualizzazione
            </div>
            <ToggleRow label="Mostra logo broker" checked={showBrokerLogo} onChange={setShowBrokerLogo} />
            <ToggleRow label="Mostra loghi prodotti" checked={showAssetLogos} onChange={setShowAssetLogos} />
            <ToggleRow label="Mostra nomi prodotti" checked={showAssetNames} onChange={setShowAssetNames} />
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
                className="m3-pressable min-h-[46px] flex-1 cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium hover:bg-[var(--bg-elevated)] sm:flex-none"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                className="m3-pressable min-h-[46px] flex-1 cursor-pointer rounded-xl px-5 py-2.5 text-[14px] font-semibold sm:flex-none"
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
