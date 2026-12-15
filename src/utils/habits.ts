import { Habit, HabitLog } from '../types/nexus';
import { addDays, parseDateKey, toDateKey } from './date';

export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.startDate) return false;
  if (habit.frequency === 'daily') return true;
  const dayOfWeek = parseDateKey(dateKey).getDay();
  if (habit.frequency === 'custom_days') {
    return habit.selectedDays.includes(dayOfWeek);
  }
  // For 'weekly' frequency, every day in a week is eligible (or scheduled days if provided)
  if (habit.selectedDays && habit.selectedDays.length > 0) {
    return habit.selectedDays.includes(dayOfWeek);
  }
  return true;
}

export interface HabitStats {
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  completionRate30Days: number;
  weeklyCompletions: number;
}

/**
 * Calculates accurate habit streaks without breaking streaks on unscheduled days.
 */
export function calculateHabitStats(
  habit: Habit,
  logs: HabitLog[],
  todayKey: string = toDateKey()
): HabitStats {
  const completedSet = new Set(
    logs.filter((l) => l.habitId === habit.id && l.completed).map((l) => l.date)
  );

  const totalCompletions = completedSet.size;

  // Weekly completions (last 7 days including today)
  let weeklyCompletions = 0;
  for (let i = 0; i < 7; i++) {
    const dk = addDays(todayKey, -i);
    if (completedSet.has(dk)) weeklyCompletions++;
  }

  // 30-day scheduled completion rate
  let scheduled30 = 0;
  let completed30 = 0;
  for (let i = 0; i < 30; i++) {
    const dk = addDays(todayKey, -i);
    if (dk < habit.startDate) continue;
    if (isHabitScheduledOnDate(habit, dk)) {
      scheduled30++;
      if (completedSet.has(dk)) completed30++;
    }
  }
  const completionRate30Days = scheduled30 > 0 ? Math.round((completed30 / scheduled30) * 100) : 0;

  if (habit.frequency === 'weekly') {
    // Weekly streak: consecutive weeks meeting targetPerWeek
    const target = Math.max(1, habit.targetPerWeek || 1);
    let currentStreak = 0;
    let longestStreak = 0;
    let running = 0;

    // Walk up to 52 weeks back from start of current week
    const todayDate = parseDateKey(todayKey);
    const startOfCurrentWeek = new Date(todayDate);
    startOfCurrentWeek.setDate(todayDate.getDate() - todayDate.getDay());

    for (let w = 51; w >= 0; w--) {
      const weekStart = addDays(toDateKey(startOfCurrentWeek), -w * 7);
      let weekHits = 0;
      for (let d = 0; d < 7; d++) {
        if (completedSet.has(addDays(weekStart, d))) weekHits++;
      }
      if (weekHits >= target) {
        running++;
        longestStreak = Math.max(longestStreak, running);
      } else {
        // Don't break current streak if we are still inside the active week (w === 0)
        if (w !== 0) running = 0;
      }
    }
    currentStreak = running;
    return { currentStreak, longestStreak, totalCompletions, completionRate30Days, weeklyCompletions };
  }

  // Daily or custom_days streak: walk forward from startDate to todayKey
  const start = habit.startDate || addDays(todayKey, -90);
  let longestStreak = 0;
  let running = 0;
  let cursor = start;
  const maxGuard = 730;
  let steps = 0;

  while (cursor <= todayKey && steps < maxGuard) {
    steps++;
    const scheduled = isHabitScheduledOnDate(habit, cursor);
    const done = completedSet.has(cursor);

    if (done) {
      running++;
      longestStreak = Math.max(longestStreak, running);
    } else if (scheduled) {
      // If today is not yet completed, don't reset the streak accrued up to yesterday
      if (cursor !== todayKey) {
        running = 0;
      }
    }
    // Unscheduled day: streak stays intact!
    cursor = addDays(cursor, 1);
  }

  return {
    currentStreak: running,
    longestStreak,
    totalCompletions,
    completionRate30Days,
    weeklyCompletions,
  };
}
