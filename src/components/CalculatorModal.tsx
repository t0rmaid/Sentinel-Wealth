import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Delete, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { formatEur } from '../utils/format';

interface CalculatorModalProps {
  open: boolean;
  initialValue?: number; // euro decimali (es. 45.5)
  onClose: () => void;
  onApply: (value: number) => void;
}

type Op = '+' | '-' | '×' | '÷';

function computeOp(a: number, b: number, op: Op): number | null {
  let r: number;
  switch (op) {
    case '+':
      r = a + b;
      break;
    case '-':
      r = a - b;
      break;
    case '×':
      r = a * b;
      break;
    case '÷':
      if (b === 0) return null;
      r = a / b;
      break;
  }
  return Number.isFinite(r) ? Math.round(r * 1000000) / 1000000 : null;
}

function formatCalcNum(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return rounded.toFixed(2).replace('.', ',');
}

/** ADR-070: calcolatrice classica in modale per operazioni semplici sull'importo. */
export const CalculatorModal: React.FC<CalculatorModalProps> = ({
  open,
  initialValue,
  onClose,
  onApply,
}) => {
  const [display, setDisplay] = useState('0');
  const [acc, setAcc] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Op | null>(null);
  const [overwrite, setOverwrite] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAcc(null);
    setPendingOp(null);
    setError(null);
    if (initialValue && initialValue > 0) {
      setDisplay(formatCalcNum(initialValue).replace(/,00$/, ''));
      setOverwrite(true);
    } else {
      setDisplay('0');
      setOverwrite(true);
    }
  }, [open, initialValue]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;

  const parseDisplay = (): number => {
    const n = Number(display.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };

  const pushDigit = (d: string) => {
    setError(null);
    if (overwrite || display === '0') {
      setDisplay(d);
      setOverwrite(false);
    } else if (display.length < 14) {
      setDisplay(display + d);
    }
  };

  const pushComma = () => {
    setError(null);
    if (overwrite) {
      setDisplay('0,');
      setOverwrite(false);
    } else if (!display.includes(',')) {
      setDisplay(display + ',');
    }
  };

  const handleClear = () => {
    setDisplay('0');
    setAcc(null);
    setPendingOp(null);
    setOverwrite(true);
    setError(null);
  };

  const handleBackspace = () => {
    setError(null);
    if (overwrite || display.length <= 1) {
      setDisplay('0');
      setOverwrite(true);
    } else {
      setDisplay(display.slice(0, -1));
    }
  };

  const handleOp = (nextOp: Op) => {
    setError(null);
    const current = parseDisplay();
    if (acc !== null && pendingOp && !overwrite) {
      const res = computeOp(acc, current, pendingOp);
      if (res === null) {
        setError('Divisione per zero non valida.');
        return;
      }
      setAcc(res);
      setDisplay(String(res).replace('.', ','));
    } else {
      setAcc(current);
    }
    setPendingOp(nextOp);
    setOverwrite(true);
  };

  const handleEquals = () => {
    setError(null);
    if (acc === null || !pendingOp) return;
    const current = parseDisplay();
    const res = computeOp(acc, current, pendingOp);
    if (res === null) {
      setError('Divisione per zero non valida.');
      return;
    }
    setDisplay(String(Math.round(res * 100) / 100).replace('.', ','));
    setAcc(null);
    setPendingOp(null);
    setOverwrite(true);
  };

  const finalValue = (() => {
    const current = parseDisplay();
    if (acc !== null && pendingOp && !overwrite) {
      const res = computeOp(acc, current, pendingOp);
      return res !== null && res > 0 ? Math.round(res * 100) / 100 : null;
    }
    return current > 0 ? Math.round(current * 100) / 100 : null;
  })();

  const exprLine =
    acc !== null && pendingOp
      ? `${String(acc).replace('.', ',')} ${pendingOp}`
      : '';

  const btnBase =
    'm3-pressable flex min-h-[54px] cursor-pointer items-center justify-center rounded-2xl text-[20px] font-semibold tabular-nums transition-colors';

  return createPortal(
    <div
      data-calculator-modal
      className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Calcolatrice"
        className="m3-sheet-enter w-full max-w-[380px] rounded-t-[26px] p-4 pb-5 outline-none sm:rounded-[22px] sm:p-5"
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

        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[17px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Calcolatrice
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi calcolatrice"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Display */}
        <div
          className="mb-3 flex flex-col items-end justify-end rounded-2xl px-4 py-3"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-hairline)',
            minHeight: '78px',
          }}
        >
          <div className="min-h-[18px] text-[13px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {exprLine}
          </div>
          <div
            className="max-w-full truncate text-[32px] leading-tight font-semibold tabular-nums"
            style={{ color: 'var(--text-primary)' }}
          >
            {display}
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-2 text-center text-[12px] font-medium" style={{ color: 'var(--semantic-negative)' }}>
            {error}
          </div>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleClear}
            className={`${btnBase} col-span-2 text-[17px]`}
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--semantic-negative)' }}
          >
            C
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Cancella cifra"
            className={btnBase}
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
          >
            <Delete size={20} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => handleOp('÷')}
            className={btnBase}
            style={{
              backgroundColor: pendingOp === '÷' ? 'var(--accent-fill)' : 'var(--accent-soft)',
              color: pendingOp === '÷' ? 'var(--on-accent)' : 'var(--accent-primary)',
            }}
          >
            ÷
          </button>

          {(['7', '8', '9'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pushDigit(d)}
              className={btnBase}
              style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOp('×')}
            className={btnBase}
            style={{
              backgroundColor: pendingOp === '×' ? 'var(--accent-fill)' : 'var(--accent-soft)',
              color: pendingOp === '×' ? 'var(--on-accent)' : 'var(--accent-primary)',
            }}
          >
            ×
          </button>

          {(['4', '5', '6'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pushDigit(d)}
              className={btnBase}
              style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOp('-')}
            className={btnBase}
            style={{
              backgroundColor: pendingOp === '-' ? 'var(--accent-fill)' : 'var(--accent-soft)',
              color: pendingOp === '-' ? 'var(--on-accent)' : 'var(--accent-primary)',
            }}
          >
            −
          </button>

          {(['1', '2', '3'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pushDigit(d)}
              className={btnBase}
              style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOp('+')}
            className={btnBase}
            style={{
              backgroundColor: pendingOp === '+' ? 'var(--accent-fill)' : 'var(--accent-soft)',
              color: pendingOp === '+' ? 'var(--on-accent)' : 'var(--accent-primary)',
            }}
          >
            +
          </button>

          <button
            type="button"
            onClick={() => pushDigit('0')}
            className={`${btnBase} col-span-2`}
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
          >
            0
          </button>
          <button
            type="button"
            onClick={pushComma}
            className={btnBase}
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
          >
            ,
          </button>
          <button
            type="button"
            onClick={handleEquals}
            className={btnBase}
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            =
          </button>
        </div>

        {/* Apply CTA */}
        <button
          type="button"
          data-calc-apply
          disabled={finalValue === null}
          onClick={() => {
            if (finalValue === null) return;
            onApply(finalValue);
            onClose();
          }}
          className="m3-pressable mt-3.5 flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-2xl px-4 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          style={{
            backgroundColor: 'var(--accent-fill)',
            color: 'var(--on-accent)',
          }}
        >
          {finalValue !== null
            ? `Usa ${formatEur(Math.round(finalValue * 100))}`
            : 'Usa importo'}
        </button>
      </div>
    </div>,
    document.body
  );
};
