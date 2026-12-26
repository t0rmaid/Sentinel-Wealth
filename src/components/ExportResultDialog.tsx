import React, { useEffect, useState } from 'react';
import { Check, LoaderCircle, Share2, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { formatFileSize } from '../utils/format';

export interface ExportOutcome {
  tone: 'success' | 'error';
  title: string;
  description?: string;
  filename?: string;
  /** Cartella pubblica di destinazione (solo Android nativo), es. `Documents/SentinelWealth`. */
  location?: string;
  sizeBytes?: number;
  /** Presente solo se il file può essere condiviso (Android nativo). */
  onShare?: () => Promise<void>;
  /** Etichetta del pulsante di condivisione (default: `Condividi file`). */
  shareLabel?: string;
}

interface ExportResultDialogProps {
  outcome: ExportOutcome | null;
  onClose: () => void;
}

/**
 * ADR-048: esito persistente e leggibile delle esportazioni (backup `.vault`,
 * export investimenti, copia caveau corrotto). Sostituisce il toast per gli export:
 * mostra nome file, posizione, dimensione e — su Android — offre «Condividi file».
 * Usa `useModalA11y` (Escape, focus trap, ripristino focus, scroll lock).
 */
export const ExportResultDialog: React.FC<ExportResultDialogProps> = ({ outcome, onClose }) => {
  const open = Boolean(outcome);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharedOnce, setSharedOnce] = useState(false);

  useEffect(() => {
    setSharing(false);
    setShareError(null);
    setSharedOnce(false);
  }, [outcome]);

  const requestClose = () => {
    if (sharing) return;
    onClose();
  };

  const dialogRef = useModalA11y<HTMLDivElement>(open, requestClose, { closeOnEscape: !sharing });

  if (!outcome) return null;

  const success = outcome.tone === 'success';
  const canShare = Boolean(outcome.onShare);
  const sizeLabel =
    typeof outcome.sizeBytes === 'number' && outcome.sizeBytes > 0 ? formatFileSize(outcome.sizeBytes) : null;

  const handleShare = async () => {
    if (!outcome.onShare || sharing) return;
    setSharing(true);
    setShareError(null);
    try {
      await outcome.onShare();
      setSharedOnce(true);
    } catch (err) {
      console.error('Share export failed:', err);
      // Annullare il foglio di condivisione non è un errore da mostrare in rosso.
      const raw = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(raw)) {
        setShareError('Impossibile aprire il menu di condivisione. Riprova.');
      }
    } finally {
      setSharing(false);
    }
  };

  const shareLabel = outcome.shareLabel || 'Condividi file';

  return (
    <div
      data-export-result
      className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.6)' }}
      onClick={requestClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role={success ? 'dialog' : 'alertdialog'}
        aria-modal="true"
        aria-label={outcome.title}
        aria-busy={sharing || undefined}
        className="m3-sheet-enter w-full max-w-[420px] rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: success ? 'var(--semantic-positive-soft)' : 'var(--semantic-negative-soft)',
              color: success ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
            }}
            aria-hidden="true"
          >
            {success ? <Check size={20} strokeWidth={2.2} /> : <X size={20} strokeWidth={2.2} />}
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
              {outcome.title}
            </h2>
            {outcome.description && (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {outcome.description}
              </p>
            )}
          </div>
        </div>

        {(outcome.filename || outcome.location || sizeLabel) && (
          <div
            className="mt-4 space-y-2.5 rounded-xl px-3.5 py-3"
            style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
          >
            {outcome.filename && (
              <div>
                <div
                  className="text-[11px] font-medium tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  File
                </div>
                <div
                  className="mt-0.5 text-xs font-medium break-all"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {outcome.filename}
                </div>
              </div>
            )}
            {outcome.location && (
              <div>
                <div
                  className="text-[11px] font-medium tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Posizione
                </div>
                <div
                  className="mt-0.5 text-xs break-all"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {outcome.location}
                </div>
              </div>
            )}
            {sizeLabel && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span style={{ color: 'var(--text-muted)' }}>Dimensione</span>
                <span className="font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {sizeLabel}
                </span>
              </div>
            )}
          </div>
        )}

        {shareError && (
          <div
            role="alert"
            className="mt-3 rounded-xl px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
          >
            {shareError}
          </div>
        )}

        {sharedOnce && !shareError && (
          <div role="status" className="mt-3 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {outcome.location
              ? `Il file resta salvato in ${outcome.location}.`
              : 'Il file è stato preparato per la condivisione.'}
          </div>
        )}

        <div
          className={`mt-5 grid gap-2 sm:flex sm:items-center sm:justify-end ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}
        >
          <button
            type="button"
            data-export-close
            onClick={requestClose}
            disabled={sharing}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            Chiudi
          </button>
          {canShare && (
            <button
              type="button"
              data-export-share
              onClick={() => void handleShare()}
              disabled={sharing}
              className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
            >
              {sharing ? (
                <LoaderCircle size={14} strokeWidth={1.8} className="animate-spin" />
              ) : (
                <Share2 size={14} strokeWidth={1.8} />
              )}
              {sharing ? 'Apertura…' : shareLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
