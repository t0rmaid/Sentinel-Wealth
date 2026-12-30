import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type { Account, Broker, InvestmentAsset, Transaction } from '../types';
import { normalizeBrokerLabel, resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';
import { AssetIssuerLogo } from './AssetIssuerLogo';
import { InvestmentsFreshnessBadge } from './InvestmentsFreshnessBadge';
import { formatDateFull, formatEur, formatPct, getCostBasisCents, getLocalIsoDate } from '../utils/format';
import {
  formatQuantity,
  getAssetPriceBadge,
  type InvestmentsFreshness,
} from '../utils/investments';
import {
  buildInvestmentLedgerEntries,
  isEligibleBrokerLinkedAccount,
} from '../utils/investmentSync';

interface InvestmentsViewProps {
  brokers: Broker[];
  assets: InvestmentAsset[];
  accounts?: Account[];
  accountBalances?: ReadonlyMap<string, number>;
  transactions?: Transaction[];
  freshness: InvestmentsFreshness;
  priceSyncing?: boolean;
  onRefreshPrices: () => void;
  onUpdateAssetValue: (assetId: string, newValueCents: number) => void;
  onAddBroker: () => void;
  onEditBroker: (broker: Broker) => void;
  onAddAsset: (brokerId?: string) => void;
  onEditAsset: (asset: InvestmentAsset) => void;
  onDeleteAsset: (asset: InvestmentAsset) => void;
  onEditTransaction?: (tx: Transaction) => void;
  onMoveAsset?: (assetId: string, delta: number) => void;
}

function formatMaturityCountdown(maturityIso: string): { dateLabel: string; daysLabel: string; expired: boolean } {
  const [y, m, d] = maturityIso.split('-').map(Number);
  const dateLabel = maturityIso.split('-').reverse().join('/');
  const todayStr = getLocalIsoDate();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const targetMs = Date.UTC(y, (m || 1) - 1, d || 1);
  const todayMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const diffDays = Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
  if (diffDays > 0) return { dateLabel, daysLabel: `-${diffDays} gg`, expired: false };
  if (diffDays === 0) return { dateLabel, daysLabel: 'Oggi', expired: false };
  return { dateLabel, daysLabel: 'Scaduto', expired: true };
}

/**
 * ADR-069/072/075: InvestmentsView in stile Conti.
 * - Badge freschezza e tasto refresh entrambi alti 34px.
 * - Logo emittente inline sulla riga del Ticker; nome e quote/PMC allineati a sinistra.
 * - Obbligazioni/BOT mostrati come "promemoria di possesso": scadenza (-N gg) a sinistra,
 *   guadagno netto atteso a scadenza a destra (nel totale portafoglio conta la spesa
 *   reale effettiva: opzione A).
 */
export const InvestmentsView: React.FC<InvestmentsViewProps> = ({
  brokers,
  assets,
  accounts = [],
  accountBalances,
  transactions = [],
  freshness,
  priceSyncing = false,
  onRefreshPrices,
  onAddBroker,
  onEditBroker,
  onAddAsset,
  onEditAsset,
  onEditTransaction,
  onMoveAsset,
}) => {
  const [activeTab, setActiveTab] = useState<'portfolio' | 'history'>('portfolio');
  const [reorderMode, setReorderMode] = useState(false);

  const ledgerEntries = React.useMemo(
    () => buildInvestmentLedgerEntries(brokers, assets, accounts, transactions),
    [brokers, assets, accounts, transactions]
  );

  const accountById = React.useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const canShowReorder = Boolean(
    onMoveAsset &&
      brokers.some((b) => assets.filter((a) => a.brokerId === b.id).length >= 2)
  );
  const reorderDisabled = activeTab !== 'portfolio';

  const totalCurrent = assets.reduce((s, a) => s + a.currentValueCents, 0);
  const totalCost = assets.reduce((s, a) => s + getCostBasisCents(a), 0);
  const totalDelta = totalCurrent - totalCost;
  const totalPct = totalCost > 0 ? totalDelta / totalCost : 0;

  return (
    <div className="fade-in space-y-3.5 pb-8">
      {/* Portfolio Header Summary */}
      <div className="hairline-b pb-3.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <div
            className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatEur(totalCurrent)}
          </div>
          {assets.length > 0 && (
            <span
              className="text-[15px] font-semibold tabular-nums sm:text-base"
              style={{
                color:
                  totalDelta >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
              }}
            >
              {totalDelta >= 0 ? '+' : ''}
              {formatEur(totalDelta)} ({formatPct(totalPct)})
            </span>
          )}
        </div>

        <div className="mt-1.5 text-[14px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          Capitale investito {formatEur(totalCost)} ·{' '}
          {assets.length === 1 ? '1 strumento' : `${assets.length} strumenti`}
        </div>

        {/* Riga azioni: badge + refresh (sx), +Broker + icona Riordina/Conferma (dx) */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0 truncate">
              <InvestmentsFreshnessBadge freshness={freshness} />
            </div>
            <button
              type="button"
              data-refresh-prices
              onClick={onRefreshPrices}
              disabled={priceSyncing}
              aria-label="Aggiorna prezzi"
              title="Aggiorna prezzi"
              className="m3-pressable inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-wait disabled:opacity-60"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <RefreshCw
                size={15}
                strokeWidth={1.85}
                className={priceSyncing ? 'animate-spin' : ''}
              />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-add-broker
              onClick={onAddBroker}
              className="m3-pressable inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[13px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-primary)',
              }}
            >
              <Plus size={15} strokeWidth={2.2} />
              Broker
            </button>
            {canShowReorder && (
              <button
                type="button"
                data-toggle-reorder-assets
                onClick={() => {
                  if (!reorderDisabled) setReorderMode((r) => !r);
                }}
                disabled={reorderDisabled}
                aria-disabled={reorderDisabled}
                aria-pressed={reorderDisabled ? false : reorderMode}
                aria-label={
                  reorderDisabled
                    ? 'Riordino disponibile solo nel Portafoglio'
                    : reorderMode
                    ? 'Conferma ordine'
                    : 'Riordina strumenti'
                }
                title={
                  reorderDisabled
                    ? 'Riordino disponibile solo nel Portafoglio'
                    : reorderMode
                    ? 'Conferma ordine'
                    : 'Riordina strumenti'
                }
                className="m3-pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed"
                style={{
                  backgroundColor:
                    reorderMode && !reorderDisabled
                      ? 'var(--semantic-positive-soft)'
                      : 'var(--bg-surface)',
                  border: `1px solid ${
                    reorderMode && !reorderDisabled
                      ? 'var(--semantic-positive)'
                      : reorderDisabled
                      ? 'var(--border-hairline)'
                      : 'var(--border-strong)'
                  }`,
                  color:
                    reorderMode && !reorderDisabled
                      ? 'var(--semantic-positive)'
                      : reorderDisabled
                      ? 'var(--text-muted)'
                      : 'var(--text-primary)',
                  opacity: reorderDisabled ? 0.45 : 1,
                }}
              >
                {reorderMode && !reorderDisabled ? (
                  <Check size={16} strokeWidth={2.3} />
                ) : (
                  <ArrowUpDown size={15} strokeWidth={1.85} />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Portafoglio | Storico (compatta, attiva con accento palette) */}
      <div
        className="grid grid-cols-2 gap-1 rounded-xl p-[3px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {(
          [
            { id: 'portfolio', label: 'Portafoglio' },
            { id: 'history', label: `Storico (${ledgerEntries.length})` },
          ] as const
        ).map((tabOpt) => {
          const active = activeTab === tabOpt.id;
          return (
            <button
              key={tabOpt.id}
              type="button"
              data-investments-tab={tabOpt.id}
              onClick={() => {
                setActiveTab(tabOpt.id);
                if (tabOpt.id === 'history') setReorderMode(false);
              }}
              className="min-h-[38px] cursor-pointer rounded-lg px-3 text-[13px] font-semibold transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                border: active
                  ? '1px solid var(--accent-primary)'
                  : '1px solid transparent',
                color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              {tabOpt.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'history' ? (
        ledgerEntries.length === 0 ? (
          <div
            className="rounded-2xl px-6 py-10 text-center text-[14px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            Nessun movimento investimenti registrato. Collega un conto liquidità al broker per vedere anche versamenti e prelievi.
          </div>
        ) : (
          <div
            className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {ledgerEntries.map((entry) => {
              const isIn = entry.kind === 'transfer_in';
              const isTransfer = entry.kind === 'transfer_in' || entry.kind === 'transfer_out';
              const amountColor = isIn
                ? 'var(--semantic-positive)'
                : isTransfer
                ? 'var(--semantic-transfer)'
                : 'var(--text-primary)';

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    if (entry.kind === 'buy_etf' || entry.kind === 'buy_bond') {
                      onEditAsset(entry.asset);
                    } else if (onEditTransaction) {
                      onEditTransaction(entry.transaction);
                    }
                  }}
                  className="m3-pressable flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-elevated)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: isIn
                          ? 'var(--semantic-positive-soft)'
                          : isTransfer
                          ? 'var(--semantic-transfer-soft)'
                          : 'var(--accent-soft)',
                        color: isIn
                          ? 'var(--semantic-positive)'
                          : isTransfer
                          ? 'var(--semantic-transfer)'
                          : 'var(--accent-primary)',
                      }}
                    >
                      {isIn ? (
                        <ArrowDownLeft size={16} strokeWidth={2} />
                      ) : isTransfer ? (
                        <ArrowUpRight size={16} strokeWidth={2} />
                      ) : (
                        <TrendingUp size={16} strokeWidth={1.9} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div
                        className="truncate text-[15px] font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {entry.title}
                      </div>
                      <div
                        className="truncate text-[13px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatDateFull(entry.date)} · {entry.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className="text-[15px] font-semibold tabular-nums"
                      style={{ color: amountColor }}
                    >
                      {isIn ? '+' : '−'}
                      {formatEur(entry.amountCents)}
                    </span>
                    <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} />
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : /* Elenco Broker & Asset */
      brokers.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <span
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
          >
            <TrendingUp size={22} strokeWidth={1.6} />
          </span>
          <p className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Nessun broker configurato
          </p>
          <p className="mt-1 max-w-xs text-[14px]" style={{ color: 'var(--text-muted)' }}>
            Aggiungi un broker per iniziare a tracciare ETF e obbligazioni.
          </p>
          <button
            type="button"
            onClick={onAddBroker}
            className="m3-pressable mt-5 inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold"
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            <Plus size={17} strokeWidth={2} />
            Aggiungi broker
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {brokers.map((broker) => {
            const brokerAssets = assets.filter((a) => a.brokerId === broker.id);
            const brokerValue = brokerAssets.reduce((s, a) => s + a.currentValueCents, 0);
            const linkedAccount = broker.linkedAccountId
              ? accountById.get(broker.linkedAccountId)
              : undefined;
            const brokerLiquidityCents =
              linkedAccount && isEligibleBrokerLinkedAccount(linkedAccount) && accountBalances
                ? accountBalances.get(linkedAccount.id) ?? null
                : null;
            const showBrLogo = broker.showBrokerLogo !== false;
            const showAsLogos = broker.showAssetLogos !== false;
            const showAsNames = broker.showAssetNames !== false;
            const brokerNameLabel = normalizeBrokerLabel(broker.name);
            const logoId = showBrLogo ? resolveBankLogoId(brokerNameLabel) : null;

            return (
              <section
                key={broker.id}
                data-broker-card={broker.id}
                className="overflow-hidden rounded-2xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {/* Header Broker tappabile */}
                <button
                  type="button"
                  data-broker-row={broker.id}
                  onClick={() => onEditBroker(broker)}
                  className="hairline-b m3-pressable flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-elevated)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {showBrLogo &&
                      (logoId ? (
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <BankLogo id={logoId} size={16} />
                        </span>
                      ) : (
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          <TrendingUp size={16} strokeWidth={1.6} />
                        </span>
                      ))}
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="inline-block h-3.5 w-[3px] shrink-0 rounded-full"
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                          aria-hidden="true"
                        />
                        <span
                          className="truncate text-[16px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {brokerNameLabel}
                        </span>
                      </div>
                      {(brokerLiquidityCents !== null || broker.note) && (
                        <div
                          data-broker-liquidity={brokerLiquidityCents !== null ? broker.id : undefined}
                          className="truncate text-[12px] tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {brokerLiquidityCents !== null
                            ? `Liquidità ${formatEur(brokerLiquidityCents)}`
                            : ''}
                          {brokerLiquidityCents !== null && broker.note ? ' · ' : ''}
                          {broker.note ?? ''}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className="text-[16px] font-semibold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatEur(brokerValue)}
                    </span>
                    <ChevronRight
                      size={18}
                      strokeWidth={1.8}
                      style={{ color: 'var(--text-muted)' }}
                    />
                  </div>
                </button>

                {/* Asset del broker */}
                {brokerAssets.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => onAddAsset(broker.id)}
                    className="flex min-h-[56px] w-full cursor-pointer items-center justify-between px-4 py-3 text-left hover:bg-[var(--bg-elevated)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="text-[14px]">Nessuno strumento · Tocca per aggiungerne uno</span>
                    <Plus size={16} strokeWidth={1.8} />
                  </button>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {brokerAssets.map((asset, assetIdx) => {
                      const cost = getCostBasisCents(asset);
                      const isEtf = asset.assetClass === 'etf';
                      const priceBadge = getAssetPriceBadge(asset);

                      // ETF metrics
                      const etfDelta = asset.currentValueCents - cost;
                      const etfPct = cost > 0 ? etfDelta / cost : 0;

                      // Bond / BOT metrics (promemoria di possesso)
                      const nominalCents = asset.nominalValueCents ?? cost;
                      const expectedGainCents = nominalCents - cost;
                      const expectedGainPct = cost > 0 ? expectedGainCents / cost : 0;
                      const maturity = asset.maturityDate
                        ? formatMaturityCountdown(asset.maturityDate)
                        : null;
                      const displayTicker = asset.ticker?.trim() || 'BOT';

                      const tickerRow = (
                        <>
                          {showAsLogos && <AssetIssuerLogo asset={asset} size={22} />}
                          <span
                            className="truncate text-[16px] font-semibold tracking-tight"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {displayTicker}
                          </span>
                          <span
                            className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {isEtf ? 'ETF' : 'Obbl.'}
                          </span>
                          {priceBadge.kind === 'manual' && isEtf && (
                            <span
                              className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                              style={{
                                backgroundColor: 'var(--semantic-warning-soft)',
                                color: 'var(--semantic-warning)',
                              }}
                            >
                              Manuale
                            </span>
                          )}
                          {asset.lastPriceError && isEtf && (
                            <span
                              title={asset.lastPriceError}
                              className="shrink-0"
                              style={{ color: 'var(--semantic-warning)' }}
                            >
                              <AlertTriangle size={14} strokeWidth={1.8} />
                            </span>
                          )}
                        </>
                      );

                      const nameRow = showAsNames ? (
                        <div
                          className="truncate text-[14px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {asset.name}
                        </div>
                      ) : null;

                      const etfMetaRow = (
                        <div
                          className="truncate text-[13px] tabular-nums"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {`${formatQuantity(asset.quantity ?? 0)} quote · PMC ${formatEur(asset.avgUnitPriceCents ?? 0)}`}
                        </div>
                      );

                      const bondMetaRow = (extraClass = '') => (
                        <div
                          className={`${extraClass} truncate text-[13px] tabular-nums`.trim()}
                          style={{
                            color: maturity?.expired
                              ? 'var(--semantic-warning)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {maturity
                            ? `Scad. ${maturity.dateLabel} (${maturity.daysLabel})`
                            : 'Scad. n/d'}
                        </div>
                      );

                      const leftBlock = (
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">{tickerRow}</div>
                          {nameRow}
                          {isEtf ? etfMetaRow : bondMetaRow()}
                        </div>
                      );

                      const bondGainBlock = (
                        <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                          <span
                            className="text-[15px] font-semibold tabular-nums"
                            style={{
                              color:
                                expectedGainCents >= 0
                                  ? 'var(--semantic-positive)'
                                  : 'var(--semantic-negative)',
                            }}
                          >
                            {expectedGainCents >= 0 ? '+' : ''}
                            {formatEur(expectedGainCents)} ({formatPct(expectedGainPct)})
                          </span>
                        </div>
                      );

                      if (reorderMode && onMoveAsset) {
                        const canMoveUp = assetIdx > 0;
                        const canMoveDown = assetIdx < brokerAssets.length - 1;
                        return (
                          <div
                            key={asset.id}
                            data-asset-row={asset.id}
                            data-asset-reorder-row="true"
                            className="flex items-center justify-between gap-2 px-4 py-2.5"
                          >
                            {leftBlock}
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                data-move-asset-up={asset.id}
                                aria-label={`Sposta su ${displayTicker}`}
                                title="Sposta su"
                                disabled={!canMoveUp}
                                onClick={() => onMoveAsset(asset.id, -1)}
                                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  border: '1px solid var(--border-hairline)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <ChevronUp size={18} strokeWidth={1.8} />
                              </button>
                              <button
                                type="button"
                                data-move-asset-down={asset.id}
                                aria-label={`Sposta giù ${displayTicker}`}
                                title="Sposta giù"
                                disabled={!canMoveDown}
                                onClick={() => onMoveAsset(asset.id, 1)}
                                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  border: '1px solid var(--border-hairline)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                <ChevronDown size={18} strokeWidth={1.8} />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      if (isEtf) {
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            data-asset-row={asset.id}
                            onClick={() => onEditAsset(asset)}
                            className="m3-pressable flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--bg-elevated)]"
                          >
                            {leftBlock}

                            {/* Destra: ETF (Valore + Delta) */}
                            <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                              <span
                                className="text-[16px] font-semibold tabular-nums"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {formatEur(asset.currentValueCents)}
                              </span>
                              <span
                                className="text-[13px] font-medium tabular-nums"
                                style={{
                                  color:
                                    etfDelta >= 0
                                      ? 'var(--semantic-positive)'
                                      : 'var(--semantic-negative)',
                                }}
                              >
                                {etfDelta >= 0 ? '+' : ''}
                                {formatEur(etfDelta)} ({formatPct(etfPct)})
                              </span>
                            </div>
                          </button>
                        );
                      }

                      return (
                        <button
                          key={asset.id}
                          type="button"
                          data-asset-row={asset.id}
                          onClick={() => onEditAsset(asset)}
                          className="m3-pressable grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3.5 text-left hover:bg-[var(--bg-elevated)]"
                        >
                          {/* Obbligazione: ticker/nome a sinistra, guadagno atteso a destra,
                              scadenza su una riga a piena larghezza per non troncarla */}
                          <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-1.5">
                            {tickerRow}
                          </div>
                          {showAsNames && (
                            <div
                              className="col-start-1 row-start-2 truncate text-[14px]"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {asset.name}
                            </div>
                          )}
                          <div className="col-start-2 row-span-2 row-start-1 self-center">
                            {bondGainBlock}
                          </div>
                          {bondMetaRow('col-span-2 row-start-3')}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
