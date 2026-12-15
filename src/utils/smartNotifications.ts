import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type {
  AcademicReminderConfig,
  Assessment,
  CalendarEvent,
  EventReminderConfig,
  NavSection,
  NexusDatabase,
  ReminderPreferences,
  TaskItem,
  TaskReminderConfig,
} from '../types/nexus';
import { addDays, parseDateKey, toDateKey } from './date';
import {
  getExactAlarmPermission,
  getFocusNotificationPermission,
} from './focusNotifications';

export const SMART_TASK_CHANNEL_ID = 'nexus_task_reminders';
export const SMART_ACADEMIC_CHANNEL_ID = 'nexus_academic_reminders';
export const SMART_CALENDAR_CHANNEL_ID = 'nexus_calendar_reminders';

const SMART_SCHEDULED_IDS_KEY = 'nexus_smart_scheduled_ids_v1';
const SMART_DELIVERED_KEYS_KEY = 'nexus_smart_delivered_keys_v1';
const MAX_SCHEDULED_NOTIFICATIONS = 48;
const MAX_HORIZON_DAYS = 30;

export const DEFAULT_TASK_REMINDER: TaskReminderConfig = {
  enabled: true,
  atScheduledTime: true,
  beforeStartMinutes: null,
  beforeDeadlineMinutes: 30,
  customMinutesBefore: [],
  customDateTime: '',
  recurringReminders: true,
};

export const DEFAULT_ACADEMIC_REMINDER: AcademicReminderConfig = {
  enabled: true,
  daysBefore: [7, 5, 3, 1, 0],
  eventDayTime: '08:30',
  customMinutesBefore: [],
  customDateTimes: [],
};

export const DEFAULT_EVENT_REMINDER: EventReminderConfig = {
  enabled: true,
  offsetsMinutes: [15],
  customDateTimes: [],
};

export interface ScheduledReminderItem {
  notificationId: number;
  sourceKey: string;
  sourceType: 'task' | 'assessment' | 'event';
  itemId: string;
  targetSection: NavSection;
  category: 'task' | 'exam' | 'event';
  channelId: string;
  title: string;
  body: string;
  triggerAtMs: number;
  dueLabel: string;
}

export interface SmartNotificationSyncResult {
  upcoming: ScheduledReminderItem[];
  scheduledCount: number;
  exactAllowed: boolean;
  permissionGranted: boolean;
}

let smartChannelsEnsured = false;

/**
 * Deterministic positive 32-bit notification ID safely outside Focus Timer range (91000..91099).
 */
export function hashReminderNotificationId(sourceKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < sourceKey.length; i++) {
    hash ^= sourceKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) % 1_900_000_000;
  return 100_000 + normalized;
}

export function parseLocalDateTimeMs(dateStr: string, timeStr = '09:00'): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '09:00';
  const [hh, mm] = safeTime.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  const ms = dt.getTime();
  return Number.isNaN(ms) ? null : ms;
}

export function parseDateTimeLocalInputMs(dtLocal: string): number | null {
  if (!dtLocal || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dtLocal)) return null;
  const [datePart, timePart] = dtLocal.split('T');
  return parseLocalDateTimeMs(datePart, timePart);
}

