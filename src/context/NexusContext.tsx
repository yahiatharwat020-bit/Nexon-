import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  AppNotification,
  BackupSnapshot,
  FocusSessionRecord,
  NavSection,
  NexusDatabase,
  NexusExportData,
  ReminderPreferences,
  SchedulerPreferences,
  UserPreferences,
} from '../types/nexus';
import { createId, toDateKey } from '../utils/date';
import { buildSampleDataset } from '../utils/sampleData';
import { playGentleChime } from '../utils/sound';
import {
  DEFAULT_DATABASE,
  DEFAULT_REMINDER_PREFS,
  DEFAULT_SCHEDULER_PREFS,
  DEFAULT_USER_PREFERENCES,
  loadDatabase,
  loadLocalPrefs,
  PrefKeys,
  saveDatabase,
  saveLocalPrefs,
} from '../utils/storage';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
}

export interface FocusTimerState {
  preset: 'pomodoro' | 'extended' | 'deep' | 'custom';
  mode: 'focus' | 'break';
  focusMinutes: number;
  breakMinutes: number;
  isRunning: boolean;
  remainingSeconds: number;
  targetEndMs: number | null;
  linkedTaskId: string;
  linkedCourseId: string;
  linkedProject: string;
  notes: string;
  autoBreak: boolean;
  soundEnabled: boolean;
  browserNotify: boolean;
}

