import React, { useMemo } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Timeframe, WealthPoint } from '../types';
import { formatDateAxis, formatDateFull, formatEur, formatEurAxis } from '../utils/format';

interface WealthChartProps {
  history: WealthPoint[];
  baselineNetWorthCents: number;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  showInvestments: boolean;
  onToggleInvestments: () => void;
  /** ADR-040: modulo Investimenti OFF → niente serie, toggle né voce tooltip. */
  investmentsEnabled?: boolean;
  privacyMode?: boolean;
}

const TIMEFRAMES: { id: Timeframe; label: string }[] = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: 'YTD', label: 'YTD' },
  { id: '1A', label: '1A' },
  { id: 'ALL', label: 'Tutto' },
];

interface ChartDatum extends WealthPoint {
  prevNetWorthCents: number | null;
  deltaPrevCents: number | null;
  deltaBaselineCents: number;
}

export function getCutoffDate(latestIso: string, tf: Timeframe): string | null {
  if (tf === 'ALL') return null;
  const [y, m, d] = latestIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (tf === 'YTD') {
    return `${y}-01-01`;
  }
  const daysMap: Record<Exclude<Timeframe, 'ALL' | 'YTD'>, number> = {
    '1M': 30,
    '3M': 91,
    '6M': 182,
    '1A': 365,
  };
  dt.setDate(dt.getDate() - daysMap[tf]);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function filterHistoryByTimeframe(history: WealthPoint[], tf: Timeframe): WealthPoint[] {
  if (!history.length) return [];
  const latest = history[history.length - 1].date;
  const cutoff = getCutoffDate(latest, tf);
  const filtered = cutoff ? history.filter((pt) => pt.date >= cutoff) : history;
  return filtered.length >= 2 ? filtered : history.slice(-2);
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  showInvestments: boolean;
  privacyMode?: boolean;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, showInvestments, privacyMode }) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  const delta = d.deltaPrevCents;
  const deltaColor =
    delta === null || delta === 0
      ? 'var(--text-secondary)'
      : delta > 0
      ? 'var(--semantic-positive)'
      : 'var(--semantic-negative)';

  return (
    <div
      className="px-3 py-2.5 text-xs"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--radius-md)',
      }}
    >
      <div className="mb-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
        {formatDateFull(d.date)}
      </div>

      <div className="flex items-center justify-between gap-6">
        <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--chart-networth)' }}
          />
          Patrimonio
        </span>
        <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
          {formatEur(d.netWorthCents, { masked: privacyMode })}
        </span>
      </div>

      {delta !== null && (
        <div className="mt-1 flex items-center justify-between gap-6">
          <span style={{ color: 'var(--text-muted)' }}>Var. prec.</span>
          <span className="tabular-nums font-medium" style={{ color: deltaColor }}>
            {formatEur(delta, { signed: true, masked: privacyMode })}
          </span>
        </div>
      )}

      {showInvestments && (
        <div className="mt-1.5 flex items-center justify-between gap-6 pt-1.5 hairline-t">
          <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--chart-investments)' }}
            />
            Investimenti
          </span>
          <span className="tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>
            {formatEur(d.investmentsCents, { masked: privacyMode })}
          </span>
        </div>
      )}
    </div>
  );
};