export function formatLeadOffset(minutes: number): string {
  if (minutes <= 0) return 'now';
  if (minutes < 60) return `${minutes} min remaining`;
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return `${days} ${days === 1 ? 'day' : 'days'} remaining`;
  }
  const hrs = Math.round((minutes / 60) * 10) / 10;
  return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} remaining`;
}

function getNextTaskOccurrenceDate(task: TaskItem, todayKey: string): string {
  const baseDate = task.dueDate || task.startDate;
  if (!baseDate) return '';
  if (task.recurrence === 'none' || baseDate >= todayKey) return baseDate;

  let cursor = baseDate;
  for (let i = 0; i < 60; i++) {
    if (cursor >= todayKey) return cursor;
    if (task.recurrence === 'daily') {
      cursor = addDays(cursor, 1);
    } else if (task.recurrence === 'weekly') {
      cursor = addDays(cursor, 7);
    } else if (task.recurrence === 'monthly') {
      const dt = parseDateKey(cursor);
      dt.setMonth(dt.getMonth() + 1);
      cursor = toDateKey(dt);
    } else {
      break;
    }
  }
  return cursor;
}

export function buildTaskReminders(
  task: TaskItem,
  prefs: ReminderPreferences,
  nowMs: number,
  horizonEndMs: number
): ScheduledReminderItem[] {
  if (task.completed || !prefs.enabled || !prefs.taskReminders) return [];

  const cfg: TaskReminderConfig = task.reminder
    ? task.reminder
    : {
        enabled: true,
        atScheduledTime: Boolean(task.dueDate && (task.dueTime || task.startTime)),
        beforeStartMinutes: null,
        beforeDeadlineMinutes: task.dueDate && task.dueTime ? prefs.leadMinutes : null,
        customMinutesBefore: [],
        customDateTime: '',
        recurringReminders: task.recurrence !== 'none',
      };

  if (!cfg.enabled) return [];

  const todayKey = toDateKey(new Date(nowMs));
  const useRecurrence = task.recurrence !== 'none' && cfg.recurringReminders !== false;
  const effectiveDueDate = useRecurrence
    ? getNextTaskOccurrenceDate(task, todayKey)
    : task.dueDate;
  const effectiveStartDate =
    useRecurrence && task.startDate && task.startDate < todayKey
      ? effectiveDueDate || todayKey
      : task.startDate || effectiveDueDate;

  const startTime = task.startTime || task.dueTime || '09:00';
  const dueTime = task.dueTime || task.startTime || '09:00';
  const startMs = effectiveStartDate ? parseLocalDateTimeMs(effectiveStartDate, startTime) : null;
  const deadlineMs = effectiveDueDate ? parseLocalDateTimeMs(effectiveDueDate, dueTime) : null;

  const items: ScheduledReminderItem[] = [];
  const seenTriggers = new Set<string>();

  const pushTrigger = (triggerMs: number | null, suffix: string, body: string) => {
    if (triggerMs === null) return;
    if (triggerMs <= nowMs - 30_000 || triggerMs > horizonEndMs) return;
    const dedup = `${suffix}_${Math.round(triggerMs / 60_000)}`;
    if (seenTriggers.has(dedup)) return;
    seenTriggers.add(dedup);
    const sourceKey = `task:${task.id}:${suffix}:${effectiveDueDate || effectiveStartDate || 'custom'}`;
    items.push({
      notificationId: hashReminderNotificationId(sourceKey),
      sourceKey,
      sourceType: 'task',
      itemId: task.id,
      targetSection: 'tasks',
      category: 'task',
      channelId: SMART_TASK_CHANNEL_ID,
      title: `Task Reminder: ${task.title}`,
      body,
      triggerAtMs: Math.max(nowMs + 1000, triggerMs),
      dueLabel: effectiveDueDate ? `${effectiveDueDate}${task.dueTime ? ` · ${task.dueTime}` : ''}` : 'Custom reminder',
    });
  };

  if (cfg.atScheduledTime && deadlineMs !== null) {
    const timeText = task.dueTime || task.startTime || '09:00';
    pushTrigger(
      deadlineMs,
      'exact',
      `${task.title} is scheduled now (${timeText}).`
    );
  }

  if (cfg.beforeStartMinutes && cfg.beforeStartMinutes > 0 && startMs !== null) {
    pushTrigger(
      startMs - cfg.beforeStartMinutes * 60_000,
      `start_${cfg.beforeStartMinutes}`,
      `${task.title} starts in ${cfg.beforeStartMinutes} min (${startTime}).`
    );
  }

  if (cfg.beforeDeadlineMinutes && cfg.beforeDeadlineMinutes > 0 && deadlineMs !== null) {
    pushTrigger(
      deadlineMs - cfg.beforeDeadlineMinutes * 60_000,
      `deadline_${cfg.beforeDeadlineMinutes}`,
      `${task.title} — ${formatLeadOffset(cfg.beforeDeadlineMinutes)}.`
    );
  }

  for (const customMin of cfg.customMinutesBefore || []) {
    if (customMin > 0 && deadlineMs !== null) {
      pushTrigger(
        deadlineMs - customMin * 60_000,
        `custom_${customMin}`,
        `${task.title} — ${formatLeadOffset(customMin)}.`
      );
    }
  }

  if (cfg.customDateTime) {
    const customMs = parseDateTimeLocalInputMs(cfg.customDateTime);
    if (customMs !== null) {
      pushTrigger(
        customMs,
        `dt_${cfg.customDateTime}`,
        `${task.title} — custom scheduled reminder.`
      );
    }
  }

  return items;
}

export function buildAcademicReminders(
  assessment: Assessment,
  courseCodeOrName: string,
  prefs: ReminderPreferences,
  nowMs: number,
  horizonEndMs: number
): ScheduledReminderItem[] {
  if (
    !prefs.enabled ||
    !prefs.examReminders ||
    assessment.status === 'graded' ||
    assessment.status === 'submitted' ||
    !assessment.dueDate
  ) {
    return [];
  }

  const cfg: AcademicReminderConfig = assessment.reminder
    ? assessment.reminder
    : {
        enabled: true,
        daysBefore: [7, 5, 3, 1, 0],
        eventDayTime: assessment.dueTime || '08:30',
        customMinutesBefore: [],
        customDateTimes: [],
      };

  if (!cfg.enabled) return [];

  const items: ScheduledReminderItem[] = [];
  const seen = new Set<string>();
  const eventDayTime = cfg.eventDayTime || assessment.dueTime || '08:30';
  const exactEventMs = parseLocalDateTimeMs(assessment.dueDate, assessment.dueTime || eventDayTime);

  const pushAcademic = (triggerMs: number | null, suffix: string, body: string) => {
    if (triggerMs === null || triggerMs <= nowMs - 30_000 || triggerMs > horizonEndMs) return;
    const key = `${suffix}_${Math.round(triggerMs / 60_000)}`;
    if (seen.has(key)) return;
    seen.add(key);
    const sourceKey = `assess:${assessment.id}:${suffix}:${assessment.dueDate}`;
    items.push({
      notificationId: hashReminderNotificationId(sourceKey),
      sourceKey,
      sourceType: 'assessment',
      itemId: assessment.id,
      targetSection: 'academics',
      category: 'exam',
      channelId: SMART_ACADEMIC_CHANNEL_ID,
      title: courseCodeOrName
        ? `${courseCodeOrName}: ${assessment.title}`
        : assessment.title,
      body,
      triggerAtMs: Math.max(nowMs + 1000, triggerMs),
      dueLabel: `${assessment.dueDate}${assessment.dueTime ? ` · ${assessment.dueTime}` : ''}`,
    });
  };

  for (const days of cfg.daysBefore || []) {
    if (days < 0) continue;
    const targetDate = addDays(assessment.dueDate, -days);
    const triggerMs = parseLocalDateTimeMs(targetDate, eventDayTime);
    const remainingText =
      days === 0
        ? `${assessment.title} — Today (${assessment.dueTime || eventDayTime})!`
        : days === 1
          ? `${assessment.title} — 1 day remaining.`
          : `${assessment.title} — ${days} days remaining.`;
    pushAcademic(triggerMs, `day_${days}`, remainingText);
  }

  for (const mins of cfg.customMinutesBefore || []) {
    if (mins > 0 && exactEventMs !== null) {
      pushAcademic(
        exactEventMs - mins * 60_000,
        `min_${mins}`,
        `${assessment.title} — ${formatLeadOffset(mins)}.`
      );
    }
  }

  for (const dtStr of cfg.customDateTimes || []) {
    const dtMs = parseDateTimeLocalInputMs(dtStr);
    if (dtMs !== null) {
      pushAcademic(
        dtMs,
        `dt_${dtStr}`,
        `${assessment.title} — Scheduled academic reminder (${assessment.dueDate}).`
      );
    }
  }

  return items;
}

export function buildCalendarEventReminders(
  ev: CalendarEvent,
  prefs: ReminderPreferences,
  nowMs: number,
  horizonEndMs: number
): ScheduledReminderItem[] {
  if (!prefs.enabled || !prefs.eventReminders || !ev.date) return [];

  const cfg: EventReminderConfig = ev.reminder
    ? ev.reminder
    : {
        enabled: true,
        offsetsMinutes: [prefs.leadMinutes > 0 ? prefs.leadMinutes : 15],
        customDateTimes: [],
      };

  if (!cfg.enabled) return [];

  const startMs = parseLocalDateTimeMs(ev.date, ev.startTime || '09:00');
  if (startMs === null) return [];

  const items: ScheduledReminderItem[] = [];
  const seen = new Set<string>();

  const pushEvent = (triggerMs: number | null, suffix: string, body: string) => {
    if (triggerMs === null || triggerMs <= nowMs - 30_000 || triggerMs > horizonEndMs) return;
    const dedup = `${suffix}_${Math.round(triggerMs / 60_000)}`;
    if (seen.has(dedup)) return;
    seen.add(dedup);
    const sourceKey = `event:${ev.id}:${suffix}:${ev.date}`;
    items.push({
      notificationId: hashReminderNotificationId(sourceKey),
      sourceKey,
      sourceType: 'event',
      itemId: ev.id,
      targetSection: 'calendar',
      category: 'event',
      channelId: SMART_CALENDAR_CHANNEL_ID,
      title: `Calendar Event: ${ev.title}`,
      body,
      triggerAtMs: Math.max(nowMs + 1000, triggerMs),
      dueLabel: `${ev.date}${ev.startTime ? ` · ${ev.startTime}` : ''}`,
    });
  };

  for (const offset of cfg.offsetsMinutes || []) {
    if (offset < 0) continue;
    const body =
      offset === 0
        ? `${ev.title} starts now (${ev.startTime || '09:00'})${ev.location ? ` at ${ev.location}` : ''}.`
        : `${ev.title} — ${formatLeadOffset(offset)}${ev.location ? ` (${ev.location})` : ''}.`;
    pushEvent(startMs - offset * 60_000, `off_${offset}`, body);
  }

  for (const dtStr of cfg.customDateTimes || []) {
    const dtMs = parseDateTimeLocalInputMs(dtStr);
    if (dtMs !== null) {
      pushEvent(
        dtMs,
        `dt_${dtStr}`,
        `${ev.title} (${ev.date}${ev.startTime ? ` ${ev.startTime}` : ''}).`
      );
    }
  }

  return items;
}

export function buildAllUpcomingReminders(
  db: NexusDatabase,
  prefs: ReminderPreferences,
  nowMs = Date.now()
): ScheduledReminderItem[] {
  if (!prefs.enabled) return [];

  const horizonEndMs = nowMs + MAX_HORIZON_DAYS * 86_400_000;
  const all: ScheduledReminderItem[] = [];

  for (const task of db.tasks) {
    all.push(...buildTaskReminders(task, prefs, nowMs, horizonEndMs));
  }

  for (const assessment of db.assessments) {
    const course = db.courses.find((c) => c.id === assessment.courseId);
    all.push(
      ...buildAcademicReminders(
        assessment,
        course?.code || course?.name || '',
        prefs,
        nowMs,
        horizonEndMs
      )
    );
  }

  for (const ev of db.calendarEvents) {
    all.push(...buildCalendarEventReminders(ev, prefs, nowMs, horizonEndMs));
  }

  // Deduplicate by notificationId and sort chronologically
  const uniqueMap = new Map<number, ScheduledReminderItem>();
  for (const item of all) {
    const prev = uniqueMap.get(item.notificationId);
    if (!prev || item.triggerAtMs < prev.triggerAtMs) {
      uniqueMap.set(item.notificationId, item);
    }
  }

  return Array.from(uniqueMap.values()).sort((a, b) => a.triggerAtMs - b.triggerAtMs);
}

export async function ensureSmartNotificationChannels(): Promise<void> {
  if (smartChannelsEnsured || !Capacitor.isNativePlatform()) return;
  if (Capacitor.getPlatform() !== 'android') {
    smartChannelsEnsured = true;
    return;
  }

  try {
    await LocalNotifications.createChannel({
      id: SMART_TASK_CHANNEL_ID,
      name: 'NEXUS Task Reminders',
      description: 'Scheduled task start, deadline, and recurring reminders',
      importance: 4,
      visibility: 1,
      lights: true,
      lightColor: '#641F35',
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: SMART_ACADEMIC_CHANNEL_ID,
      name: 'NEXUS Academic & Exam Alerts',
      description: 'Advance reminders for exams, oral exams, labs, and project deadlines',
      importance: 5,
      visibility: 1,
      lights: true,
      lightColor: '#641F35',
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: SMART_CALENDAR_CHANNEL_ID,
      name: 'NEXUS Calendar Events',
      description: 'Reminders for scheduled calendar events',
      importance: 4,
      visibility: 1,
      lights: true,
      lightColor: '#641F35',
      vibration: true,
    });
    smartChannelsEnsured = true;
  } catch {
    // Ignore channel setup issues on unsupported Android versions
  }
}

function loadPreviousSmartIds(): number[] {
  try {
    const raw = localStorage.getItem(SMART_SCHEDULED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

function savePreviousSmartIds(ids: number[]): void {
  try {
    localStorage.setItem(SMART_SCHEDULED_IDS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getDeliveredReminderKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(SMART_DELIVERED_KEYS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markReminderKeyDelivered(sourceKey: string): void {
  try {
    const set = getDeliveredReminderKeys();
    set.add(sourceKey);
    const trimmed = Array.from(set).slice(-300);
    localStorage.setItem(SMART_DELIVERED_KEYS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export async function cancelAllSmartNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    savePreviousSmartIds([]);
    return;
  }
  try {
    const toCancel = new Set<number>(loadPreviousSmartIds());
    const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
    for (const p of pending.notifications || []) {
      const src = (p.extra as Record<string, unknown> | undefined)?.source;
      if (src === 'nexus_smart_reminder') {
        toCancel.add(p.id);
      }
    }
    if (toCancel.size > 0) {
      await LocalNotifications.cancel({
        notifications: Array.from(toCancel).map((id) => ({ id })),
      });
    }
  } catch {
    // ignore
  }
  savePreviousSmartIds([]);
}

export async function syncSmartNotifications(
  db: NexusDatabase,
  prefs: ReminderPreferences
): Promise<SmartNotificationSyncResult> {
  const nowMs = Date.now();
  const upcoming = buildAllUpcomingReminders(db, prefs, nowMs);
  const perm = await getFocusNotificationPermission();
  const exactPerm = await getExactAlarmPermission();
  const permissionGranted = perm === 'granted';
  const exactAllowed = exactPerm === 'granted';

  if (!Capacitor.isNativePlatform()) {
    return {
      upcoming,
      scheduledCount: 0,
      exactAllowed,
      permissionGranted,
    };
  }

  if (!prefs.enabled || !permissionGranted) {
    await cancelAllSmartNotifications();
    return {
      upcoming,
      scheduledCount: 0,
      exactAllowed,
      permissionGranted,
    };
  }

  await ensureSmartNotificationChannels();

  // Cancel all previously scheduled smart reminders before scheduling the current batch
  await cancelAllSmartNotifications();

  const batch = upcoming.slice(0, MAX_SCHEDULED_NOTIFICATIONS);
  if (batch.length === 0) {
    return {
      upcoming,
      scheduledCount: 0,
      exactAllowed,
      permissionGranted,
    };
  }

  const notifications: LocalNotificationSchema[] = batch.map((item) => ({
    id: item.notificationId,
    title: item.title,
    body: item.body,
    channelId: item.channelId,
    schedule: {
      at: new Date(item.triggerAtMs),
      allowWhileIdle: true,
    },
    autoCancel: true,
    foreground: true,
    isExactNotification: exactAllowed,
    extra: {
      source: 'nexus_smart_reminder',
      sourceKey: item.sourceKey,
      sourceType: item.sourceType,
      itemId: item.itemId,
      targetSection: item.targetSection,
      category: item.category,
    },
  }));

  try {
    await LocalNotifications.schedule({ notifications });
    savePreviousSmartIds(batch.map((b) => b.notificationId));
    return {
      upcoming,
      scheduledCount: batch.length,
      exactAllowed,
      permissionGranted,
    };
  } catch {
    return {
      upcoming,
      scheduledCount: 0,
      exactAllowed,
      permissionGranted,
    };
  }
}
