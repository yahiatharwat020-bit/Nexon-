import React, { useState } from 'react';

export interface BarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
}

export const SimpleBarChart: React.FC<{
  data: BarDatum[];
  height?: number;
  unit?: string;
  primaryColor?: string;
  secondaryColor?: string;
  emptyText?: string;
}> = ({
  data,
  height = 170,
  unit = '',
  primaryColor = 'var(--nexus-accent, #641F35)',
  secondaryColor = 'var(--nexus-rose, #B77B80)',
  emptyText = 'No recorded activity yet.',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.value, d.secondaryValue || 0)));
  const allZero = data.every((d) => d.value === 0 && (d.secondaryValue || 0) === 0);

  if (data.length === 0 || allZero) {
    return (
      <div
        className="flex items-center justify-center text-xs text-[var(--nexus-muted)] border border-dashed border-[var(--nexus-border)] rounded-lg"
        style={{ height }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div className="relative select-none" style={{ height }}>
      <div className="h-full flex items-end justify-between gap-2 pt-6 pb-6">
        {data.map((item, idx) => {
          const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
          const secPct =
            item.secondaryValue !== undefined
              ? Math.max(4, Math.round((item.secondaryValue / maxVal) * 100))
              : null;

          return (
            <div
              key={item.label}
              className="flex-1 h-full flex flex-col items-center justify-end group relative"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {hoverIdx === idx && (
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 px-2 py-1 rounded bg-[var(--nexus-text)] text-[var(--nexus-surface)] text-[11px] whitespace-nowrap shadow-md tabular-nums pointer-events-none">
                  {item.hint || `${item.label}: ${item.value}${unit}`}
                </div>
              )}
              <div className="w-full flex items-end justify-center gap-1 flex-1">
                <div
                  className="w-full max-w-[24px] rounded-t-md transition-opacity duration-150 group-hover:opacity-85"
                  style={{
                    height: `${item.value === 0 ? 2 : pct}%`,
                    backgroundColor:
                      item.value === 0
                        ? 'color-mix(in oklab, var(--nexus-muted) 22%, transparent)'
                        : primaryColor,
                  }}
                />
                {secPct !== null && (
                  <div
                    className="w-full max-w-[16px] rounded-t-md transition-opacity duration-150 group-hover:opacity-85"
                    style={{
                      height: `${item.secondaryValue === 0 ? 2 : secPct}%`,
                      backgroundColor:
                        item.secondaryValue === 0
                          ? 'color-mix(in oklab, var(--nexus-muted) 22%, transparent)'
                          : secondaryColor,
                    }}
                  />
                )}
              </div>
              <span className="mt-2 text-[11px] text-[var(--nexus-muted)] truncate max-w-full tabular-nums">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export const SimpleDonutChart: React.FC<{
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
}> = ({ slices, centerLabel, centerValue }) => {
  const total = slices.reduce((s, item) => s + item.value, 0);

  if (total <= 0) {
    return (
      <div className="flex items-center justify-center h-40 text-xs text-[var(--nexus-muted)] border border-dashed border-[var(--nexus-border)] rounded-lg">
        No distribution data yet.
      </div>
    );
  }

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          {slices.map((slice) => {
            const dash = (slice.value / total) * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={slice.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth="16"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-currentOffset}
              />
            );
          })}
        </svg>
        {(centerValue || centerLabel) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            {centerValue && (
              <span className="text-lg font-semibold text-[var(--nexus-text)] tabular-nums">
                {centerValue}
              </span>
            )}
            {centerLabel && (
              <span className="text-[11px] text-[var(--nexus-muted)]">{centerLabel}</span>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 w-full space-y-2">
        {slices.map((s) => {
          const pct = Math.round((s.value / total) * 100);
          return (
            <div key={s.label} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[var(--nexus-text)] truncate">{s.label}</span>
              </div>
              <span className="text-[var(--nexus-muted)] tabular-nums shrink-0">
                {s.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
