import React, { useRef, useState } from 'react';
import { Download, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { UserPreferences } from '../../types/nexus';
import { validateNexusImport } from '../../utils/storage';

const ACCENTS: { hex: UserPreferences['accentColor']; name: string }[] = [
  { hex: '#641F35', name: 'Primary Burgundy' },
  { hex: '#7C2D12', name: 'Warm Terracotta' },
  { hex: '#1E3A5F', name: 'Oxford Navy' },
  { hex: '#2D4F3E', name: 'Botanical Pine' },
  { hex: '#4A304D', name: 'Mulberry Plum' },
];

export const SettingsView: React.FC = () => {
  const {
    db,
    preferences,
    updatePreferences,
    reminderPrefs,
    updateReminderPrefs,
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

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
          Settings & Personalization
        </h1>
        <p className="text-xs text-[#88776E] mt-0.5">
          Local-first workspace preferences, appearance, reminders, and JSON data portability.
        </p>
      </div>

      {/* Profile */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
        <h2 className="text-base font-semibold">Profile & Goals</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Display Name</label>
            <input
              type="text"
              value={preferences.userName}
              onChange={(e) => updatePreferences({ userName: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Role / Subtitle</label>
            <input
              type="text"
              value={preferences.userRole}
              onChange={(e) => updatePreferences({ userRole: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
        <h2 className="text-base font-semibold">Appearance & Theme</h2>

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
                      ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                      : 'border-[#E9D9C7] dark:border-[#352925]'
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
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
                      ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                      : 'border-[#E9D9C7] dark:border-[#352925]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-2">Accent Palette</label>
          <div className="flex flex-wrap gap-2.5">
            {ACCENTS.map((acc) => {
              const active = preferences.accentColor === acc.hex;
              return (
                <button
                  key={acc.hex}
                  type="button"
                  onClick={() => updatePreferences({ accentColor: acc.hex })}
                  className={`px-3 py-2 rounded-lg border text-xs inline-flex items-center gap-2 ${
                    active
                      ? 'border-[#332823] dark:border-[#F7F1E8] font-medium bg-[#F7F1E8] dark:bg-[#2C221E]'
                      : 'border-[#E9D9C7] dark:border-[#352925]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-sm"
                    style={{ backgroundColor: acc.hex }}
                  />
                  <span>{acc.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Reminders & Language */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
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

        <div className="pt-3 border-t border-[#E9D9C7] dark:border-[#352925] flex items-center justify-between text-xs">
          <div>
            <p className="font-medium">Application Language</p>
            <p className="text-[#88776E] mt-0.5">
              English (Active). Workspace architecture supports future localization.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] font-medium">
            English (US)
          </span>
        </div>
      </section>

      {/* Data Management & Local Privacy */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--nexus-accent)]" />
              <span>Local Data, Export & Backups</span>
            </h2>
            <p className="text-xs text-[#88776E] mt-0.5">
              All records stay inside your browser via IndexedDB & localStorage. Nothing is sent externally.
            </p>
            <p className="text-xs text-[#332823] dark:text-[#F7F1E8] mt-1.5 tabular-nums">
              Last backup:{' '}
              <span className="font-medium">
                {preferences.lastBackupAt
                  ? new Date(preferences.lastBackupAt).toLocaleString('en-US')
                  : 'Never'}
              </span>
            </p>
          </div>
          <div className="shrink-0">
            <label className="block text-[11px] font-medium text-[#88776E] mb-1">
              Backup Reminder Interval
            </label>
            <select
              value={preferences.backupReminderDays ?? 7}
              onChange={(e) =>
                updatePreferences({ backupReminderDays: Number(e.target.value) })
              }
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] inline-flex items-center gap-1.5"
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
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Create Local Snapshot</span>
          </button>

          {hasSampleData ? (
            <button
              type="button"
              onClick={clearSampleData}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#8B4052]"
            >
              Remove Sample Data
            </button>
          ) : (
            <button
              type="button"
              onClick={loadSampleData}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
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
          <div className="pt-3 border-t border-[#E9D9C7] dark:border-[#352925] space-y-2">
            <p className="text-xs font-semibold">Saved Local Snapshots</p>
            {db.backups.map((b) => (
              <div
                key={b.id}
                className="p-2.5 rounded-lg bg-[#F7F1E8]/60 dark:bg-[#2C221E] flex items-center justify-between gap-3 text-xs"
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
                    className="font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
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
