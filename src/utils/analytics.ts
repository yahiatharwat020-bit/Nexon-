import { NexusDatabase } from '../types/nexus';
import { addDays, formatShortDate, parseDateKey, toDateKey } from './date';
import { calculateHabitStats, isHabitScheduledOnDate } from './habits';

export type HeatmapLevel = 'no_data' | 'zero_activity' | 'level_1' | 'level_2' | 'level_3' | 'level_4';

export interface MonthlyDayBreakdown {
  dateKey: string;
  dayNum: number;
  weekday: number; // 0=Sun..6=Sat
  tasksPlanned: number;
  tasksCompleted: number;
  focusMinutes: number;
  focusSessions: number;
  studyMinutes: number;
  studySessionsPlanned: number;
  studySessionsCompleted: number;
  habitsScheduled: number;
  habitsCompleted: number;
  revisionsCount: number;
  hasAnyRecord: boolean;
  hasPlannedOrScheduled: boolean;
  activityScore: number;
  level: HeatmapLevel;
}

export interface WeeklyHabitSlice {
  label: string;
  rangeLabel: string;
  completed: number;
  scheduled: number;
  rate: number;
}

export interface MonthlyReportData {
  yearMonth: string; // YYYY-MM
  monthLabel: string;
  year: number;
  monthIndex: number; // 0..11
  daysInMonth: number;
  elapsedDays: number;
  hasAnyMonthData: boolean;
  days: MonthlyDayBreakdown[];
  tasksPlanned: number;
  tasksCompleted: number;
  taskCompletionRate: number;
  focusTotalMinutes: number;
  focusSessionCount: number;
  focusDailyAvgMinutes: number;
  studyTotalMinutes: number;
  studySessionsPlanned: number;
  studySessionsCompleted: number;
  studyActiveDays: number;
  studyConsistencyPct: number;
  habitsScheduledTotal: number;
  habitsCompletedTotal: number;
  habitConsistencyPct: number;
  bestHabitCurrentStreak: number;
  bestHabitLongestStreak: number;
  weeklyHabitSlices: WeeklyHabitSlice[];
  mostProductiveDay: MonthlyDayBreakdown | null;
  leastProductiveDay: MonthlyDayBreakdown | null;
  previousMonth: {
    yearMonth: string;
    monthLabel: string;
    hasData: boolean;
    hasFocusData: boolean;
    hasStudyData: boolean;
    hasTaskData: boolean;
    hasHabitData: boolean;
    taskRateDelta: number | null;
    focusMinutesDelta: number | null;
    focusPctDelta: number | null;
    studyMinutesDelta: number | null;
    studyPctDelta: number | null;
    habitRateDelta: number | null;
  };
}

