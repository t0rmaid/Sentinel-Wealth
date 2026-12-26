import React, { useState } from 'react';
import { AlertTriangle, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';

interface VaultRecoveryScreenProps {
  /** Salva una copia grezza del caveau illeggibile (nessun dato modificato). */
  onDownloadRaw: () => Promise<string | null>;
  /** Ricrea il caveau locale solo dopo conferma esplicita. */
  onResetVault: () => Promise<string | null>;
}

/**
 * ADR-047: schermata di recovery quando il caveau SQLite locale esiste ma non è
 * leggibile. Non viene mai sovrascritto automaticamente: l'utente può prima
 * scaricare una copia grezza e poi decidere consapevolmente di ricreare il caveau.
 */
export const VaultRecoveryScreen: React.FC<VaultRecoveryScreenProps> = ({
  onDownloadRaw,
  onResetVault,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async () => {
    if (downloading || resetting) return;
    setNotice(null);
    setError(null);
    setDownloading(true);
    try {
      const err = await onDownloadRaw();
      if (err) setError(err);
      else setNotice('Copia del caveau salvata. Conservala prima di procedere con il ripristino.');
    } catch {
      setError('Impossibile salvare il file del caveau.');
    } finally {
      setDownloading(false);
    }
  };

  const handleReset = async () => {
    if (resetting || !checked) return;
    setNotice(null);
    setError(null);
    setResetting(true);
    try {
      const err = await onResetVault();
      // Se il reset riesce la schermata viene smontata dall'App.
      if (err) {
        setError(err);
        setConfirmOpen(false);
      }
    } catch {
      setError('Impossibile ricreare il caveau. Riprova.');
      setConfirmOpen(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      data-vault-recovery
      className="flex min-h-screen w-full items-center justify-center p-4"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div
        className="m3-sheet-enter max-h-[calc(100dvh-2rem)] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-[22px] p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
            aria-hidden="true"
          >
            <ShieldAlert size={24} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[21px] leading-tight font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Caveau non leggibile
            </h1>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              I dati locali non sono stati modificati.
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Il file del caveau su questo dispositivo è danneggiato o non può essere aperto. Per sicurezza Sentinel Wealth
          non lo sovrascrive e non ricarica dati demo al suo posto.
        </p>

        <div
          className="mt-4 flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
          style={{ backgroundColor: 'var(--semantic-warning-soft)', color: 'var(--text-secondary)' }}
        >
          <AlertTriangle size={15} strokeWidth={1.6} className="mt-0.5 shrink-0" style={{ color: 'var(--semantic-warning)' }} />
          <span>
            Se hai un backup <strong style={{ color: 'var(--text-primary)' }}>.vault</strong>, potrai ripristinarlo dopo
            aver ricreato il caveau. Scarica prima una copia del file attuale per tentare un recupero manuale.
          </span>
        </div>

        {notice && (
          <div
            role="status"
            data-vault-recovery-notice
            className="mt-4 rounded-xl px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--semantic-positive-soft)', color: 'var(--semantic-positive)' }}
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            data-vault-recovery-error
            className="mt-4 rounded-xl px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            data-vault-recovery-download
            onClick={() => void handleDownload()}
            disabled={downloading || resetting}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            style={{ color: 'var(--text-primary)', border: '1px solid var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
          >
            <Download size={14} strokeWidth={1.7} />
            {downloading ? 'Salvataggio…' : 'Scarica copia grezza'}
          </button>
          <button
            type="button"
            data-vault-recovery-reset
            onClick={() => {
              setChecked(false);
              setError(null);
              setConfirmOpen(true);
            }}
            disabled={downloading || resetting}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            style={{ backgroundColor: 'var(--semantic-negative-fill)', color: 'var(--on-accent)' }}
          >
            <RefreshCw size={14} strokeWidth={1.7} />
            Ricrea caveau
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Ricreare il caveau locale?"
        description="Il contenuto attuale del caveau verrà sostituito da un nuovo archivio demo. Potrai poi ripristinare un backup .vault dalle impostazioni. L’operazione non può essere annullata."
        confirmLabel={resetting ? 'Ripristino…' : 'Conferma ricreazione'}
        confirmDisabled={!checked || resetting}
        busy={resetting}
        tone="danger"
        onConfirm={() => void handleReset()}
        onCancel={() => {
          if (!resetting) setConfirmOpen(false);
        }}
      >
        <label
          className="flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            disabled={resetting}
            aria-label="Ho compreso: il caveau locale verrà sostituito"
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
            style={{ accentColor: 'var(--semantic-negative)' }}
          />
          <span className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Ho compreso: il caveau locale attuale verrà sostituito definitivamente.
          </span>
        </label>
      </ConfirmDialog>
    </div>
  );
};
