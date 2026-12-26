import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AssetClass, AssetPriceSource, Broker, EtfLot, InvestmentAsset } from '../types';
import { formatDateFull, formatEur } from '../utils/format';
import { newId } from '../utils/ids';
import { useModalA11y } from '../hooks/useModalA11y';
import { PickerSelect } from './PickerSelect';
import {
  formatEuroInput,
  formatQuantity,
  isValidIsin,
  normalizeIsin,
  parseEuroToCentsAllowZero,
  parsePositiveQuantity,
  recomputeEtfFromLots,
} from '../utils/investments';

interface AssetModalProps {
  open: boolean;
  editingAsset?: InvestmentAsset | null;
  /** ADR-037: broker preselezionato quando si apre "Nuovo strumento" da un broker. */
  initialBrokerId?: string;
  brokers: Broker[];
  todayIso: string;
  onClose: () => void;
  onSave: (asset: InvestmentAsset) => void;
}

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

const smallFieldStyle: React.CSSProperties = {
  ...fieldStyle,
  borderRadius: '6px',
};

const labelStyle: React.CSSProperties = { color: 'var(--text-muted)' };

/** ADR-037: creazione/modifica strumento (ETF con lotti o Obbligazione/BOT). */
export const AssetModal: React.FC<AssetModalProps> = ({
  open,
  editingAsset,
  initialBrokerId,
  brokers,
  todayIso,
  onClose,
  onSave,
}) => {
  const [brokerId, setBrokerId] = useState('');
  const [assetClass, setAssetClass] = useState<AssetClass>('etf');
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [isin, setIsin] = useState('');

  // ETF
  const [lots, setLots] = useState<EtfLot[]>([]);
  const [lotEditingId, setLotEditingId] = useState<string | null>(null);
  const [lotDate, setLotDate] = useState(todayIso);
  const [lotQuantity, setLotQuantity] = useState('');
  const [lotUnitPrice, setLotUnitPrice] = useState('');
  const [lotFees, setLotFees] = useState('0,00');
  const [lotNote, setLotNote] = useState('');
  const [lotError, setLotError] = useState<string | null>(null);

  // Obbligazioni / BOT
  const [nominalText, setNominalText] = useState('');
  const [purchaseCostText, setPurchaseCostText] = useState('');
  const [maturityDate, setMaturityDate] = useState('');

  // Valore attuale (fallback manuale per ETF, principale per BOT)
  const [currentValueText, setCurrentValueText] = useState('');
  const [currentValueTouched, setCurrentValueTouched] = useState(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCurrentValueTouched(false);
    setLotError(null);
    setLotEditingId(null);
    setLotDate(todayIso);
    setLotQuantity('');
    setLotUnitPrice('');
    setLotFees('0,00');
    setLotNote('');
    if (editingAsset) {
      setBrokerId(editingAsset.brokerId);
      setAssetClass(editingAsset.assetClass);
      setTicker(editingAsset.ticker);
      setName(editingAsset.name);
      setIsin(editingAsset.isin ?? '');
      setLots((editingAsset.lots ?? []).map((l) => ({ ...l })));
      setNominalText(
        editingAsset.nominalValueCents != null ? formatEuroInput(editingAsset.nominalValueCents) : ''
      );
      setPurchaseCostText(
        editingAsset.purchaseCostCents != null ? formatEuroInput(editingAsset.purchaseCostCents) : ''
      );
      setMaturityDate(editingAsset.maturityDate ?? '');
      setCurrentValueText(formatEuroInput(editingAsset.currentValueCents));
    } else {
      setBrokerId(initialBrokerId ?? brokers[0]?.id ?? '');
      setAssetClass('etf');
      setTicker('');
      setName('');
      setIsin('');
      setLots([]);
      setNominalText('');
      setPurchaseCostText('');
      setMaturityDate('');
      setCurrentValueText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingAsset]);

  const etfTotals = useMemo(() => recomputeEtfFromLots(lots), [lots]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const resetLotForm = () => {
    setLotEditingId(null);
    setLotDate(todayIso);
    setLotQuantity('');
    setLotUnitPrice('');
    setLotFees('0,00');
    setLotNote('');
    setLotError(null);
  };

  const startEditLot = (lot: EtfLot) => {
    setLotEditingId(lot.id);
    setLotDate(lot.date.slice(0, 10));
    setLotQuantity(String(lot.quantity).replace('.', ','));
    setLotUnitPrice(formatEuroInput(lot.unitPriceCents));
    setLotFees(formatEuroInput(lot.feesCents));
    setLotNote(lot.note ?? '');
    setLotError(null);
  };

  const handleSaveLot = () => {
    const quantity = parsePositiveQuantity(lotQuantity);
    const unitPriceCents = parseEuroToCentsAllowZero(lotUnitPrice);
    const feesCents = parseEuroToCentsAllowZero(lotFees);
    if (!lotDate || !/^\d{4}-\d{2}-\d{2}$/.test(lotDate)) {
      setLotError('Indica la data di acquisto del lotto.');
      return;
    }
    if (quantity === null) {
      setLotError('Inserisci una quantità valida maggiore di zero.');
      return;
    }
    if (unitPriceCents === null || unitPriceCents <= 0) {
      setLotError('Inserisci un prezzo unitario valido.');
      return;
    }
    if (feesCents === null) {
      setLotError('Inserisci commissioni valide (anche 0).');
      return;
    }
    if (lotEditingId) {
      setLots((prev) =>
        prev.map((l) =>
          l.id === lotEditingId
            ? {
                ...l,
                date: lotDate,
                quantity,
                unitPriceCents,
                feesCents,
                note: lotNote.trim() || undefined,
              }
            : l
        )
      );
    } else {
      setLots((prev) => [
        ...prev,
        {
          id: newId('lot'),
          date: lotDate,
          quantity,
          unitPriceCents,
          feesCents,
          note: lotNote.trim() || undefined,
        },
      ]);
    }
    resetLotForm();
  };

  const handleDeleteLot = (id: string) => {
    setLots((prev) => prev.filter((l) => l.id !== id));
    if (lotEditingId === id) resetLotForm();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!brokerId || !brokers.some((b) => b.id === brokerId)) {
      setError('Seleziona un broker.');
      return;
    }
    const cleanTicker = ticker.trim();
    const cleanName = name.trim();
    const cleanIsin = normalizeIsin(isin);
    if (!cleanTicker) {
      setError('Inserisci il ticker dello strumento.');
      return;
    }
    if (!cleanName) {
      setError('Inserisci il nome dello strumento.');
      return;
    }
    if (!cleanIsin) {
      setError('Inserisci il codice ISIN dello strumento.');
      return;
    }
    if (!isValidIsin(cleanIsin)) {
      setError('ISIN non valido: usa 12 caratteri nel formato standard (es. IE00BK5BQT80).');
      return;
    }

    if (assetClass === 'etf') {
      if (lots.length === 0) {
        setError('Aggiungi almeno un lotto di acquisto per l’ETF.');
        return;
      }
      if (lotEditingId) {
        setError('Salva o annulla il lotto in modifica prima di salvare lo strumento.');
        return;
      }
      const totals = recomputeEtfFromLots(lots);
      if (totals.quantity <= 0) {
        setError('I lotti devono avere una quantità maggiore di zero.');
        return;
      }
      const parsedCurrent = currentValueText.trim() ? parseEuroToCentsAllowZero(currentValueText) : null;
      if (currentValueText.trim() && parsedCurrent === null) {
        setError('Valore attuale non valido.');
        return;
      }
      let newCurrent: number;
      let priceSource: AssetPriceSource;
      let lastValuedAt: string;
      let lastPriceError: string | undefined;
      if (!editingAsset) {
        newCurrent = parsedCurrent ?? totals.costBasisCents;
        priceSource = 'manual';
        lastValuedAt = todayIso;
        lastPriceError = undefined;
      } else if (currentValueTouched) {
        newCurrent = parsedCurrent ?? totals.costBasisCents;
        const currentChanged = newCurrent !== editingAsset.currentValueCents;
        priceSource = currentChanged ? 'manual' : editingAsset.priceSource ?? 'manual';
        lastValuedAt = currentChanged ? todayIso : editingAsset.lastValuedAt;
        lastPriceError = currentChanged ? undefined : editingAsset.lastPriceError;
      } else {
        // Valore non toccato: se cambiano le quote, scala il valore esistente
        // (implica lo stesso prezzo per quota) mantenendo la fonte Auto/Manuale.
        const existingQty = editingAsset.quantity ?? 0;
        if (existingQty > 0 && totals.quantity !== existingQty) {
          newCurrent = Math.round((editingAsset.currentValueCents * totals.quantity) / existingQty);
        } else {
          newCurrent = editingAsset.currentValueCents;
        }
        priceSource = editingAsset.priceSource ?? 'manual';
        lastValuedAt = editingAsset.lastValuedAt;
        lastPriceError = editingAsset.lastPriceError;
      }
      const asset: InvestmentAsset = {
        id: editingAsset?.id ?? newId('as'),
        brokerId,
        assetClass: 'etf',
        ticker: cleanTicker,
        name: cleanName,
        isin: cleanIsin,
        quantity: totals.quantity,
        avgUnitPriceCents: totals.avgUnitPriceCents,
        lots: lots.map((l) => ({ ...l })),
        currentValueCents: newCurrent,
        lastValuedAt,
        priceSource,
        lastPriceSyncAt: editingAsset?.lastPriceSyncAt,
        lastPriceError,
      };
      onSave(asset);
      onClose();
      return;
    }

    // Obbligazioni / BOT
    const nominal = parseEuroToCentsAllowZero(nominalText);
    const purchaseCost = parseEuroToCentsAllowZero(purchaseCostText);
    if (nominal === null || nominal <= 0) {
      setError('Inserisci un valore nominale valido.');
      return;
    }
    if (purchaseCost === null) {
      setError('Inserisci un costo di acquisto valido.');
      return;
    }
    if (!maturityDate || !/^\d{4}-\d{2}-\d{2}$/.test(maturityDate)) {
      setError('Indica la data di scadenza del titolo.');
      return;
    }
    const parsedCurrent = currentValueText.trim() ? parseEuroToCentsAllowZero(currentValueText) : null;
    if (currentValueText.trim() && parsedCurrent === null) {
      setError('Valore attuale non valido.');
      return;
    }
    const newCurrent = parsedCurrent ?? purchaseCost;
    const currentChanged = !editingAsset || newCurrent !== editingAsset.currentValueCents;
    const asset: InvestmentAsset = {
      id: editingAsset?.id ?? newId('as'),
      brokerId,
      assetClass: 'bond_bot',
      ticker: cleanTicker,
      name: cleanName,
      isin: cleanIsin,
      nominalValueCents: nominal,
      purchaseCostCents: purchaseCost,
      maturityDate,
      currentValueCents: newCurrent,
      lastValuedAt: currentChanged || !editingAsset ? todayIso : editingAsset.lastValuedAt,
      priceSource: 'manual',
    };
    onSave(asset);
    onClose();
  };

  const etfUntouchedScaledCurrent =
    editingAsset &&
    !currentValueTouched &&
    (editingAsset.quantity ?? 0) > 0 &&
    etfTotals.quantity !== (editingAsset.quantity ?? 0)
      ? Math.round((editingAsset.currentValueCents * etfTotals.quantity) / (editingAsset.quantity ?? 1))
      : null;
  const currentPreviewCents =
    assetClass === 'etf'
      ? etfUntouchedScaledCurrent ??
        parseEuroToCentsAllowZero(currentValueText) ??
        etfTotals.costBasisCents
      : parseEuroToCentsAllowZero(currentValueText) ?? parseEuroToCentsAllowZero(purchaseCostText) ?? 0;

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
        aria-label={editingAsset ? 'Modifica strumento' : 'Nuovo strumento'}
        data-asset-modal
        className="fade-in max-h-[92dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {editingAsset ? 'Modifica strumento' : 'Nuovo strumento'}
          </h2>
          <button type="button" onClick={onClose} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9" style={{ color: 'var(--text-muted)' }} aria-label="Chiudi">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Tipo strumento */}
          <div
            role="group"
            aria-label="Tipo strumento"
            className="grid grid-cols-2 gap-1 p-0.5"
            style={{ backgroundColor: 'var(--bg-canvas)', borderRadius: 'var(--radius-sm)' }}
          >
            {(
              [
                { id: 'etf', label: 'ETF' },
                { id: 'bond_bot', label: 'Obbligazione / BOT' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-asset-class-option={opt.id}
                aria-pressed={assetClass === opt.id}
                onClick={() => setAssetClass(opt.id)}
                className="cursor-pointer rounded-md py-1.5 text-xs font-medium"
                style={{
                  backgroundColor: assetClass === opt.id ? 'var(--bg-elevated)' : 'transparent',
                  color: assetClass === opt.id ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px]" style={labelStyle}>
                Broker
              </label>
              <PickerSelect
                ariaLabel="Broker"
                title="Broker"
                value={brokerId}
                onChange={setBrokerId}
                placeholder="Seleziona broker…"
                options={[
                  { value: '', label: 'Seleziona broker…' },
                  ...brokers.map((b) => ({ value: b.id, label: b.name })),
                ]}
                triggerClassName="min-h-11 w-full px-3 py-2 text-sm sm:min-h-9"
                triggerStyle={fieldStyle}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px]" style={labelStyle}>
                Ticker *
              </label>
              <input
                type="text"
                aria-label="Ticker"
                placeholder="Es. VWCE"
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                className="w-full px-3 py-2 text-sm"
                style={fieldStyle}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px]" style={labelStyle}>
              Nome strumento *
            </label>
            <input
              type="text"
              aria-label="Nome strumento"
              placeholder="Es. Vanguard FTSE All-World UCITS ETF"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm"
              style={fieldStyle}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px]" style={labelStyle}>
              ISIN * <span style={{ opacity: 0.75 }}>(obbligatorio, usato per i prezzi automatici)</span>
            </label>
            <input
              type="text"
              aria-label="ISIN"
              placeholder="Es. IE00BK5BQT80"
              value={isin}
              onChange={(e) => setIsin(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm uppercase"
              style={fieldStyle}
            />
          </div>

          {assetClass === 'etf' ? (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Lotti di acquisto
                </div>
                <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {formatQuantity(etfTotals.quantity)} quote · PMC {formatEur(etfTotals.avgUnitPriceCents)}
                </div>
              </div>

              {lots.length === 0 ? (
                <div
                  className="rounded-lg px-3 py-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px dashed var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  Nessun lotto. Aggiungi il primo acquisto: quantità e PMC vengono calcolati automaticamente.
                </div>
              ) : (
                <div
                  className="overflow-hidden rounded-lg"
                  style={{ border: '1px solid var(--border-hairline)' }}
                >
                  {lots.map((lot) => (
                    <div
                      key={lot.id}
                      data-lot-row
                      className="hairline-b flex items-center justify-between gap-2 px-2.5 py-2 text-xs last:border-b-0"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                          <span style={{ color: 'var(--text-primary)' }}>{formatDateFull(lot.date)}</span>
                          <span>{formatQuantity(lot.quantity)} q</span>
                          <span>@ {formatEur(lot.unitPriceCents)}</span>
                          <span style={{ color: 'var(--text-muted)' }}>comm. {formatEur(lot.feesCents)}</span>
                        </div>
                        {lot.note && (
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {lot.note}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditLot(lot)}
                          aria-label={`Modifica lotto ${lot.date}`}
                          className="cursor-pointer rounded p-1 hover:bg-[var(--bg-elevated)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil size={13} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLot(lot.id)}
                          aria-label={`Elimina lotto ${lot.date}`}
                          className="cursor-pointer rounded p-1 hover:bg-[var(--bg-elevated)]"
                          style={{ color: 'var(--semantic-negative)' }}
                        >
                          <Trash2 size={13} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Lot editor */}
              <div
                data-lot-form
                className="space-y-2 rounded-xl p-3"
                style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
              >
                <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {lotEditingId ? 'Modifica lotto' : 'Aggiungi lotto'}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="mb-0.5 block text-[10px]" style={labelStyle}>Data</label>
                    <input
                      type="date"
                      aria-label="Data lotto"
                      value={lotDate}
                      onChange={(e) => setLotDate(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs"
                      style={smallFieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px]" style={labelStyle}>Quantità</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Quantità lotto"
                      placeholder="10"
                      value={lotQuantity}
                      onChange={(e) => setLotQuantity(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs tabular-nums"
                      style={smallFieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px]" style={labelStyle}>Prezzo unit.</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Prezzo unitario lotto"
                      placeholder="0,00"
                      value={lotUnitPrice}
                      onChange={(e) => setLotUnitPrice(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs tabular-nums"
                      style={smallFieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px]" style={labelStyle}>Commissioni</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Commissioni lotto"
                      placeholder="0,00"
                      value={lotFees}
                      onChange={(e) => setLotFees(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs tabular-nums"
                      style={smallFieldStyle}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="Nota lotto"
                    placeholder="Nota (opzionale)"
                    value={lotNote}
                    onChange={(e) => setLotNote(e.target.value)}
                    className="min-w-0 flex-1 px-2 py-1.5 text-xs"
                    style={smallFieldStyle}
                  />
                  <button
                    type="button"
                    data-save-lot
                    onClick={handleSaveLot}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                  >
                    {lotEditingId ? <Check size={13} strokeWidth={1.75} /> : <Plus size={13} strokeWidth={1.75} />}
                    {lotEditingId ? 'Salva lotto' : 'Aggiungi lotto'}
                  </button>
                  {lotEditingId && (
                    <button
                      type="button"
                      onClick={resetLotForm}
                      className="cursor-pointer rounded-lg px-2 py-1.5 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Annulla
                    </button>
                  )}
                </div>
                {lotError && (
                  <div role="alert" className="text-[11px] font-medium" style={{ color: 'var(--semantic-negative)' }}>
                    {lotError}
                  </div>
                )}
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Le commissioni restano tracciate ma sono escluse dal PMC. Il PMC è la media ponderata dei lotti.
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px]" style={labelStyle}>
                  Valore attuale manuale di fallback (opzionale)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Valore attuale"
                  placeholder={formatEuroInput(etfTotals.costBasisCents)}
                  value={currentValueText}
                  onChange={(e) => {
                    setCurrentValueText(e.target.value);
                    setCurrentValueTouched(true);
                  }}
                  className="w-full px-3 py-2 text-sm tabular-nums"
                  style={fieldStyle}
                />
                <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Usato se Eulerpool non copre l’ISIN, in assenza di chiave API o offline. Verrà sostituito al prossimo
                  aggiornamento automatico riuscito. Anteprima valore: {formatEur(currentPreviewCents)}.
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px]" style={labelStyle}>Valore nominale *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Valore nominale"
                    placeholder="0,00"
                    value={nominalText}
                    onChange={(e) => setNominalText(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px]" style={labelStyle}>Costo di acquisto *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Costo di acquisto"
                    placeholder="0,00"
                    value={purchaseCostText}
                    onChange={(e) => setPurchaseCostText(e.target.value)}
                    className="w-full px-3 py-2 text-sm tabular-nums"
                    style={fieldStyle}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px]" style={labelStyle}>Data di scadenza *</label>
                  <input
                    type="date"
                    aria-label="Data di scadenza"
                    value={maturityDate}
                    onChange={(e) => setMaturityDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm"
                    style={fieldStyle}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px]" style={labelStyle}>Valore attuale *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Valore attuale"
                    placeholder="0,00"
                    value={currentValueText}
                    onChange={(e) => {
                      setCurrentValueText(e.target.value);
                      setCurrentValueTouched(true);
                    }}
                    className="w-full px-3 py-2 text-sm tabular-nums"
                    style={fieldStyle}
                  />
                </div>
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Per obbligazioni/BOT il valore attuale e i ratei non sono gestiti automaticamente: aggiornalo a mano.
                Anteprima valore: {formatEur(currentPreviewCents)}.
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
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
              {editingAsset ? 'Salva strumento' : 'Aggiungi strumento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