export function getYearMonth(dateKey: string = toDateKey()): string {
  return dateKey.slice(0, 7);
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatYearMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function getTaskCompletionDateKey(task: NexusDatabase['tasks'][number]): string | null {
  if (!task.completed) return null;
  if (task.completedAt && task.completedAt.length >= 10) {
    return task.completedAt.slice(0, 10);
  }
  return task.dueDate || task.updatedAt?.slice(0, 10) || null;
}

function computeRawMonthMetrics(yearMonth: string, db: NexusDatabase) {
  const [year, monthOneBased] = yearMonth.split('-').map(Number);
  const monthIndex = (monthOneBased || 1) - 1;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const todayKey = toDateKey();
  const currentYM = getYearMonth(todayKey);

  const isFutureMonth = yearMonth > currentYM;
  const isCurrentMonth = yearMonth === currentYM;
  const elapsedDays = isFutureMonth
    ? 0
    : isCurrentMonth
      ? parseDateKey(todayKey).getDate()
      : daysInMonth;

  const days: MonthlyDayBreakdown[] = [];

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const dateKey = `${yearMonth}-${String(dayNum).padStart(2, '0')}`;
    const weekday = parseDateKey(dateKey).getDay();
    const isPastOrToday = dateKey <= todayKey;

    const plannedTasksOnDay = db.tasks.filter((t) => t.dueDate === dateKey);
    const completedTasksOnDay = db.tasks.filter((t) => getTaskCompletionDateKey(t) === dateKey);

    const focusOnDay = db.focusSessions.filter((f) => f.mode === 'focus' && f.date === dateKey);
    const focusMinutes = focusOnDay.reduce((sum, f) => sum + f.actualMinutes, 0);

    const studyOnDay = db.studySessions.filter((s) => s.date === dateKey);
    const completedStudyOnDay = studyOnDay.filter((s) => s.completed);
    const studyMinutes = completedStudyOnDay.reduce((sum, s) => sum + s.durationMinutes, 0);

    // Count habits as scheduled on that day only if the habit existed on or before dateKey and date <= todayKey
    const scheduledHabits = isPastOrToday
      ? db.habits.filter((h) => h.startDate <= dateKey && isHabitScheduledOnDate(h, dateKey))
      : [];
    const completedHabitLogs = db.habitLogs.filter(
      (l) => l.date === dateKey && l.completed && scheduledHabits.some((h) => h.id === l.habitId)
    );

    const revisionsOnDay = db.revisions.filter((r) => r.date === dateKey).length;
    const worshipOnDay = db.worshipLogs.some(
      (w) =>
        w.date === dateKey &&
        (Object.values(w.prayers).some((p) => p !== 'none') ||
          w.morningAdhkar ||
          w.eveningAdhkar ||
          w.dhikrCount > 0)
    );
    const quranOnDay = db.quranLogs.some((q) => q.date === dateKey && q.pagesRead > 0);

    const tasksPlanned = plannedTasksOnDay.length;
    const tasksCompleted = completedTasksOnDay.length;
    const studySessionsPlanned = studyOnDay.length;
    const studySessionsCompleted = completedStudyOnDay.length;
    const habitsScheduled = scheduledHabits.length;
    const habitsCompleted = completedHabitLogs.length;

    const hasPlannedOrScheduled =
      tasksPlanned > 0 || studySessionsPlanned > 0 || habitsScheduled > 0;

    const hasCompletedWork =
      tasksCompleted > 0 ||
      focusMinutes > 0 ||
      studyMinutes > 0 ||
      habitsCompleted > 0 ||
      revisionsOnDay > 0;

    const hasAnyRecord = hasPlannedOrScheduled || hasCompletedWork || worshipOnDay || quranOnDay;

    // Transparent deterministic activity score (points):
    // 10 pts per completed task, 10 pts per completed habit, 1 pt per 5 focus/study mins, 8 pts per revision
    const activityScore =
      tasksCompleted * 10 +
      habitsCompleted * 8 +
      Math.round(focusMinutes / 5) +
      Math.round(studyMinutes / 5) +
      revisionsOnDay * 8;

    let level: HeatmapLevel = 'no_data';
    if (!hasAnyRecord) {
      level = 'no_data';
    } else if (activityScore === 0 && (hasPlannedOrScheduled || worshipOnDay || quranOnDay)) {
      // Planned/tracked items existed for that day, yet 0 productivity units completed
      level = hasPlannedOrScheduled ? 'zero_activity' : 'level_1';
    } else if (activityScore > 0) {
      if (activityScore >= 60) level = 'level_4';
      else if (activityScore >= 35) level = 'level_3';
      else if (activityScore >= 16) level = 'level_2';
      else level = 'level_1';
    }

    days.push({
      dateKey,
      dayNum,
      weekday,
      tasksPlanned,
      tasksCompleted,
      focusMinutes,
      focusSessions: focusOnDay.length,
      studyMinutes,
      studySessionsPlanned,
      studySessionsCompleted,
      habitsScheduled,
      habitsCompleted,
      revisionsCount: revisionsOnDay,
      hasAnyRecord,
      hasPlannedOrScheduled,
      activityScore,
      level,
    });
  }

  // Tasks planned vs completed in month
  const tasksDueInMonth = db.tasks.filter((t) => t.dueDate && t.dueDate.startsWith(yearMonth));
  const tasksCompletedInMonth = db.tasks.filter((t) => {
    const dk = getTaskCompletionDateKey(t);
    return dk ? dk.startsWith(yearMonth) : false;
  });
  const tasksPlanned = Math.max(tasksDueInMonth.length, tasksCompletedInMonth.length);
  const tasksCompleted = tasksCompletedInMonth.length;
  const taskCompletionRate = tasksPlanned > 0 ? Math.min(100, Math.round((tasksCompleted / tasksPlanned) * 100)) : 0;

  const focusTotalMinutes = days.reduce((s, d) => s + d.focusMinutes, 0);
  const focusSessionCount = days.reduce((s, d) => s + d.focusSessions, 0);
  const focusDailyAvgMinutes = elapsedDays > 0 ? Math.round(focusTotalMinutes / elapsedDays) : 0;

  const studyTotalMinutes = days.reduce((s, d) => s + d.studyMinutes, 0);
  const studySessionsPlanned = days.reduce((s, d) => s + d.studySessionsPlanned, 0);
  const studySessionsCompleted = days.reduce((s, d) => s + d.studySessionsCompleted, 0);
  const studyActiveDays = days.filter((d) => d.studyMinutes > 0).length;
  const studyConsistencyPct =
    elapsedDays > 0 ? Math.min(100, Math.round((studyActiveDays / elapsedDays) * 100)) : 0;

  const habitsScheduledTotal = days.reduce((s, d) => s + d.habitsScheduled, 0);
  const habitsCompletedTotal = days.reduce((s, d) => s + d.habitsCompleted, 0);
  const habitConsistencyPct =
    habitsScheduledTotal > 0 ? Math.round((habitsCompletedTotal / habitsScheduledTotal) * 100) : 0;

  const hasAnyMonthData = days.some((d) => d.hasAnyRecord);

  return {
    yearMonth,
    monthLabel: formatYearMonthLabel(yearMonth),
    year,
    monthIndex,
    daysInMonth,
    elapsedDays,
    hasAnyMonthData,
    days,
    tasksPlanned,
    tasksCompleted,
    taskCompletionRate,
    focusTotalMinutes,
    focusSessionCount,
    focusDailyAvgMinutes,
    studyTotalMinutes,
    studySessionsPlanned,
    studySessionsCompleted,
    studyActiveDays,
    studyConsistencyPct,
    habitsScheduledTotal,
    habitsCompletedTotal,
    habitConsistencyPct,
  };
}

