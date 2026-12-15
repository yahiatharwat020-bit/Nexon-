import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  TrendingUp,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  computeMonthlyReport,
  computeWeeklyReview,
  getYearMonth,
  shiftYearMonth,
} from '../../utils/analytics';
import {
  addDays,
  formatMinutesHuman,
  formatShortDate,
  getLastNDays,
  getWeekDates,
  toDateKey,
} from '../../utils/date';
import { calculateGpaForCourses } from '../../utils/gpa';
import { calculateHabitStats } from '../../utils/habits';
import { SimpleBarChart, SimpleDonutChart } from '../ui/Charts';
import { MonthlyHeatmap } from '../ui/MonthlyHeatmap';

type AnalyticsTab = 'monthly' | 'weekly' | 'overview';
type RangeKey = '7' | '30' | '90' | 'all';
type DailyChartMetric = 'combined' | 'tasks' | 'focus' | 'study';

const DeltaBadge: React.FC<{
  value: number | null;
  suffix?: string;
  formatMinutes?: boolean;
}> = ({ value, suffix = '', formatMinutes = false }) => {
  if (value === null) {
    return (
      <span className="text-[11px] text-[#88776E] dark:text-[#B5A49B]">
        No prior period data
      </span>
    );
  }
  if (value === 0) {
    return (
      <span className="text-[11px] text-[#88776E] dark:text-[#B5A49B] tabular-nums">
        Unchanged vs prior
      </span>
    );
  }
  const positive = value > 0;
  const formatted = formatMinutes
    ? formatMinutesHuman(Math.abs(value))
    : `${Math.abs(value)}${suffix}`;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums ${
        positive
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-[#8B4052] dark:text-[#E2959B]'
      }`}
    >
      {positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      <span>
        {positive ? '+' : '-'}
        {formatted} vs prior
      </span>
    </span>
  );
};

export const AnalyticsView: React.FC = () => {
  const { db } = useNexus();
  const today = toDateKey();

  const [tab, setTab] = useState<AnalyticsTab>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getYearMonth(today));
  const [dailyMetric, setDailyMetric] = useState<DailyChartMetric>('combined');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const currentWeekStart = useMemo(() => getWeekDates(today)[0], [today]);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(currentWeekStart);

  const [range, setRange] = useState<RangeKey>('30');

  // Monthly report computation (real records only)
  const monthlyReport = useMemo(
    () => computeMonthlyReport(selectedMonth, db),
    [selectedMonth, db]
  );

  // Weekly review computation (real records only)
  const weeklyReview = useMemo(
    () => computeWeeklyReview(selectedWeekStart, db),
    [selectedWeekStart, db]
  );

  // Daily chart max scaling for the monthly chart
  const monthlyDailyMax = useMemo(() => {
    if (dailyMetric === 'tasks') {
      return Math.max(1, ...monthlyReport.days.map((d) => d.tasksCompleted));
    }
    if (dailyMetric === 'focus') {
      return Math.max(15, ...monthlyReport.days.map((d) => d.focusMinutes));
    }
    if (dailyMetric === 'study') {
      return Math.max(15, ...monthlyReport.days.map((d) => d.studyMinutes));
    }
    return Math.max(10, ...monthlyReport.days.map((d) => d.activityScore));
  }, [monthlyReport.days, dailyMetric]);

  const weeklyChartBars = useMemo(
    () =>
      weeklyReview.days.map((d) => ({
        label: d.label,
        value: d.tasksCompleted,
        secondaryValue: Math.round(((d.focusMinutes + d.studyMinutes) / 60) * 10) / 10,
        hint: `${formatShortDate(d.dateKey)}: ${d.tasksCompleted} tasks · ${formatMinutesHuman(d.focusMinutes)} focus · ${formatMinutesHuman(d.studyMinutes)} study`,
      })),
    [weeklyReview.days]
  );

  // Existing Workspace Overview computations (preserved)
  const cutoffDate = useMemo(() => {
    if (range === 'all') return '0000-01-01';
    return addDays(today, -(Number(range) - 1));
  }, [range, today]);

  const taskStats = useMemo(() => {
    const scoped =
      range === 'all'
        ? db.tasks
        : db.tasks.filter((t) => t.createdAt >= cutoffDate || (t.dueDate && t.dueDate >= cutoffDate));
    const completed = scoped.filter((t) => t.completed).length;
    const overdue = db.tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).length;
    const rate = scoped.length > 0 ? Math.round((completed / scoped.length) * 100) : 0;

    const trendDays = getLastNDays(range === '7' ? 7 : 14, today);
    const dailyBars = trendDays.map((dk) => ({
      label: dk.slice(5),
      value: db.tasks.filter(
        (t) => t.completed && (t.completedAt?.startsWith(dk) || t.dueDate === dk)
      ).length,
    }));

    return { total: scoped.length, completed, overdue, rate, dailyBars };
  }, [db.tasks, range, cutoffDate, today]);

  const studyStats = useMemo(() => {
    const completed = db.studySessions.filter((s) => s.completed && s.date >= cutoffDate);
    const totalMins = completed.reduce((sum, s) => sum + s.durationMinutes, 0);
    const activeDays = new Set(completed.map((s) => s.date)).size;
    const windowDays = range === 'all' ? Math.max(1, activeDays) : Number(range);
    const consistencyPct = Math.min(100, Math.round((activeDays / windowDays) * 100));

    const bySubject: Record<string, number> = {};
    for (const s of completed) {
      bySubject[s.subjectName] = (bySubject[s.subjectName] || 0) + s.durationMinutes;
    }
    const palette = ['#641F35', '#8B4052', '#B77B80', '#332823', '#88776E'];
    const slices = Object.entries(bySubject).map(([label, mins], idx) => ({
      label,
      value: Math.round((mins / 60) * 10) / 10,
      color: palette[idx % palette.length],
    }));

    const completedTopics = db.syllabusTopics.filter((t) => t.completed).length;
    const upcomingAssessments = db.assessments.filter(
      (a) => a.status !== 'graded' && a.dueDate >= today
    ).length;

    return { totalMins, consistencyPct, slices, completedTopics, upcomingAssessments };
  }, [db.studySessions, db.syllabusTopics, db.assessments, cutoffDate, range, today]);

  const focusStats = useMemo(() => {
    const scoped = db.focusSessions.filter((f) => f.mode === 'focus' && f.date >= cutoffDate);
    const totalMins = scoped.reduce((sum, f) => sum + f.actualMinutes, 0);
    const avgMins = scoped.length > 0 ? Math.round(totalMins / scoped.length) : 0;
    const days = getLastNDays(7, today);
    const bars = days.map((dk) => ({
      label: dk.slice(5),
      value: scoped.filter((f) => f.date === dk).reduce((s, x) => s + x.actualMinutes, 0),
    }));
    return { totalMins, count: scoped.length, avgMins, bars };
  }, [db.focusSessions, cutoffDate, today]);

  const habitSummary = useMemo(() => {
    if (db.habits.length === 0) {
      return { avgRate: 0, bestCurrentStreak: 0, longestStreak: 0, rows: [] };
    }
    const rows = db.habits.map((h) => ({
      habit: h,
      stats: calculateHabitStats(h, db.habitLogs, today),
    }));
    const avgRate = Math.round(
      rows.reduce((s, r) => s + r.stats.completionRate30Days, 0) / rows.length
    );
    const bestCurrentStreak = Math.max(...rows.map((r) => r.stats.currentStreak));
    const longestStreak = Math.max(...rows.map((r) => r.stats.longestStreak));
    return { avgRate, bestCurrentStreak, longestStreak, rows };
  }, [db.habits, db.habitLogs, today]);

  const gpaResult = useMemo(
    () => calculateGpaForCourses(db.courses, db.assessments, db.gradingScale),
    [db.courses, db.assessments, db.gradingScale]
  );

  return (
    <div className="space-y-6">
      {/* Header & View Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
            Analytics & Reports
          </h1>
          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5">
            Computed deterministically from your recorded tasks, study sessions, focus blocks, habits, and grades.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9D9C7]/55 dark:bg-[#2C221E] w-fit">
          {(
            [
              ['monthly', 'Monthly Report'],
              ['weekly', 'Weekly Review'],
              ['overview', 'Workspace Overview'],
            ] as [AnalyticsTab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === k
                  ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                  : 'text-[#88776E] dark:text-[#B5A49B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* MONTHLY REPORT TAB */}
      {tab === 'monthly' && (
        <div className="space-y-5">
          {/* Month Navigation Toolbar */}
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftYearMonth(m, -1))}
                className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 min-w-[160px] text-center">
                <p className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                  {monthlyReport.monthLabel}
                </p>
                <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                  {monthlyReport.daysInMonth} days
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftYearMonth(m, 1))}
                className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                aria-label="Select month"
              />
              {selectedMonth !== getYearMonth(today) && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(getYearMonth(today))}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
                >
                  Current Month
                </button>
              )}
            </div>
          </div>

          {!monthlyReport.hasAnyMonthData ? (
            <div className="rounded-xl border border-dashed border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-10 text-center space-y-2">
              <Calendar className="w-6 h-6 mx-auto text-[#88776E]" />
              <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8]">
                No recorded productivity data for {monthlyReport.monthLabel}
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] max-w-md mx-auto">
                NEXUS never generates synthetic history. Complete tasks, log focus blocks, study sessions, or track habits during this month to populate real metrics.
              </p>
            </div>
          ) : null}

          {/* Monthly KPIs with MoM Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Monthly Completion Rate</p>
              <p className="text-2xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                {monthlyReport.taskCompletionRate}%
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                {monthlyReport.tasksCompleted} / {monthlyReport.tasksPlanned} planned tasks
              </p>
              <div className="pt-1">
                <DeltaBadge value={monthlyReport.previousMonth.taskRateDelta} suffix=" pts" />
              </div>
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Focus Time Analytics</p>
              <p className="text-2xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                {formatMinutesHuman(monthlyReport.focusTotalMinutes)}
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                {monthlyReport.focusSessionCount} sessions · avg {monthlyReport.focusDailyAvgMinutes}m/day
              </p>
              <div className="pt-1">
                <DeltaBadge value={monthlyReport.previousMonth.focusMinutesDelta} formatMinutes />
              </div>
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Study Consistency</p>
              <p className="text-2xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                {formatMinutesHuman(monthlyReport.studyTotalMinutes)}
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                {monthlyReport.studySessionsCompleted}/{monthlyReport.studySessionsPlanned} sessions · {monthlyReport.studyActiveDays} active days ({monthlyReport.studyConsistencyPct}%)
              </p>
              <div className="pt-1">
                <DeltaBadge value={monthlyReport.previousMonth.studyMinutesDelta} formatMinutes />
              </div>
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Habit Consistency</p>
              <p className="text-2xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                {monthlyReport.habitConsistencyPct}%
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                {monthlyReport.habitsCompletedTotal}/{monthlyReport.habitsScheduledTotal} checks · best streak {monthlyReport.bestHabitLongestStreak}d
              </p>
              <div className="pt-1">
                <DeltaBadge value={monthlyReport.previousMonth.habitRateDelta} suffix=" pts" />
              </div>
            </div>
          </div>

          {/* Daily Productivity Chart + Monthly Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Daily Productivity Interactive Chart */}
            <section className="lg:col-span-7 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                    Daily Productivity Across {monthlyReport.monthLabel}
                  </h2>
                  <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B]">
                    Hover any day column to view exact tasks, focus, and study minutes.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F7F1E8] dark:bg-[#2C221E] w-fit">
                  {(
                    [
                      ['combined', 'Score'],
                      ['tasks', 'Tasks'],
                      ['focus', 'Focus'],
                      ['study', 'Study'],
                    ] as [DailyChartMetric, string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDailyMetric(m)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        dailyMetric === m
                          ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                          : 'text-[#88776E] dark:text-[#B5A49B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive Tooltip Bar Strip */}
              <div className="h-52 flex items-end gap-[3px] pt-8 pb-5 relative select-none">
                {monthlyReport.days.map((d, idx) => {
                  const rawVal =
                    dailyMetric === 'tasks'
                      ? d.tasksCompleted
                      : dailyMetric === 'focus'
                        ? d.focusMinutes
                        : dailyMetric === 'study'
                          ? d.studyMinutes
                          : d.activityScore;
                  const pct = rawVal > 0 ? Math.max(6, Math.round((rawVal / monthlyDailyMax) * 100)) : 2;
                  const hovered = hoveredDayIdx === idx;
                  return (
                    <div
                      key={d.dateKey}
                      className="flex-1 h-full flex flex-col items-center justify-end relative group"
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                    >
                      {hovered && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1.5 rounded-lg bg-[#332823] text-[#FFFDF9] text-[11px] whitespace-nowrap shadow-lg pointer-events-none tabular-nums">
                          <p className="font-semibold">{formatShortDate(d.dateKey)}</p>
                          <p>
                            {d.tasksCompleted} tasks · {formatMinutesHuman(d.focusMinutes)} focus ·{' '}
                            {formatMinutesHuman(d.studyMinutes)} study
                          </p>
                        </div>
                      )}
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className="w-full rounded-t transition-opacity"
                          style={{
                            height: `${pct}%`,
                            backgroundColor:
                              rawVal === 0
                                ? d.hasPlannedOrScheduled
                                  ? 'rgba(139, 64, 82, 0.22)'
                                  : 'rgba(136, 119, 110, 0.14)'
                                : dailyMetric === 'focus'
                                  ? '#8B4052'
                                  : dailyMetric === 'study'
                                    ? '#B77B80'
                                    : 'var(--nexus-accent, #641F35)',
                          }}
                        />
                      </div>
                      <span className="mt-1.5 text-[9px] text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                        {d.dayNum === 1 || d.dayNum % 5 === 0 || d.dayNum === monthlyReport.daysInMonth
                          ? d.dayNum
                          : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Monthly Contribution Heatmap */}
            <section className="lg:col-span-5 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                  Monthly Productivity Heatmap
                </h2>
                <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B]">
                  Distinguishes days with no recorded data from tracked days with zero completed activity.
                </p>
              </div>
              <MonthlyHeatmap report={monthlyReport} />
            </section>
          </div>

          {/* Productivity Trends, Most/Least Productive Days & Weekly Habit Slices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[var(--nexus-accent)]" />
                  <span>Productivity Trends & Highlights</span>
                </h2>
                <span className="text-[11px] text-[#88776E] dark:text-[#B5A49B]">
                  vs {monthlyReport.previousMonth.monthLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E] space-y-1">
                  <p className="text-[11px] font-medium text-[#88776E] dark:text-[#B5A49B]">
                    Most Productive Day
                  </p>
                  {monthlyReport.mostProductiveDay ? (
                    <>
                      <p className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                        {formatShortDate(monthlyReport.mostProductiveDay.dateKey)}
                      </p>
                      <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                        {monthlyReport.mostProductiveDay.tasksCompleted} tasks ·{' '}
                        {formatMinutesHuman(monthlyReport.mostProductiveDay.focusMinutes)} focus ·{' '}
                        {formatMinutesHuman(monthlyReport.mostProductiveDay.studyMinutes)} study
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#88776E]">No completed activity recorded yet.</p>
                  )}
                </div>

                <div className="p-3.5 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E] space-y-1">
                  <p className="text-[11px] font-medium text-[#88776E] dark:text-[#B5A49B]">
                    Lowest Active Day
                  </p>
                  {monthlyReport.leastProductiveDay ? (
                    <>
                      <p className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                        {formatShortDate(monthlyReport.leastProductiveDay.dateKey)}
                      </p>
                      <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                        {monthlyReport.leastProductiveDay.tasksCompleted}/
                        {monthlyReport.leastProductiveDay.tasksPlanned} tasks ·{' '}
                        {monthlyReport.leastProductiveDay.habitsCompleted}/
                        {monthlyReport.leastProductiveDay.habitsScheduled} habits
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#88776E]">Needs 2+ tracked days to compare.</p>
                  )}
                </div>
              </div>

              {/* Month-over-Month summary bullets */}
              <div className="pt-2 border-t border-[#E9D9C7] dark:border-[#352925] space-y-2 text-xs">
                {!monthlyReport.previousMonth.hasData ? (
                  <p className="text-[#88776E] dark:text-[#B5A49B]">
                    Previous month ({monthlyReport.previousMonth.monthLabel}) has no recorded data for trend comparison.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between p-2 rounded border border-[#E9D9C7]/80 dark:border-[#352925]">
                      <span>Task Rate</span>
                      <DeltaBadge value={monthlyReport.previousMonth.taskRateDelta} suffix=" pts" />
                    </div>
                    <div className="flex items-center justify-between p-2 rounded border border-[#E9D9C7]/80 dark:border-[#352925]">
                      <span>Focus Time</span>
                      <DeltaBadge value={monthlyReport.previousMonth.focusPctDelta} suffix="%" />
                    </div>
                    <div className="flex items-center justify-between p-2 rounded border border-[#E9D9C7]/80 dark:border-[#352925]">
                      <span>Study Time</span>
                      <DeltaBadge value={monthlyReport.previousMonth.studyPctDelta} suffix="%" />
                    </div>
                    <div className="flex items-center justify-between p-2 rounded border border-[#E9D9C7]/80 dark:border-[#352925]">
                      <span>Habits</span>
                      <DeltaBadge value={monthlyReport.previousMonth.habitRateDelta} suffix=" pts" />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Habit Weekly Consistency & Streak Breakdown */}
            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8] flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#8B4052]" />
                  <span>Habit Weekly Consistency & Streaks</span>
                </h2>
                <span className="text-xs font-medium text-[#88776E] tabular-nums">
                  Current best: {monthlyReport.bestHabitCurrentStreak}d
                </span>
              </div>

              {db.habits.length === 0 ? (
                <p className="text-xs text-[#88776E] py-6 text-center">
                  Create habits in the Habits workspace to track weekly and monthly consistency.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {monthlyReport.weeklyHabitSlices.map((wk) => (
                    <div key={wk.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#332823] dark:text-[#F7F1E8]">
                          {wk.label}{' '}
                          <span className="text-[#88776E] font-normal">({wk.rangeLabel})</span>
                        </span>
                        <span className="tabular-nums text-[#88776E] dark:text-[#B5A49B]">
                          {wk.scheduled > 0 ? `${wk.completed}/${wk.scheduled} (${wk.rate}%)` : 'No scheduled days'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E9D9C7]/70 dark:bg-[#352925] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--nexus-accent)] transition-all"
                          style={{ width: `${wk.rate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* WEEKLY REVIEW TAB */}
      {tab === 'weekly' && (
        <div className="space-y-5">
          {/* Week Navigation */}
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedWeekStart((w) => addDays(w, -7))}
                className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
                aria-label="Previous week"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 min-w-[180px] text-center">
                <p className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                  {weeklyReview.rangeLabel}
                </p>
                <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B]">
                  {selectedWeekStart === currentWeekStart ? 'Current Week' : 'Weekly Review'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWeekStart((w) => addDays(w, 7))}
                className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
                aria-label="Next week"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {selectedWeekStart !== currentWeekStart && (
              <button
                type="button"
                onClick={() => setSelectedWeekStart(currentWeekStart)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
              >
                Jump to This Week
              </button>
            )}
          </div>

          {/* Deterministic Summary Banner */}
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#F7F1E8]/80 dark:bg-[#241C19] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8B4052] dark:text-[#B77B80]">
                Automated Weekly Summary
              </p>
              <p className="text-sm text-[#332823] dark:text-[#F7F1E8] mt-1">
                {weeklyReview.summaryText}
              </p>
            </div>
            {weeklyReview.mostProductiveDay && (
              <div className="shrink-0 px-3.5 py-2 rounded-lg bg-[#FFFDF9] dark:bg-[#1F1816] border border-[#E9D9C7] dark:border-[#352925] text-right">
                <p className="text-[11px] text-[#88776E]">Most Productive Day</p>
                <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">
                  {weeklyReview.mostProductiveDay.label} ({formatShortDate(weeklyReview.mostProductiveDay.dateKey)})
                </p>
              </div>
            )}
          </div>

          {/* Weekly KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E]">Tasks Completed</p>
              <p className="text-2xl font-semibold tabular-nums">
                {weeklyReview.tasksCompleted}
                <span className="text-sm font-normal text-[#88776E]"> / {weeklyReview.tasksPlanned}</span>
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {weeklyReview.taskCompletionRate}% completion · {weeklyReview.postponedOrOverdueCount} unfinished
              </p>
              <DeltaBadge value={weeklyReview.previousWeek.tasksCompletedDelta} />
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E]">Focus Hours</p>
              <p className="text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(weeklyReview.focusTotalMinutes)}
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {weeklyReview.focusSessionCount} completed blocks
              </p>
              <DeltaBadge value={weeklyReview.previousWeek.focusMinutesDelta} formatMinutes />
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E]">Study Hours</p>
              <p className="text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(weeklyReview.studyTotalMinutes)}
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {weeklyReview.studySessionsCompleted}/{weeklyReview.studySessionsPlanned} sessions · {weeklyReview.revisionsLogged} revisions
              </p>
              <DeltaBadge value={weeklyReview.previousWeek.studyMinutesDelta} formatMinutes />
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 space-y-1">
              <p className="text-xs text-[#88776E]">Habit Rate</p>
              <p className="text-2xl font-semibold tabular-nums">
                {weeklyReview.habitCompletionRate}%
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {weeklyReview.habitsCompleted}/{weeklyReview.habitsScheduled} scheduled
              </p>
              <DeltaBadge value={weeklyReview.previousWeek.habitRateDelta} suffix=" pts" />
            </div>

            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 col-span-2 lg:col-span-1 space-y-1">
              <p className="text-xs text-[#88776E]">Worship Highlights</p>
              <p className="text-2xl font-semibold tabular-nums">
                {weeklyReview.prayersLogged}
                <span className="text-xs font-normal text-[#88776E]"> prayers</span>
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {weeklyReview.quranPagesRead} Quran pages read
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
              <h2 className="text-sm font-semibold">
                7-Day Output (Tasks vs Study/Focus Hours)
              </h2>
              <SimpleBarChart
                data={weeklyChartBars}
                emptyText="No tasks, focus, or study activity recorded in this week."
              />
            </section>

            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--nexus-accent)]" />
                <span>Areas Needing Attention</span>
              </h2>
              {weeklyReview.areasNeedingAttention.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#88776E] border border-dashed border-[#E9D9C7] dark:border-[#352925] rounded-lg">
                  No bottlenecks detected for this week based on your recorded tasks, study blocks, and exams.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {weeklyReview.areasNeedingAttention.map((item, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                        item.severity === 'warning'
                          ? 'bg-[#8B4052]/10 border-[#8B4052]/30'
                          : 'bg-[#F7F1E8]/75 dark:bg-[#2C221E] border-[#E9D9C7] dark:border-[#352925]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 text-[#8B4052] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-[#332823] dark:text-[#F7F1E8]">
                          {item.title}
                        </p>
                        <p className="text-[#88776E] dark:text-[#B5A49B] mt-0.5">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* WORKSPACE OVERVIEW TAB (Original View Preserved) */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9D9C7]/55 dark:bg-[#2C221E] w-fit">
              {(
                [
                  ['7', '7 Days'],
                  ['30', '30 Days'],
                  ['90', '90 Days'],
                  ['all', 'All Time'],
                ] as [RangeKey, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRange(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    range === k
                      ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                      : 'text-[#88776E] dark:text-[#B5A49B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Task Completion Rate</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{taskStats.rate}%</p>
              <p className="text-[11px] text-[#88776E] mt-1 tabular-nums">
                {taskStats.completed} / {taskStats.total} · {taskStats.overdue} overdue
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Study Hours Logged</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(studyStats.totalMins)}
              </p>
              <p className="text-[11px] text-[#88776E] mt-1 tabular-nums">
                {studyStats.completedTopics} topics done · {studyStats.consistencyPct}% days active
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Total Focus Time</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(focusStats.totalMins)}
              </p>
              <p className="text-[11px] text-[#88776E] mt-1 tabular-nums">
                {focusStats.count} sessions · avg {focusStats.avgMins}m
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Habit 30d Consistency</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{habitSummary.avgRate}%</p>
              <p className="text-[11px] text-[#88776E] mt-1 tabular-nums">
                Longest streak: {habitSummary.longestStreak}d
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 col-span-2 lg:col-span-1">
              <p className="text-xs text-[#88776E]">Cumulative GPA</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {gpaResult.gpa !== null ? gpaResult.gpa.toFixed(2) : '—'}
              </p>
              <p className="text-[11px] text-[#88776E] mt-1 tabular-nums">
                {studyStats.upcomingAssessments} upcoming assessments
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h2 className="text-sm font-semibold mb-3">Daily Tasks Completed</h2>
              <SimpleBarChart
                data={taskStats.dailyBars}
                emptyText="Complete tasks to inspect your daily productivity curve."
              />
            </section>

            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h2 className="text-sm font-semibold mb-3">Focus Minutes (Last 7 Days)</h2>
              <SimpleBarChart
                data={focusStats.bars}
                unit="m"
                emptyText="Complete focus timer blocks to visualize daily focus trends."
              />
            </section>

            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h2 className="text-sm font-semibold mb-3">Study Time by Subject (Hours)</h2>
              <SimpleDonutChart
                slices={studyStats.slices}
                centerValue={formatMinutesHuman(studyStats.totalMins)}
                centerLabel="Total Study"
              />
            </section>

            <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h2 className="text-sm font-semibold mb-3">Academic Course Standing</h2>
              {gpaResult.courseSummaries.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-xs text-[#88776E] border border-dashed border-[#E9D9C7] dark:border-[#352925] rounded-lg">
                  Register courses and grades in Academics to view standing.
                </div>
              ) : (
                <div className="space-y-3">
                  {gpaResult.courseSummaries.map((cs) => (
                    <div key={cs.course.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium truncate">{cs.course.name}</span>
                        <span className="tabular-nums text-[#88776E]">
                          {cs.weightedPercentage !== null
                            ? `${cs.weightedPercentage.toFixed(1)}% · ${cs.letterGrade}`
                            : 'Pending'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E9D9C7] dark:bg-[#352925] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, cs.weightedPercentage || 0)}%`,
                            backgroundColor: cs.course.color || 'var(--nexus-accent)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
