import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import type {
  AssetClass,
  AssetPriceSource,
  Broker,
  EtfLot,
  InvestmentAsset,
  QuoteCurrency,
} from '../types';
import { formatDateFull, formatEur } from '../utils/format';
import { newId } from '../utils/ids';
import { useModalA11y } from '../hooks/useModalA11y';
import { PickerSelect } from './PickerSelect';
import { CustomDatePicker } from './CustomPickers';
import { ConfirmDialog } from './ConfirmDialog';
import {
  formatEuroInput,
  formatQuantity,
  getAssetPriceBadge,
  isValidIsin,
  normalizeIsin,
  parseEuroToCentsAllowZero,
  parsePositiveQuantity,
  recomputeEtfFromLots,
} from '../utils/investments';

interface AssetModalProps {
  open: boolean;
  editingAsset?: InvestmentAsset | null;
  initialBrokerId?: string;
  brokers: Broker[];
  todayIso: string;
  onClose: () => void;
  onSave: (asset: InvestmentAsset) => void;
  onDelete?: (asset: InvestmentAsset) => void;
}

const fieldStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--text-primary)',
};

/**
 * ADR-069: modale strumento ridisegnata.
 * Separa nettamente Anagrafica (collassabile, chiusa in modifica) da Acquisti/Lotti,
 * con tipografia leggibile (input 16px, label 13px, righe ≥44px), form quota compatto
 * con anteprima live del PMC e rimozione di tutte le icone penna/cestino sulle righe.
 */