export function computeMonthlyReport(yearMonth: string, db: NexusDatabase): MonthlyReportData {
  const current = computeRawMonthMetrics(yearMonth, db);
  const prevYM = shiftYearMonth(yearMonth, -1);
  const prev = computeRawMonthMetrics(prevYM, db);

  const todayKey = toDateKey();
  const habitStatsList = db.habits.map((h) => calculateHabitStats(h, db.habitLogs, todayKey));
  const bestHabitCurrentStreak =
    habitStatsList.length > 0 ? Math.max(...habitStatsList.map((s) => s.currentStreak)) : 0;
  const bestHabitLongestStreak =
    habitStatsList.length > 0 ? Math.max(...habitStatsList.map((s) => s.longestStreak)) : 0;

  // Weekly habit consistency slices within this month
  const weeklyHabitSlices: WeeklyHabitSlice[] = [];
  for (let startDay = 1; startDay <= current.daysInMonth; startDay += 7) {
    const endDay = Math.min(current.daysInMonth, startDay + 6);
    const sliceDays = current.days.slice(startDay - 1, endDay);
    const scheduled = sliceDays.reduce((s, d) => s + d.habitsScheduled, 0);
    const completed = sliceDays.reduce((s, d) => s + d.habitsCompleted, 0);
    weeklyHabitSlices.push({
      label: `Wk ${weeklyHabitSlices.length + 1}`,
      rangeLabel: `${startDay}–${endDay}`,
      completed,
      scheduled,
      rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
    });
  }

  // Most & least productive days strictly among days that had actual recorded activity or planned tasks/habits
  const eligibleDays = current.days.filter(
    (d) => d.dateKey <= todayKey && (d.activityScore > 0 || d.hasPlannedOrScheduled)
  );
  const productiveDays = eligibleDays.filter((d) => d.activityScore > 0);
  const mostProductiveDay =
    productiveDays.length > 0
      ? [...productiveDays].sort((a, b) => b.activityScore - a.activityScore)[0]
      : null;

  const leastProductiveDay =
    eligibleDays.length > 1
      ? [...eligibleDays].sort((a, b) => a.activityScore - b.activityScore)[0]
      : null;

  const hasPrevFocus = prev.focusTotalMinutes > 0;
  const hasPrevStudy = prev.studyTotalMinutes > 0 || prev.studySessionsPlanned > 0;
  const hasPrevTasks = prev.tasksPlanned > 0;
  const hasPrevHabits = prev.habitsScheduledTotal > 0;

  return {
    ...current,
    bestHabitCurrentStreak,
    bestHabitLongestStreak,
    weeklyHabitSlices,
    mostProductiveDay,
    leastProductiveDay,
    previousMonth: {
      yearMonth: prevYM,
      monthLabel: prev.monthLabel,
      hasData: prev.hasAnyMonthData,
      hasFocusData: hasPrevFocus,
      hasStudyData: hasPrevStudy,
      hasTaskData: hasPrevTasks,
      hasHabitData: hasPrevHabits,
      taskRateDelta: hasPrevTasks ? current.taskCompletionRate - prev.taskCompletionRate : null,
      focusMinutesDelta: hasPrevFocus ? current.focusTotalMinutes - prev.focusTotalMinutes : null,
      focusPctDelta:
        hasPrevFocus && prev.focusTotalMinutes > 0
          ? Math.round(((current.focusTotalMinutes - prev.focusTotalMinutes) / prev.focusTotalMinutes) * 100)
          : null,
      studyMinutesDelta: hasPrevStudy ? current.studyTotalMinutes - prev.studyTotalMinutes : null,
      studyPctDelta:
        hasPrevStudy && prev.studyTotalMinutes > 0
          ? Math.round(((current.studyTotalMinutes - prev.studyTotalMinutes) / prev.studyTotalMinutes) * 100)
          : null,
      habitRateDelta: hasPrevHabits ? current.habitConsistencyPct - prev.habitConsistencyPct : null,
    },
  };
}

