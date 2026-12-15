import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Download,
  Eye,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useNexus } from '../../context/NexusContext';
import { ColorThemeId, UserPreferences } from '../../types/nexus';
import { validateNexusImport } from '../../utils/storage';
import { NEXUS_THEME_LIST, NEXUS_THEMES, resolveColorThemeId } from '../../utils/themes';
import { buildWidgetSnapshot } from '../../utils/widgetSync';
import { DeepFocusPanel } from '../ui/DeepFocusPanel';
import { FocusDurationSettingsForm } from '../ui/FocusDurationSettingsForm';

export const SettingsView: React.FC = () => {
  const {
    db,
    preferences,
    updatePreferences,
    previewColorTheme,
    setPreviewColorTheme,
    restoreDefaultTheme,
    reminderPrefs,
    updateReminderPrefs,
    upcomingReminders,
    smartSyncStatus,
    syncSmartRemindersNow,
    requestReminderPermissions,
    openAndroidExactAlarmSettings,
    exactAlarmPermission,
    widgetPrefs,
    updateWidgetPrefs,
    syncWidgetNow,
    focusTimer,
    notificationPermission,
    enableTimerNotifications,
    disableTimerNotifications,
    sendTestNotificationAction,
    exportJson,
    importJson,
    createBackup,
    restoreBackup,
    deleteBackup,
    resetAllData,
    hasSampleData,
    loadSampleData,
    clearSampleData,
    confirm,
    toast,
  } = useNexus();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState('');
  const [testingNotify, setTestingNotify] = useState(false);
  const [syncingWidget, setSyncingWidget] = useState(false);

  const savedThemeId = resolveColorThemeId(preferences.colorTheme);
  const displayedThemeId = previewColorTheme ?? savedThemeId;

  const widgetPreviewData = useMemo(
    () => buildWidgetSnapshot(db, preferences, widgetPrefs),
    [db, preferences, widgetPrefs]
  );
  const widgetPreviewPalette = useMemo(() => {
    const def = NEXUS_THEMES[widgetPreviewData.resolvedThemeId];
    return widgetPreviewData.resolvedThemeMode === 'dark' ? def.dark : def.light;
  }, [widgetPreviewData]);

  // Clear unapplied theme preview if user leaves Settings without applying
  useEffect(() => {
    return () => {
      setPreviewColorTheme(null);
    };
  }, [setPreviewColorTheme]);

  const handleApplyTheme = (themeId: ColorThemeId) => {
    setPreviewColorTheme(null);
    updatePreferences({ colorTheme: themeId });
    toast('Theme applied across NEXUS.', 'success');
  };

  const handleExport = () => {
    const payload = exportJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported all NEXUS data to JSON.', 'success');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateNexusImport(parsed);
      if (!check.valid || !check.data) {
        setImportError(check.error || 'Invalid backup file.');
        return;
      }
      const ok = await confirm({
        title: 'Import Workspace Backup',
        message: `Replace your current local data with the backup exported on ${new Date(
          check.data.exportedAt
        ).toLocaleString('en-US')}?`,
        confirmLabel: 'Import & Replace',
      });
      if (ok) {
        importJson(check.data);
      }
    } catch {
      setImportError('Could not parse JSON file. Ensure it is a valid NEXUS backup.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetAll = async () => {
    const ok = await confirm({
      title: 'Clear All Application Data',
      message:
        'This permanently deletes all tasks, courses, grades, study plans, habits, worship logs, notes, and backups stored locally in this browser. Export a JSON backup first if you want to keep a copy.',
      confirmLabel: 'Clear Everything',
      destructive: true,
    });
    if (ok) resetAllData();
  };

  const handleRequestBrowserNotifications = async (checked: boolean) => {
    if (!checked) {
      updateReminderPrefs({ browserNotifications: false });
      return;
    }
    if (typeof Notification === 'undefined') {
      toast('Browser notifications are not supported on this device.', 'warning');
      return;
    }
    if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        toast('Notification permission was declined.', 'info');
        return;
      }
    } else if (Notification.permission === 'denied') {
      toast('Notifications are blocked in your browser site settings.', 'warning');
      return;
    }
    updateReminderPrefs({ browserNotifications: true });
    toast('Browser notifications enabled while NEXUS is open.', 'success');
  };

  const handleTestFocusNotification = async () => {
    setTestingNotify(true);
    try {
      await sendTestNotificationAction();
    } finally {
      setTestingNotify(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-[var(--nexus-text)]">
          Settings & Personalization
        </h1>
        <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
          Local-first workspace preferences, custom themes, Focus Timer, Deep Focus, reminders, and
          JSON data portability.
        </p>
      </div>

      {/* Appearance & Custom Themes */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
              <span>Appearance & Themes</span>
            </h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              Preview any palette live across the workspace before applying, or restore the default theme.
            </p>
          </div>
          <button
            type="button"
            onClick={restoreDefaultTheme}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore Default Theme</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Theme Mode</label>
            <div className="flex gap-2">
              {(['light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updatePreferences({ theme: mode })}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border capitalize ${
                    preferences.theme === mode
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)]'
                      : 'border-[var(--nexus-border)] text-[var(--nexus-text)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Typography</label>
            <select
              value={preferences.fontFamily}
              onChange={(e) =>
                updatePreferences({
                  fontFamily: e.target.value as UserPreferences['fontFamily'],
                })
              }
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
            >
              <option value="Manrope">Manrope (Editorial Sans)</option>
              <option value="DM Sans">DM Sans (Clean Geometric)</option>
              <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Layout Density</label>
            <div className="flex gap-2">
              {(['comfortable', 'compact'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => updatePreferences({ density: d })}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border capitalize ${
                    preferences.density === d
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)]'
                      : 'border-[var(--nexus-border)] text-[var(--nexus-text)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Preview Banner when previewing a different theme */}
        {previewColorTheme && previewColorTheme !== savedThemeId && (
          <div className="p-3 rounded-lg border border-[var(--nexus-accent)] bg-[var(--nexus-surface-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] shrink-0" />
              <span>
                Previewing{' '}
                <strong>
                  {NEXUS_THEME_LIST.find((t) => t.id === previewColorTheme)?.name}
                </strong>{' '}
                live across NEXUS.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewColorTheme(null)}
                className="px-2.5 py-1 rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-muted)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApplyTheme(previewColorTheme)}
                className="px-3 py-1 rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] font-semibold"
              >
                Apply Theme
              </button>
            </div>
          </div>
        )}

        {/* Five Curated Preset Theme Cards with Visual Previews */}
        <div>
          <label className="block text-xs font-medium mb-2.5">Preset Color Themes</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {NEXUS_THEME_LIST.map((themeDef) => {
              const isApplied = savedThemeId === themeDef.id;
              const isPreviewing = previewColorTheme === themeDef.id;
              const previewTokens =
                preferences.theme === 'dark' ? themeDef.dark : themeDef.light;

              return (
                <div
                  key={themeDef.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    isApplied || isPreviewing
                      ? 'border-[var(--nexus-accent)] ring-1 ring-[var(--nexus-accent)]/35 bg-[var(--nexus-surface-subtle)]/40'
                      : 'border-[var(--nexus-border)] bg-[var(--nexus-surface)]'
                  }`}
                >
                  {/* Visual Mini UI Preview */}
                  <div>
                    <div
                      className="rounded-lg p-2.5 border mb-3 space-y-2"
                      style={{
                        backgroundColor: previewTokens.bg,
                        borderColor: previewTokens.border,
                        color: previewTokens.text,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="h-2.5 w-14 rounded-sm"
                          style={{ backgroundColor: previewTokens.text, opacity: 0.85 }}
                        />
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-semibold"
                          style={{
                            backgroundColor: previewTokens.accent,
                            color: previewTokens.accentContrast,
                          }}
                        >
                          Active
                        </span>
                      </div>
                      <div
                        className="rounded p-2 border space-y-1.5"
                        style={{
                          backgroundColor: previewTokens.surface,
                          borderColor: previewTokens.border,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: previewTokens.accent }}
                          />
                          <span
                            className="h-2 w-20 rounded-sm"
                            style={{ backgroundColor: previewTokens.muted, opacity: 0.65 }}
                          />
                        </div>
                        <div className="flex gap-1">
                          {themeDef.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="h-3 flex-1 rounded-sm border border-black/10"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--nexus-text)]">
                          {themeDef.name}
                        </p>
                        <p className="text-[11px] text-[var(--nexus-muted)]">
                          {themeDef.subtitle}
                        </p>
                      </div>
                      {isApplied && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                          <Check className="w-3.5 h-3.5" />
                          <span>Active</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--nexus-muted)] mt-1.5 leading-snug">
                      {themeDef.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewColorTheme(
                          previewColorTheme === themeDef.id ? null : themeDef.id
                        )
                      }
                      className="flex-1 py-1.5 px-2.5 text-[11px] font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)] inline-flex items-center justify-center gap-1"
                    >
                      <Eye className="w-3 h-3" />
                      <span>{displayedThemeId === themeDef.id && isPreviewing ? 'Stop Preview' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyTheme(themeDef.id)}
                      className={`flex-1 py-1.5 px-2.5 text-[11px] font-semibold rounded-lg transition-colors ${
                        isApplied
                          ? 'bg-[var(--nexus-surface-subtle)] text-[var(--nexus-text)] border border-[var(--nexus-border)]'
                          : 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)]'
                      }`}
                    >
                      {isApplied ? 'Selected' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Focus Timer Settings */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Focus Timer</h2>
          <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
            Configure focus, short break, and long break durations, and test completion alerts.
          </p>
        </div>

        <FocusDurationSettingsForm />

        <div className="pt-3 border-t border-[var(--nexus-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={focusTimer.browserNotify}
                onChange={(e) => {
                  if (e.target.checked) void enableTimerNotifications();
                  else void disableTimerNotifications();
                }}
              />
              <span>Completion notifications</span>
            </label>
            <span className="text-[11px] text-[var(--nexus-muted)]">
              Permission:{' '}
              <strong className="text-[var(--nexus-text)]">
                {notificationPermission === 'granted'
                  ? 'Allowed'
                  : notificationPermission === 'denied'
                    ? 'Denied'
                    : notificationPermission === 'unsupported'
                      ? 'Unsupported'
                      : 'Not enabled'}
              </strong>
            </span>
          </div>

          <button
            type="button"
            disabled={testingNotify}
            onClick={() => void handleTestFocusNotification()}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{testingNotify ? 'Sending...' : 'Test Notification'}</span>
          </button>
        </div>
      </section>

      {/* Deep Focus Native Android Do Not Disturb Settings */}
      <section className="space-y-3">
        <DeepFocusPanel />
      </section>

      {/* Profile */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <h2 className="text-base font-semibold">Profile & Goals</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Display Name</label>
            <input
              type="text"
              value={preferences.userName}
              onChange={(e) => updatePreferences({ userName: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Role / Subtitle</label>
            <input
              type="text"
              value={preferences.userRole}
              onChange={(e) => updatePreferences({ userRole: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
            />
          </div>
        </div>
      </section>

      {/* Native Android Home Screen Widget Customization */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
              <span>Android Home Screen Widget</span>
            </h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              Customize the Compact & Expanded native Android widgets. Long-press your Android home screen, open Widgets, and drag NEXUS onto your home screen.
            </p>
          </div>
          <button
            type="button"
            disabled={syncingWidget}
            onClick={async () => {
              setSyncingWidget(true);
              try {
                const ok = await syncWidgetNow();
                toast(
                  ok
                    ? 'Android home screen widget synced.'
                    : 'Widget preferences saved (Android home screen widget updates in the installed Android APK).',
                  ok ? 'success' : 'info'
                );
              } finally {
                setSyncingWidget(false);
              }
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingWidget ? 'animate-spin' : ''}`} />
            <span>Sync Widget Now</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className="space-y-3.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[var(--nexus-muted)] mb-1">
                  Preview Layout
                </label>
                <div className="flex gap-1.5">
                  {(['compact', 'expanded'] as const).map((lay) => (
                    <button
                      key={lay}
                      type="button"
                      onClick={() => updateWidgetPrefs({ layout: lay })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-lg border capitalize ${
                        widgetPrefs.layout === lay
                          ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)]'
                          : 'border-[var(--nexus-border)]'
                      }`}
                    >
                      {lay}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--nexus-muted)] mb-1">
                  Widget Theme
                </label>
                <select
                  value={widgetPrefs.themeId}
                  onChange={(e) =>
                    updateWidgetPrefs({
                      themeId: e.target.value as ColorThemeId | 'follow_app',
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  <option value="follow_app">Follow App Theme</option>
                  {NEXUS_THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--nexus-muted)] mb-1">
                  Widget Mode
                </label>
                <select
                  value={widgetPrefs.themeMode}
                  onChange={(e) =>
                    updateWidgetPrefs({
                      themeMode: e.target.value as 'follow_app' | 'light' | 'dark',
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  <option value="follow_app">Follow App Mode</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgetPrefs.showProgressPct}
                  onChange={(e) => updateWidgetPrefs({ showProgressPct: e.target.checked })}
                />
                <span>Show completion %</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgetPrefs.showNextTask}
                  onChange={(e) => updateWidgetPrefs({ showNextTask: e.target.checked })}
                />
                <span>Show upcoming tasks</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgetPrefs.showAcademicEvent}
                  onChange={(e) => updateWidgetPrefs({ showAcademicEvent: e.target.checked })}
                />
                <span>Show next exam / academic event</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgetPrefs.showQuickActions}
                  onChange={(e) => updateWidgetPrefs({ showQuickActions: e.target.checked })}
                />
                <span>Show quick action buttons</span>
              </label>
            </div>
          </div>

          {/* Live Widget Visual Preview */}
          <div
            className="rounded-2xl border p-4 space-y-3 shadow-sm"
            style={{
              backgroundColor: widgetPreviewPalette.surface,
              borderColor: widgetPreviewPalette.border,
              color: widgetPreviewPalette.text,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider"
                  style={{
                    backgroundColor: widgetPreviewPalette.accent,
                    color: widgetPreviewPalette.accentContrast,
                  }}
                >
                  NEXUS
                </span>
                <span className="text-[11px] font-semibold" style={{ color: widgetPreviewPalette.muted }}>
                  {new Date().toLocaleDateString('en-US', {
                    weekday: widgetPrefs.layout === 'compact' ? 'short' : 'long',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
              {widgetPrefs.showProgressPct && (
                <span className="text-xs font-bold tabular-nums" style={{ color: widgetPreviewPalette.accent }}>
                  {widgetPreviewData.completionPercent}%
                </span>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold tabular-nums">
                {widgetPreviewData.totalTasks > 0
                  ? `${widgetPreviewData.completedTasks} / ${widgetPreviewData.totalTasks} tasks today`
                  : 'No tasks due today'}
              </p>
              <div
                className="h-1.5 rounded-full mt-1.5 overflow-hidden"
                style={{ backgroundColor: widgetPreviewPalette.surfaceSubtle }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${widgetPreviewData.completionPercent}%`,
                    backgroundColor: widgetPreviewPalette.accent,
                  }}
                />
              </div>
            </div>

            {widgetPrefs.showNextTask && (
              <div className="space-y-1.5">
                {widgetPreviewData.upcomingTasks.length === 0 ? (
                  <p className="text-[11px]" style={{ color: widgetPreviewPalette.muted }}>
                    All clear for now
                  </p>
                ) : (
                  widgetPreviewData.upcomingTasks
                    .slice(0, widgetPrefs.layout === 'compact' ? 1 : 3)
                    .map((task) => (
                      <div key={task.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium truncate">
                          {widgetPrefs.layout === 'expanded' ? `• ${task.title}` : task.title}
                        </span>
                        <span className="text-[10px] shrink-0" style={{ color: widgetPreviewPalette.muted }}>
                          {task.timeLabel}
                        </span>
                      </div>
                    ))
                )}
              </div>
            )}

            {widgetPrefs.showAcademicEvent && widgetPreviewData.upcomingAcademic && (
              <div
                className="px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px]"
                style={{ backgroundColor: widgetPreviewPalette.surfaceSubtle }}
              >
                <span className="font-semibold truncate">
                  {widgetPreviewData.upcomingAcademic.courseLabel} · {widgetPreviewData.upcomingAcademic.title}
                </span>
                <span className="font-bold shrink-0" style={{ color: widgetPreviewPalette.accent }}>
                  {widgetPreviewData.upcomingAcademic.countdownLabel}
                </span>
              </div>
            )}

            {widgetPrefs.showQuickActions && widgetPrefs.layout === 'expanded' && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <span
                  className="py-1.5 rounded-lg text-center text-[11px] font-semibold"
                  style={{
                    backgroundColor: widgetPreviewPalette.accent,
                    color: widgetPreviewPalette.accentContrast,
                  }}
                >
                  + Add Task
                </span>
                <span
                  className="py-1.5 rounded-lg text-center text-[11px] font-semibold"
                  style={{ backgroundColor: widgetPreviewPalette.surfaceSubtle }}
                >
                  Focus Timer
                </span>
                <span
                  className="py-1.5 rounded-lg text-center text-[11px] font-semibold"
                  style={{ backgroundColor: widgetPreviewPalette.surfaceSubtle }}
                >
                  Open NEXUS
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Reminders & Language */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Smart Notifications, Reminders & Language</h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5 tabular-nums">
              {upcomingReminders.length} upcoming reminder{upcomingReminders.length === 1 ? '' : 's'} queued
              {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
                ? ` · ${smartSyncStatus.scheduledCount} synced with Android`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void syncSmartRemindersNow()}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Reminders</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.enabled}
              onChange={(e) => updateReminderPrefs({ enabled: e.target.checked })}
            />
            <span>Enable smart reminders</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.browserNotifications}
              onChange={(e) => handleRequestBrowserNotifications(e.target.checked)}
            />
            <span>Browser notifications (while app is open)</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.taskReminders}
              onChange={(e) => updateReminderPrefs({ taskReminders: e.target.checked })}
            />
            <span>Task start, deadline & recurring alerts</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.examReminders}
              onChange={(e) => updateReminderPrefs({ examReminders: e.target.checked })}
            />
            <span>Exam, oral & assessment countdown alerts</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.eventReminders}
              onChange={(e) => updateReminderPrefs({ eventReminders: e.target.checked })}
            />
            <span>Calendar event reminders</span>
          </label>
        </div>

        <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/55 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="text-[var(--nexus-muted)]">
            System Notification Permission:{' '}
            <strong className="text-[var(--nexus-text)] capitalize">{notificationPermission}</strong>
            {Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && (
              <>
                {' · '}Exact Alarms:{' '}
                <strong className="text-[var(--nexus-text)]">
                  {exactAlarmPermission === 'granted' ? 'Allowed' : 'Restricted (inexact batching)'}
                </strong>
              </>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {notificationPermission !== 'granted' && (
              <button
                type="button"
                onClick={() => void requestReminderPermissions()}
                className="px-2.5 py-1 rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] font-medium"
              >
                Grant Permission
              </button>
            )}
            {Capacitor.isNativePlatform() &&
              Capacitor.getPlatform() === 'android' &&
              exactAlarmPermission !== 'granted' && (
                <button
                  type="button"
                  onClick={() => void openAndroidExactAlarmSettings()}
                  className="px-2.5 py-1 rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] font-medium"
                >
                  Exact Alarm Settings
                </button>
              )}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--nexus-border)] flex items-center justify-between text-xs">
          <div>
            <p className="font-medium">Application Language</p>
            <p className="text-[var(--nexus-muted)] mt-0.5">
              English (Active). Workspace architecture supports future localization.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-lg border border-[var(--nexus-border)] font-medium">
            English (US)
          </span>
        </div>
      </section>

      {/* Data Management & Local Privacy */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
              <span>Local Data, Export & Backups</span>
            </h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              All records stay locally on your device via IndexedDB & localStorage. Nothing is sent externally.
            </p>
            <p className="text-xs text-[var(--nexus-text)] mt-1.5 tabular-nums">
              Last backup:{' '}
              <span className="font-medium">
                {preferences.lastBackupAt
                  ? new Date(preferences.lastBackupAt).toLocaleString('en-US')
                  : 'Never'}
              </span>
            </p>
          </div>
          <div className="shrink-0">
            <label className="block text-[11px] font-medium text-[var(--nexus-muted)] mb-1">
              Backup Reminder Interval
            </label>
            <select
              value={preferences.backupReminderDays ?? 7}
              onChange={(e) =>
                updatePreferences({ backupReminderDays: Number(e.target.value) })
              }
              className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
            >
              <option value={0}>Off</option>
              <option value={7}>Every 7 days</option>
              <option value={14}>Every 14 days</option>
              <option value={30}>Every 30 days</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => createBackup()}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Create Local Snapshot</span>
          </button>

          {hasSampleData ? (
            <button
              type="button"
              onClick={clearSampleData}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] text-[var(--nexus-accent-soft)]"
            >
              Remove Sample Data
            </button>
          ) : (
            <button
              type="button"
              onClick={loadSampleData}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)]"
            >
              Load Sample Data
            </button>
          )}

          <button
            type="button"
            onClick={handleResetAll}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-red-300 text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5 ml-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All Data</span>
          </button>
        </div>

        {importError && (
          <p className="text-xs text-red-700 bg-red-50 dark:bg-red-950/40 p-2.5 rounded-lg">
            {importError}
          </p>
        )}

        {/* Saved Snapshots */}
        {db.backups.length > 0 && (
          <div className="pt-3 border-t border-[var(--nexus-border)] space-y-2">
            <p className="text-xs font-semibold">Saved Local Snapshots</p>
            {db.backups.map((b) => (
              <div
                key={b.id}
                className="p-2.5 rounded-lg bg-[var(--nexus-surface-subtle)] flex items-center justify-between gap-3 text-xs"
              >
                <span className="truncate">{b.label}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Restore Snapshot',
                        message: `Restore workspace from "${b.label}"?`,
                        confirmLabel: 'Restore',
                      });
                      if (ok) restoreBackup(b.id);
                    }}
                    className="font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBackup(b.id)}
                    className="text-red-700 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
