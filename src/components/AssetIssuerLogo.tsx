import React from 'react';
import { Landmark, TrendingUp } from 'lucide-react';
import type { InvestmentAsset } from '../types';

export type AssetIssuerId = 'vanguard' | 'ishares' | 'bot_it' | 'invesco' | 'amundi' | 'xtrackers';

export function resolveAssetIssuerId(
  asset: Pick<InvestmentAsset, 'name' | 'ticker' | 'isin' | 'assetClass'>
): AssetIssuerId | null {
  const name = (asset.name ?? '').toLowerCase();
  const isin = (asset.isin ?? '').trim().toUpperCase();
  if (name.includes('vanguard')) return 'vanguard';
  if (name.includes('ishares') || name.includes('i-shares') || name.includes('blackrock')) return 'ishares';
  if (name.includes('invesco')) return 'invesco';
  if (name.includes('amundi')) return 'amundi';
  if (name.includes('xtrackers') || name.includes('db x-')) return 'xtrackers';
  if (
    asset.assetClass === 'bond_bot' &&
    (isin.startsWith('IT') || /\b(bot|btp|cct|ctz|italia|italy)\b/i.test(name))
  ) {
    return 'bot_it';
  }
  return null;
}

interface AssetIssuerLogoProps {
  asset: Pick<InvestmentAsset, 'name' | 'ticker' | 'isin' | 'assetClass'>;
  size?: number;
}

/** ADR-071: icone minimal inline SVG per emittenti ETF e Titoli di Stato italiani. */
export const AssetIssuerLogo: React.FC<AssetIssuerLogoProps> = ({ asset, size = 34 }) => {
  const issuer = resolveAssetIssuerId(asset);

  if (issuer === 'vanguard') {
    return (
      <span
        aria-hidden="true"
        title="Vanguard"
        className="flex shrink-0 items-center justify-center rounded-xl"
        style={{
          width: size,
          height: size,
          backgroundColor: 'rgba(184, 58, 75, 0.14)',
          color: '#D65B6C',
          border: '1px solid rgba(214, 91, 108, 0.22)',
        }}
      >
        <svg width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} viewBox="0 0 24 24" fill="none">
          <path
            d="M4.5 5.5H8.8L12 14.8L15.2 5.5H19.5L13.7 19.5H10.3L4.5 5.5Z"
            fill="currentColor"
          />
        </svg>
      </span>
    );
  }

  if (issuer === 'ishares') {
    return (
      <span
        aria-hidden="true"
        title="iShares"
        className="flex shrink-0 items-center justify-center rounded-xl font-bold tracking-tight"
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * 0.42),
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-strong)',
        }}
      >
        iS
      </span>
    );
  }

  if (issuer === 'bot_it') {
    return (
      <span
        aria-hidden="true"
        title="Titolo di Stato italiano"
        className="relative flex shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl"
        style={{
          width: size,
          height: size,
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        <Landmark size={Math.round(size * 0.46)} strokeWidth={1.7} />
        <span className="absolute inset-x-0 bottom-0 flex h-[3.5px]">
          <span className="flex-1" style={{ backgroundColor: '#1F8A56' }} />
          <span className="flex-1" style={{ backgroundColor: '#F1F5F9' }} />
          <span className="flex-1" style={{ backgroundColor: '#C94A4A' }} />
        </span>
      </span>
    );
  }

  if (issuer === 'invesco' || issuer === 'amundi' || issuer === 'xtrackers') {
    const label = issuer === 'invesco' ? 'In' : issuer === 'amundi' ? 'Am' : 'Xt';
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-xl font-bold tracking-tight"
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * 0.38),
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-secondary)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {label}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-xl"
      style={{
        width: size,
        height: size,
        backgroundColor: 'var(--bg-elevated)',
        color: 'var(--text-muted)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {asset.assetClass === 'etf' ? (
        <TrendingUp size={Math.round(size * 0.46)} strokeWidth={1.7} />
      ) : (
        <Landmark size={Math.round(size * 0.46)} strokeWidth={1.7} />
      )}
    </span>
  );
};