export interface WeeklyReviewDay {
  dateKey: string;
  label: string;
  tasksCompleted: number;
  tasksPlanned: number;
  focusMinutes: number;
  studyMinutes: number;
  habitsCompleted: number;
  habitsScheduled: number;
  activityScore: number;
}

export interface WeeklyReviewData {
  weekStart: string;
  weekEnd: string;
  rangeLabel: string;
  hasAnyData: boolean;
  days: WeeklyReviewDay[];
  tasksCompleted: number;
  tasksPlanned: number;
  taskCompletionRate: number;
  postponedOrOverdueCount: number;
  focusTotalMinutes: number;
  focusSessionCount: number;
  studyTotalMinutes: number;
  studySessionsCompleted: number;
  studySessionsPlanned: number;
  revisionsLogged: number;
  habitsCompleted: number;
  habitsScheduled: number;
  habitCompletionRate: number;
  prayersLogged: number;
  quranPagesRead: number;
  mostProductiveDay: WeeklyReviewDay | null;
  areasNeedingAttention: { title: string; detail: string; severity: 'info' | 'warning' }[];
  summaryText: string;
  previousWeek: {
    hasData: boolean;
    tasksCompletedDelta: number | null;
    focusMinutesDelta: number | null;
    studyMinutesDelta: number | null;
    habitRateDelta: number | null;
  };
}

