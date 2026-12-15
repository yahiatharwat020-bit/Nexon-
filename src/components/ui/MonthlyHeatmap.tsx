import React, { useState } from 'react';
import { HeatmapLevel, MonthlyDayBreakdown, MonthlyReportData } from '../../utils/analytics';
import { formatMinutesHuman, formatShortDate } from '../../utils/date';

const LEVEL_STYLES: Record<HeatmapLevel, string> = {
  no_data:
    'border border-dashed border-[#88776E]/35 bg-transparent text-[#88776E]/70',
  zero_activity:
    'bg-[#E9D9C7]/65 dark:bg-[#2C221E] border border-[#B77B80]/55 text-[#88776E]',
  level_1: 'bg-[#E9D9C7] dark:bg-[#492530] border border-[#D8C1AA] dark:border-[#643240]',
  level_2: 'bg-[#B77B80]/65 dark:bg-[#733245] border border-[#B77B80]/80',
  level_3: 'bg-[#8B4052] dark:bg-[#8B4052] border border-[#8B4052] text-[#FFFDF9]',
  level_4: 'bg-[#641F35] dark:bg-[#B77B80] border border-[#641F35] dark:border-[#B77B80] text-[#FFFDF9] dark:text-[#161110]',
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
          <span
            key={wd}
            className="text-[10px] font-medium text-[#88776E] dark:text-[#B5A49B]"
          >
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
              className={`relative rounded-md flex items-center justify-center text-[11px] tabular-nums transition-transform ${
                compact ? 'h-7' : 'h-9'
              } ${LEVEL_STYLES[day.level]} ${
                isHovered ? 'ring-2 ring-[var(--nexus-accent)] scale-[1.03]' : ''
              }`}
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
      <div className="min-h-[38px] px-3 py-2 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E]/75 border border-[#E9D9C7]/70 dark:border-[#352925] flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredDay ? (
          <>
            <span className="font-medium text-[#332823] dark:text-[#F7F1E8]">
              {formatShortDate(hoveredDay.dateKey)}
            </span>
            {hoveredDay.level === 'no_data' ? (
              <span className="text-[#88776E] dark:text-[#B5A49B]">
                No recorded data on this day
              </span>
            ) : hoveredDay.level === 'zero_activity' ? (
              <span className="text-[#8B4052] dark:text-[#B77B80] tabular-nums">
                Planned: {hoveredDay.tasksPlanned} tasks · {hoveredDay.habitsScheduled} habits · 0 completed
              </span>
            ) : (
              <span className="text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                {hoveredDay.tasksCompleted} tasks · {formatMinutesHuman(hoveredDay.focusMinutes)} focus ·{' '}
                {formatMinutesHuman(hoveredDay.studyMinutes)} study · {hoveredDay.habitsCompleted}/
                {hoveredDay.habitsScheduled} habits
              </span>
            )}
          </>
        ) : (
          <span className="text-[#88776E] dark:text-[#B5A49B]">
            Hover or tap any day to inspect tasks, focus, study, and habit activity.
          </span>
        )}
      </div>

      {/* Explicit Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#88776E] dark:text-[#B5A49B]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.no_data}`} />
            <span>No data</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.zero_activity}`} />
            <span>Zero completed</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span>Less</span>
          <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.level_1}`} />
          <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.level_2}`} />
          <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.level_3}`} />
          <span className={`w-3 h-3 rounded-sm inline-block ${LEVEL_STYLES.level_4}`} />
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
