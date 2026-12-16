import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  AppNotification,
  BackupSnapshot,
  ColorThemeId,
  FocusSessionRecord,
  NavSection,
  NexusDatabase,
  NexusExportData,
  ReminderPreferences,
  SchedulerPreferences,
  UserPreferences,
  WidgetPreferences,
} from '../types/nexus';
import { createId, toDateKey } from '../utils/date';
import {
  DeepFocusPreferences,
  DeepFocusStatus,
  disableNativeDeepFocus,
  enableNativeDeepFocus,
  getDeepFocusStatus,
  getUnsupportedDeepFocusStatus,
  isAndroidNativeDeepFocusAvailable,
  loadDeepFocusPreferences,
  openDeepFocusPolicyAccessSettings,
  saveDeepFocusPreferences,
} from '../utils/deepFocus';
import {
  clampDailyGoal,
  DailyFocusCounterState,
  evaluateMidnightRollover,
  getDisplayedDailyFocusCount,
  loadDailyCounterState,
  MidnightPromptInfo,
  resolveMidnightContinue,
  resolveMidnightStartNewDay,
  saveDailyCounterState,
} from '../utils/focusDailyCounter';
import {
  cancelFocusCompletionNotification,
  ensureFocusNotificationChannel,
  ExactAlarmPermissionState,
  getExactAlarmPermission,
  getFocusCompletionCopy,
  getFocusNotificationPermission,
  NotificationPermissionState,
  openExactAlarmSettings,
  requestFocusNotificationPermission,
  scheduleFocusCompletionNotification,
  sendTestFocusNotification,
  showWebCompletionNotification,
} from '../utils/focusNotifications';
import {
  computePhaseCompletionTransition,
  computeRemainingSeconds,
  FocusTimerMode,
  FocusTimerState,
  getPhaseDurationMinutes,
  hydrateFocusTimerState,
} from '../utils/focusTimerUtils';
import {
  consumePendingNativeFocusCompletion,
  dismissNativeFocusAlarm,
  getNativeFocusTimerSnapshot,
  isAndroidNativeFocusTimerAvailable,
  NativeFocusTimerSnapshot,
  pauseNativeFocusTimerService,
  resetNativeFocusTimerService,
  startNativeFocusTimerService,
  subscribeNativeFocusTimerChanges,
} from '../utils/nativeFocusTimer';
import { buildSampleDataset } from '../utils/sampleData';
import {
  buildAllUpcomingReminders,
  getDeliveredReminderKeys,
  markReminderKeyDelivered,
  ScheduledReminderItem,
  syncSmartNotifications,
} from '../utils/smartNotifications';
import {
  playAlarmPattern,
  startRepeatingAlarm,
  stopActiveAlarm,
  unlockAudioContext,
} from '../utils/sound';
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
import {
  applyNexusThemeToRoot,
  DEFAULT_COLOR_THEME_ID,
  resolveColorThemeId,
} from '../utils/themes';
import {
  consumeAndroidWidgetLaunchAction,
  loadWidgetPreferences,
  saveWidgetPreferences,
  subscribeWidgetLaunchActions,
  syncAndroidWidgetSnapshot,
  WidgetLaunchAction,
} from '../utils/widgetSync';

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

export type { FocusTimerMode, FocusTimerState };

export interface AlarmRingingState {
  active: boolean;
  mode: FocusTimerMode | null;
  title: string;
  body: string;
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
  previewColorTheme: ColorThemeId | null;
  setPreviewColorTheme: (themeId: ColorThemeId | null) => void;
  restoreDefaultTheme: () => void;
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
  clearNotificationHistory: () => void;
  pushNotification: (n: Omit<AppNotification, 'id' | 'createdAt' | 'read' | 'dismissed'>) => void;
  upcomingReminders: ScheduledReminderItem[];
  smartSyncStatus: { scheduledCount: number; exactAllowed: boolean; permissionGranted: boolean };
  syncSmartRemindersNow: () => Promise<void>;
  requestReminderPermissions: () => Promise<boolean>;
  widgetPrefs: WidgetPreferences;
  updateWidgetPrefs: (patch: Partial<WidgetPreferences>) => void;
  syncWidgetNow: () => Promise<boolean>;
  focusTimer: FocusTimerState;
  setFocusTimerConfig: (patch: Partial<FocusTimerState>) => void;
  switchFocusMode: (mode: FocusTimerMode) => void;
  startFocusTimer: (overrides?: {
    focusMinutes?: number;
    shortBreakMinutes?: number;
    longBreakMinutes?: number;
    preset?: FocusTimerState['preset'];
    mode?: FocusTimerMode;
  }) => void;
  pauseFocusTimer: () => void;
  resetFocusTimer: () => void;
  restartCurrentFocusSession: () => void;
  skipFocusPhase: () => void;
  completeFocusSessionEarly: () => void;
  alarmRinging: AlarmRingingState;
  dismissAlarm: () => void;
  dailyFocusSessionsCount: number;
  dailyFocusGoalSessions: number;
  setDailyFocusGoal: (goal: number) => void;
  midnightPrompt: MidnightPromptInfo | null;
  resolveMidnightPrompt: (choice: 'continue' | 'start_new_day') => void;
  notificationPermission: NotificationPermissionState;
  exactAlarmPermission: ExactAlarmPermissionState;
  refreshNotificationPermissions: () => Promise<NotificationPermissionState>;
  enableTimerNotifications: () => Promise<boolean>;
  disableTimerNotifications: () => Promise<void>;
  sendTestNotificationAction: () => Promise<{ ok: boolean; message: string }>;
  openAndroidExactAlarmSettings: () => Promise<void>;
  deepFocusStatus: DeepFocusStatus;
  deepFocusPrefs: DeepFocusPreferences;
  updateDeepFocusPrefs: (patch: Partial<DeepFocusPreferences>) => void;
  refreshDeepFocusStatus: () => Promise<DeepFocusStatus>;
  openDeepFocusPolicySettings: () => Promise<boolean>;
  activateDeepFocus: (opts?: { silentIfUnavailable?: boolean }) => Promise<{
    ok: boolean;
    needsPermission?: boolean;
  }>;
  deactivateDeepFocus: (opts?: { reason?: 'manual' | 'timer_complete' | 'session_ended' | 'emergency_exit' }) => Promise<void>;
  emergencyExitDeepFocus: () => Promise<void>;
}

const NexusContext = createContext<NexusContextValue | null>(null);

const HANDLED_COMPLETIONS_STORAGE_KEY = 'nexus_handled_focus_completions_v1';