function computeRawWeek(weekStart: string, db: NexusDatabase) {
  const todayKey = toDateKey();
  const dateKeys = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = dateKeys[6];

  const days: WeeklyReviewDay[] = dateKeys.map((dk) => {
    const label = parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short' });
    const tasksPlanned = db.tasks.filter((t) => t.dueDate === dk).length;
    const tasksCompleted = db.tasks.filter((t) => getTaskCompletionDateKey(t) === dk).length;
    const focusMinutes = db.focusSessions
      .filter((f) => f.mode === 'focus' && f.date === dk)
      .reduce((s, f) => s + f.actualMinutes, 0);
    const studyMinutes = db.studySessions
      .filter((s) => s.date === dk && s.completed)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    const isPastOrToday = dk <= todayKey;
    const scheduledHabits = isPastOrToday
      ? db.habits.filter((h) => h.startDate <= dk && isHabitScheduledOnDate(h, dk))
      : [];
    const habitsCompleted = db.habitLogs.filter(
      (l) => l.date === dk && l.completed && scheduledHabits.some((h) => h.id === l.habitId)
    ).length;

    const activityScore =
      tasksCompleted * 10 +
      habitsCompleted * 8 +
      Math.round(focusMinutes / 5) +
      Math.round(studyMinutes / 5);

    return {
      dateKey: dk,
      label,
      tasksCompleted,
      tasksPlanned,
      focusMinutes,
      studyMinutes,
      habitsCompleted,
      habitsScheduled: scheduledHabits.length,
      activityScore,
    };
  });

  const tasksDueInWeek = db.tasks.filter((t) => t.dueDate && t.dueDate >= weekStart && t.dueDate <= weekEnd);
  const tasksCompletedInWeek = db.tasks.filter((t) => {
    const dk = getTaskCompletionDateKey(t);
    return dk ? dk >= weekStart && dk <= weekEnd : false;
  });
  const tasksPlanned = Math.max(tasksDueInWeek.length, tasksCompletedInWeek.length);
  const tasksCompleted = tasksCompletedInWeek.length;
  const taskCompletionRate = tasksPlanned > 0 ? Math.min(100, Math.round((tasksCompleted / tasksPlanned) * 100)) : 0;

  const postponedOrOverdueCount = db.tasks.filter(
    (t) => !t.completed && t.dueDate && t.dueDate >= weekStart && t.dueDate <= weekEnd && t.dueDate < todayKey
  ).length;

  const focusSessionsInWeek = db.focusSessions.filter(
    (f) => f.mode === 'focus' && f.date >= weekStart && f.date <= weekEnd
  );
  const focusTotalMinutes = focusSessionsInWeek.reduce((s, f) => s + f.actualMinutes, 0);

  const studyInWeek = db.studySessions.filter((s) => s.date >= weekStart && s.date <= weekEnd);
  const studySessionsCompleted = studyInWeek.filter((s) => s.completed).length;
  const studyTotalMinutes = studyInWeek
    .filter((s) => s.completed)
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  const revisionsLogged = db.revisions.filter(
    (r) => r.date >= weekStart && r.date <= weekEnd
  ).length;

  const habitsScheduled = days.reduce((s, d) => s + d.habitsScheduled, 0);
  const habitsCompleted = days.reduce((s, d) => s + d.habitsCompleted, 0);
  const habitCompletionRate =
    habitsScheduled > 0 ? Math.round((habitsCompleted / habitsScheduled) * 100) : 0;

  const prayersLogged = db.worshipLogs
    .filter((w) => w.date >= weekStart && w.date <= weekEnd)
    .reduce(
      (sum, w) => sum + Object.values(w.prayers).filter((p) => p !== 'none').length,
      0
    );
  const quranPagesRead = db.quranLogs
    .filter((q) => q.date >= weekStart && q.date <= weekEnd)
    .reduce((sum, q) => sum + q.pagesRead, 0);

  const hasAnyData =
    tasksPlanned > 0 ||
    tasksCompleted > 0 ||
    focusTotalMinutes > 0 ||
    studyInWeek.length > 0 ||
    habitsScheduled > 0 ||
    revisionsLogged > 0 ||
    prayersLogged > 0 ||
    quranPagesRead > 0;

  return {
    weekStart,
    weekEnd,
    rangeLabel: `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`,
    hasAnyData,
    days,
    tasksCompleted,
    tasksPlanned,
    taskCompletionRate,
    postponedOrOverdueCount,
    focusTotalMinutes,
    focusSessionCount: focusSessionsInWeek.length,
    studyTotalMinutes,
    studySessionsCompleted,
    studySessionsPlanned: studyInWeek.length,
    revisionsLogged,
    habitsCompleted,
    habitsScheduled,
    habitCompletionRate,
    prayersLogged,
    quranPagesRead,
  };
}

