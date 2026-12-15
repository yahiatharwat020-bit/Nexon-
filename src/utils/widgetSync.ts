import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type {
  Assessment,
  ColorThemeId,
  NexusDatabase,
  TaskItem,
  UserPreferences,
  WidgetPreferences,
} from '../types/nexus';
import { addDays, parseDateKey, toDateKey } from './date';
import { resolveColorThemeId } from './themes';

const WIDGET_PREFS_KEY = 'nexus_widget_preferences_v1';

export const DEFAULT_WIDGET_PREFERENCES: WidgetPreferences = {
  layout: 'expanded',
  themeId: 'follow_app',
  themeMode: 'follow_app',
  showProgressPct: true,
  showNextTask: true,
  showAcademicEvent: true,
  showQuickActions: true,
};

export interface WidgetUpcomingTask {
  id: string;
  title: string;
  dueDate: string;
  timeLabel: string;
  priority: string;
}

export interface WidgetAcademicSummary {
  id: string;
  title: string;
  typeLabel: string;
  courseLabel: string;
  dueDate: string;
  daysRemaining: number;
  countdownLabel: string;
}

export interface WidgetSnapshotPayload {
  generatedAt: string;
  snapshotDate: string;
  completedTasks: number;
  totalTasks: number;
  completionPercent: number;
  upcomingTasks: WidgetUpcomingTask[];
  upcomingAcademic: WidgetAcademicSummary | null;
  resolvedThemeId: ColorThemeId;
  resolvedThemeMode: 'light' | 'dark';
}

export interface WidgetLaunchAction {
  action: 'open_app' | 'open_task' | 'quick_add_task' | 'open_academics' | 'open_focus';
  itemId?: string;
}

