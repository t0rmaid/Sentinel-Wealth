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
import { normalizeBrokerLabel } from '../utils/bankLogos';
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
  const [purchasePricePctText, setPurchasePricePctText] = useState('');
  const [bondFeesText, setBondFeesText] = useState('');
  const [bondTaxesText, setBondTaxesText] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso);
  const [purchaseDatePickerOpen, setPurchaseDatePickerOpen] = useState(false);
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
      if (editingAsset.purchasePricePct != null && editingAsset.purchasePricePct > 0) {
        setPurchasePricePctText(String(editingAsset.purchasePricePct).replace('.', ','));
      } else if (
        editingAsset.nominalValueCents &&
        editingAsset.nominalValueCents > 0 &&
        editingAsset.purchaseCostCents != null
      ) {
        const impliedPct =
          ((editingAsset.purchaseCostCents - (editingAsset.bondFeesCents ?? 0) - (editingAsset.bondTaxesCents ?? 0)) /
            editingAsset.nominalValueCents) *
          100;
        setPurchasePricePctText(impliedPct > 0 ? impliedPct.toFixed(3).replace('.', ',') : '');
      } else {
        setPurchasePricePctText('');
      }
      setBondFeesText(
        editingAsset.bondFeesCents != null ? formatEuroInput(editingAsset.bondFeesCents) : ''
      );
      setBondTaxesText(
        editingAsset.bondTaxesCents != null ? formatEuroInput(editingAsset.bondTaxesCents) : ''
      );
      setPurchaseDate(editingAsset.purchaseDate || editingAsset.lastValuedAt || todayIso);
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
      setPurchasePricePctText('');
      setBondFeesText('');
      setBondTaxesText('');
      setPurchaseDate(todayIso);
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
  const brokerRawName = brokers.find((b) => b.id === brokerId)?.name;
  const brokerName = brokerRawName ? normalizeBrokerLabel(brokerRawName) : 'Broker';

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

  // Calcolo live Obbligazioni / BOT (controvalore, totale speso, guadagno netto e rendimento annuo)
  const bondCalc = useMemo(() => {
    const nominalCents = parseEuroToCentsAllowZero(nominalText);
    const pricePct = Number(purchasePricePctText.trim().replace(',', '.'));
    const feesCents = bondFeesText.trim() ? parseEuroToCentsAllowZero(bondFeesText) ?? 0 : 0;
    const taxesCents = bondTaxesText.trim() ? parseEuroToCentsAllowZero(bondTaxesText) ?? 0 : 0;
    if (nominalCents === null || nominalCents <= 0 || !Number.isFinite(pricePct) || pricePct <= 0) {
      return null;
    }
    const principalCostCents = Math.round((nominalCents * pricePct) / 100);
    const totalPaidCents = principalCostCents + Math.max(0, feesCents) + Math.max(0, taxesCents);
    const netGainCents = nominalCents - totalPaidCents;
    const netYieldPct = totalPaidCents > 0 ? (netGainCents / totalPaidCents) * 100 : 0;
    let annualizedPct: number | null = null;
    if (maturityDate) {
      const [my, mm, md] = maturityDate.split('-').map(Number);
      const [ty, tm, td] = todayIso.split('-').map(Number);
      const days = Math.round(
        (Date.UTC(my, (mm || 1) - 1, md || 1) - Date.UTC(ty, (tm || 1) - 1, td || 1)) /
          (24 * 60 * 60 * 1000)
      );
      if (days > 0 && totalPaidCents > 0) {
        annualizedPct = (netGainCents / totalPaidCents) * (365 / days) * 100;
      }
    }
    return {
      nominalCents,
      pricePct,
      feesCents: Math.max(0, feesCents),
      taxesCents: Math.max(0, taxesCents),
      principalCostCents,
      totalPaidCents,
      netGainCents,
      netYieldPct,
      annualizedPct,
    };
  }, [nominalText, purchasePricePctText, bondFeesText, bondTaxesText, maturityDate, todayIso]);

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

  const parseLotDraft = (): { ok: true; lot: EtfLot } | { ok: false; message: string } => {
    const qty = parsePositiveQuantity(lotQuantity);
    if (qty === null || qty <= 0) return { ok: false, message: 'Inserisci una quantità valida.' };
    const unitPriceCents = parseEuroToCentsAllowZero(lotUnitPrice);
    if (unitPriceCents === null || unitPriceCents <= 0) {
      return { ok: false, message: 'Inserisci un prezzo unitario valido.' };
    }
    const feesCents = parseEuroToCentsAllowZero(lotFees);
    if (feesCents === null || feesCents < 0) {
      return { ok: false, message: 'Commissioni non valide.' };
    }
    return {
      ok: true,
      lot: {
        id: lotEditingId ?? newId('lot'),
        date: lotDate || todayIso,
        quantity: qty,
        unitPriceCents,
        feesCents,
        note: lotNote.trim() || undefined,
      },
    };
  };

  const handleSaveLot = () => {
    const parsed = parseLotDraft();
    if (!parsed.ok) {
      setLotError(parsed.message);
      return;
    }
    const nextLot = parsed.lot;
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
    if (assetClass === 'etf' && !cleanTicker) {
      setAnagraficaOpen(true);
      setError('Inserisci il ticker dello strumento.');
      return;
    }
    if (!cleanName) {
      setAnagraficaOpen(true);
      setError(
        assetClass === 'etf'
          ? 'Inserisci il nome dello strumento.'
          : 'Inserisci la descrizione del titolo.'
      );
      return;
    }
    if (!isinValid) {
      setAnagraficaOpen(true);
      setError('Inserisci un ISIN valido (12 caratteri).');
      return;
    }

    if (assetClass === 'etf') {
      // ADR-074: se il form quota è aperto con dati inseriti, la quota viene inclusa
      // oppure l'errore viene mostrato esplicitamente (mai ignorata in silenzio).
      const hasLotDraft =
        Boolean(lotEditingId) ||
        lotQuantity.trim() !== '' ||
        lotUnitPrice.trim() !== '' ||
        lotNote.trim() !== '' ||
        (lotFees.trim() !== '' && lotFees.trim() !== '0,00' && lotFees.trim() !== '0') ||
        lotDate !== todayIso;
      let finalLots = lots;
      if (lotFormOpen && hasLotDraft) {
        const parsed = parseLotDraft();
        if (!parsed.ok) {
          setLotError(parsed.message);
          setError('Completa la quota in inserimento oppure premi Annulla prima di salvare.');
          return;
        }
        const inlineLot = parsed.lot;
        finalLots = lotEditingId
          ? lots.map((l) => (l.id === lotEditingId ? inlineLot : l))
          : [...lots, inlineLot].sort((a, b) => b.date.localeCompare(a.date));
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

    // Obbligazioni / BOT (opzione A: valore contato nel patrimonio = totale effettivamente speso)
    if (!bondCalc) {
      setError('Inserisci un valore nominale e un prezzo di acquisto validi (base 100).');
      return;
    }

    onSave({
      id: editingAsset?.id ?? newId('as'),
      brokerId,
      assetClass: 'bond_bot',
      ticker: cleanTicker,
      name: cleanName,
      isin: normalizedIsin,
      nominalValueCents: bondCalc.nominalCents,
      purchaseCostCents: bondCalc.totalPaidCents,
      purchasePricePct: bondCalc.pricePct,
      bondFeesCents: bondCalc.feesCents,
      bondTaxesCents: bondCalc.taxesCents,
      purchaseDate: purchaseDate || todayIso,
      maturityDate: maturityDate || undefined,
      currentValueCents: bondCalc.totalPaidCents,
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
                        { id: 'bond_bot', label: 'Obbligazioni' },
                      ] as const
                    ).map((opt) => {
                      const active = assetClass === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAssetClass(opt.id)}
                          className="min-h-11 cursor-pointer rounded-lg px-2 text-[14px] font-semibold transition-colors"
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

                  {/* Ticker + Nome / Descrizione (senza placeholder) */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {assetClass === 'etf' ? 'Ticker' : 'Ticker (opz.)'}
                      </label>
                      <input
                        type="text"
                        aria-label="Ticker"
                        value={ticker}
                        onChange={(e) => setTicker(e.target.value.toUpperCase())}
                        className="min-h-[46px] w-full px-3 py-2 text-[16px] font-semibold uppercase"
                        style={fieldStyle}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {assetClass === 'etf' ? 'Nome prodotto' : 'Descrizione'}
                      </label>
                      <input
                        type="text"
                        aria-label={assetClass === 'etf' ? 'Nome prodotto' : 'Descrizione'}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="min-h-[46px] w-full px-3 py-2 text-[16px]"
                        style={fieldStyle}
                      />
                    </div>
                  </div>

                  {/* ISIN (senza placeholder) */}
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
                      options={brokers.map((b) => ({ value: b.id, label: normalizeBrokerLabel(b.name) }))}
                      triggerClassName="min-h-[46px] px-3.5 py-2.5 text-[15px]"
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
                        triggerClassName="min-h-[46px] px-3.5 py-2.5 text-[15px]"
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
                      className="m3-pressable inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-[13px] font-semibold"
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
                        className="min-h-11 w-full px-3 py-2 text-[14px]"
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
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium hover:bg-[var(--semantic-negative-soft)]"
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
                            className="min-h-11 cursor-pointer rounded-xl px-3.5 text-[14px] font-medium hover:bg-[var(--bg-elevated)]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            Annulla
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveLot}
                          className="m3-pressable min-h-11 cursor-pointer rounded-xl px-4 text-[14px] font-semibold"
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
              /* SEZIONE 2 — OBBLIGAZIONI / BOT (calcolo automatico rendimento a scadenza) */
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
                  Dati acquisto e scadenza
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
                      placeholder="30000,00"
                      value={nominalText}
                      onChange={(e) => setNominalText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Prezzo acquisto
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Prezzo di acquisto base 100"
                      placeholder="97,158"
                      value={purchasePricePctText}
                      onChange={(e) => setPurchasePricePctText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Commissioni (€)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Commissioni"
                      placeholder="0,00"
                      value={bondFeesText}
                      onChange={(e) => setBondFeesText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Imposte (€)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Imposte"
                      placeholder="0,00"
                      value={bondTaxesText}
                      onChange={(e) => setBondTaxesText(e.target.value)}
                      className="min-h-[46px] w-full px-3 py-2 text-[16px] tabular-nums"
                      style={fieldStyle}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Data acquisto
                    </label>
                    <CustomDatePicker
                      value={purchaseDate || todayIso}
                      onChange={setPurchaseDate}
                      open={purchaseDatePickerOpen}
                      onOpenChange={setPurchaseDatePickerOpen}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Scadenza
                    </label>
                    <CustomDatePicker
                      value={maturityDate}
                      onChange={setMaturityDate}
                      open={maturityPickerOpen}
                      onOpenChange={setMaturityPickerOpen}
                      placeholder="Nessuna scadenza"
                      clearable
                    />
                  </div>
                </div>

                {/* Riepilogo live automatico */}
                {bondCalc && (
                  <div
                    className="space-y-1.5 rounded-xl px-3.5 py-3 text-[13px] tabular-nums"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
                      <span title="Nominale × prezzo di acquisto / 100">Capitale investito</span>
                      <span>{formatEur(bondCalc.principalCostCents)}</span>
                    </div>
                    <div className="flex justify-between font-medium" style={{ color: 'var(--text-secondary)' }}>
                      <span>Totale speso</span>
                      <span>{formatEur(bondCalc.totalPaidCents)}</span>
                    </div>
                    <div className="hairline-t my-1" />
                    <div className="flex items-baseline justify-between text-[14px] font-semibold">
                      <span style={{ color: 'var(--text-primary)' }}>Guadagno a scadenza</span>
                      <span
                        style={{
                          color:
                            bondCalc.netGainCents >= 0
                              ? 'var(--semantic-positive)'
                              : 'var(--semantic-negative)',
                        }}
                      >
                        {bondCalc.netGainCents >= 0 ? '+' : ''}
                        {formatEur(bondCalc.netGainCents)} (
                        {bondCalc.netYieldPct >= 0 ? '+' : ''}
                        {bondCalc.netYieldPct.toFixed(2).replace('.', ',')}%)
                      </span>
                    </div>
                    {bondCalc.annualizedPct !== null && (
                      <div className="flex justify-between text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        <span>Rendimento annuo netto</span>
                        <span>
                          {bondCalc.annualizedPct >= 0 ? '+' : ''}
                          {bondCalc.annualizedPct.toFixed(2).replace('.', ',')}%
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* SEZIONE 3 — Valore attuale manuale (solo per ETF) */}
            {assetClass === 'etf' && (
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
                aria-label="Valore attuale"
                placeholder="Opzionale (aggiornato da API o manuale)"
                value={currentValueText}
                onChange={(e) => {
                  setCurrentValueText(e.target.value);
                  setCurrentValueTouched(true);
                }}
                className="min-h-[46px] w-full px-3 py-2 text-[16px] font-semibold tabular-nums"
                style={fieldStyle}
              />
            </section>
            )}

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