export function computeWeeklyReview(weekStart: string, db: NexusDatabase): WeeklyReviewData {
  const cur = computeRawWeek(weekStart, db);
  const prevStart = addDays(weekStart, -7);
  const prev = computeRawWeek(prevStart, db);
  const todayKey = toDateKey();

  const productiveDays = cur.days.filter((d) => d.activityScore > 0);
  const mostProductiveDay =
    productiveDays.length > 0
      ? [...productiveDays].sort((a, b) => b.activityScore - a.activityScore)[0]
      : null;

  const areasNeedingAttention: WeeklyReviewData['areasNeedingAttention'] = [];

  if (cur.postponedOrOverdueCount > 0) {
    areasNeedingAttention.push({
      title: `${cur.postponedOrOverdueCount} unfinished task${cur.postponedOrOverdueCount > 1 ? 's' : ''} past due in this week`,
      detail: 'Move them to upcoming open slots using Smart Reschedule or update their due dates.',
      severity: 'warning',
    });
  }

  if (cur.studySessionsPlanned > cur.studySessionsCompleted && cur.weekEnd <= todayKey) {
    const missed = cur.studySessionsPlanned - cur.studySessionsCompleted;
    areasNeedingAttention.push({
      title: `${missed} planned study session${missed > 1 ? 's' : ''} not completed`,
      detail: 'Reallocate uncompleted study blocks so course syllabus pace stays steady.',
      severity: 'warning',
    });
  }

  if (cur.habitsScheduled > 0 && cur.habitCompletionRate < 60) {
    areasNeedingAttention.push({
      title: `Habit consistency at ${cur.habitCompletionRate}%`,
      detail: 'Focus on preserving your top 1–2 anchor habits before adding new routines.',
      severity: 'info',
    });
  }

  // Check topics marked needs_revision or upcoming exams within 10 days with pending syllabus
  const needsRevisionCount = db.syllabusTopics.filter((t) => t.status === 'needs_revision').length;
  if (needsRevisionCount > 0) {
    areasNeedingAttention.push({
      title: `${needsRevisionCount} syllabus topic${needsRevisionCount > 1 ? 's' : ''} flagged for revision`,
      detail: 'Schedule a short active-recall revision block in Study Planner.',
      severity: 'info',
    });
  }

  const upcomingExams = db.assessments.filter(
    (a) =>
      a.status !== 'graded' &&
      (a.type === 'midterm' || a.type === 'final' || a.type === 'oral' || a.type === 'practical') &&
      a.dueDate >= todayKey &&
      a.dueDate <= addDays(todayKey, 10)
  );
  if (upcomingExams.length > 0) {
    areasNeedingAttention.push({
      title: `${upcomingExams.length} exam${upcomingExams.length > 1 ? 's' : ''} within the next 10 days`,
      detail: `Next up: ${upcomingExams[0].title} on ${formatShortDate(upcomingExams[0].dueDate)}.`,
      severity: 'warning',
    });
  }

  let summaryText = '';
  if (!cur.hasAnyData) {
    summaryText = 'No activity, tasks, or sessions have been recorded for this week yet.';
  } else {
    const parts: string[] = [];
    parts.push(`Completed ${cur.tasksCompleted} of ${cur.tasksPlanned} planned tasks`);
    if (cur.focusTotalMinutes > 0) {
      parts.push(`logged ${Math.round((cur.focusTotalMinutes / 60) * 10) / 10}h in deep focus`);
    }
    if (cur.studyTotalMinutes > 0) {
      parts.push(`completed ${cur.studySessionsCompleted} study sessions`);
    }
    if (cur.habitsScheduled > 0) {
      parts.push(`maintained ${cur.habitCompletionRate}% habit consistency`);
    }
    summaryText = `${parts.join(', ')}.`;
  }

  return {
    ...cur,
    mostProductiveDay,
    areasNeedingAttention,
    summaryText,
    previousWeek: {
      hasData: prev.hasAnyData,
      tasksCompletedDelta: prev.hasAnyData ? cur.tasksCompleted - prev.tasksCompleted : null,
      focusMinutesDelta: prev.focusTotalMinutes > 0 ? cur.focusTotalMinutes - prev.focusTotalMinutes : null,
      studyMinutesDelta: prev.studyTotalMinutes > 0 ? cur.studyTotalMinutes - prev.studyTotalMinutes : null,
      habitRateDelta: prev.habitsScheduled > 0 ? cur.habitCompletionRate - prev.habitCompletionRate : null,
    },
  };
}
