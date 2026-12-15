import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, Download, Eye, Palette, RefreshCw, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { ColorThemeId, UserPreferences } from '../../types/nexus';
import { validateNexusImport } from '../../utils/storage';
import { NEXUS_THEME_LIST, resolveColorThemeId } from '../../utils/themes';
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

  const savedThemeId = resolveColorThemeId(preferences.colorTheme);
  const displayedThemeId = previewColorTheme ?? savedThemeId;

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

      {/* Reminders & Language */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <h2 className="text-base font-semibold">Reminders & Language</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.enabled}
              onChange={(e) => updateReminderPrefs({ enabled: e.target.checked })}
            />
            <span>Enable in-app reminders</span>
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
            <span>Task deadline alerts</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={reminderPrefs.examReminders}
              onChange={(e) => updateReminderPrefs({ examReminders: e.target.checked })}
            />
            <span>Upcoming exam & assessment alerts</span>
          </label>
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
