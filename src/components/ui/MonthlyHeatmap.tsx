import React, { useState } from 'react';
import { HeatmapLevel, MonthlyDayBreakdown, MonthlyReportData } from '../../utils/analytics';
import { formatMinutesHuman, formatShortDate } from '../../utils/date';

const LEVEL_INLINE_STYLES: Record<HeatmapLevel, React.CSSProperties> = {
  no_data: {
    borderColor: 'color-mix(in oklab, var(--nexus-muted) 35%, transparent)',
    borderStyle: 'dashed',
    borderWidth: '1px',
    backgroundColor: 'transparent',
    color: 'color-mix(in oklab, var(--nexus-muted) 75%, transparent)',
  },
  zero_activity: {
    backgroundColor: 'var(--nexus-surface-subtle)',
    borderColor: 'color-mix(in oklab, var(--nexus-rose) 55%, transparent)',
    borderWidth: '1px',
    color: 'var(--nexus-muted)',
  },
  level_1: {
    backgroundColor: 'var(--nexus-heatmap-1-bg)',
    borderColor: 'var(--nexus-heatmap-1-border)',
    borderWidth: '1px',
    color: 'var(--nexus-text)',
  },
  level_2: {
    backgroundColor: 'var(--nexus-heatmap-2-bg)',
    borderColor: 'var(--nexus-heatmap-2-border)',
    borderWidth: '1px',
    color: 'var(--nexus-text)',
  },
  level_3: {
    backgroundColor: 'var(--nexus-heatmap-3-bg)',
    borderColor: 'var(--nexus-heatmap-3-border)',
    borderWidth: '1px',
    color: 'var(--nexus-heatmap-3-text)',
  },
  level_4: {
    backgroundColor: 'var(--nexus-heatmap-4-bg)',
    borderColor: 'var(--nexus-heatmap-4-border)',
    borderWidth: '1px',
    color: 'var(--nexus-heatmap-4-text)',
  },
};

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MonthlyHeatmap: React.FC<{
  report: MonthlyReportData;
  compact?: boolean;
}> = ({ report, compact = false }) => {
  const [hoveredDay, setHoveredDay] = useState<MonthlyDayBreakdown | null>(null);

  const firstWeekday = report.days[0]?.weekday ?? 0;
  const leadingEmpty = Array.from({ length: firstWeekday }, (_, i) => i);

  return (
    <div className="space-y-3">
      {/* Weekday labels */}
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAY_HEADERS.map((wd) => (
          <span key={wd} className="text-[10px] font-medium text-[var(--nexus-muted)]">
            {compact ? wd.slice(0, 1) : wd}
          </span>
        ))}
      </div>

      {/* Calendar Heatmap Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {leadingEmpty.map((slot) => (
          <div key={`empty_${slot}`} className={compact ? 'h-7' : 'h-9'} aria-hidden="true" />
        ))}
        {report.days.map((day) => {
          const isHovered = hoveredDay?.dateKey === day.dateKey;
          return (
            <button
              key={day.dateKey}
              type="button"
              onMouseEnter={() => setHoveredDay(day)}
              onFocus={() => setHoveredDay(day)}
              onMouseLeave={() => setHoveredDay(null)}
              onClick={() => setHoveredDay(day)}
              style={LEVEL_INLINE_STYLES[day.level]}
              className={`relative rounded-md flex items-center justify-center text-[11px] tabular-nums transition-transform ${
                compact ? 'h-7' : 'h-9'
              } ${isHovered ? 'ring-2 ring-[var(--nexus-accent)] scale-[1.03]' : ''}`}
              title={`${formatShortDate(day.dateKey)}: ${
                day.level === 'no_data'
                  ? 'No recorded data'
                  : day.level === 'zero_activity'
                    ? '0 completed (planned items present)'
                    : `${day.tasksCompleted} tasks, ${formatMinutesHuman(day.focusMinutes)} focus, ${formatMinutesHuman(day.studyMinutes)} study`
              }`}
            >
              <span>{day.dayNum}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Inspector Strip */}
      <div className="min-h-[38px] px-3 py-2 rounded-lg bg-[var(--nexus-surface-subtle)]/75 border border-[var(--nexus-border)]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredDay ? (
          <>
            <span className="font-medium text-[var(--nexus-text)]">
              {formatShortDate(hoveredDay.dateKey)}
            </span>
            {hoveredDay.level === 'no_data' ? (
              <span className="text-[var(--nexus-muted)]">No recorded data on this day</span>
            ) : hoveredDay.level === 'zero_activity' ? (
              <span className="text-[var(--nexus-accent-soft)] tabular-nums">
                Planned: {hoveredDay.tasksPlanned} tasks · {hoveredDay.habitsScheduled} habits · 0 completed
              </span>
            ) : (
              <span className="text-[var(--nexus-text)] tabular-nums">
                {hoveredDay.tasksCompleted} tasks · {formatMinutesHuman(hoveredDay.focusMinutes)} focus ·{' '}
                {formatMinutesHuman(hoveredDay.studyMinutes)} study · {hoveredDay.habitsCompleted}/
                {hoveredDay.habitsScheduled} habits
              </span>
            )}
          </>
        ) : (
          <span className="text-[var(--nexus-muted)]">
            Hover or tap any day to inspect tasks, focus, study, and habit activity.
          </span>
        )}
      </div>

      {/* Explicit Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nexus-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm inline-block" style={LEVEL_INLINE_STYLES.no_data} />
            <span>No data</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-3 rounded-sm inline-block"
              style={LEVEL_INLINE_STYLES.zero_activity}
            />
            <span>Zero completed</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span>Less</span>
          <span className="w-3 h-3 rounded-sm inline-block" style={LEVEL_INLINE_STYLES.level_1} />
          <span className="w-3 h-3 rounded-sm inline-block" style={LEVEL_INLINE_STYLES.level_2} />
          <span className="w-3 h-3 rounded-sm inline-block" style={LEVEL_INLINE_STYLES.level_3} />
          <span className="w-3 h-3 rounded-sm inline-block" style={LEVEL_INLINE_STYLES.level_4} />
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