interface NexusWidgetPluginInterface {
  syncWidgetSnapshot(options: { snapshotJson: string; prefsJson: string }): Promise<{ updated: boolean }>;
  consumeLaunchAction(): Promise<{ hasAction: boolean; action?: string; itemId?: string }>;
  addListener(
    eventName: 'widgetLaunchAction',
    listenerFunc: (data: { action?: string; itemId?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NexusWidgetNative = registerPlugin<NexusWidgetPluginInterface>('NexusWidget');

export function loadWidgetPreferences(): WidgetPreferences {
  try {
    const raw = localStorage.getItem(WIDGET_PREFS_KEY);
    if (!raw) return { ...DEFAULT_WIDGET_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<WidgetPreferences>;
    return {
      ...DEFAULT_WIDGET_PREFERENCES,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_WIDGET_PREFERENCES };
  }
}

export function saveWidgetPreferences(prefs: WidgetPreferences): void {
  try {
    localStorage.setItem(WIDGET_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function formatAssessmentTypeLabel(type: Assessment['type']): string {
  switch (type) {
    case 'oral':
      return 'Oral Exam';
    case 'midterm':
      return 'Midterm Exam';
    case 'final':
      return 'Final Exam';
    case 'practical':
      return 'Practical Exam';
    case 'project':
      return 'Project';
    case 'quiz':
      return 'Quiz';
    default:
      return 'Assignment';
  }
}

function formatTaskScheduleLabel(task: TaskItem, todayKey: string): string {
  const timePart = task.startTime || task.dueTime || '';
  if (!task.dueDate) return timePart || 'Anytime';
  if (task.dueDate === todayKey) return timePart ? `Today · ${timePart}` : 'Today';
  const tomorrowKey = addDays(todayKey, 1);
  if (task.dueDate === tomorrowKey) return timePart ? `Tomorrow · ${timePart}` : 'Tomorrow';
  const dt = parseDateKey(task.dueDate);
  const short = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return timePart ? `${short} · ${timePart}` : short;
}

export function buildWidgetSnapshot(
  db: NexusDatabase,
  userPrefs: UserPreferences,
  widgetPrefs: WidgetPreferences,
  now = new Date()
): WidgetSnapshotPayload {
  const todayKey = toDateKey(now);

  // Daily progress based on tasks scheduled for today (fallback to tasks completed today if none due today)
  const todaysDueTasks = db.tasks.filter((t) => t.dueDate === todayKey);
  let completedTasks = todaysDueTasks.filter((t) => t.completed).length;
  let totalTasks = todaysDueTasks.length;

  if (totalTasks === 0 && db.tasks.length > 0) {
    const openOrCompletedToday = db.tasks.filter(
      (t) => !t.completed || (t.completedAt && t.completedAt.slice(0, 10) === todayKey)
    );
    completedTasks = openOrCompletedToday.filter((t) => t.completed).length;
    totalTasks = openOrCompletedToday.length;
  }

  const completionPercent =
    totalTasks > 0 ? Math.min(100, Math.round((completedTasks / totalTasks) * 100)) : 0;

  // Upcoming uncompleted tasks ordered chronologically (today & future first, undated last)
  const upcomingTasks: WidgetUpcomingTask[] = db.tasks
    .filter((t) => !t.completed)
    .slice()
    .sort((a, b) => {
      const aDate = a.dueDate || '9999-12-31';
      const bDate = b.dueDate || '9999-12-31';
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      const aTime = a.startTime || a.dueTime || '23:59';
      const bTime = b.startTime || b.dueTime || '23:59';
      return aTime.localeCompare(bTime);
    })
    .slice(0, 4)
    .map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate || '',
      timeLabel: formatTaskScheduleLabel(t, todayKey),
      priority: t.priority,
    }));

  // Nearest upcoming exam / oral / practical / deadline
  const upcomingAcademicCandidates = db.assessments
    .filter(
      (a) => a.status !== 'graded' && a.status !== 'submitted' && Boolean(a.dueDate) && a.dueDate >= todayKey
    )
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  let upcomingAcademic: WidgetAcademicSummary | null = null;
  if (upcomingAcademicCandidates.length > 0) {
    // Prefer exams/orals/practicals if within upcoming list, otherwise earliest assessment
    const examMatch = upcomingAcademicCandidates.find(
      (a) => a.type === 'oral' || a.type === 'midterm' || a.type === 'final' || a.type === 'practical'
    );
    const chosen = examMatch || upcomingAcademicCandidates[0];
    const course = db.courses.find((c) => c.id === chosen.courseId);
    const todayMs = parseDateKey(todayKey).getTime();
    const dueMs = parseDateKey(chosen.dueDate).getTime();
    const daysRemaining = Math.max(0, Math.round((dueMs - todayMs) / 86_400_000));
    const countdownLabel =
      daysRemaining === 0
        ? 'Today'
        : daysRemaining === 1
          ? '1 day left'
          : `${daysRemaining} days left`;

    upcomingAcademic = {
      id: chosen.id,
      title: chosen.title,
      typeLabel: formatAssessmentTypeLabel(chosen.type),
      courseLabel: course?.code || course?.name || 'Academic',
      dueDate: chosen.dueDate,
      daysRemaining,
      countdownLabel,
    };
  }

  const resolvedThemeId: ColorThemeId =
    widgetPrefs.themeId === 'follow_app'
      ? resolveColorThemeId(userPrefs.colorTheme)
      : resolveColorThemeId(widgetPrefs.themeId);

  const resolvedThemeMode: 'light' | 'dark' =
    widgetPrefs.themeMode === 'follow_app' ? userPrefs.theme : widgetPrefs.themeMode;

  return {
    generatedAt: now.toISOString(),
    snapshotDate: todayKey,
    completedTasks,
    totalTasks,
    completionPercent,
    upcomingTasks,
    upcomingAcademic,
    resolvedThemeId,
    resolvedThemeMode,
  };
}

export async function syncAndroidWidgetSnapshot(
  db: NexusDatabase,
  userPrefs: UserPreferences,
  widgetPrefs: WidgetPreferences
): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return false;
  }
  try {
    const snapshot = buildWidgetSnapshot(db, userPrefs, widgetPrefs);
    const res = await NexusWidgetNative.syncWidgetSnapshot({
      snapshotJson: JSON.stringify(snapshot),
      prefsJson: JSON.stringify(widgetPrefs),
    });
    return Boolean(res?.updated);
  } catch {
    return false;
  }
}

export async function consumeAndroidWidgetLaunchAction(): Promise<WidgetLaunchAction | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    const res = await NexusWidgetNative.consumeLaunchAction();
    if (!res?.hasAction || !res.action) return null;
    if (
      res.action === 'open_task' ||
      res.action === 'quick_add_task' ||
      res.action === 'open_academics' ||
      res.action === 'open_focus' ||
      res.action === 'open_app'
    ) {
      return {
        action: res.action,
        itemId: res.itemId || undefined,
      };
    }
    return { action: 'open_app' };
  } catch {
    return null;
  }
}

export async function subscribeWidgetLaunchActions(
  onAction: (action: WidgetLaunchAction) => void
): Promise<(() => void) | null> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return null;
  }
  try {
    const handle = await NexusWidgetNative.addListener('widgetLaunchAction', (data) => {
      const action = data?.action;
      if (
        action === 'open_task' ||
        action === 'quick_add_task' ||
        action === 'open_academics' ||
        action === 'open_focus' ||
        action === 'open_app'
      ) {
        onAction({ action, itemId: data?.itemId || undefined });
      }
    });
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}

