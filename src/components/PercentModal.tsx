import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { formatEur, parseItalianAmountToCents } from '../utils/format';

type PercentMode = 'discount' | 'markup' | 'part';

interface PercentModalProps {
  open: boolean;
  initialAmount?: number; // euro decimali
  onClose: () => void;
  onApply: (value: number) => void;
}

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

/** ADR-071: modale percentuali compatta senza chip preset (Importo e % affiancati). */
export const PercentModal: React.FC<PercentModalProps> = ({
  open,
  initialAmount,
  onClose,
  onApply,
}) => {
  const [mode, setMode] = useState<PercentMode>('discount');
  const [baseText, setBaseText] = useState('');
  const [pctText, setPctText] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialAmount && initialAmount > 0) {
      setBaseText(initialAmount.toFixed(2).replace('.', ','));
    } else {
      setBaseText('');
    }
    setPctText('');
  }, [open, initialAmount]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;

  const baseCents = parseItalianAmountToCents(baseText);
  const pctNum = Number(pctText.replace(',', '.'));
  const valid =
    baseCents !== null &&
    baseCents > 0 &&
    pctText.trim() !== '' &&
    Number.isFinite(pctNum) &&
    pctNum >= 0;

  let deltaCents = 0;
  let resultCents = 0;
  if (valid && baseCents !== null) {
    deltaCents = Math.round((baseCents * pctNum) / 100);
    if (mode === 'discount') {
      resultCents = Math.max(0, baseCents - deltaCents);
    } else if (mode === 'markup') {
      resultCents = baseCents + deltaCents;
    } else {
      resultCents = deltaCents;
    }
  }

  const canApply = valid && resultCents > 0;

  return createPortal(
    <div
      data-percent-modal
      className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Calcolo percentuale"
        className="m3-sheet-enter w-full max-w-[400px] rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[22px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mb-2.5 h-1 w-10 rounded-full sm:hidden"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Calcolo percentuale
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi calcolo percentuale"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Selettore modalità */}
        <div
          className="mb-4 grid grid-cols-3 gap-1 rounded-xl p-1"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {(
            [
              { id: 'discount', label: 'Sconto −%' },
              { id: 'markup', label: 'Aumento +%' },
              { id: 'part', label: 'Quota %' },
            ] as const
          ).map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className="min-h-[40px] cursor-pointer rounded-lg px-2 text-[13px] font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Campi affiancati 2/3 + 1/3 (senza chip preset) */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="col-span-2">
            <label
              className="mb-1.5 block text-[13px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              {mode === 'markup' ? 'Imponibile (€)' : 'Importo (€)'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Importo di partenza"
              placeholder="120,00"
              value={baseText}
              onChange={(e) => setBaseText(e.target.value)}
              className="min-h-[48px] w-full px-3.5 py-2 text-[18px] font-semibold tabular-nums"
              style={fieldStyle}
            />
          </div>

          <div>
            <label
              className="mb-1.5 block text-[13px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Percent. %
            </label>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Percentuale"
              placeholder="20"
              value={pctText}
              onChange={(e) => setPctText(e.target.value)}
              className="min-h-[48px] w-full px-3 py-2 text-[18px] font-semibold tabular-nums"
              style={fieldStyle}
            />
          </div>
        </div>

        {/* Risultato live */}
        <div
          className="mt-4 space-y-1.5 rounded-2xl px-4 py-3 text-[14px] tabular-nums"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {mode !== 'part' && (
            <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
              <span>{mode === 'discount' ? `Sconto (${pctText || '0'}%)` : `Quota (${pctText || '0'}%)`}</span>
              <span>
                {valid ? `${mode === 'discount' ? '−' : '+'}${formatEur(deltaCents)}` : '—'}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-[16px] font-semibold">
            <span style={{ color: 'var(--text-secondary)' }}>
              {mode === 'part' ? 'Risultato' : 'Totale finale'}
            </span>
            <span style={{ color: 'var(--text-primary)' }}>
              {valid ? formatEur(resultCents) : '—'}
            </span>
          </div>
        </div>

        {/* Apply CTA */}
        <button
          type="button"
          data-percent-apply
          disabled={!canApply}
          onClick={() => {
            if (!canApply) return;
            onApply(resultCents / 100);
            onClose();
          }}
          className="m3-pressable mt-4 flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-2xl px-4 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            backgroundColor: 'var(--accent-fill)',
            color: 'var(--on-accent)',
          }}
        >
          {canApply ? `Usa ${formatEur(resultCents)}` : 'Usa importo'}
        </button>
      </div>
    </div>,
    document.body
  );
};
