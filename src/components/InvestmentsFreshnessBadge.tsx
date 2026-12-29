import React from 'react';
import { AlertTriangle, Check, Clock, CloudOff, PenLine } from 'lucide-react';
import type { FreshnessState, InvestmentsFreshness } from '../utils/investments';

interface InvestmentsFreshnessBadgeProps {
  freshness: InvestmentsFreshness;
  compact?: boolean;
  className?: string;
}

const AMBER_STATES: FreshnessState[] = ['stale', 'offline', 'error'];

export const InvestmentsFreshnessBadge: React.FC<InvestmentsFreshnessBadgeProps> = ({
  freshness,
  compact = false,
  className = '',
}) => {
  const amber = AMBER_STATES.includes(freshness.state);
  const color =
    freshness.state === 'fresh'
      ? 'var(--text-secondary)'
      : amber
      ? 'var(--semantic-warning)'
      : 'var(--text-muted)';
  const iconColor =
    freshness.state === 'fresh'
      ? 'var(--semantic-positive)'
      : amber
      ? 'var(--semantic-warning)'
      : 'var(--text-muted)';

  let icon: React.ReactNode;
  switch (freshness.state) {
    case 'offline':
      icon = <CloudOff size={compact ? 11 : 12} strokeWidth={1.6} />;
      break;
    case 'error':
      icon = <AlertTriangle size={compact ? 11 : 12} strokeWidth={1.6} />;
      break;
    case 'stale':
      icon = <Clock size={compact ? 11 : 12} strokeWidth={1.6} />;
      break;
    case 'manual':
      icon = <PenLine size={compact ? 11 : 12} strokeWidth={1.6} />;
      break;
    default:
      icon = <Check size={compact ? 11 : 12} strokeWidth={1.8} />;
  }

  return (
    <span
      data-investments-freshness={freshness.state}
      data-freshness-compact={compact ? 'true' : undefined}
      title={freshness.detail}
      aria-label={`Stato prezzi investimenti: ${freshness.label}. ${freshness.detail}`}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full font-medium ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'min-h-[34px] px-3 py-1 text-[13px]'
      } ${amber ? '' : 'border'} ${className}`}
      style={{
        backgroundColor: amber ? 'transparent' : 'var(--bg-surface)',
        borderColor: amber ? 'var(--semantic-warning)' : 'var(--border-hairline)',
        borderStyle: amber ? 'solid' : undefined,
        borderWidth: amber ? '1px' : undefined,
        color,
      }}
    >
      <span className="shrink-0" style={{ color: iconColor }}>
        {icon}
      </span>
      <span className="truncate">{compact ? freshness.shortLabel : freshness.label}</span>
    </span>
  );
};