function loadHandledCompletionSet(seedMs?: number | null): Set<number> {
  const set = new Set<number>();
  try {
    const raw = localStorage.getItem(HANDLED_COMPLETIONS_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (typeof item === 'number' && Number.isFinite(item) && item > 0) {
            set.add(item);
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  if (typeof seedMs === 'number' && Number.isFinite(seedMs) && seedMs > 0) {
    set.add(seedMs);
  }
  return set;
}

function saveHandledCompletionSet(set: Set<number>): void {
  try {
    const trimmed = Array.from(set).slice(-20);
    localStorage.setItem(HANDLED_COMPLETIONS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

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
        const parsed = JSON.parse(saved) as Partial<FocusTimerState>;
        return hydrateFocusTimerState(parsed);
      }
    } catch {
      // ignore
    }
    return hydrateFocusTimerState(null);
  });

  const [alarmRinging, setAlarmRinging] = useState<AlarmRingingState>({
    active: false,
    mode: null,
    title: '',
    body: '',
  });
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>('prompt');
  const [exactAlarmPermission, setExactAlarmPermission] =
    useState<ExactAlarmPermissionState>('granted');

  const [previewColorTheme, setPreviewColorTheme] = useState<ColorThemeId | null>(null);
  const [widgetPrefs, setWidgetPrefs] = useState<WidgetPreferences>(() => loadWidgetPreferences());
  const [upcomingReminders, setUpcomingReminders] = useState<ScheduledReminderItem[]>([]);
  const [smartSyncStatus, setSmartSyncStatus] = useState<{
    scheduledCount: number;
    exactAllowed: boolean;
    permissionGranted: boolean;
  }>({ scheduledCount: 0, exactAllowed: true, permissionGranted: false });
  const [deepFocusStatus, setDeepFocusStatus] = useState<DeepFocusStatus>(() =>
    getUnsupportedDeepFocusStatus()
  );
  const [deepFocusPrefs, setDeepFocusPrefs] = useState<DeepFocusPreferences>(() =>
    loadDeepFocusPreferences()
  );

  const deepFocusStatusRef = useRef<DeepFocusStatus>(deepFocusStatus);
  deepFocusStatusRef.current = deepFocusStatus;
  const deepFocusPrefsRef = useRef<DeepFocusPreferences>(deepFocusPrefs);
  deepFocusPrefsRef.current = deepFocusPrefs;

  const focusTimerRef = useRef<FocusTimerState>(focusTimer);
  focusTimerRef.current = focusTimer;
  const handledCompletionEndMsRef = useRef<number | null>(focusTimer.lastCompletedEndMs);
  const handledCompletionSetRef = useRef<Set<number>>(
    loadHandledCompletionSet(focusTimer.lastCompletedEndMs)
  );
  const initialNativeReconcileDoneRef = useRef<boolean>(!isAndroidNativeFocusTimerAvailable());
  const lastNativeCommandAtRef = useRef<number>(0);

  const [dailyCounterState, setDailyCounterState] = useState<DailyFocusCounterState>(() =>
    loadDailyCounterState()
  );
  const dailyCounterStateRef = useRef<DailyFocusCounterState>(dailyCounterState);
  dailyCounterStateRef.current = dailyCounterState;
  const [midnightPrompt, setMidnightPrompt] = useState<MidnightPromptInfo | null>(null);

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

  // Apply centralized CSS design-token palette, theme mode, and font to <html>
  useEffect(() => {
    const activePaletteId = previewColorTheme ?? resolveColorThemeId(preferences.colorTheme);
    applyNexusThemeToRoot(
      document.documentElement,
      activePaletteId,
      preferences.theme,
      preferences.fontFamily
    );
  }, [preferences.theme, preferences.colorTheme, previewColorTheme, preferences.fontFamily]);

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

  const clearNotificationHistory = useCallback(() => {
    updateDb((prev) => ({
      ...prev,
      notifications: [],
    }));
    toast('Notification history cleared.', 'info');
  }, [updateDb, toast]);

  const updateWidgetPrefs = useCallback((patch: Partial<WidgetPreferences>) => {
    setWidgetPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveWidgetPreferences(next);
      return next;
    });
  }, []);

  const syncWidgetNow = useCallback(async (): Promise<boolean> => {
    const ok = await syncAndroidWidgetSnapshot(latestDbRef.current, preferences, widgetPrefs);
    return ok;
  }, [preferences, widgetPrefs]);

  const handleWidgetLaunchAction = useCallback(
    (act: WidgetLaunchAction) => {
      if (act.action === 'open_task') {
        navigateTo('tasks', act.itemId || null);
      } else if (act.action === 'quick_add_task') {
        setQuickAddOpen(true);
      } else if (act.action === 'open_academics') {
        navigateTo('academics', act.itemId || null);
      } else if (act.action === 'open_focus') {
        navigateTo('focus', null);
      }
    },
    [navigateTo]
  );

  // Sync Android widget snapshot on mount and whenever relevant state or theme changes
  useEffect(() => {
    if (loading) return;
    const t = window.setTimeout(() => {
      void syncAndroidWidgetSnapshot(db, preferences, widgetPrefs);
    }, 250);
    return () => window.clearTimeout(t);
  }, [
    loading,
    db.tasks,
    db.assessments,
    db.courses,
    preferences.colorTheme,
    preferences.theme,
    widgetPrefs,
  ]);

  // Consume pending widget launch intents on cold start, warm resume, and direct plugin events
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

    void consumeAndroidWidgetLaunchAction().then((act) => {
      if (act) handleWidgetLaunchAction(act);
    });

    let unsubWidget: (() => void) | null = null;
    void subscribeWidgetLaunchActions((act) => {
      void consumeAndroidWidgetLaunchAction();
      handleWidgetLaunchAction(act);
    }).then((fn) => {
      unsubWidget = fn;
    });

    const resumeListener = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void consumeAndroidWidgetLaunchAction().then((act) => {
          if (act) handleWidgetLaunchAction(act);
        });
      }
    });

    return () => {
      if (unsubWidget) unsubWidget();
      resumeListener.then((h) => h.remove()).catch(() => {});
    };
  }, [handleWidgetLaunchAction]);

  const refreshDeepFocusStatus = useCallback(async (): Promise<DeepFocusStatus> => {
    const st = await getDeepFocusStatus();
    deepFocusStatusRef.current = st;
    setDeepFocusStatus(st);
    return st;
  }, []);

  const updateDeepFocusPrefs = useCallback((patch: Partial<DeepFocusPreferences>) => {
    setDeepFocusPrefs((prev) => {
      const next = { ...prev, ...patch };
      deepFocusPrefsRef.current = next;
      saveDeepFocusPreferences(next);
      return next;
    });
  }, []);

  const openDeepFocusPolicySettings = useCallback(async (): Promise<boolean> => {
    const opened = await openDeepFocusPolicyAccessSettings();
    if (!opened) {
      toast('Android Notification Policy Access settings are only available in the Android app.', 'info');
    }
    return opened;
  }, [toast]);

  const activateDeepFocus = useCallback(
    async (opts?: { silentIfUnavailable?: boolean }): Promise<{ ok: boolean; needsPermission?: boolean }> => {
      if (!isAndroidNativeDeepFocusAvailable()) {
        if (!opts?.silentIfUnavailable) {
          toast('Deep Focus Do Not Disturb requires the installed NEXUS Android app.', 'info');
        }
        return { ok: false, needsPermission: false };
      }

      try {
        const res = await enableNativeDeepFocus();
        const statusSnap: DeepFocusStatus = {
          supported: res.supported,
          platform: res.platform,
          permissionGranted: res.permissionGranted,
          currentFilter: res.currentFilter,
          filterLabel: res.filterLabel,
          systemDndActive: res.systemDndActive,
          nexusDeepFocusActive: res.nexusDeepFocusActive,
          preexistingDnd: res.preexistingDnd,
        };
        deepFocusStatusRef.current = statusSnap;
        setDeepFocusStatus(statusSnap);

        if (res.permissionRequired || !res.activated) {
          if (!opts?.silentIfUnavailable) {
            toast('Grant Notification Policy Access in Deep Focus controls to enable Do Not Disturb.', 'warning');
          }
          return { ok: false, needsPermission: true };
        }

        if (res.preservedPreexistingDnd) {
          toast('Deep Focus active (existing Do Not Disturb state preserved).', 'info');
        } else {
          toast('Deep Focus enabled — Android Do Not Disturb is active.', 'success');
        }
        return { ok: true };
      } catch {
        toast('Could not activate Android Do Not Disturb.', 'warning');
        return { ok: false };
      }
    },
    [toast]
  );

  const deactivateDeepFocus = useCallback(
    async (opts?: { reason?: 'manual' | 'timer_complete' | 'session_ended' | 'emergency_exit' }) => {
      if (!isAndroidNativeDeepFocusAvailable()) {
        await refreshDeepFocusStatus();
        return;
      }
      try {
        const res = await disableNativeDeepFocus();
        const statusSnap: DeepFocusStatus = {
          supported: res.supported,
          platform: res.platform,
          permissionGranted: res.permissionGranted,
          currentFilter: res.currentFilter,
          filterLabel: res.filterLabel,
          systemDndActive: res.systemDndActive,
          nexusDeepFocusActive: res.nexusDeepFocusActive,
          preexistingDnd: res.preexistingDnd,
        };
        deepFocusStatusRef.current = statusSnap;
        setDeepFocusStatus(statusSnap);

        if (res.permissionRevoked) {
          toast('Deep Focus cleared (Notification Policy Access was revoked in Android Settings).', 'info');
        } else if (res.preservedPreexistingDnd) {
          toast('Deep Focus ended — pre-existing Android Do Not Disturb remained on.', 'info');
        } else if (res.restoredPreviousState) {
          toast(
            opts?.reason === 'emergency_exit'
              ? 'Emergency exit complete — previous interruption state restored.'
              : 'Deep Focus ended — previous interruption state restored.',
            'success'
          );
        }
      } catch {
        toast('Unable to restore interruption state automatically.', 'warning');
      }
    },
    [refreshDeepFocusStatus, toast]
  );

  const emergencyExitDeepFocus = useCallback(async () => {
    await deactivateDeepFocus({ reason: 'emergency_exit' });
  }, [deactivateDeepFocus]);

  const dismissAlarm = useCallback(() => {
    stopActiveAlarm();
    setAlarmRinging({ active: false, mode: null, title: '', body: '' });
    if (isAndroidNativeFocusTimerAvailable()) {
      lastNativeCommandAtRef.current = Date.now();
      void dismissNativeFocusAlarm();
    }
  }, []);

  const refreshNotificationPermissions = useCallback(async (): Promise<NotificationPermissionState> => {
    const perm = await getFocusNotificationPermission();
    setNotificationPermission(perm);
    const exact = await getExactAlarmPermission();
    setExactAlarmPermission(exact);
    if (perm === 'granted') {
      await ensureFocusNotificationChannel();
    }
    return perm;
  }, []);

  useEffect(() => {
    void refreshNotificationPermissions();
    void refreshDeepFocusStatus();
    if (!Capacitor.isNativePlatform()) return;

    const receivedListener = LocalNotifications.addListener('localNotificationReceived', (notif) => {
      const extra = (notif?.extra || {}) as Record<string, string | undefined>;
      if (extra.source === 'nexus_smart_reminder' && extra.sourceKey) {
        const delivered = getDeliveredReminderKeys();
        if (!delivered.has(extra.sourceKey)) {
          markReminderKeyDelivered(extra.sourceKey);
          const category =
            extra.category === 'exam' || extra.category === 'event' || extra.category === 'task'
              ? extra.category
              : 'system';
          const targetSection = (extra.targetSection as NavSection | undefined) || 'overview';
          updateDb((prev) => {
            if (prev.notifications.some((n) => n.sourceKey === extra.sourceKey)) return prev;
            const entry: AppNotification = {
              id: createId('rem'),
              title: notif.title || 'NEXUS Reminder',
              message: notif.body || '',
              category,
              createdAt: new Date().toISOString(),
              deliveredAt: new Date().toISOString(),
              read: false,
              dismissed: false,
              targetSection,
              targetItemId: extra.itemId || undefined,
              sourceKey: extra.sourceKey,
              sourceType:
                extra.sourceType === 'task' ||
                extra.sourceType === 'assessment' ||
                extra.sourceType === 'event'
                  ? extra.sourceType
                  : 'system',
            };
            return {
              ...prev,
              notifications: [entry, ...prev.notifications].slice(0, 80),
            };
          });
        }
      }
    });

    const actionListener = LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      const extra = (action?.notification?.extra || {}) as Record<string, string | undefined>;
      if (extra.source === 'nexus_focus_timer') {
        setActiveSectionState('focus');
        return;
      }
      if (extra.source === 'nexus_smart_reminder') {
        const targetSection = (extra.targetSection as NavSection | undefined) || 'overview';
        if (extra.sourceKey) {
          markReminderKeyDelivered(extra.sourceKey);
          updateDb((prev) => {
            const exists = prev.notifications.some((n) => n.sourceKey === extra.sourceKey);
            if (exists) {
              return {
                ...prev,
                notifications: prev.notifications.map((n) =>
                  n.sourceKey === extra.sourceKey ? { ...n, read: true } : n
                ),
              };
            }
            const category =
              extra.category === 'exam' || extra.category === 'event' || extra.category === 'task'
                ? extra.category
                : 'system';
            const entry: AppNotification = {
              id: createId('rem'),
              title: action.notification.title || 'NEXUS Reminder',
              message: action.notification.body || '',
              category,
              createdAt: new Date().toISOString(),
              deliveredAt: new Date().toISOString(),
              read: true,
              dismissed: false,
              targetSection,
              targetItemId: extra.itemId || undefined,
              sourceKey: extra.sourceKey,
              sourceType:
                extra.sourceType === 'task' ||
                extra.sourceType === 'assessment' ||
                extra.sourceType === 'event'
                  ? extra.sourceType
                  : 'system',
            };
            return {
              ...prev,
              notifications: [entry, ...prev.notifications].slice(0, 80),
            };
          });
        }
        navigateTo(targetSection, extra.itemId || null);
      }
    });

    return () => {
      receivedListener.then((h) => h.remove()).catch(() => {});
      actionListener.then((h) => h.remove()).catch(() => {});
    };
  }, [navigateTo, refreshDeepFocusStatus, refreshNotificationPermissions, updateDb]);

  // Sync focus timer state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('nexus_focus_timer', JSON.stringify(focusTimer));
    } catch {
      // ignore
    }
  }, [focusTimer]);

  const resolveFocusTargetLabel = useCallback(
    (state: FocusTimerState): string => {
      const database = latestDbRef.current;
      const taskTitle = database.tasks.find((t) => t.id === state.linkedTaskId)?.title;
      if (taskTitle) return taskTitle;
      const course = database.courses.find((c) => c.id === state.linkedCourseId);
      if (course) return course.code ? `${course.code} — ${course.name}` : course.name;
      if (state.linkedProject) return state.linkedProject;
      return '';
    },
    []
  );

  const syncNativeStart = useCallback(
    (state: FocusTimerState) => {
      if (!isAndroidNativeFocusTimerAvailable() || !state.targetEndMs) return;
      lastNativeCommandAtRef.current = Date.now();
      void startNativeFocusTimerService({
        mode: state.mode,
        preset: state.preset,
        targetLabel: resolveFocusTargetLabel(state),
        focusMinutes: state.focusMinutes,
        shortBreakMinutes: state.shortBreakMinutes,
        longBreakMinutes: state.longBreakMinutes,
        remainingSeconds: state.remainingSeconds,
        targetEndMs: state.targetEndMs,
        completedFocusCycles: state.completedFocusCycles,
        autoBreak: state.autoBreak,
        soundEnabled: state.soundEnabled,
        alarmSound: state.alarmSound,
      });
    },
    [resolveFocusTargetLabel]
  );

  const recordCompletedFocus = useCallback(
    (state: FocusTimerState, actualMinutes: number) => {
      if (state.mode !== 'focus' || actualMinutes < 1) return;
      const todayKey = toDateKey();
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
        date: todayKey,
      };
      updateDb((prev) => ({
        ...prev,
        focusSessions: [record, ...prev.focusSessions],
      }));
    },
    [updateDb]
  );

  const checkMidnightRollover = useCallback(() => {
    if (loading) return;
    const todayKey = toDateKey();
    const curTimer = focusTimerRef.current;
    const phaseMax = getPhaseDurationMinutes(curTimer) * 60;
    const timerIsActive =
      curTimer.isRunning || (curTimer.remainingSeconds > 0 && curTimer.remainingSeconds < phaseMax);

    const { prompt, autoUpdatedState } = evaluateMidnightRollover(
      dailyCounterStateRef.current,
      latestDbRef.current.focusSessions,
      timerIsActive,
      todayKey
    );

    if (autoUpdatedState) {
      dailyCounterStateRef.current = autoUpdatedState;
      setDailyCounterState(autoUpdatedState);
      saveDailyCounterState(autoUpdatedState);
      setMidnightPrompt(null);
      return;
    }

    if (prompt) {
      setMidnightPrompt((prev) =>
        prev &&
        prev.previousDateKey === prompt.previousDateKey &&
        prev.todayDateKey === prompt.todayDateKey &&
        prev.previousCount === prompt.previousCount &&
        prev.timerIsActive === prompt.timerIsActive
          ? prev
          : prompt
      );
    }
  }, [loading]);

  useEffect(() => {
    if (!loading) {
      checkMidnightRollover();
    }
  }, [loading, checkMidnightRollover]);

  const resolveMidnightPrompt = useCallback((choice: 'continue' | 'start_new_day') => {
    const todayKey = toDateKey();
    const sessions = latestDbRef.current.focusSessions;
    const nextState =
      choice === 'continue'
        ? resolveMidnightContinue(dailyCounterStateRef.current, sessions, todayKey)
        : resolveMidnightStartNewDay(dailyCounterStateRef.current, sessions, todayKey);
    dailyCounterStateRef.current = nextState;
    setDailyCounterState(nextState);
    saveDailyCounterState(nextState);
    setMidnightPrompt(null);
    toast(
      choice === 'continue'
        ? 'Continuing daily session counter into the new day.'
        : 'Daily session counter reset for the new day.',
      'info'
    );
  }, [toast]);

  const setDailyFocusGoal = useCallback((goal: number) => {
    const clamped = clampDailyGoal(goal);
    setDailyCounterState((prev) => {
      const next: DailyFocusCounterState = { ...prev, dailyGoalSessions: clamped };
      dailyCounterStateRef.current = next;
      saveDailyCounterState(next);
      return next;
    });
  }, []);

  const dailyFocusSessionsCount = useMemo(
    () => getDisplayedDailyFocusCount(dailyCounterState, db.focusSessions),
    [dailyCounterState, db.focusSessions]
  );

  const handlePhaseCompletionEffects = useCallback(
    (
      completedState: FocusTimerState,
      completedMode: FocusTimerMode,
      completedEndMs: number,
      actualMinutes: number,
      overdueMs: number,
      nextState: FocusTimerState,
      showAlarmBanner = true
    ) => {
      const copy = getFocusCompletionCopy(completedMode);

      if (completedMode === 'focus') {
        recordCompletedFocus({ ...completedState, mode: 'focus' }, actualMinutes);
        toast(`Focus session complete (${actualMinutes} min logged).`, 'success');
        pushNotification({
          title: copy.title,
          message: `Logged ${actualMinutes} minutes of focused work.`,
          category: 'system',
          targetSection: 'focus',
        });

        if (
          deepFocusPrefsRef.current.autoDeactivateOnTimerEnd &&
          deepFocusStatusRef.current.nexusDeepFocusActive
        ) {
          void deactivateDeepFocus({ reason: 'timer_complete' });
        }
      } else {
        toast('Break time is over. Ready for your next focus session.', 'info');
        pushNotification({
          title: copy.title,
          message: copy.body,
          category: 'system',
          targetSection: 'focus',
        });
      }

      if (isAndroidNativeFocusTimerAvailable()) {
        // Native foreground service handles audio playback + Audio Focus + high-priority notification
        if (showAlarmBanner && completedState.soundEnabled && overdueMs <= 180_000) {
          setAlarmRinging({
            active: true,
            mode: completedMode,
            title: copy.title,
            body: copy.body,
          });
        }
        return;
      }

      if (completedState.soundEnabled) {
        if (overdueMs <= 120_000) {
          setAlarmRinging({
            active: true,
            mode: completedMode,
            title: copy.title,
            body: copy.body,
          });
          startRepeatingAlarm(completedState.alarmSound, () => {
            setAlarmRinging((prev) => ({ ...prev, active: false }));
          });
        } else {
          playAlarmPattern(completedState.alarmSound);
        }
      }

      if (completedState.browserNotify) {
        showWebCompletionNotification(completedMode);
        if (nextState.isRunning && nextState.targetEndMs) {
          void scheduleFocusCompletionNotification({
            targetEndMs: nextState.targetEndMs,
            mode: nextState.mode,
          });
        }
      }
      void completedEndMs;
    },
    [deactivateDeepFocus, pushNotification, recordCompletedFocus, toast]
  );

  const isCompletionEndMsHandled = useCallback((endMs: number): boolean => {
    if (!endMs || endMs <= 0) return false;
    return (
      handledCompletionEndMsRef.current === endMs ||
      handledCompletionSetRef.current.has(endMs) ||
      focusTimerRef.current.lastCompletedEndMs === endMs
    );
  }, []);

  const markCompletionEndMsHandled = useCallback((endMs: number) => {
    if (!endMs || endMs <= 0) return;
    handledCompletionEndMsRef.current = endMs;
    handledCompletionSetRef.current.add(endMs);
    saveHandledCompletionSet(handledCompletionSetRef.current);
  }, []);

  const reconcileWithNativeTimer = useCallback(
    async (providedSnapshot?: NativeFocusTimerSnapshot | null, fromEvent = false) => {
      if (!isAndroidNativeFocusTimerAvailable()) return;
      const snapshot = providedSnapshot ?? (await getNativeFocusTimerSnapshot());
      if (!snapshot) {
        initialNativeReconcileDoneRef.current = true;
        return;
      }

      const wasFirstSync = !initialNativeReconcileDoneRef.current;

      // Consume any pending completion logged by NexusFocusTimerService while backgrounded/closed
      if (snapshot.pendingCompletionEndMs > 0) {
        const pending = await consumePendingNativeFocusCompletion();
        if (pending && !isCompletionEndMsHandled(pending.completedEndMs)) {
          markCompletionEndMsHandled(pending.completedEndMs);
          const prevSnap = focusTimerRef.current;
          const completedMinutes =
            pending.completedMinutes ||
            (pending.completedMode === 'focus'
              ? snapshot.focusMinutes
              : pending.completedMode === 'long_break'
                ? snapshot.longBreakMinutes
                : snapshot.shortBreakMinutes);
          const nextHydrated = hydrateFocusTimerState({
            ...prevSnap,
            mode: snapshot.mode,
            preset: snapshot.preset,
            focusMinutes: snapshot.focusMinutes,
            shortBreakMinutes: snapshot.shortBreakMinutes,
            longBreakMinutes: snapshot.longBreakMinutes,
            completedFocusCycles: snapshot.completedFocusCycles,
            isRunning: snapshot.isRunning,
            remainingSeconds: snapshot.remainingSeconds,
            targetEndMs: snapshot.isRunning && snapshot.targetEndMs > 0 ? snapshot.targetEndMs : null,
            lastCompletedEndMs: pending.completedEndMs,
          });
          focusTimerRef.current = nextHydrated;
          setFocusTimer(nextHydrated);

          handlePhaseCompletionEffects(
            prevSnap,
            pending.completedMode,
            pending.completedEndMs,
            completedMinutes,
            Math.max(0, Date.now() - pending.completedEndMs),
            nextHydrated,
            snapshot.isAlarmRinging
          );
        }
      }

      if (snapshot.hasNativeSession) {
        const prev = focusTimerRef.current;
        const nextState = hydrateFocusTimerState({
          ...prev,
          mode: snapshot.mode,
          preset: snapshot.preset,
          focusMinutes: snapshot.focusMinutes,
          shortBreakMinutes: snapshot.shortBreakMinutes,
          longBreakMinutes: snapshot.longBreakMinutes,
          completedFocusCycles: snapshot.completedFocusCycles,
          isRunning: snapshot.isRunning,
          remainingSeconds: snapshot.remainingSeconds,
          targetEndMs: snapshot.isRunning && snapshot.targetEndMs > 0 ? snapshot.targetEndMs : null,
          lastCompletedEndMs:
            snapshot.lastCompletedEndMs > 0 ? snapshot.lastCompletedEndMs : prev.lastCompletedEndMs,
        });

        focusTimerRef.current = nextState;
        setFocusTimer(nextState);

        if (snapshot.isAlarmRinging) {
          const copy = getFocusCompletionCopy(snapshot.alarmMode || 'focus');
          setAlarmRinging({
            active: true,
            mode: snapshot.alarmMode || 'focus',
            title: snapshot.alarmTitle || copy.title,
            body: snapshot.alarmBody || copy.body,
          });
        } else {
          setAlarmRinging((cur) => (cur.active ? { active: false, mode: null, title: '', body: '' } : cur));
        }

        // Only re-attach native foreground service after initial reconcile if native confirms it was running
        if (wasFirstSync && !fromEvent && nextState.isRunning && nextState.targetEndMs && nextState.targetEndMs > Date.now()) {
          syncNativeStart(nextState);
        }
      } else if (fromEvent || Date.now() - lastNativeCommandAtRef.current > 1200) {
        // Native service was stopped/reset externally (e.g., notification Reset or Stop Alarm action)
        setAlarmRinging((cur) => (cur.active ? { active: false, mode: null, title: '', body: '' } : cur));
        const cur = focusTimerRef.current;
        if (cur.isRunning) {
          const phaseSecs = getPhaseDurationMinutes(cur) * 60;
          const resetState: FocusTimerState = {
            ...cur,
            isRunning: false,
            remainingSeconds: phaseSecs,
            targetEndMs: null,
          };
          focusTimerRef.current = resetState;
          setFocusTimer(resetState);
          if (
            deepFocusPrefsRef.current.autoDeactivateOnTimerEnd &&
            deepFocusStatusRef.current.nexusDeepFocusActive
          ) {
            void deactivateDeepFocus({ reason: 'session_ended' });
          }
        }
      }

      initialNativeReconcileDoneRef.current = true;
    },
    [
      deactivateDeepFocus,
      handlePhaseCompletionEffects,
      isCompletionEndMsHandled,
      markCompletionEndMsHandled,
      syncNativeStart,
    ]
  );

  const evaluateFocusTimerTick = useCallback(() => {
    if (isAndroidNativeFocusTimerAvailable() && !initialNativeReconcileDoneRef.current) {
      return;
    }

    const current = focusTimerRef.current;
    if (!current.isRunning || !current.targetEndMs) return;

    const now = Date.now();
    const remaining = computeRemainingSeconds(current.targetEndMs, current.remainingSeconds, now);

    if (remaining > 0) {
      if (current.remainingSeconds !== remaining) {
        setFocusTimer((prev) =>
          prev.isRunning && prev.targetEndMs === current.targetEndMs && prev.remainingSeconds !== remaining
            ? { ...prev, remainingSeconds: remaining }
            : prev
        );
      }
      return;
    }

    if (isCompletionEndMsHandled(current.targetEndMs)) {
      return;
    }

    const transition = computePhaseCompletionTransition(current, now);
    if (!transition) return;

    // Lock out duplicate triggers synchronously across interval, visibilitychange, and appStateChange
    markCompletionEndMsHandled(transition.completedEndMs);
    focusTimerRef.current = transition.nextState;
    setFocusTimer(transition.nextState);

    const overdueMs = now - transition.completedEndMs;

    if (isAndroidNativeFocusTimerAvailable()) {
      void consumePendingNativeFocusCompletion();
      // If native missed the alarm by >=4s (e.g. device powered off across targetEndMs), reconcile native prefs cleanly
      if (overdueMs >= 4000) {
        if (transition.nextState.isRunning && transition.nextState.targetEndMs) {
          syncNativeStart(transition.nextState);
        } else {
          lastNativeCommandAtRef.current = Date.now();
          void resetNativeFocusTimerService();
        }
      }
    }

    handlePhaseCompletionEffects(
      current,
      transition.completedMode,
      transition.completedEndMs,
      current.focusMinutes,
      overdueMs,
      transition.nextState
    );
  }, [
    handlePhaseCompletionEffects,
    isCompletionEndMsHandled,
    markCompletionEndMsHandled,
    syncNativeStart,
  ]);

  // Timestamp-accurate timer loop + immediate foreground/native reconciliation
  useEffect(() => {
    void reconcileWithNativeTimer().then(() => {
      evaluateFocusTimerTick();
      checkMidnightRollover();
    });

    let unsubNative: (() => void) | null = null;
    if (isAndroidNativeFocusTimerAvailable()) {
      void subscribeNativeFocusTimerChanges((snap) => {
        void reconcileWithNativeTimer(snap, true);
      }).then((fn) => {
        unsubNative = fn;
      });
    }

    const intervalId = window.setInterval(() => {
      evaluateFocusTimerTick();
      checkMidnightRollover();
    }, 500);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void reconcileWithNativeTimer().then(() => {
          evaluateFocusTimerTick();
          checkMidnightRollover();
        });
        void refreshNotificationPermissions();
        void refreshDeepFocusStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void reconcileWithNativeTimer().then(() => {
            evaluateFocusTimerTick();
            checkMidnightRollover();
          });
          void refreshNotificationPermissions();
          void refreshDeepFocusStatus();
        }
      }).then((handle) => {
        appStateHandle = handle;
      });
    }

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      if (unsubNative) unsubNative();
      if (appStateHandle) {
        void appStateHandle.remove().catch(() => {});
      }
    };
  }, [
    checkMidnightRollover,
    evaluateFocusTimerTick,
    reconcileWithNativeTimer,
    refreshDeepFocusStatus,
    refreshNotificationPermissions,
  ]);

  // On initial mount (non-Android / web fallback), re-schedule local notification for an active timer
  useEffect(() => {
    const current = focusTimerRef.current;
    if (
      !isAndroidNativeFocusTimerAvailable() &&
      current.isRunning &&
      current.targetEndMs &&
      current.targetEndMs > Date.now() &&
      current.browserNotify
    ) {
      void scheduleFocusCompletionNotification({
        targetEndMs: current.targetEndMs,
        mode: current.mode,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFocusTimerConfig = useCallback((patch: Partial<FocusTimerState>) => {
    setFocusTimer((prev) => {
      const nextShort =
        patch.shortBreakMinutes !== undefined
          ? patch.shortBreakMinutes
          : patch.breakMinutes !== undefined
            ? patch.breakMinutes
            : prev.shortBreakMinutes;

      const next: FocusTimerState = {
        ...prev,
        ...patch,
        shortBreakMinutes: nextShort,
        breakMinutes: nextShort,
      };
      focusTimerRef.current = next;

      if (!next.soundEnabled) {
        stopActiveAlarm();
        setAlarmRinging((a) => (a.active ? { ...a, active: false } : a));
        if (isAndroidNativeFocusTimerAvailable()) {
          void dismissNativeFocusAlarm();
        }
      }

      if (!isAndroidNativeFocusTimerAvailable()) {
        if (!next.isRunning || !next.targetEndMs || !next.browserNotify) {
          void cancelFocusCompletionNotification();
        } else if (patch.browserNotify === true && next.isRunning && next.targetEndMs > Date.now()) {
          void scheduleFocusCompletionNotification({
            targetEndMs: next.targetEndMs,
            mode: next.mode,
          });
        }
      } else if (next.isRunning && next.targetEndMs && next.targetEndMs > Date.now()) {
        syncNativeStart(next);
      }

      return next;
    });
  }, [syncNativeStart]);

  const switchFocusMode = useCallback((mode: FocusTimerMode) => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    setFocusTimer((prev) => {
      if (prev.isRunning) return prev;
      const secs =
        getPhaseDurationMinutes({
          mode,
          focusMinutes: prev.focusMinutes,
          shortBreakMinutes: prev.shortBreakMinutes,
          longBreakMinutes: prev.longBreakMinutes,
        }) * 60;
      const nextState: FocusTimerState = {
        ...prev,
        mode,
        isRunning: false,
        remainingSeconds: secs,
        targetEndMs: null,
        lastCompletedEndMs: null,
      };
      handledCompletionEndMsRef.current = null;
      focusTimerRef.current = nextState;
      if (isAndroidNativeFocusTimerAvailable()) {
        lastNativeCommandAtRef.current = Date.now();
        void resetNativeFocusTimerService();
      }
      return nextState;
    });
  }, [dismissAlarm]);

  const startFocusTimer = useCallback(
    (overrides?: {
      focusMinutes?: number;
      shortBreakMinutes?: number;
      longBreakMinutes?: number;
      preset?: FocusTimerState['preset'];
      mode?: FocusTimerMode;
    }) => {
      unlockAudioContext();
      dismissAlarm();

      const validOverrides =
        overrides &&
        typeof overrides === 'object' &&
        !('nativeEvent' in overrides) &&
        ('focusMinutes' in overrides ||
          'shortBreakMinutes' in overrides ||
          'longBreakMinutes' in overrides ||
          'preset' in overrides ||
          'mode' in overrides)
          ? overrides
          : undefined;

      let startedFocusMode = false;

      setFocusTimer((prev) => {
        const nextMode = validOverrides?.mode ?? prev.mode;
        const nextFocusMin = validOverrides?.focusMinutes ?? prev.focusMinutes;
        const nextShortBreakMin = validOverrides?.shortBreakMinutes ?? prev.shortBreakMinutes;
        const nextLongBreakMin = validOverrides?.longBreakMinutes ?? prev.longBreakMinutes;
        const nextPreset = validOverrides?.preset ?? prev.preset;

        const modeChanged = nextMode !== prev.mode;
        const durationChanged =
          (nextMode === 'focus' && nextFocusMin !== prev.focusMinutes) ||
          (nextMode === 'short_break' && nextShortBreakMin !== prev.shortBreakMinutes) ||
          (nextMode === 'long_break' && nextLongBreakMin !== prev.longBreakMinutes);

        const phaseDurationSecs =
          getPhaseDurationMinutes({
            mode: nextMode,
            focusMinutes: nextFocusMin,
            shortBreakMinutes: nextShortBreakMin,
            longBreakMinutes: nextLongBreakMin,
          }) * 60;

        const secs =
          modeChanged || durationChanged || prev.remainingSeconds <= 0
            ? phaseDurationSecs
            : prev.remainingSeconds;

        const targetEndMs = Date.now() + secs * 1000;
        handledCompletionEndMsRef.current = null;
        startedFocusMode = nextMode === 'focus';

        const nextState: FocusTimerState = {
          ...prev,
          mode: nextMode,
          preset: nextPreset,
          focusMinutes: nextFocusMin,
          shortBreakMinutes: nextShortBreakMin,
          longBreakMinutes: nextLongBreakMin,
          breakMinutes: nextShortBreakMin,
          isRunning: true,
          remainingSeconds: secs,
          targetEndMs,
          lastCompletedEndMs: null,
        };
        focusTimerRef.current = nextState;

        if (isAndroidNativeFocusTimerAvailable()) {
          syncNativeStart(nextState);
        } else if (nextState.browserNotify) {
          void scheduleFocusCompletionNotification({
            targetEndMs,
            mode: nextState.mode,
          });
        }

        return nextState;
      });

      if (startedFocusMode && deepFocusPrefsRef.current.autoActivateOnFocusStart) {
        void activateDeepFocus({ silentIfUnavailable: true }).then((res) => {
          if (res.needsPermission) {
            toast('Grant Notification Policy Access to auto-enable Deep Focus Do Not Disturb.', 'warning');
          }
        });
      }
    },
    [activateDeepFocus, dismissAlarm, syncNativeStart, toast]
  );

  const pauseFocusTimer = useCallback(() => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    if (isAndroidNativeFocusTimerAvailable()) {
      lastNativeCommandAtRef.current = Date.now();
      void pauseNativeFocusTimerService();
    }
    setFocusTimer((prev) => {
      const rem = prev.targetEndMs
        ? computeRemainingSeconds(prev.targetEndMs, prev.remainingSeconds)
        : prev.remainingSeconds;
      const nextState: FocusTimerState = {
        ...prev,
        isRunning: false,
        remainingSeconds: rem,
        targetEndMs: null,
      };
      focusTimerRef.current = nextState;
      return nextState;
    });
  }, [dismissAlarm]);

  const resetFocusTimer = useCallback(() => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    if (isAndroidNativeFocusTimerAvailable()) {
      lastNativeCommandAtRef.current = Date.now();
      void resetNativeFocusTimerService();
    }
    if (deepFocusPrefsRef.current.autoDeactivateOnTimerEnd && deepFocusStatusRef.current.nexusDeepFocusActive) {
      void deactivateDeepFocus({ reason: 'session_ended' });
    }
    setFocusTimer((prev) => {
      const secs = getPhaseDurationMinutes(prev) * 60;
      const nextState: FocusTimerState = {
        ...prev,
        isRunning: false,
        remainingSeconds: secs,
        targetEndMs: null,
        lastCompletedEndMs: null,
      };
      handledCompletionEndMsRef.current = null;
      focusTimerRef.current = nextState;
      return nextState;
    });
  }, [deactivateDeepFocus, dismissAlarm]);

  const restartCurrentFocusSession = useCallback(() => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    setFocusTimer((prev) => {
      const secs = getPhaseDurationMinutes(prev) * 60;
      const keepRunning = prev.isRunning;
      const nextTargetEndMs = keepRunning ? Date.now() + secs * 1000 : null;
      const nextState: FocusTimerState = {
        ...prev,
        remainingSeconds: secs,
        targetEndMs: nextTargetEndMs,
        lastCompletedEndMs: null,
      };
      handledCompletionEndMsRef.current = null;
      focusTimerRef.current = nextState;

      if (isAndroidNativeFocusTimerAvailable()) {
        if (keepRunning) {
          syncNativeStart(nextState);
        } else {
          lastNativeCommandAtRef.current = Date.now();
          void resetNativeFocusTimerService();
        }
      } else if (keepRunning && nextState.browserNotify && nextTargetEndMs) {
        void scheduleFocusCompletionNotification({
          targetEndMs: nextTargetEndMs,
          mode: nextState.mode,
        });
      }

      return nextState;
    });
    toast('Current session restarted.', 'info');
  }, [dismissAlarm, syncNativeStart, toast]);

  const skipFocusPhase = useCallback(() => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    if (isAndroidNativeFocusTimerAvailable()) {
      lastNativeCommandAtRef.current = Date.now();
      void resetNativeFocusTimerService();
    }
    setFocusTimer((prev) => {
      let nextMode: FocusTimerMode;
      if (prev.mode === 'focus') {
        nextMode = (prev.completedFocusCycles + 1) % 4 === 0 ? 'long_break' : 'short_break';
      } else {
        nextMode = 'focus';
      }
      const secs =
        getPhaseDurationMinutes({
          mode: nextMode,
          focusMinutes: prev.focusMinutes,
          shortBreakMinutes: prev.shortBreakMinutes,
          longBreakMinutes: prev.longBreakMinutes,
        }) * 60;
      const nextState: FocusTimerState = {
        ...prev,
        mode: nextMode,
        isRunning: false,
        remainingSeconds: secs,
        targetEndMs: null,
        lastCompletedEndMs: null,
      };
      handledCompletionEndMsRef.current = null;
      focusTimerRef.current = nextState;
      return nextState;
    });
  }, [dismissAlarm]);

  const completeFocusSessionEarly = useCallback(() => {
    dismissAlarm();
    void cancelFocusCompletionNotification();
    if (isAndroidNativeFocusTimerAvailable()) {
      lastNativeCommandAtRef.current = Date.now();
      void resetNativeFocusTimerService();
    }
    if (deepFocusPrefsRef.current.autoDeactivateOnTimerEnd && deepFocusStatusRef.current.nexusDeepFocusActive) {
      void deactivateDeepFocus({ reason: 'session_ended' });
    }
    setFocusTimer((prev) => {
      const totalSec = prev.focusMinutes * 60;
      const currentRem = prev.targetEndMs
        ? computeRemainingSeconds(prev.targetEndMs, prev.remainingSeconds)
        : prev.remainingSeconds;
      const elapsedSec = Math.max(60, totalSec - currentRem);
      const elapsedMin = Math.max(1, Math.round(elapsedSec / 60));
      let nextCycles = prev.completedFocusCycles;
      if (prev.mode === 'focus') {
        recordCompletedFocus(prev, elapsedMin);
        nextCycles += 1;
        toast(`Saved ${elapsedMin} minute focus session.`, 'success');
      }
      const nextMode: FocusTimerMode = nextCycles % 4 === 0 ? 'long_break' : 'short_break';
      const secs =
        getPhaseDurationMinutes({
          mode: nextMode,
          focusMinutes: prev.focusMinutes,
          shortBreakMinutes: prev.shortBreakMinutes,
          longBreakMinutes: prev.longBreakMinutes,
        }) * 60;
      const nextState: FocusTimerState = {
        ...prev,
        mode: nextMode,
        completedFocusCycles: nextCycles,
        isRunning: false,
        remainingSeconds: secs,
        targetEndMs: null,
        lastCompletedEndMs: null,
      };
      handledCompletionEndMsRef.current = null;
      focusTimerRef.current = nextState;
      return nextState;
    });
  }, [deactivateDeepFocus, dismissAlarm, recordCompletedFocus, toast]);

  const enableTimerNotifications = useCallback(async (): Promise<boolean> => {
    const status = await requestFocusNotificationPermission();
    setNotificationPermission(status);
    const exact = await getExactAlarmPermission();
    setExactAlarmPermission(exact);

    if (status === 'unsupported') {
      toast('Notifications are not supported in this browser.', 'warning');
      return false;
    }

    if (status !== 'granted') {
      toast(
        'Notification permission was denied. Enable notifications in your device or browser settings to receive completion alerts.',
        'warning'
      );
      return false;
    }

    setFocusTimerConfig({ browserNotify: true });
    toast('Completion notifications enabled.', 'success');
    return true;
  }, [setFocusTimerConfig, toast]);

  const disableTimerNotifications = useCallback(async () => {
    setFocusTimerConfig({ browserNotify: false });
    await cancelFocusCompletionNotification();
    toast('Completion notifications disabled.', 'info');
  }, [setFocusTimerConfig, toast]);

  const sendTestNotificationAction = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await sendTestFocusNotification();
    setNotificationPermission(res.status);
    if (res.ok && !focusTimerRef.current.browserNotify) {
      setFocusTimerConfig({ browserNotify: true });
    }
    toast(res.message, res.ok ? 'success' : 'warning');
    return { ok: res.ok, message: res.message };
  }, [setFocusTimerConfig, toast]);

  const openAndroidExactAlarmSettings = useCallback(async () => {
    const res = await openExactAlarmSettings();
    setExactAlarmPermission(res);
  }, []);

  const syncSmartRemindersNow = useCallback(async () => {
    const res = await syncSmartNotifications(latestDbRef.current, reminderPrefs);
    setUpcomingReminders(res.upcoming);
    setSmartSyncStatus({
      scheduledCount: res.scheduledCount,
      exactAllowed: res.exactAllowed,
      permissionGranted: res.permissionGranted,
    });
  }, [reminderPrefs]);

  const requestReminderPermissions = useCallback(async (): Promise<boolean> => {
    const status = await requestFocusNotificationPermission();
    setNotificationPermission(status);
    const exact = await getExactAlarmPermission();
    setExactAlarmPermission(exact);
    if (status === 'granted') {
      await syncSmartRemindersNow();
      toast('Smart notification alerts enabled.', 'success');
      return true;
    }
    toast('Notification permission was not granted. In-app reminders remain active.', 'warning');
    return false;
  }, [syncSmartRemindersNow, toast]);

  // Debounced sync of smart reminder schedule whenever tasks, assessments, events, courses, or reminder prefs change
  useEffect(() => {
    if (loading) return;
    const t = window.setTimeout(() => {
      void syncSmartNotifications(db, reminderPrefs).then((res) => {
        setUpcomingReminders(res.upcoming);
        setSmartSyncStatus({
          scheduledCount: res.scheduledCount,
          exactAllowed: res.exactAllowed,
          permissionGranted: res.permissionGranted,
        });
      });
    }, 350);
    return () => window.clearTimeout(t);
  }, [loading, db.tasks, db.assessments, db.calendarEvents, db.courses, reminderPrefs]);

  // Initial daily digest + 30-second foreground due-reminder scanner with duplicate prevention
  const reminderScanDone = useRef(false);
  useEffect(() => {
    if (loading || !reminderPrefs.enabled) return;

    const runDueScan = () => {
      const nowMs = Date.now();
      const delivered = getDeliveredReminderKeys();
      const recentlyDue = buildAllUpcomingReminders(
        latestDbRef.current,
        reminderPrefs,
        nowMs - 60_000
      ).filter((item) => item.triggerAtMs <= nowMs && !delivered.has(item.sourceKey));

      const generated: AppNotification[] = [];

      if (!reminderScanDone.current) {
        reminderScanDone.current = true;
        const today = toDateKey();
        const existingKeys = new Set(
          latestDbRef.current.notifications.map((n) => `${n.title}|${n.message}`)
        );

        if (reminderPrefs.taskReminders) {
          const dueToday = latestDbRef.current.tasks.filter(
            (t) => !t.completed && t.dueDate === today
          );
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
          const upcomingExams = latestDbRef.current.assessments.filter(
            (a) =>
              (a.type === 'midterm' ||
                a.type === 'final' ||
                a.type === 'oral' ||
                a.type === 'practical') &&
              a.status !== 'graded' &&
              a.status !== 'submitted' &&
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
                targetItemId: ex.id,
              });
            }
          }
        }
      }

      for (const item of recentlyDue) {
        markReminderKeyDelivered(item.sourceKey);
        if (latestDbRef.current.notifications.some((n) => n.sourceKey === item.sourceKey)) {
          continue;
        }
        generated.push({
          id: createId('rem'),
          title: item.title,
          message: item.body,
          category: item.category,
          createdAt: new Date().toISOString(),
          deliveredAt: new Date().toISOString(),
          read: false,
          dismissed: false,
          targetSection: item.targetSection,
          targetItemId: item.itemId,
          sourceKey: item.sourceKey,
          sourceType: item.sourceType,
        });
        toast(`${item.title}: ${item.body}`, 'info');
        if (
          !Capacitor.isNativePlatform() &&
          reminderPrefs.browserNotifications &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(item.title, { body: item.body });
          } catch {
            // ignore web notification errors
          }
        }
      }

      if (generated.length > 0) {
        updateDb((prev) => ({
          ...prev,
          notifications: [...generated, ...prev.notifications].slice(0, 80),
        }));
      }
    };

    runDueScan();
    const intervalId = window.setInterval(runDueScan, 30_000);
    return () => window.clearInterval(intervalId);
  }, [loading, reminderPrefs, toast, updateDb]);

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
    previewColorTheme,
    setPreviewColorTheme,
    restoreDefaultTheme: () => {
      setPreviewColorTheme(null);
      setPreferences((prev) => {
        const next: UserPreferences = {
          ...prev,
          colorTheme: DEFAULT_COLOR_THEME_ID,
          accentColor: '#641F35',
        };
        saveLocalPrefs(PrefKeys.USER, next);
        return next;
      });
      toast('Default Burgundy & Ivory theme restored.', 'success');
    },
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
    clearNotificationHistory,
    pushNotification,
    upcomingReminders,
    smartSyncStatus,
    syncSmartRemindersNow,
    requestReminderPermissions,
    widgetPrefs,
    updateWidgetPrefs,
    syncWidgetNow,
    focusTimer,
    setFocusTimerConfig,
    switchFocusMode,
    startFocusTimer,
    pauseFocusTimer,
    resetFocusTimer,
    restartCurrentFocusSession,
    skipFocusPhase,
    completeFocusSessionEarly,
    alarmRinging,
    dismissAlarm,
    dailyFocusSessionsCount,
    dailyFocusGoalSessions: dailyCounterState.dailyGoalSessions,
    setDailyFocusGoal,
    midnightPrompt,
    resolveMidnightPrompt,
    notificationPermission,
    exactAlarmPermission,
    refreshNotificationPermissions,
    enableTimerNotifications,
    disableTimerNotifications,
    sendTestNotificationAction,
    openAndroidExactAlarmSettings,
    deepFocusStatus,
    deepFocusPrefs,
    updateDeepFocusPrefs,
    refreshDeepFocusStatus,
    openDeepFocusPolicySettings,
    activateDeepFocus,
    deactivateDeepFocus,
    emergencyExitDeepFocus,
  };

  return <NexusContext.Provider value={value}>{children}</NexusContext.Provider>;
};

export function useNexus(): NexusContextValue {
  const ctx = useContext(NexusContext);
  if (!ctx) throw new Error('useNexus must be used within NexusProvider');
  return ctx;
}
