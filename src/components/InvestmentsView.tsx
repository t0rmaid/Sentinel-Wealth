import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type { Broker, InvestmentAsset, TableDensity } from '../types';
import { resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';
import { ConfirmDialog } from './ConfirmDialog';
import { InvestmentsFreshnessBadge } from './InvestmentsFreshnessBadge';
import {
  formatDateFull,
  formatEur,
  formatPct,
  getCostBasisCents,
  parseItalianAmountToCents,
} from '../utils/format';
import {
  formatQuantity,
  getAssetPriceBadge,
  type InvestmentsFreshness,
} from '../utils/investments';

interface InvestmentsViewProps {
  brokers: Broker[];
  assets: InvestmentAsset[];
  density: TableDensity;
  showBankLogos?: boolean;
  freshness: InvestmentsFreshness;
  priceSyncing?: boolean;
  onRefreshPrices: () => void;
  onUpdateAssetValue: (assetId: string, newValueCents: number) => void;
  onAddBroker: () => void;
  onEditBroker: (broker: Broker) => void;
  onDeleteBroker: (broker: Broker) => void;
  onAddAsset: (brokerId?: string) => void;
  onEditAsset: (asset: InvestmentAsset) => void;
  onDeleteAsset: (asset: InvestmentAsset) => void;
}

export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  brokers,
  assets,
  density,
  showBankLogos = true,
  freshness,
  priceSyncing = false,
  onRefreshPrices,
  onUpdateAssetValue,
  onAddBroker,
  onEditBroker,
  onDeleteBroker,
  onAddAsset,
  onEditAsset,
  onDeleteAsset,
}) => {
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editValueText, setEditValueText] = useState('');
  const [deleteAssetTarget, setDeleteAssetTarget] = useState<InvestmentAsset | null>(null);
  const [deleteBrokerTarget, setDeleteBrokerTarget] = useState<Broker | null>(null);
  const [blockedBroker, setBlockedBroker] = useState<{ broker: Broker; count: number } | null>(null);

  const totalCurrent = assets.reduce((s, a) => s + a.currentValueCents, 0);
  const totalCost = assets.reduce((s, a) => s + getCostBasisCents(a), 0);
  const totalDelta = totalCurrent - totalCost;
  const totalPct = totalCost > 0 ? totalDelta / totalCost : 0;
  const editingAsset = editingAssetId ? assets.find((a) => a.id === editingAssetId) ?? null : null;

  const rowPadY = density === 'compact' ? 'py-2' : 'py-3.5';

  const startEdit = (asset: InvestmentAsset) => {
    setEditingAssetId(asset.id);
    setEditValueText((asset.currentValueCents / 100).toFixed(2).replace('.', ','));
  };

  const commitEdit = (assetId: string) => {
    const parsed = parseItalianAmountToCents(editValueText);
    if (parsed !== null) {
      onUpdateAssetValue(assetId, parsed);
    }
    setEditingAssetId(null);
  };

  const toggleExpanded = (assetId: string) => {
    setExpandedAssetId((prev) => (prev === assetId ? null : assetId));
  };

  const requestDeleteBroker = (broker: Broker) => {
    const activeCount = assets.filter((a) => a.brokerId === broker.id).length;
    if (activeCount > 0) {
      setBlockedBroker({ broker, count: activeCount });
      return;
    }
    setDeleteBrokerTarget(broker);
  };

  const typeLabel = (asset: InvestmentAsset) => (asset.assetClass === 'etf' ? 'ETF' : 'Obbligazione');

  return (
    <div className="fade-in space-y-8">
      {/* Portfolio Header Summary */}
      <div className="hairline-b pb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Valore attuale del portafoglio
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <div
                className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatEur(totalCurrent)}
              </div>
              <div
                className="text-sm font-medium tabular-nums"
                style={{ color: totalDelta >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
              >
                {formatEur(totalDelta, { signed: true })} ({formatPct(totalPct)}){' '}
                <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                  rispetto al costo di carico
                </span>
              </div>
            </div>
            <div className="mt-2 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              Costo di carico {formatEur(totalCost)} · {assets.length}{' '}
              {assets.length === 1 ? 'strumento' : 'strumenti'} in {brokers.length} broker
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:flex-col lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <InvestmentsFreshnessBadge freshness={freshness} />
              <button
                type="button"
                data-refresh-prices
                onClick={onRefreshPrices}
                disabled={priceSyncing}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                <RefreshCw size={12} strokeWidth={1.6} className={priceSyncing ? 'animate-spin' : ''} />
                {priceSyncing ? 'Aggiornamento…' : 'Aggiorna prezzi'}
              </button>
            </div>
            {brokers.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  data-add-broker
                  onClick={onAddBroker}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                  style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <Plus size={13} strokeWidth={1.75} />
                  Aggiungi broker
                </button>
                <button
                  type="button"
                  data-add-asset
                  onClick={() => onAddAsset()}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                  style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                >
                  <Plus size={13} strokeWidth={1.75} />
                  Aggiungi strumento
                </button>
              </div>
            )}
          </div>
        </div>

        {freshness.state === 'error' && (
          <div
            role="status"
            data-price-error-detail
            className="mt-3 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--semantic-warning)',
              color: 'var(--semantic-warning)',
            }}
          >
            {freshness.detail}
          </div>
        )}
      </div>

      {brokers.length === 0 && (
        <div
          data-investments-empty
          className="rounded-xl px-5 py-8 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px dashed var(--border-hairline)',
          }}
        >
          <div
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
          >
            <TrendingUp size={18} strokeWidth={1.5} />
          </div>
          <div className="mt-3 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            Nessun broker configurato
          </div>
          <div className="mx-auto mt-1 max-w-sm text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Aggiungi il broker dove tieni ETF, obbligazioni e BOT: potrai registrare gli strumenti subito dopo.
          </div>
          <button
            type="button"
            data-add-broker
            onClick={onAddBroker}
            className="mt-4 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
            style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
          >
            <Plus size={13} strokeWidth={1.75} />
            Aggiungi broker
          </button>
        </div>
      )}

      {/* Grouped by Broker */}
      {brokers.map((broker) => {
        const brokerAssets = assets.filter((a) => a.brokerId === broker.id);
        const brokerCurrent = brokerAssets.reduce((s, a) => s + a.currentValueCents, 0);
        const brokerCost = brokerAssets.reduce((s, a) => s + getCostBasisCents(a), 0);
        const brokerDelta = brokerCurrent - brokerCost;
        const brokerPct = brokerCost > 0 ? brokerDelta / brokerCost : 0;

        return (
          <section key={broker.id} aria-label={`Broker ${broker.name}`} data-broker-id={broker.id} className="space-y-2">
            {/* Broker heading hairline */}
            <div className="hairline-b space-y-1.5 pb-2.5 sm:flex sm:items-center sm:justify-between sm:gap-3 sm:space-y-0">
              {/* Row 1 (mobile): Logo + Name | Actions */}
              <div className="flex items-center justify-between gap-2 sm:min-w-0">
                <div className="flex min-w-0 items-center gap-2.5">
                  {(() => {
                    const logoId = showBankLogos ? resolveBankLogoId(broker.name) : null;
                    return (
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-7 sm:w-7"
                        style={{
                          backgroundColor: logoId ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          color: logoId ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {logoId ? (
                          <BankLogo id={logoId} size={16} />
                        ) : (
                          <TrendingUp size={15} strokeWidth={1.5} />
                        )}
                      </span>
                    );
                  })()}
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="truncate text-base font-semibold sm:text-[15px]" style={{ color: 'var(--text-primary)' }}>
                      {broker.name}
                    </h2>
                    {broker.note && (
                      <span className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                        {broker.note}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions on Row 1 (mobile right-aligned) */}
                <div className="flex shrink-0 items-center gap-0.5 sm:hidden">
                  <button
                    type="button"
                    aria-label={`Aggiungi strumento a ${broker.name}`}
                    title="Aggiungi strumento"
                    onClick={() => onAddAsset(broker.id)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-sm font-medium whitespace-nowrap hover:bg-[var(--bg-elevated)] sm:h-10"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Plus size={16} strokeWidth={1.9} />
                    Strumento
                  </button>
                  <button
                    type="button"
                    aria-label={`Modifica broker ${broker.name}`}
                    title="Rinomina broker"
                    onClick={() => onEditBroker(broker)}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:hidden"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Pencil size={17} strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Elimina broker ${broker.name}`}
                    title="Elimina broker"
                    onClick={() => requestDeleteBroker(broker)}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:hidden"
                    style={{ color: 'var(--semantic-negative)' }}
                  >
                    <Trash2 size={17} strokeWidth={1.6} />
                  </button>
                </div>
              </div>

              {/* Row 2 (mobile): Total + Delta | Desktop: Total + Delta + Actions */}
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 pl-[42px] text-sm tabular-nums sm:pl-0">
                  <span className="font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                    {formatEur(brokerCurrent)}
                  </span>
                  <span
                    className="text-xs font-medium whitespace-nowrap"
                    style={{ color: brokerDelta >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                  >
                    {formatEur(brokerDelta, { signed: true })} ({formatPct(brokerPct)})
                  </span>
                </div>
                <div className="hidden shrink-0 items-center gap-1 sm:flex">
                  <button
                    type="button"
                    aria-label={`Aggiungi strumento a ${broker.name}`}
                    title="Aggiungi strumento"
                    onClick={() => onAddAsset(broker.id)}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium whitespace-nowrap hover:bg-[var(--bg-elevated)]"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Plus size={13} strokeWidth={1.9} />
                    Strumento
                  </button>
                  <button
                    type="button"
                    aria-label={`Modifica broker ${broker.name}`}
                    title="Rinomina broker"
                    onClick={() => onEditBroker(broker)}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Pencil size={14} strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Elimina broker ${broker.name}`}
                    title="Elimina broker"
                    onClick={() => requestDeleteBroker(broker)}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                    style={{ color: 'var(--semantic-negative)' }}
                  >
                    <Trash2 size={14} strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            </div>

            {brokerAssets.length === 0 && (
              <div
                className="rounded-xl px-4 py-4 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px dashed var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                Nessuno strumento in questo broker.{' '}
                <button
                  type="button"
                  onClick={() => onAddAsset(broker.id)}
                  className="cursor-pointer font-medium hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Aggiungi strumento
                </button>
              </div>
            )}

            {/* Desktop ledger table */}
            {brokerAssets.length > 0 && (
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr
                      className="hairline-b text-[11px] font-medium uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <th className="py-2 pr-4 font-medium">Strumento</th>
                      <th className="py-2 pr-4 text-right font-medium">Quantità</th>
                      <th className="py-2 pr-4 text-right font-medium">Prezzo medio / Costo</th>
                      <th className="py-2 pr-4 text-right font-medium">Valore attuale</th>
                      <th className="py-2 pr-4 text-right font-medium">Risultato</th>
                      <th className="py-2 text-right font-medium">
                        <span className="sr-only">Azioni</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {brokerAssets.map((asset) => {
                      const cost = getCostBasisCents(asset);
                      const delta = asset.currentValueCents - cost;
                      const pct = cost > 0 ? delta / cost : 0;
                      const isExpanded = expandedAssetId === asset.id;
                      const hasLots = asset.assetClass === 'etf' && asset.lots && asset.lots.length > 0;
                      const isEditing = editingAssetId === asset.id;
                      const badge = getAssetPriceBadge(asset);

                      return (
                        <React.Fragment key={asset.id}>
                          <tr
                            data-asset-row={asset.id}
                            className="hairline-b transition-colors hover:bg-[var(--bg-surface)]"
                          >
                            <td className={`${rowPadY} pr-4`}>
                              <div className="min-w-0">
                                <div className="flex flex-nowrap items-center gap-2 min-w-0">
                                  <span className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                                    {asset.ticker}
                                  </span>
                                  <span
                                    className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                                  >
                                    {typeLabel(asset)}
                                  </span>
                                  {hasLots && asset.lots && (
                                    <button
                                      type="button"
                                      onClick={() => toggleExpanded(asset.id)}
                                      className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:py-0.5"
                                      style={{ color: 'var(--text-muted)' }}
                                      aria-label={isExpanded ? 'Nascondi storico lotti' : 'Mostra storico lotti'}
                                      title={isExpanded ? 'Nascondi lotti' : 'Mostra lotti'}
                                    >
                                      {isExpanded ? (
                                        <ChevronDown size={12} strokeWidth={1.6} />
                                      ) : (
                                        <ChevronRight size={12} strokeWidth={1.6} />
                                      )}
                                      Lotti ({asset.lots.length})
                                    </button>
                                  )}
                                </div>
                                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                  {asset.name}
                                </div>
                                {(asset.isin || asset.maturityDate) && (
                                  <div
                                    className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] tabular-nums"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {asset.isin && <span>{asset.isin}</span>}
                                    {asset.isin && asset.maturityDate && <span>·</span>}
                                    {asset.maturityDate && (
                                      <span>Scad. {formatDateFull(asset.maturityDate)}</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td
                              className={`${rowPadY} pr-4 text-right text-sm tabular-nums`}
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {asset.assetClass === 'etf'
                                ? `${formatQuantity(asset.quantity)} quote`
                                : `${formatEur(asset.nominalValueCents ?? 0, { compact: true })} nominali`}
                            </td>
                            <td
                              className={`${rowPadY} pr-4 text-right text-sm tabular-nums`}
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {asset.assetClass === 'etf' ? (
                                <div>
                                  <div>{formatEur(asset.avgUnitPriceCents ?? 0)} /q</div>
                                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    Costo {formatEur(cost, { compact: true })}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div>{formatEur(cost)}</div>
                                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    Costo di acquisto
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className={`${rowPadY} pr-4 text-right text-sm tabular-nums`}>
                              {isEditing ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <input
                                    type="text"
                                    autoFocus
                                    inputMode="decimal"
                                    aria-label={`Nuovo valore ${asset.ticker}`}
                                    value={editValueText}
                                    onChange={(e) => setEditValueText(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitEdit(asset.id);
                                      if (e.key === 'Escape') setEditingAssetId(null);
                                    }}
                                    className="w-24 px-2 py-1 text-right text-xs tabular-nums"
                                    style={{
                                      backgroundColor: 'var(--bg-input)',
                                      border: '1px solid var(--accent-primary)',
                                      borderRadius: '6px',
                                      color: 'var(--text-primary)',
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitEdit(asset.id)}
                                    className="cursor-pointer p-1"
                                    style={{ color: 'var(--semantic-positive)' }}
                                    aria-label="Salva valore"
                                  >
                                    <Check size={14} strokeWidth={1.75} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingAssetId(null)}
                                    className="cursor-pointer p-1"
                                    style={{ color: 'var(--text-muted)' }}
                                    aria-label="Annulla"
                                  >
                                    <X size={14} strokeWidth={1.75} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startEdit(asset)}
                                  data-edit-value={asset.id}
                                  aria-label={`Aggiorna valore ${asset.ticker}`}
                                  className="group/edit inline-flex cursor-pointer items-center gap-1.5 font-medium"
                                  style={{ color: 'var(--text-primary)' }}
                                  title="Aggiorna valore manualmente"
                                >
                                  {formatEur(asset.currentValueCents)}
                                  <Pencil
                                    size={12}
                                    strokeWidth={1.5}
                                    className="opacity-60 transition-opacity group-hover/edit:opacity-100"
                                    style={{ color: 'var(--text-muted)' }}
                                  />
                                </button>
                              )}
                              <div className="mt-1">
                                <span
                                  data-price-source={badge.kind}
                                  data-asset-price-badge={asset.id}
                                  title={badge.detail}
                                  className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                                  style={{
                                    backgroundColor: 'var(--bg-elevated)',
                                    color:
                                      badge.kind === 'auto'
                                        ? 'var(--semantic-positive)'
                                        : 'var(--text-muted)',
                                  }}
                                >
                                  {badge.label}
                                </span>
                              </div>
                              {asset.lastPriceError && badge.kind === 'manual' && (
                                <div
                                  data-price-error={asset.id}
                                  title={asset.lastPriceError}
                                  className="mt-1 inline-flex max-w-[210px] items-center justify-end gap-1 text-[10px]"
                                  style={{ color: 'var(--semantic-warning)' }}
                                >
                                  <AlertTriangle size={11} strokeWidth={1.6} className="shrink-0" />
                                  <span className="truncate">Prezzo non aggiornato · uso valore manuale</span>
                                </div>
                              )}
                            </td>
                            <td
                              className={`${rowPadY} pr-4 text-right text-sm font-medium tabular-nums`}
                              style={{ color: delta >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                            >
                              <div>{formatEur(delta, { signed: true })}</div>
                              <div className="text-[11px]">{formatPct(pct)}</div>
                            </td>
                            <td className={`${rowPadY} text-right`}>
                              <div className="inline-flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => onEditAsset(asset)}
                                  aria-label={`Modifica ${asset.ticker}`}
                                  title="Modifica strumento e lotti"
                                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  <Pencil size={14} strokeWidth={1.5} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteAssetTarget(asset)}
                                  aria-label={`Elimina ${asset.ticker}`}
                                  title="Sposta nel Cestino"
                                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                                  style={{ color: 'var(--semantic-negative)' }}
                                >
                                  <Trash2 size={14} strokeWidth={1.5} />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expandable ETF Purchase Lots History */}
                          {isExpanded && hasLots && asset.lots && (
                            <tr className="hairline-b" style={{ backgroundColor: 'var(--bg-surface)' }}>
                              <td colSpan={6} className="px-4 py-3 sm:px-6">
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                  <div
                                    className="text-[11px] font-medium uppercase tracking-wider"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Lotti di acquisto · {asset.ticker}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => onEditAsset(asset)}
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-7 sm:px-2 sm:text-[11px]"
                                    style={{ border: '1px solid var(--border-hairline)', color: 'var(--accent-primary)' }}
                                  >
                                    <Pencil size={11} strokeWidth={1.5} />
                                    Gestisci lotti
                                  </button>
                                </div>
                                <table className="w-full border-collapse text-left text-xs">
                                  <thead>
                                    <tr
                                      className="text-[10px] uppercase tracking-wider"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      <th className="py-1 pr-3 font-medium">Data</th>
                                      <th className="py-1 pr-3 text-right font-medium">Quantità</th>
                                      <th className="py-1 pr-3 text-right font-medium">Prezzo</th>
                                      <th className="py-1 pr-3 text-right font-medium">Commissioni</th>
                                      <th className="py-1 font-medium">Note</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {asset.lots.map((lot) => (
                                      <tr
                                        key={lot.id}
                                        data-lot-history-row
                                        style={{ color: 'var(--text-secondary)' }}
                                      >
                                        <td className="py-1 pr-3 tabular-nums">{formatDateFull(lot.date)}</td>
                                        <td className="py-1 pr-3 text-right tabular-nums">
                                          {formatQuantity(lot.quantity)} quote
                                        </td>
                                        <td className="py-1 pr-3 text-right tabular-nums">
                                          {formatEur(lot.unitPriceCents)}
                                        </td>
                                        <td className="py-1 pr-3 text-right tabular-nums">
                                          {formatEur(lot.feesCents)}
                                        </td>
                                        <td className="py-1" style={{ color: 'var(--text-muted)' }}>
                                          {lot.note || '—'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Mobile compact rows */}
            {brokerAssets.length > 0 && (
              <div className="sm:hidden">
                {brokerAssets.map((asset) => {
                  const cost = getCostBasisCents(asset);
                  const delta = asset.currentValueCents - cost;
                  const pct = cost > 0 ? delta / cost : 0;
                  const badge = getAssetPriceBadge(asset);
                  const isExpanded = expandedAssetId === asset.id;
                  const hasLots = asset.assetClass === 'etf' && asset.lots && asset.lots.length > 0;
                  return (
                    <React.Fragment key={asset.id}>
                      <div
                        data-asset-mobile-row={asset.id}
                        className="hairline-b flex items-start justify-between gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-nowrap items-center gap-1.5">
                            <span className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                              {asset.ticker}
                            </span>
                            <span
                              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                            >
                              {typeLabel(asset)}
                            </span>
                          </div>
                          <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                            {asset.name}
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {asset.assetClass === 'etf'
                              ? `${formatQuantity(asset.quantity)} quote · PMC ${formatEur(asset.avgUnitPriceCents ?? 0)} /q`
                              : `${formatEur(asset.nominalValueCents ?? 0, { compact: true })} nominali · costo ${formatEur(cost, { compact: true })}`}
                          </div>
                          {(asset.isin || asset.maturityDate) && (
                            <div
                              className="mt-0.5 text-[10px] tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {asset.isin}
                              {asset.isin && asset.maturityDate ? ' · ' : ''}
                              {asset.maturityDate ? `Scad. ${formatDateFull(asset.maturityDate)}` : ''}
                            </div>
                          )}
                          <div className="mt-1.5 flex flex-nowrap items-center gap-1.5 overflow-hidden">
                            <span
                              data-price-source={badge.kind}
                              title={badge.detail}
                              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                color: badge.kind === 'auto' ? 'var(--semantic-positive)' : 'var(--text-muted)',
                              }}
                            >
                              {badge.label}
                            </span>
                            {hasLots && asset.lots && (
                              <button
                                type="button"
                                data-mobile-lots-toggle
                                onClick={() => toggleExpanded(asset.id)}
                                className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-medium"
                                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                                aria-label={isExpanded ? 'Nascondi storico lotti' : 'Mostra storico lotti'}
                              >
                                {isExpanded ? (
                                  <ChevronDown size={11} strokeWidth={1.6} />
                                ) : (
                                  <ChevronRight size={11} strokeWidth={1.6} />
                                )}
                                Lotti ({asset.lots.length})
                              </button>
                            )}
                            {asset.lastPriceError && badge.kind === 'manual' && (
                              <span
                                data-price-error={asset.id}
                                title={asset.lastPriceError}
                                className="inline-flex min-w-0 items-center gap-1 text-[10px]"
                                style={{ color: 'var(--semantic-warning)' }}
                              >
                                <AlertTriangle size={11} strokeWidth={1.6} className="shrink-0" />
                                <span className="truncate">Prezzo non aggiornato · uso valore manuale</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <button
                            type="button"
                            onClick={() => startEdit(asset)}
                            aria-label={`Aggiorna valore ${asset.ticker}`}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-[15px] font-semibold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {formatEur(asset.currentValueCents)}
                            <Pencil size={14} strokeWidth={1.6} style={{ color: 'var(--text-muted)' }} />
                          </button>
                          <div
                            className="text-xs font-medium"
                            style={{ color: delta >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)' }}
                          >
                            {formatEur(delta, { signed: true, compact: true })} ({formatPct(pct)})
                          </div>
                          <div className="mt-1 inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEditAsset(asset)}
                              aria-label={`Modifica ${asset.ticker}`}
                              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-10 sm:w-10"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Pencil size={18} strokeWidth={1.6} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteAssetTarget(asset)}
                              aria-label={`Elimina ${asset.ticker}`}
                              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-10 sm:w-10"
                              style={{ color: 'var(--semantic-negative)' }}
                            >
                              <Trash2 size={18} strokeWidth={1.6} />
                            </button>
                          </div>
                        </div>
                      </div>
                      {isExpanded && hasLots && asset.lots && (
                        <div
                          className="hairline-b px-1 py-3"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div
                              className="text-[10px] font-medium uppercase tracking-wider"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Lotti di acquisto · {asset.ticker}
                            </div>
                            <button
                              type="button"
                              onClick={() => onEditAsset(asset)}
                              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium sm:min-h-7 sm:px-2 sm:text-[11px]"
                              style={{ border: '1px solid var(--border-hairline)', color: 'var(--accent-primary)' }}
                            >
                              <Pencil size={11} strokeWidth={1.5} />
                              Gestisci
                            </button>
                          </div>
                          <div className="space-y-2 text-[11px]">
                            {asset.lots.map((lot) => (
                              <div
                                key={lot.id}
                                data-lot-history-mobile-row
                                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <span className="tabular-nums">{formatDateFull(lot.date)}</span>
                                <span className="tabular-nums">
                                  {formatQuantity(lot.quantity)} quote · {formatEur(lot.unitPriceCents)}
                                </span>
                                <span className="tabular-nums">Comm. {formatEur(lot.feesCents)}</span>
                                {lot.note && (
                                  <span style={{ color: 'var(--text-muted)' }}>{lot.note}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      {/* Mobile value edit inline when an asset is being edited */}
      {editingAssetId && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:hidden"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
          onClick={() => setEditingAssetId(null)}
        >
          <div
            className="max-h-[92dvh] w-full max-w-xs overflow-y-auto overscroll-contain rounded-2xl p-4"
            style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-strong)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Aggiorna valore{editingAsset ? ` · ${editingAsset.ticker}` : ''}
            </div>
            {editingAsset && (
              <p className="mt-1 mb-2 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {editingAsset.assetClass === 'etf'
                  ? 'Valore manuale di fallback: verrà sostituito al prossimo aggiornamento automatico riuscito.'
                  : 'Il valore attuale delle obbligazioni/BOT si aggiorna manualmente.'}
              </p>
            )}
            <input
              type="text"
              autoFocus
              inputMode="decimal"
              aria-label="Valore manuale"
              value={editValueText}
              onChange={(e) => setEditValueText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEdit(editingAssetId);
                if (e.key === 'Escape') setEditingAssetId(null);
              }}
              className="mt-2 w-full px-3 py-2 text-right text-sm tabular-nums"
              style={{
                backgroundColor: 'var(--bg-input)',
                border: '1px solid var(--accent-primary)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
              }}
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAssetId(null)}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => commitEdit(editingAssetId)}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs font-medium"
                style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
              >
                Salva
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm delete asset */}
      <ConfirmDialog
        open={Boolean(deleteAssetTarget)}
        title="Spostare lo strumento nel Cestino?"
        description={
          deleteAssetTarget
            ? `«${deleteAssetTarget.ticker} — ${deleteAssetTarget.name}» verrà spostato nel Cestino e potrà essere ripristinato entro 30 giorni.`
            : undefined
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setDeleteAssetTarget(null)}
        onConfirm={() => {
          if (deleteAssetTarget) onDeleteAsset(deleteAssetTarget);
          setDeleteAssetTarget(null);
        }}
      />

      {/* Confirm delete broker (only if empty) */}
      <ConfirmDialog
        open={Boolean(deleteBrokerTarget)}
        title="Spostare il broker nel Cestino?"
        description={
          deleteBrokerTarget
            ? `«${deleteBrokerTarget.name}» non ha strumenti attivi e verrà spostato nel Cestino per 30 giorni.`
            : undefined
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setDeleteBrokerTarget(null)}
        onConfirm={() => {
          if (deleteBrokerTarget) onDeleteBroker(deleteBrokerTarget);
          setDeleteBrokerTarget(null);
        }}
      />

      {/* Blocked broker deletion */}
      <ConfirmDialog
        open={Boolean(blockedBroker)}
        title="Broker con strumenti attivi"
        description={
          blockedBroker
            ? `«${blockedBroker.broker.name}» ha ${blockedBroker.count} strument${blockedBroker.count === 1 ? 'o' : 'i'} attiv${blockedBroker.count === 1 ? 'o' : 'i'}. Sposta o elimina prima gli strumenti collegati.`
            : undefined
        }
        confirmLabel="Ho capito"
        cancelLabel="Chiudi"
        tone="default"
        onCancel={() => setBlockedBroker(null)}
        onConfirm={() => setBlockedBroker(null)}
      />
    </div>
  );
};
