import { GoalItem, Habit, HabitLog, TaskItem } from '../types/nexus';
import { getLastNDays, toDateKey } from './date';
import { isHabitScheduledOnDate } from './habits';

export interface GoalProgressResult {
  percentage: number;
  milestonesDone: number;
  milestonesTotal: number;
  tasksDone: number;
  tasksTotal: number;
  habitScorePct: number | null;
  sourceSummary: string;
}

export function calculateGoalProgress(
  goal: GoalItem,
  tasks: TaskItem[],
  habits: Habit[],
  habitLogs: HabitLog[]
): GoalProgressResult {
  if (goal.completed) {
    return {
      percentage: 100,
      milestonesDone: goal.milestones.filter((m) => m.completed).length,
      milestonesTotal: goal.milestones.length,
      tasksDone: goal.linkedTaskIds.length,
      tasksTotal: goal.linkedTaskIds.length,
      habitScorePct: goal.linkedHabitIds.length > 0 ? 100 : null,
      sourceSummary: 'Marked complete',
    };
  }

  const milestonesTotal = goal.milestones.length;
  const milestonesDone = goal.milestones.filter((m) => m.completed).length;

  const linkedTasks = tasks.filter((t) => goal.linkedTaskIds.includes(t.id));
  const tasksTotal = linkedTasks.length;
  const tasksDone = linkedTasks.filter((t) => t.completed).length;

  // Evaluate linked habits over last 7 days (or since goal startDate, whichever is shorter)
  const linkedHabits = habits.filter((h) => goal.linkedHabitIds.includes(h.id));
  let habitScorePct: number | null = null;
  if (linkedHabits.length > 0) {
    const today = toDateKey();
    const recent7 = getLastNDays(7, today).filter((dk) => dk >= (goal.startDate || ''));
    const windowDays = recent7.length > 0 ? recent7 : [today];
    let scheduled = 0;
    let completed = 0;
    for (const h of linkedHabits) {
      for (const dk of windowDays) {
        if (isHabitScheduledOnDate(h, dk)) {
          scheduled++;
          if (habitLogs.some((l) => l.habitId === h.id && l.date === dk && l.completed)) {
            completed++;
          }
        }
      }
    }
    habitScorePct = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
  }

  const components: number[] = [];
  const labels: string[] = [];

  if (milestonesTotal > 0) {
    components.push((milestonesDone / milestonesTotal) * 100);
    labels.push(`${milestonesDone}/${milestonesTotal} milestones`);
  }
  if (tasksTotal > 0) {
    components.push((tasksDone / tasksTotal) * 100);
    labels.push(`${tasksDone}/${tasksTotal} tasks`);
  }
  if (habitScorePct !== null) {
    components.push(habitScorePct);
    labels.push(`${habitScorePct}% habit consistency`);
  }

  if (components.length === 0) {
    const manual = Math.max(0, Math.min(100, Math.round(goal.manualProgress || 0)));
    return {
      percentage: manual,
      milestonesDone: 0,
      milestonesTotal: 0,
      tasksDone: 0,
      tasksTotal: 0,
      habitScorePct: null,
      sourceSummary: 'Manual progress',
    };
  }

  const avg = Math.round(components.reduce((s, v) => s + v, 0) / components.length);
  return {
    percentage: Math.max(0, Math.min(100, avg)),
    milestonesDone,
    milestonesTotal,
    tasksDone,
    tasksTotal,
    habitScorePct,
    sourceSummary: labels.join(' · '),
  };
}