export const AssetModal: React.FC<AssetModalProps> = ({
  open,
  editingAsset,
  initialBrokerId,
  brokers,
  todayIso,
  onClose,
  onSave,
  onDelete,
}) => {
  const [brokerId, setBrokerId] = useState('');
  const [assetClass, setAssetClass] = useState<AssetClass>('etf');
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [isin, setIsin] = useState('');
  const [quoteCurrency, setQuoteCurrency] = useState<QuoteCurrency>('EUR');

  // Sezioni collassabili
  const [anagraficaOpen, setAnagraficaOpen] = useState(true);
  const [lotFormOpen, setLotFormOpen] = useState(false);
  const [lotDatePickerOpen, setLotDatePickerOpen] = useState(false);
  const [maturityPickerOpen, setMaturityPickerOpen] = useState(false);

  // ETF lotti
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

  // Valore attuale (override manuale per ETF, principale per BOT)
  const [currentValueText, setCurrentValueText] = useState('');
  const [currentValueTouched, setCurrentValueTouched] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const resetLotForm = () => {
    setLotEditingId(null);
    setLotDate(todayIso);
    setLotQuantity('');
    setLotUnitPrice('');
    setLotFees('0,00');
    setLotNote('');
    setLotError(null);
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCurrentValueTouched(false);
    setDeleteConfirmOpen(false);
    resetLotForm();
    if (editingAsset) {
      setBrokerId(editingAsset.brokerId);
      setAssetClass(editingAsset.assetClass);
      setTicker(editingAsset.ticker);
      setName(editingAsset.name);
      setIsin(editingAsset.isin ?? '');
      setQuoteCurrency(editingAsset.quoteCurrency ?? 'EUR');
      setLots((editingAsset.lots ?? []).map((l) => ({ ...l })));
      setNominalText(
        editingAsset.nominalValueCents != null ? formatEuroInput(editingAsset.nominalValueCents) : ''
      );
      setPurchaseCostText(
        editingAsset.purchaseCostCents != null ? formatEuroInput(editingAsset.purchaseCostCents) : ''
      );
      setMaturityDate(editingAsset.maturityDate ?? '');
      setCurrentValueText(formatEuroInput(editingAsset.currentValueCents));
      // In modifica: Anagrafica collassata, form nuovo acquisto chiuso (focus sui lotti esistenti)
      setAnagraficaOpen(false);
      setLotFormOpen(false);
    } else {
      setBrokerId(initialBrokerId ?? brokers[0]?.id ?? '');
      setAssetClass('etf');
      setTicker('');
      setName('');
      setIsin('');
      setQuoteCurrency('EUR');
      setLots([]);
      setNominalText('');
      setPurchaseCostText('');
      setMaturityDate('');
      setCurrentValueText('');
      // In creazione: entrambe le sezioni aperte
      setAnagraficaOpen(true);
      setLotFormOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingAsset]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, () => {
    if (deleteConfirmOpen) return;
    onClose();
  });

  const normalizedIsin = normalizeIsin(isin);
  const isinValid = normalizedIsin.length > 0 && isValidIsin(normalizedIsin);
  const brokerName = brokers.find((b) => b.id === brokerId)?.name ?? 'Broker';

  const lotTotals = useMemo(() => recomputeEtfFromLots(lots), [lots]);

  // Anteprima live del totale ordine e del nuovo PMC mentre l'utente compila il form quota
  const liveLotPreview = useMemo(() => {
    const qty = parsePositiveQuantity(lotQuantity);
    const priceCents = parseEuroToCentsAllowZero(lotUnitPrice);
    const feesCents = parseEuroToCentsAllowZero(lotFees) ?? 0;
    if (qty === null || qty <= 0 || priceCents === null || priceCents <= 0) return null;
    const orderTotal = Math.round(qty * priceCents) + Math.max(0, feesCents);
    const draftLot: EtfLot = {
      id: lotEditingId ?? '__preview__',
      date: lotDate || todayIso,
      quantity: qty,
      unitPriceCents: priceCents,
      feesCents: Math.max(0, feesCents),
    };
    const nextLots = lotEditingId
      ? lots.map((l) => (l.id === lotEditingId ? draftLot : l))
      : [...lots, draftLot];
    const nextSummary = recomputeEtfFromLots(nextLots);
    return { orderTotal, nextAvgPriceCents: nextSummary.avgUnitPriceCents };
  }, [lotQuantity, lotUnitPrice, lotFees, lotEditingId, lotDate, todayIso, lots]);

  if (!open) return null;

  const priceBadge = editingAsset ? getAssetPriceBadge(editingAsset) : null;

  const openNewLotForm = () => {
    resetLotForm();
    setLotFormOpen(true);
  };

  const openEditLotForm = (lot: EtfLot) => {
    setLotEditingId(lot.id);
    setLotDate(lot.date);
    setLotQuantity(formatQuantity(lot.quantity));
    setLotUnitPrice(formatEuroInput(lot.unitPriceCents));
    setLotFees(formatEuroInput(lot.feesCents ?? 0));
    setLotNote(lot.note ?? '');
    setLotError(null);
    setLotFormOpen(true);
  };

  const handleSaveLot = () => {
    const qty = parsePositiveQuantity(lotQuantity);
    if (qty === null || qty <= 0) {
      setLotError('Inserisci una quantità valida.');
      return;
    }
    const unitPriceCents = parseEuroToCentsAllowZero(lotUnitPrice);
    if (unitPriceCents === null || unitPriceCents <= 0) {
      setLotError('Inserisci un prezzo unitario valido.');
      return;
    }
    const feesCents = parseEuroToCentsAllowZero(lotFees);
    if (feesCents === null || feesCents < 0) {
      setLotError('Commissioni non valide.');
      return;
    }
    const nextLot: EtfLot = {
      id: lotEditingId ?? newId('lot'),
      date: lotDate || todayIso,
      quantity: qty,
      unitPriceCents,
      feesCents,
      note: lotNote.trim() || undefined,
    };
    setLots((prev) =>
      lotEditingId
        ? prev.map((l) => (l.id === lotEditingId ? nextLot : l))
        : [...prev, nextLot].sort((a, b) => b.date.localeCompare(a.date))
    );
    resetLotForm();
    setLotFormOpen(false);
  };

  const handleDeleteLot = (lotId: string) => {
    setLots((prev) => prev.filter((l) => l.id !== lotId));
    if (lotEditingId === lotId) {
      resetLotForm();
      setLotFormOpen(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!brokerId) {
      setError('Seleziona un broker.');
      return;
    }
    const cleanTicker = ticker.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanTicker) {
      setAnagraficaOpen(true);
      setError('Inserisci il ticker dello strumento.');
      return;
    }
    if (!cleanName) {
      setAnagraficaOpen(true);
      setError('Inserisci il nome dello strumento.');
      return;
    }
    if (!isinValid) {
      setAnagraficaOpen(true);
      setError('Inserisci un ISIN valido (12 caratteri).');
      return;
    }

    if (assetClass === 'etf') {
      // Se l'utente sta creando e ha compilato la quota ma non ha premuto "Aggiungi acquisto", salviamola al volo!
      let finalLots = lots;
      if (lotFormOpen && (lotQuantity.trim() || lotUnitPrice.trim())) {
        const qty = parsePositiveQuantity(lotQuantity);
        const unitPriceCents = parseEuroToCentsAllowZero(lotUnitPrice);
        const feesCents = parseEuroToCentsAllowZero(lotFees) ?? 0;
        if (qty && qty > 0 && unitPriceCents && unitPriceCents > 0 && feesCents >= 0) {
          const inlineLot: EtfLot = {
            id: lotEditingId ?? newId('lot'),
            date: lotDate || todayIso,
            quantity: qty,
            unitPriceCents,
            feesCents,
            note: lotNote.trim() || undefined,
          };
          finalLots = lotEditingId
            ? lots.map((l) => (l.id === lotEditingId ? inlineLot : l))
            : [...lots, inlineLot];
        }
      }

      if (finalLots.length === 0) {
        setError('Aggiungi almeno un acquisto (lotto) per questo ETF.');
        return;
      }

      const summary = recomputeEtfFromLots(finalLots);
      const parsedCurrent = currentValueText.trim() ? parseEuroToCentsAllowZero(currentValueText) : null;
      if (currentValueText.trim() && (parsedCurrent === null || parsedCurrent < 0)) {
        setError('Valore attuale non valido.');
        return;
      }
      const nextCurrentValue =
        parsedCurrent !== null ? parsedCurrent : summary.costBasisCents;
      const priceSource: AssetPriceSource =
        currentValueTouched || !editingAsset
          ? 'manual'
          : editingAsset.priceSource ?? 'manual';

      onSave({
        id: editingAsset?.id ?? newId('as'),
        brokerId,
        assetClass: 'etf',
        ticker: cleanTicker,
        name: cleanName,
        isin: normalizedIsin,
        quoteCurrency,
        quantity: summary.quantity,
        avgUnitPriceCents: summary.avgUnitPriceCents,
        lots: finalLots,
        currentValueCents: nextCurrentValue,
        lastValuedAt:
          currentValueTouched || !editingAsset ? todayIso : editingAsset.lastValuedAt,
        priceSource,
        lastPriceSyncAt: currentValueTouched ? undefined : editingAsset?.lastPriceSyncAt,
        lastPriceError: currentValueTouched ? undefined : editingAsset?.lastPriceError,
      });
      onClose();
      return;
    }

    // Obbligazione / BOT
    const nominalCents = parseEuroToCentsAllowZero(nominalText);
    if (nominalCents === null || nominalCents <= 0) {
      setError('Inserisci un valore nominale valido.');
      return;
    }
    const costCents = parseEuroToCentsAllowZero(purchaseCostText);
    if (costCents === null || costCents <= 0) {
      setError('Inserisci un costo di acquisto valido.');
      return;
    }
    const parsedCurrent = currentValueText.trim() ? parseEuroToCentsAllowZero(currentValueText) : costCents;
    if (parsedCurrent === null || parsedCurrent < 0) {
      setError('Valore attuale non valido.');
      return;
    }

    onSave({
      id: editingAsset?.id ?? newId('as'),
      brokerId,
      assetClass: 'bond_bot',
      ticker: cleanTicker,
      name: cleanName,
      isin: normalizedIsin,
      nominalValueCents: nominalCents,
      purchaseCostCents: costCents,
      maturityDate: maturityDate || undefined,
      currentValueCents: parsedCurrent,
      lastValuedAt: todayIso,
      priceSource: 'manual',
    });
    onClose();
  };

  const anagraficaSummary = [
    ticker.trim().toUpperCase() || 'Ticker',
    assetClass === 'etf' ? 'ETF' : 'Obbl.',
    normalizedIsin || 'ISIN',
    brokerName,
  ].join(' · ');

  return createPortal(
    <>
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
          aria-label={editingAsset ? `Gestisci ${editingAsset.ticker}` : 'Nuovo strumento'}
          data-asset-modal
          className="m3-sheet-enter flex max-h-[92dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-[26px] outline-none sm:rounded-[20px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drag handle mobile */}
          <div className="shrink-0 pt-2.5 sm:hidden">
            <div
              className="mx-auto h-1 w-10 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>

          {/* Header fisso */}
          <div className="hairline-b flex shrink-0 items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
            <div className="min-w-0">
              <h2
                className="truncate text-[18px] font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {editingAsset ? editingAsset.ticker : 'Nuovo strumento'}
              </h2>
              {editingAsset && (
                <div className="truncate text-[13px]" style={{ color: 'var(--text-muted)' }}>
                  {editingAsset.name}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          {/* Corpo scrollabile */}
          <form
            id="asset-modal-form"
            onSubmit={handleSubmit}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6"
          >
            {/* Riepilogo rapido in modifica (ETF) */}
            {editingAsset && assetClass === 'etf' && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[14px] tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {formatQuantity(lotTotals.quantity)}
                  </strong>{' '}
                  quote · PMC{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {formatEur(lotTotals.avgUnitPriceCents)}
                  </strong>
                </span>
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatEur(lotTotals.costBasisCents)}
                </span>
              </div>
            )}

            {/* SEZIONE 1 — ANAGRAFICA (collassabile, chiusa di default in modifica) */}
            <section
              className="overflow-hidden rounded-2xl"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <button
                type="button"
                data-toggle-anagrafica
                aria-expanded={anagraficaOpen}
                onClick={() => setAnagraficaOpen((o) => !o)}
                className="flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-[var(--bg-elevated)]"
              >
                <div className="min-w-0">
                  <div
                    className="text-[13px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Anagrafica
                  </div>
                  {!anagraficaOpen && (
                    <div
                      className="truncate text-[13px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {anagraficaSummary}
                    </div>
                  )}
                </div>
                <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {anagraficaOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </button>

              {anagraficaOpen && (
                <div className="hairline-t space-y-3.5 px-4 py-3.5">
                  {/* Tipo strumento */}
                  <div
                    className="grid grid-cols-2 gap-1 rounded-xl p-1"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {(
                      [
                        { id: 'etf', label: 'ETF' },
                        { id: 'bond_bot', label: 'Obbligazione / BOT' },
                      ] as const
                    ).map((opt) => {
                      const active = assetClass === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAssetClass(opt.id)}
                          className="min-h-[40px] cursor-pointer rounded-lg px-2 text-[14px] font-semibold transition-colors"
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

                  {/* Ticker + Nome */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Ticker
                      </label>
                      <input
                        type="text"
                        aria-label="Ticker"
                        placeholder="VALL"
                        value={ticker}
                        onChange={(e) => setTicker(e.target.value.toUpperCase())}
                        className="min-h-[46px] w-full px-3 py-2 text-[16px] font-semibold uppercase"
                        style={fieldStyle}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Nome prodotto
                      </label>
                      <input
                        type="text"
                        aria-label="Nome prodotto"
                        placeholder="Es. Vanguard FTSE Global..."
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="min-h-[46px] w-full px-3 py-2 text-[16px]"
                        style={fieldStyle}
                      />
                    </div>
                  </div>

                  {/* ISIN */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      <span>ISIN</span>
                      {normalizedIsin.length > 0 && (
                        <span
                          className="inline-flex items-center gap-1 text-[12px]"
                          style={{
                            color: isinValid
                              ? 'var(--semantic-positive)'
                              : 'var(--semantic-negative)',
                          }}
                        >
                          {isinValid ? (
                            <>
                              <Check size={13} strokeWidth={2.5} /> Valido
                            </>
                          ) : (
                            '12 caratteri richiesti'
                          )}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      aria-label="ISIN"
                      placeholder="IE000VAHT5T0"
                      value={isin}
                      onChange={(e) => setIsin(e.target.value.toUpperCase())}
                      className="min-h-[46px] w-full px-3 py-2 font-mono text-[16px] uppercase tracking-wider"
                      style={{
                        ...fieldStyle,
                        borderColor:
                          normalizedIsin.length > 0
                            ? isinValid
                              ? 'var(--semantic-positive)'
                              : 'var(--semantic-negative)'
                            : 'var(--border-hairline)',
                      }}
                    />
                  </div>

                  {/* Broker */}
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Broker
                    </label>
                    <PickerSelect
                      value={brokerId}
                      onChange={setBrokerId}
                      title="Scegli broker"
                      options={brokers.map((b) => ({ value: b.id, label: b.name }))}
                      triggerClassName="min-h-[46px] text-[15px]"
                    />
                  </div>

                  {/* Valuta quotazione API (solo ETF) */}
                  {assetClass === 'etf' && (
                    <div>
                      <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Valuta quotazione API
                      </label>
                      <PickerSelect
                        value={quoteCurrency}
                        onChange={(v) => setQuoteCurrency(v as QuoteCurrency)}
                        title="Valuta quotazione API"
                        options={[
                          { value: 'EUR', label: 'EUR (€)' },
                          { value: 'GBP', label: 'GBP (£ → convertito BCE)' },
                          { value: 'USD', label: 'USD ($ → convertito BCE)' },
                          { value: 'CHF', label: 'CHF (Fr → convertito BCE)' },
                        ]}
                        triggerClassName="min-h-[46px] text-[15px]"
                      />
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* SEZIONE 2 — ETF: ACQUISTI / LOTTI */}
            {assetClass === 'etf' ? (
              <section
                className="overflow-hidden rounded-2xl"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="hairline-b flex min-h-[50px] items-center justify-between gap-2 px-4 py-2">
                  <div
                    className="text-[13px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Acquisti ({lots.length})
                  </div>
                  {!lotFormOpen && (
                    <button
                      type="button"
                      data-add-lot-btn
                      onClick={openNewLotForm}
                      className="m3-pressable inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[13px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <Plus size={15} strokeWidth={2.2} />
                      Nuovo acquisto
                    </button>
                  )}
                </div>

                {/* Form compatto inserimento/modifica quota */}
                {lotFormOpen && (
                  <div
                    className="hairline-b space-y-3 px-4 py-3.5"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Quote
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Quantità quote"
                          placeholder="10"
                          value={lotQuantity}
                          onChange={(e) => setLotQuantity(e.target.value)}
                          className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                          style={fieldStyle}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Prezzo (€)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Prezzo unitario"
                          placeholder="102,50"
                          value={lotUnitPrice}
                          onChange={(e) => setLotUnitPrice(e.target.value)}
                          className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                          style={fieldStyle}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Data
                        </label>
                        <CustomDatePicker
                          value={lotDate || todayIso}
                          onChange={setLotDate}
                          open={lotDatePickerOpen}
                          onOpenChange={setLotDatePickerOpen}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Commissioni (€)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label="Commissioni"
                          placeholder="0,00"
                          value={lotFees}
                          onChange={(e) => setLotFees(e.target.value)}
                          className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                          style={fieldStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        aria-label="Nota acquisto"
                        placeholder="Nota opzionale (es. PAC mensile)"
                        value={lotNote}
                        onChange={(e) => setLotNote(e.target.value)}
                        className="min-h-[42px] w-full px-3 py-2 text-[14px]"
                        style={fieldStyle}
                      />
                    </div>

                    {liveLotPreview && (
                      <div
                        className="rounded-lg px-3 py-2 text-[13px] tabular-nums"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        Totale: <strong>{formatEur(liveLotPreview.orderTotal)}</strong> → Nuovo PMC:{' '}
                        <strong>{formatEur(liveLotPreview.nextAvgPriceCents)}</strong>
                      </div>
                    )}

                    {lotError && (
                      <div
                        role="alert"
                        className="text-[13px] font-medium"
                        style={{ color: 'var(--semantic-negative)' }}
                      >
                        {lotError}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {lotEditingId ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteLot(lotEditingId)}
                          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium hover:bg-[var(--semantic-negative-soft)]"
                          style={{ color: 'var(--semantic-negative)' }}
                        >
                          <Trash2 size={16} strokeWidth={1.7} />
                          Elimina
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex gap-2">
                        {lots.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              resetLotForm();
                              setLotFormOpen(false);
                            }}
                            className="min-h-[42px] cursor-pointer rounded-xl px-3.5 text-[14px] font-medium hover:bg-[var(--bg-elevated)]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            Annulla
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveLot}
                          className="m3-pressable min-h-[42px] cursor-pointer rounded-xl px-4 text-[14px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-fill)',
                            color: 'var(--on-accent)',
                          }}
                        >
                          {lotEditingId ? 'Salva quota' : 'Aggiungi'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Elenco lotti tappabili (zero penna/cestino) */}
                {lots.length > 0 && (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {lots.map((lot) => {
                      const lotCost = Math.round(lot.quantity * lot.unitPriceCents) + (lot.feesCents ?? 0);
                      return (
                        <button
                          key={lot.id}
                          type="button"
                          onClick={() => openEditLotForm(lot)}
                          className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[var(--bg-elevated)]"
                        >
                          <div className="min-w-0">
                            <div
                              className="text-[15px] font-medium tabular-nums"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatDateFull(lot.date)}
                            </div>
                            <div
                              className="truncate text-[13px] tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {formatQuantity(lot.quantity)} × {formatEur(lot.unitPriceCents)}
                              {(lot.feesCents ?? 0) > 0
                                ? ` · comm. ${formatEur(lot.feesCents ?? 0)}`
                                : ''}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              className="text-[15px] font-semibold tabular-nums"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatEur(lotCost)}
                            </span>
                            <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              /* SEZIONE 2 — OBBLIGAZIONE / BOT */
              <section
                className="space-y-3.5 rounded-2xl p-4"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div
                  className="text-[13px] font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Dettagli titolo
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Nominale (€)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Valore nominale"
                      placeholder="1000,00"
                      value={nominalText}
                      onChange={(e) => setNominalText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Costo (€)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Costo di acquisto"
                      placeholder="980,00"
                      value={purchaseCostText}
                      onChange={(e) => setPurchaseCostText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Scadenza
                  </label>
                  <CustomDatePicker
                    value={maturityDate || todayIso}
                    onChange={setMaturityDate}
                    open={maturityPickerOpen}
                    onOpenChange={setMaturityPickerOpen}
                  />
                </div>
              </section>
            )}

            {/* SEZIONE 3 — Valore attuale (override manuale) */}
            <section
              className="rounded-2xl px-4 py-3.5"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <label
                className="mb-1.5 flex items-center justify-between gap-2 text-[13px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>Valore attuale (€)</span>
                {priceBadge && (
                  <span
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor:
                        priceBadge.kind === 'auto'
                          ? 'var(--semantic-positive-soft)'
                          : 'var(--bg-elevated)',
                      color:
                        priceBadge.kind === 'auto'
                          ? 'var(--semantic-positive)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {priceBadge.label}
                  </span>
                )}
              </label>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Valore attuale manuale"
                placeholder={
                  assetClass === 'etf'
                    ? 'Opzionale (aggiornato da API o manuale)'
                    : 'Es. 985,00'
                }
                value={currentValueText}
                onChange={(e) => {
                  setCurrentValueText(e.target.value);
                  setCurrentValueTouched(true);
                }}
                className="min-h-[46px] w-full px-3 py-2 text-[16px] font-semibold tabular-nums"
                style={fieldStyle}
              />
            </section>

            {error && (
              <div
                role="alert"
                className="text-[13px] font-medium"
                style={{ color: 'var(--semantic-negative)' }}
              >
                {error}
              </div>
            )}
          </form>

          {/* Footer fisso pulito */}
          <div className="hairline-t flex shrink-0 items-center justify-between gap-2.5 px-5 py-3.5 sm:px-6">
            {editingAsset && onDelete ? (
              <button
                type="button"
                data-asset-delete
                onClick={() => setDeleteConfirmOpen(true)}
                className="m3-pressable inline-flex min-h-[46px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[14px] font-medium hover:bg-[var(--semantic-negative-soft)]"
                style={{ color: 'var(--semantic-negative)' }}
                aria-label="Elimina strumento"
              >
                <Trash2 size={17} strokeWidth={1.7} />
                <span className="hidden sm:inline">Elimina</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="m3-pressable min-h-[46px] cursor-pointer rounded-xl px-4 py-2 text-[14px] font-medium hover:bg-[var(--bg-elevated)]"
                style={{
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                Annulla
              </button>
              <button
                type="submit"
                form="asset-modal-form"
                className="m3-pressable min-h-[46px] cursor-pointer rounded-xl px-5 py-2 text-[14px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-fill)',
                  color: 'var(--on-accent)',
                }}
              >
                Salva
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Eliminare lo strumento?"
        description={
          editingAsset
            ? `«${editingAsset.ticker} · ${editingAsset.name}» verrà spostato nel Cestino (recuperabile per 30 giorni).`
            : ''
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          if (editingAsset && onDelete) {
            onDelete(editingAsset);
            onClose();
          }
        }}
      />
    </>,
    document.body
  );
};