interface NexusContextValue {
  db: NexusDatabase;
  loading: boolean;
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  focusedItemId: string | null;
  setFocusedItemId: (id: string | null) => void;
  navigateTo: (section: NavSection, itemId?: string | null) => void;
  globalSearchOpen: boolean;
  setGlobalSearchOpen: (open: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  schedulerPrefs: SchedulerPreferences;
  updateSchedulerPrefs: (patch: Partial<SchedulerPreferences>) => void;
  reminderPrefs: ReminderPreferences;
  updateReminderPrefs: (patch: Partial<ReminderPreferences>) => void;
  updateDb: (updater: (prev: NexusDatabase) => NexusDatabase) => void;
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  confirmState: (ConfirmOptions & { resolve: (val: boolean) => void }) | null;
  closeConfirm: (result: boolean) => void;
  hasSampleData: boolean;
  loadSampleData: () => void;
  clearSampleData: () => void;
  exportJson: () => NexusExportData;
  importJson: (payload: NexusExportData) => void;
  createBackup: (label?: string) => void;
  restoreBackup: (backupId: string) => void;
  deleteBackup: (backupId: string) => void;
  resetAllData: () => void;
  unreadNotificationsCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;
  pushNotification: (n: Omit<AppNotification, 'id' | 'createdAt' | 'read' | 'dismissed'>) => void;
  focusTimer: FocusTimerState;
  setFocusTimerConfig: (patch: Partial<FocusTimerState>) => void;
  startFocusTimer: () => void;
  pauseFocusTimer: () => void;
  resetFocusTimer: () => void;
  skipFocusPhase: () => void;
  completeFocusSessionEarly: () => void;
}

const NexusContext = createContext<NexusContextValue | null>(null);

const ACCENT_HOVER_MAP: Record<UserPreferences['accentColor'], string> = {
  '#641F35': '#50182A',
  '#7C2D12': '#62230E',
  '#1E3A5F': '#162C49',
  '#2D4F3E': '#223D30',
  '#4A304D': '#39243B',
};

export const NexusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<NexusDatabase>(DEFAULT_DATABASE);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSectionState] = useState<NavSection>(() => {
    const saved = localStorage.getItem('nexus_active_section') as NavSection | null;
    return saved || 'overview';
  });
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const sectionHistoryRef = useRef<NavSection[]>([]);
  const lastBackPressRef = useRef<number>(0);

  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadLocalPrefs(PrefKeys.USER, DEFAULT_USER_PREFERENCES)
  );
  const [schedulerPrefs, setSchedulerPrefs] = useState<SchedulerPreferences>(() =>
    loadLocalPrefs(PrefKeys.SCHEDULER, DEFAULT_SCHEDULER_PREFS)
  );
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(() =>
    loadLocalPrefs(PrefKeys.REMINDER, DEFAULT_REMINDER_PREFS)
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const setActiveSection = useCallback((nextSection: NavSection) => {
    setActiveSectionState((prev) => {
      if (prev !== nextSection) {
        sectionHistoryRef.current = [...sectionHistoryRef.current.slice(-19), prev];
      }
      return nextSection;
    });
  }, []);

  const navigateTo = useCallback(
    (section: NavSection, itemId: string | null = null) => {
      setActiveSection(section);
      setFocusedItemId(itemId);
    },
    [setActiveSection]
  );

  const [focusTimer, setFocusTimer] = useState<FocusTimerState>(() => {
    try {
      const saved = localStorage.getItem('nexus_focus_timer');
      if (saved) {
        const parsed = JSON.parse(saved) as FocusTimerState;
        if (parsed.isRunning && parsed.targetEndMs) {
          const diff = Math.max(0, Math.round((parsed.targetEndMs - Date.now()) / 1000));
          return { ...parsed, remainingSeconds: diff };
        }
        return parsed;
      }
    } catch {
      // ignore
    }
    return {
      preset: 'pomodoro',
      mode: 'focus',
      focusMinutes: 25,
      breakMinutes: 5,
      isRunning: false,
      remainingSeconds: 25 * 60,
      targetEndMs: null,
      linkedTaskId: '',
      linkedCourseId: '',
      linkedProject: '',
      notes: '',
      autoBreak: false,
      soundEnabled: true,
      browserNotify: false,
    };
  });

  // Initial IndexedDB load
  useEffect(() => {
    let mounted = true;
    loadDatabase().then((loaded) => {
      if (mounted) {
        setDb(loaded);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist active section
  useEffect(() => {
    localStorage.setItem('nexus_active_section', activeSection);
  }, [activeSection]);

  // Apply theme, accent, and font CSS tokens to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--nexus-accent', preferences.accentColor);
    root.style.setProperty('--nexus-accent-hover', ACCENT_HOVER_MAP[preferences.accentColor] || '#50182A');
    root.style.setProperty('--nexus-font', `'${preferences.fontFamily}', 'DM Sans', sans-serif`);
  }, [preferences.theme, preferences.accentColor, preferences.fontFamily]);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = createId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ ...opts, resolve });
    });
  }, []);

  const closeConfirm = useCallback(
    (result: boolean) => {
      if (confirmState) {
        confirmState.resolve(result);
        setConfirmState(null);
      }
    },
    [confirmState]
  );

  const dbSaveTimer = useRef<number | null>(null);
  const latestDbRef = useRef<NexusDatabase>(DEFAULT_DATABASE);

  useEffect(() => {
    latestDbRef.current = db;
  }, [db]);

  const flushPendingSave = useCallback(() => {
    if (dbSaveTimer.current) {
      window.clearTimeout(dbSaveTimer.current);
      dbSaveTimer.current = null;
      saveDatabase(latestDbRef.current);
    }
  }, []);

  const updateDb = useCallback((updater: (prev: NexusDatabase) => NexusDatabase) => {
    setDb((prev) => {
      const next = updater(prev);
      latestDbRef.current = next;
      if (dbSaveTimer.current) window.clearTimeout(dbSaveTimer.current);
      dbSaveTimer.current = window.setTimeout(() => {
        dbSaveTimer.current = null;
        saveDatabase(next);
      }, 120);
      return next;
    });
  }, []);

  // Flush pending IndexedDB writes when page hides or app moves to background
  useEffect(() => {
    const onHide = () => {
      flushPendingSave();
    };
    window.addEventListener('pagehide', onHide);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushPendingSave]);

  // Capacitor Android hardware back navigation & background persistence lifecycle
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const backPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (confirmState) {
        closeConfirm(false);
        return;
      }
      if (globalSearchOpen) {
        setGlobalSearchOpen(false);
        return;
      }
      if (quickAddOpen) {
        setQuickAddOpen(false);
        return;
      }

      const backEvent = new CustomEvent('nexus:back', { cancelable: true });
      const notCanceled = window.dispatchEvent(backEvent);
      if (!notCanceled) return;

      if (sectionHistoryRef.current.length > 0) {
        const previousSection = sectionHistoryRef.current.pop()!;
        setActiveSectionState(previousSection);
        setFocusedItemId(null);
        return;
      }

      if (activeSection !== 'overview') {
        setActiveSectionState('overview');
        setFocusedItemId(null);
        return;
      }

      if (canGoBack) {
        window.history.back();
        return;
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        flushPendingSave();
        CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        toast('Press back again to exit NEXUS', 'info');
      }
    });

    const statePromise = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        flushPendingSave();
      }
    });

    return () => {
      backPromise.then((h) => h.remove()).catch(() => {});
      statePromise.then((h) => h.remove()).catch(() => {});
    };
  }, [
    activeSection,
    closeConfirm,
    confirmState,
    flushPendingSave,
    globalSearchOpen,
    quickAddOpen,
    toast,
  ]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      saveLocalPrefs(PrefKeys.USER, next);
      return next;
    });
  }, []);

  const updateSchedulerPrefs = useCallback((patch: Partial<SchedulerPreferences>) => {
    setSchedulerPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveLocalPrefs(PrefKeys.SCHEDULER, next);
      return next;
    });
  }, []);

  const updateReminderPrefs = useCallback((patch: Partial<ReminderPreferences>) => {
    setReminderPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveLocalPrefs(PrefKeys.REMINDER, next);
      return next;
    });
  }, []);

  const pushNotification = useCallback(
    (n: Omit<AppNotification, 'id' | 'createdAt' | 'read' | 'dismissed'>) => {
      const item: AppNotification = {
        ...n,
        id: createId('notif'),
        createdAt: new Date().toISOString(),
        read: false,
        dismissed: false,
      };
      updateDb((prev) => ({
        ...prev,
        notifications: [item, ...prev.notifications].slice(0, 50),
      }));
    },
    [updateDb]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      updateDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },
    [updateDb]
  );

  const markAllNotificationsRead = useCallback(() => {
    updateDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, [updateDb]);

  const dismissNotification = useCallback(
    (id: string) => {
      updateDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, dismissed: true } : n)),
      }));
    },
    [updateDb]
  );

  // Sync focus timer state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('nexus_focus_timer', JSON.stringify(focusTimer));
    } catch {
      // ignore
    }
  }, [focusTimer]);

  const recordCompletedFocus = useCallback(
    (state: FocusTimerState, actualMinutes: number) => {
      if (state.mode !== 'focus' || actualMinutes < 1) return;
      const record: FocusSessionRecord = {
        id: createId('foc'),
        preset: state.preset,
        durationMinutes: state.focusMinutes,
        actualMinutes,
        mode: 'focus',
        linkedTaskId: state.linkedTaskId || undefined,
        linkedCourseId: state.linkedCourseId || undefined,
        linkedProject: state.linkedProject || undefined,
        notes: state.notes,
        completedAt: new Date().toISOString(),
        date: toDateKey(),
      };
      updateDb((prev) => ({
        ...prev,
        focusSessions: [record, ...prev.focusSessions],
      }));
    },
    [updateDb]
  );

  // Timestamp-accurate countdown tick (accurate even when browser tab was backgrounded)
  useEffect(() => {
    if (!focusTimer.isRunning || !focusTimer.targetEndMs) return;

    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.ceil((focusTimer.targetEndMs! - now) / 1000));

      if (remaining <= 0) {
        if (focusTimer.soundEnabled) playGentleChime();
        if (
          focusTimer.browserNotify &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification('NEXUS Focus Timer', {
            body:
              focusTimer.mode === 'focus'
                ? 'Focus session complete. Time for a restorative break.'
                : 'Break complete. Ready to resume focus.',
          });
        }

        if (focusTimer.mode === 'focus') {
          recordCompletedFocus(focusTimer, focusTimer.focusMinutes);
          toast(`Focus session complete (${focusTimer.focusMinutes} min logged).`, 'success');
          pushNotification({
            title: 'Focus Session Complete',
            message: `Logged ${focusTimer.focusMinutes} minutes of focused work.`,
            category: 'system',
            targetSection: 'focus',
          });
        } else {
          toast('Break complete. Ready for your next focus block.', 'info');
        }

        const nextMode = focusTimer.mode === 'focus' ? 'break' : 'focus';
        const nextSeconds =
          (nextMode === 'break' ? focusTimer.breakMinutes : focusTimer.focusMinutes) * 60;

        setFocusTimer((prev) => ({
          ...prev,
          mode: nextMode,
          isRunning: prev.autoBreak && nextMode === 'break',
          remainingSeconds: nextSeconds,
          targetEndMs: prev.autoBreak && nextMode === 'break' ? Date.now() + nextSeconds * 1000 : null,
        }));
      } else {
        setFocusTimer((prev) =>
          prev.remainingSeconds === remaining ? prev : { ...prev, remainingSeconds: remaining }
        );
      }
    };

    tick();
    const id = window.setInterval(tick, 500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [focusTimer, pushNotification, recordCompletedFocus, toast]);

  const setFocusTimerConfig = useCallback((patch: Partial<FocusTimerState>) => {
    setFocusTimer((prev) => ({ ...prev, ...patch }));
  }, []);

  const startFocusTimer = useCallback(() => {
    setFocusTimer((prev) => {
      const secs = prev.remainingSeconds > 0 ? prev.remainingSeconds : prev.focusMinutes * 60;
      return {
        ...prev,
        isRunning: true,
        remainingSeconds: secs,
        targetEndMs: Date.now() + secs * 1000,
      };
    });
  }, []);

  const pauseFocusTimer = useCallback(() => {
    setFocusTimer((prev) => {
      const rem = prev.targetEndMs
        ? Math.max(0, Math.ceil((prev.targetEndMs - Date.now()) / 1000))
        : prev.remainingSeconds;
      return { ...prev, isRunning: false, remainingSeconds: rem, targetEndMs: null };
    });
  }, []);

  const resetFocusTimer = useCallback(() => {
    setFocusTimer((prev) => {
      const secs = (prev.mode === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60;
      return { ...prev, isRunning: false, remainingSeconds: secs, targetEndMs: null };
    });
  }, []);

  const skipFocusPhase = useCallback(() => {
    setFocusTimer((prev) => {
      const nextMode = prev.mode === 'focus' ? 'break' : 'focus';
      const secs = (nextMode === 'focus' ? prev.focusMinutes : prev.breakMinutes) * 60;
      return { ...prev, mode: nextMode, isRunning: false, remainingSeconds: secs, targetEndMs: null };
    });
  }, []);

  const completeFocusSessionEarly = useCallback(() => {
    setFocusTimer((prev) => {
      const totalSec = prev.focusMinutes * 60;
      const elapsedSec = Math.max(60, totalSec - prev.remainingSeconds);
      const elapsedMin = Math.max(1, Math.round(elapsedSec / 60));
      if (prev.mode === 'focus') {
        recordCompletedFocus(prev, elapsedMin);
        toast(`Saved ${elapsedMin} minute focus session.`, 'success');
      }
      const nextMode = 'break';
      const secs = prev.breakMinutes * 60;
      return { ...prev, mode: nextMode, isRunning: false, remainingSeconds: secs, targetEndMs: null };
    });
  }, [recordCompletedFocus, toast]);

  // In-app reminder scanner (once on load & every 5 minutes)
  const reminderScanDone = useRef(false);
  useEffect(() => {
    if (loading || !reminderPrefs.enabled || reminderScanDone.current) return;
    reminderScanDone.current = true;
    const today = toDateKey();
    const existingKeys = new Set(db.notifications.map((n) => `${n.title}|${n.message}`));
    const generated: AppNotification[] = [];

    if (reminderPrefs.taskReminders) {
      const dueToday = db.tasks.filter((t) => !t.completed && t.dueDate === today);
      if (dueToday.length > 0) {
        const msg = `You have ${dueToday.length} task${dueToday.length > 1 ? 's' : ''} scheduled for today.`;
        if (!existingKeys.has(`Tasks Due Today|${msg}`)) {
          generated.push({
            id: createId('rem'),
            title: 'Tasks Due Today',
            message: msg,
            category: 'task',
            createdAt: new Date().toISOString(),
            read: false,
            dismissed: false,
            targetSection: 'tasks',
          });
        }
      }
    }

    if (reminderPrefs.examReminders) {
      const upcomingExams = db.assessments.filter(
        (a) =>
          (a.type === 'midterm' || a.type === 'final' || a.type === 'oral' || a.type === 'practical') &&
          a.status !== 'graded' &&
          a.dueDate >= today
      );
      for (const ex of upcomingExams.slice(0, 2)) {
        const msg = `${ex.title} is scheduled on ${ex.dueDate}.`;
        if (!existingKeys.has(`Upcoming Assessment|${msg}`)) {
          generated.push({
            id: createId('rem'),
            title: 'Upcoming Assessment',
            message: msg,
            category: 'exam',
            createdAt: new Date().toISOString(),
            read: false,
            dismissed: false,
            targetSection: 'academics',
          });
        }
      }
    }

    if (generated.length > 0) {
      updateDb((prev) => ({
        ...prev,
        notifications: [...generated, ...prev.notifications].slice(0, 50),
      }));
    }
  }, [loading, db.tasks, db.assessments, db.notifications, reminderPrefs, updateDb]);

  const hasSampleData = useMemo(() => {
    return (
      db.tasks.some((x) => x.isSample) ||
      db.courses.some((x) => x.isSample) ||
      db.habits.some((x) => x.isSample) ||
      db.notes.some((x) => x.isSample) ||
      db.studySessions.some((x) => x.isSample) ||
      db.calendarEvents.some((x) => x.isSample) ||
      db.goals.some((x) => x.isSample)
    );
  }, [db]);

  const loadSampleData = useCallback(() => {
    const sample = buildSampleDataset();
    updateDb((prev) => ({
      ...prev,
      academicYears: [...prev.academicYears.filter((i) => !i.isSample), ...(sample.academicYears || [])],
      semesters: [...prev.semesters.filter((i) => !i.isSample), ...(sample.semesters || [])],
      courses: [...prev.courses.filter((i) => !i.isSample), ...(sample.courses || [])],
      syllabusTopics: [...prev.syllabusTopics.filter((i) => !i.isSample), ...(sample.syllabusTopics || [])],
      revisions: [...prev.revisions.filter((i) => !i.isSample), ...(sample.revisions || [])],
      assessments: [...prev.assessments.filter((i) => !i.isSample), ...(sample.assessments || [])],
      tasks: [...prev.tasks.filter((i) => !i.isSample), ...(sample.tasks || [])],
      studySessions: [...prev.studySessions.filter((i) => !i.isSample), ...(sample.studySessions || [])],
      focusSessions: [...prev.focusSessions.filter((i) => !i.isSample), ...(sample.focusSessions || [])],
      habits: [...prev.habits.filter((i) => !i.isSample), ...(sample.habits || [])],
      habitLogs: [...prev.habitLogs.filter((i) => !i.habitId.includes('sample')), ...(sample.habitLogs || [])],
      worshipLogs: [...prev.worshipLogs.filter((i) => !i.isSample), ...(sample.worshipLogs || [])],
      quranLogs: [...prev.quranLogs.filter((i) => !i.isSample), ...(sample.quranLogs || [])],
      notes: [...prev.notes.filter((i) => !i.isSample), ...(sample.notes || [])],
      calendarEvents: [...prev.calendarEvents.filter((i) => !i.isSample), ...(sample.calendarEvents || [])],
      goals: [...prev.goals.filter((i) => !i.isSample), ...(sample.goals || [])],
    }));
    toast('Labeled sample data loaded. You can clear it anytime in Settings or the top banner.', 'success');
  }, [updateDb, toast]);

  const clearSampleData = useCallback(() => {
    updateDb((prev) => ({
      ...prev,
      academicYears: prev.academicYears.filter((i) => !i.isSample),
      semesters: prev.semesters.filter((i) => !i.isSample),
      courses: prev.courses.filter((i) => !i.isSample),
      syllabusTopics: prev.syllabusTopics.filter((i) => !i.isSample),
      revisions: prev.revisions.filter((i) => !i.isSample),
      assessments: prev.assessments.filter((i) => !i.isSample),
      tasks: prev.tasks.filter((i) => !i.isSample),
      studySessions: prev.studySessions.filter((i) => !i.isSample),
      focusSessions: prev.focusSessions.filter((i) => !i.isSample),
      habits: prev.habits.filter((i) => !i.isSample),
      habitLogs: prev.habitLogs.filter((i) => !i.habitId.includes('sample')),
      worshipLogs: prev.worshipLogs.filter((i) => !i.isSample),
      quranLogs: prev.quranLogs.filter((i) => !i.isSample),
      notes: prev.notes.filter((i) => !i.isSample),
      calendarEvents: prev.calendarEvents.filter((i) => !i.isSample),
      goals: prev.goals.filter((i) => !i.isSample),
    }));
    toast('Sample data removed cleanly.', 'info');
  }, [updateDb, toast]);

  const exportJson = useCallback((): NexusExportData => {
    const nowIso = new Date().toISOString();
    updatePreferences({ lastBackupAt: nowIso });
    const { backups: _omit, ...restDb } = db;
    return {
      version: 1,
      app: 'NEXUS',
      exportedAt: nowIso,
      database: restDb,
      preferences: { ...preferences, lastBackupAt: nowIso },
      schedulerPrefs,
      reminderPrefs,
    };
  }, [db, preferences, schedulerPrefs, reminderPrefs, updatePreferences]);

  const importJson = useCallback(
    (payload: NexusExportData) => {
      updateDb((prev) => ({
        ...payload.database,
        backups: prev.backups,
      }));
      updatePreferences(payload.preferences);
      updateSchedulerPrefs(payload.schedulerPrefs);
      updateReminderPrefs(payload.reminderPrefs);
      toast('Workspace imported and restored successfully.', 'success');
    },
    [updateDb, updatePreferences, updateSchedulerPrefs, updateReminderPrefs, toast]
  );

  const createBackup = useCallback(
    (label?: string) => {
      const nowIso = new Date().toISOString();
      const payload = exportJson();
      const snapshot: BackupSnapshot = {
        id: createId('bak'),
        label: label || `Manual Backup (${new Date().toLocaleString('en-US')})`,
        createdAt: nowIso,
        payload,
      };
      updateDb((prev) => ({
        ...prev,
        backups: [snapshot, ...prev.backups].slice(0, 12),
      }));
      updatePreferences({ lastBackupAt: nowIso });
      toast('Local backup snapshot created.', 'success');
    },
    [exportJson, updateDb, updatePreferences, toast]
  );

  const restoreBackup = useCallback(
    (backupId: string) => {
      const snap = db.backups.find((b) => b.id === backupId);
      if (!snap) return;
      importJson(snap.payload);
    },
    [db.backups, importJson]
  );

  const deleteBackup = useCallback(
    (backupId: string) => {
      updateDb((prev) => ({
        ...prev,
        backups: prev.backups.filter((b) => b.id !== backupId),
      }));
      toast('Backup snapshot deleted.', 'info');
    },
    [updateDb, toast]
  );

  const resetAllData = useCallback(() => {
    setDb(DEFAULT_DATABASE);
    saveDatabase(DEFAULT_DATABASE);
    toast('All workspace data has been cleared.', 'info');
  }, [toast]);

  const unreadNotificationsCount = useMemo(
    () => db.notifications.filter((n) => !n.dismissed && !n.read).length,
    [db.notifications]
  );

  const value: NexusContextValue = {
    db,
    loading,
    activeSection,
    setActiveSection,
    focusedItemId,
    setFocusedItemId,
    navigateTo,
    globalSearchOpen,
    setGlobalSearchOpen,
    quickAddOpen,
    setQuickAddOpen,
    preferences,
    updatePreferences,
    schedulerPrefs,
    updateSchedulerPrefs,
    reminderPrefs,
    updateReminderPrefs,
    updateDb,
    toast,
    toasts,
    dismissToast,
    confirm,
    confirmState,
    closeConfirm,
    hasSampleData,
    loadSampleData,
    clearSampleData,
    exportJson,
    importJson,
    createBackup,
    restoreBackup,
    deleteBackup,
    resetAllData,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    pushNotification,
    focusTimer,
    setFocusTimerConfig,
    startFocusTimer,
    pauseFocusTimer,
    resetFocusTimer,
    skipFocusPhase,
    completeFocusSessionEarly,
  };

  return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
};

export function useNexus(): NexusContextValue {
  const ctx = useContext(NexusContext);
  if (!ctx) throw new Error('useNexus must be used within NexusProvider');
  return ctx;
}