export const WealthChart: React.FC<WealthChartProps> = ({
  history,
  baselineNetWorthCents,
  timeframe,
  onTimeframeChange,
  showInvestments,
  onToggleInvestments,
  investmentsEnabled = true,
  privacyMode = false,
}) => {
  const effectiveShowInvestments = investmentsEnabled && showInvestments;
  const { data, spanDays, yDomain, periodBaseline } = useMemo(() => {
    if (!history.length) {
      return {
        data: [] as ChartDatum[],
        spanDays: 30,
        yDomain: [0, 1000] as [number, number],
        periodBaseline: baselineNetWorthCents,
      };
    }
    const active = filterHistoryByTimeframe(history, timeframe);
    const refBaseline = timeframe === 'ALL' ? baselineNetWorthCents : active[0].netWorthCents;

    const enriched: ChartDatum[] = active.map((pt, idx) => {
      const prev = idx > 0 ? active[idx - 1].netWorthCents : null;
      return {
        ...pt,
        prevNetWorthCents: prev,
        deltaPrevCents: prev !== null ? pt.netWorthCents - prev : null,
        deltaBaselineCents: pt.netWorthCents - refBaseline,
      };
    });

    const firstDt = new Date(enriched[0].date).getTime();
    const lastDt = new Date(enriched[enriched.length - 1].date).getTime();
    const days = Math.max(1, Math.round((lastDt - firstDt) / 86400000));

    const values: number[] = [refBaseline];
    for (const pt of enriched) {
      values.push(pt.netWorthCents);
      if (effectiveShowInvestments) values.push(pt.investmentsCents);
    }
    const minV = Math.min(...values);
    const maxV = Math.max(...values);
    const pad = Math.max(150000, Math.round((maxV - minV) * 0.14));

    return {
      data: enriched,
      spanDays: days,
      yDomain: [Math.max(0, minV - pad), maxV + pad] as [number, number],
      periodBaseline: refBaseline,
    };
  }, [history, timeframe, effectiveShowInvestments, baselineNetWorthCents]);

  return (
    <section aria-label="Andamento patrimoniale" className="w-full">
      {/* Controls row: timeframe selector + optional investments toggle */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div
          className="inline-flex shrink-0 items-center p-0.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-hairline)',
            borderRadius: 'var(--radius-sm)',
          }}
          role="tablist"
          aria-label="Periodo temporale"
        >
          {TIMEFRAMES.map((tf) => {
            const isActive = timeframe === tf.id;
            return (
              <button
                key={tf.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => onTimeframeChange(tf.id)}
                className="cursor-pointer px-1.5 py-1.5 text-[11px] font-medium tabular-nums sm:px-2.5 sm:py-1 sm:text-xs"
                style={{
                  borderRadius: '6px',
                  backgroundColor: isActive ? 'var(--bg-elevated)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {tf.label}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div className="hidden items-center gap-3 text-[11px] sm:flex" style={{ color: 'var(--text-muted)' }}>
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-[2px] w-3"
                style={{ backgroundColor: 'var(--chart-networth)' }}
              />
              Patrimonio
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block w-3 border-t border-dashed"
                style={{ borderColor: 'var(--chart-baseline)' }}
              />
              Inizio
            </span>
          </div>

          {investmentsEnabled && (
            <button
              type="button"
              onClick={onToggleInvestments}
              aria-pressed={effectiveShowInvestments}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-[11px] font-medium sm:gap-2 sm:py-1 sm:text-xs"
              style={{
                borderRadius: 'var(--radius-sm)',
                backgroundColor: effectiveShowInvestments ? 'var(--bg-elevated)' : 'transparent',
                border: `1px solid ${effectiveShowInvestments ? 'var(--border-strong)' : 'var(--border-hairline)'}`,
                color: effectiveShowInvestments ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: effectiveShowInvestments ? 'var(--chart-investments)' : 'transparent',
                  border: effectiveShowInvestments ? 'none' : '1.5px solid var(--text-muted)',
                }}
              />
              Investimenti
            </button>
          )}
        </div>
      </div>

      {/* Main Chart Container */}
      <div className="h-[260px] w-full sm:h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 2 }}>
            <defs>
              <linearGradient id="pwNetWorthArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-networth)" stopOpacity={0.11} />
                <stop offset="100%" stopColor="var(--chart-networth)" stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              vertical={false}
              stroke="var(--chart-grid)"
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              minTickGap={34}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              tickFormatter={(val: string) => formatDateAxis(val, spanDays)}
              dy={8}
            />

            <YAxis
              domain={yDomain}
              axisLine={false}
              tickLine={false}
              width={68}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              tickFormatter={(val: number) => formatEurAxis(val, privacyMode)}
            />

            <Tooltip
              content={<CustomTooltip showInvestments={effectiveShowInvestments} privacyMode={privacyMode} />}
              cursor={{
                stroke: 'var(--border-strong)',
                strokeWidth: 1,
                strokeDasharray: '3 3',
              }}
            />

            <ReferenceLine
              y={periodBaseline}
              stroke="var(--chart-baseline)"
              strokeDasharray="4 4"
              strokeWidth={1}
              label={{
                value: privacyMode
                  ? timeframe === 'ALL'
                    ? 'Inizio'
                    : 'Inizio periodo'
                  : `${timeframe === 'ALL' ? 'Inizio' : 'Rif.'} ${formatEurAxis(periodBaseline)}`,
                position: 'insideTopLeft',
                fill: 'var(--text-muted)',
                fontSize: 10,
                dy: -14,
              }}
            />

            <Area
              type="monotone"
              dataKey="netWorthCents"
              stroke="var(--chart-networth)"
              strokeWidth={2}
              fill="url(#pwNetWorthArea)"
              isAnimationActive={true}
              animationDuration={220}
              activeDot={{
                r: 4,
                fill: 'var(--chart-networth)',
                stroke: 'var(--bg-canvas)',
                strokeWidth: 2,
              }}
            />

            {effectiveShowInvestments && (
              <Line
                type="stepAfter"
                dataKey="investmentsCents"
                stroke="var(--chart-investments)"
                strokeWidth={1.75}
                dot={false}
                isAnimationActive={true}
                animationDuration={180}
                activeDot={{
                  r: 3.5,
                  fill: 'var(--chart-investments)',
                  stroke: 'var(--bg-canvas)',
                  strokeWidth: 2,
                }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
