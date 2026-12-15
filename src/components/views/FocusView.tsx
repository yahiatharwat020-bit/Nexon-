import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FocusTimerMode, useNexus } from '../../context/NexusContext';
import { formatMinutesHuman, getLastNDays, toDateKey } from '../../utils/date';
import { getPhaseDurationMinutes } from '../../utils/focusTimerUtils';
import { ALARM_SOUND_OPTIONS, AlarmSoundId, testAlarmSound } from '../../utils/sound';
import { SimpleBarChart } from '../ui/Charts';
import { DeepFocusPanel } from '../ui/DeepFocusPanel';
import { FocusDurationSettingsForm } from '../ui/FocusDurationSettingsForm';

type PresetKey = 'pomodoro' | 'extended' | 'deep' | 'custom';

const PRESETS: Record<
  Exclude<PresetKey, 'custom'>,
  { label: string; focus: number; shortBrk: number; longBrk: number }
> = {
  pomodoro: { label: 'Pomodoro (25 / 5 / 15)', focus: 25, shortBrk: 5, longBrk: 15 },
  extended: { label: 'Extended (50 / 10 / 25)', focus: 50, shortBrk: 10, longBrk: 25 },
  deep: { label: 'Deep Focus (90 / 20 / 30)', focus: 90, shortBrk: 20, longBrk: 30 },
};

const PHASE_LABELS: { id: FocusTimerMode; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'short_break', label: 'Short Break' },
  { id: 'long_break', label: 'Long Break' },
];

export const FocusView: React.FC = () => {
  const {
    db,
    focusTimer,
    setFocusTimerConfig,
    switchFocusMode,
    startFocusTimer,
    pauseFocusTimer,
    resetFocusTimer,
    skipFocusPhase,
    completeFocusSessionEarly,
    alarmRinging,
    dismissAlarm,
    notificationPermission,
    exactAlarmPermission,
    enableTimerNotifications,
    disableTimerNotifications,
    sendTestNotificationAction,
    openAndroidExactAlarmSettings,
    deepFocusStatus,
    emergencyExitDeepFocus,
    toast,
  } = useNexus();

  const today = toDateKey();
  const [testingNotify, setTestingNotify] = useState(false);

  const selectPreset = (preset: PresetKey) => {
    if (focusTimer.isRunning) {
      toast('Pause the active timer before switching presets.', 'warning');
      return;
    }
    if (preset === 'custom') {
      setFocusTimerConfig({
        preset: 'custom',
        mode: 'focus',
        remainingSeconds: focusTimer.focusMinutes * 60,
        targetEndMs: null,
      });
    } else {
      const p = PRESETS[preset];
      setFocusTimerConfig({
        preset,
        mode: 'focus',
        focusMinutes: p.focus,
        shortBreakMinutes: p.shortBrk,
        longBreakMinutes: p.longBrk,
        breakMinutes: p.shortBrk,
        remainingSeconds: p.focus * 60,
        targetEndMs: null,
      });
    }
  };

  const handleToggleNotification = async () => {
    if (focusTimer.browserNotify) {
      await disableTimerNotifications();
    } else {
      await enableTimerNotifications();
    }
  };

  const handleTestSound = () => {
    const played = testAlarmSound(focusTimer.alarmSound);
    if (played) {
      toast('Playing completion alarm preview.', 'info');
    } else {
      toast('Web Audio playback is unavailable in this environment.', 'warning');
    }
  };

  const handleTestNotification = async () => {
    setTestingNotify(true);
    try {
      await sendTestNotificationAction();
    } finally {
      setTestingNotify(false);
    }
  };

  const totalPhaseSeconds = getPhaseDurationMinutes(focusTimer) * 60;
  const progressPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        ((totalPhaseSeconds - focusTimer.remainingSeconds) / Math.max(1, totalPhaseSeconds)) * 100
      )
    )
  );

  const mins = Math.floor(focusTimer.remainingSeconds / 60);
  const secs = focusTimer.remainingSeconds % 60;
  const isNative = Capacitor.isNativePlatform();
  const isAndroid = Capacitor.getPlatform() === 'android';

  const permissionLabel = (() => {
    if (notificationPermission === 'granted') return 'Allowed';
    if (notificationPermission === 'denied') return 'Denied';
    if (notificationPermission === 'unsupported') return 'Unsupported';
    return 'Not enabled';
  })();

  const phaseTitle =
    focusTimer.mode === 'focus'
      ? 'Focus Phase'
      : focusTimer.mode === 'long_break'
        ? 'Long Break'
        : 'Short Break';

  const todayStats = useMemo(() => {
    const todays = db.focusSessions.filter((s) => s.date === today && s.mode === 'focus');
    return {
      minutes: todays.reduce((sum, s) => sum + s.actualMinutes, 0),
      count: todays.length,
    };
  }, [db.focusSessions, today]);

  const weeklyChart = useMemo(() => {
    const days = getLastNDays(7, today);
    return days.map((dk) => {
      const minsSum = db.focusSessions
        .filter((s) => s.date === dk && s.mode === 'focus')
        .reduce((sum, s) => sum + s.actualMinutes, 0);
      return {
        label: dk.slice(5),
        value: minsSum,
        hint: `${dk}: ${formatMinutesHuman(minsSum)}`,
      };
    });
  }, [db.focusSessions, today]);

  return (
    <div className="space-y-6">
      {deepFocusStatus.nexusDeepFocusActive && (
        <div
          role="status"
          className="rounded-xl border border-[var(--nexus-accent)] bg-[var(--nexus-surface)] p-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--nexus-text)]">
                Deep Focus Active — Android Do Not Disturb ON
              </p>
              <p className="text-xs text-[var(--nexus-muted)] truncate">
                {deepFocusStatus.preexistingDnd
                  ? 'Pre-existing phone Do Not Disturb mode preserved.'
                  : 'Previous interruption state will restore when Deep Focus ends.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void emergencyExitDeepFocus()}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-400/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 shrink-0"
          >
            <ShieldOff className="w-3.5 h-3.5" />
            <span>Emergency Exit</span>
          </button>
        </div>
      )}

      {alarmRinging.active && (
        <div
          role="alert"
          className="rounded-xl border-2 border-[var(--nexus-accent)] bg-[var(--nexus-surface)] p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--nexus-text)]">{alarmRinging.title}</p>
              <p className="text-xs text-[var(--nexus-muted)] truncate">{alarmRinging.body}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissAlarm}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] shrink-0"
          >
            Stop Alarm
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Timer Column */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-6 flex flex-col justify-between">
          <div>
            {/* Preset Selector */}
            <div className="flex flex-wrap items-center gap-2">
              {(['pomodoro', 'extended', 'deep', 'custom'] as PresetKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPreset(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    focusTimer.preset === key
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)]'
                      : 'border-[var(--nexus-border)] text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)]'
                  }`}
                >
                  {key === 'custom' ? 'Custom' : PRESETS[key].label}
                </button>
              ))}
            </div>

            {/* Phase Selector Tabs */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {PHASE_LABELS.map((ph) => {
                const active = focusTimer.mode === ph.id;
                return (
                  <button
                    key={ph.id}
                    type="button"
                    disabled={focusTimer.isRunning}
                    onClick={() => switchFocusMode(ph.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors disabled:opacity-60 ${
                      active
                        ? 'border-[var(--nexus-accent)] bg-[var(--nexus-surface-subtle)] text-[var(--nexus-accent)] dark:text-[var(--nexus-text)] font-semibold'
                        : 'border-transparent text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]'
                    }`}
                  >
                    {ph.label}
                  </button>
                );
              })}
            </div>

            {/* Editable Focus, Short Break & Long Break Durations */}
            {!focusTimer.isRunning && <FocusDurationSettingsForm compact />}
          </div>

          {/* Circular Architectural Readout */}
          <div className="my-8 flex flex-col items-center justify-center">
            <div className="relative w-56 h-56 flex items-center justify-center">
              <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
                <circle
                  cx="100"
                  cy="100"
                  r="88"
                  fill="none"
                  stroke="currentColor"
                  className="text-[var(--nexus-border)]"
                  strokeWidth="8"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="88"
                  fill="none"
                  stroke="var(--nexus-accent, #641F35)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 88}
                  strokeDashoffset={2 * Math.PI * 88 * (1 - progressPct / 100)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-medium uppercase tracking-widest text-[var(--nexus-accent-soft)]">
                  {phaseTitle}
                </span>
                <span className="mt-1 text-5xl font-semibold font-mono tabular-nums text-[var(--nexus-text)]">
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
                <span className="mt-1 text-xs text-[var(--nexus-muted)] tabular-nums">
                  {progressPct}% elapsed
                </span>
              </div>
            </div>

            {/* Timer Controls */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {!focusTimer.isRunning ? (
                <button
                  type="button"
                  onClick={() => startFocusTimer()}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>{progressPct > 0 ? 'Resume' : `Start ${phaseTitle.split(' ')[0]}`}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pauseFocusTimer}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--nexus-text)] text-[var(--nexus-surface)] inline-flex items-center gap-2"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
              )}

              <button
                type="button"
                onClick={resetFocusTimer}
                className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={skipFocusPhase}
                className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip Phase</span>
              </button>

              {focusTimer.mode === 'focus' && progressPct > 0 && (
                <button
                  type="button"
                  onClick={completeFocusSessionEarly}
                  className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[var(--nexus-accent)]/40 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Log & Complete</span>
                </button>
              )}
            </div>
          </div>

          {/* Preferences, Alarm Sound (Unchanged) & Native Notifications */}
          <div className="pt-4 border-t border-[var(--nexus-border)] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={focusTimer.autoBreak}
                  onChange={(e) => setFocusTimerConfig({ autoBreak: e.target.checked })}
                />
                <span>Auto-start break</span>
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFocusTimerConfig({ soundEnabled: !focusTimer.soundEnabled })}
                  className="inline-flex items-center gap-1.5 text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
                >
                  {focusTimer.soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                  <span>Sound {focusTimer.soundEnabled ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleToggleNotification()}
                  className="inline-flex items-center gap-1.5 text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
                >
                  {focusTimer.browserNotify ? (
                    <Bell className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
                  ) : (
                    <BellOff className="w-4 h-4" />
                  )}
                  <span>Alerts {focusTimer.browserNotify ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/75 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label htmlFor="nexus-alarm-tone" className="text-[11px] text-[var(--nexus-muted)]">
                    Alarm tone:
                  </label>
                  <select
                    id="nexus-alarm-tone"
                    value={focusTimer.alarmSound}
                    onChange={(e) =>
                      setFocusTimerConfig({ alarmSound: e.target.value as AlarmSoundId })
                    }
                    className="px-2 py-1 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
                  >
                    {ALARM_SOUND_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestSound}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)]"
                  >
                    Test Sound
                  </button>
                  <button
                    type="button"
                    disabled={testingNotify}
                    onClick={() => void handleTestNotification()}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)] disabled:opacity-50"
                  >
                    {testingNotify ? 'Sending...' : 'Test Notification'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nexus-muted)]">
                <span>
                  Notification permission:{' '}
                  <strong className="font-medium text-[var(--nexus-text)]">
                    {permissionLabel}
                  </strong>
                  {notificationPermission === 'denied' &&
                    ' — open Android App Settings or browser site settings to allow.'}
                </span>
                {isNative &&
                  isAndroid &&
                  exactAlarmPermission !== 'granted' &&
                  exactAlarmPermission !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={() => void openAndroidExactAlarmSettings()}
                      className="underline text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] font-medium"
                    >
                      Enable exact alarms
                    </button>
                  )}
              </div>

              <p className="text-[11px] text-[var(--nexus-muted)] leading-relaxed">
                {isNative
                  ? 'Scheduled Android notifications deliver on completion even in the background or when locked (subject to OS permissions and battery optimization). Continuous in-app alarm playback runs while NEXUS is open; OS notification sound handles background alerts.'
                  : 'Web audio alarm plays while this tab is open. Browser notifications alert when permission is allowed and the browser remains running.'}
              </p>
            </div>
          </div>
        </section>

        {/* Session Context & Stats Column */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Link Focus Session</h2>
            <div>
              <label className="block text-xs text-[var(--nexus-muted)] mb-1">Task</label>
              <select
                value={focusTimer.linkedTaskId}
                onChange={(e) => setFocusTimerConfig({ linkedTaskId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
              >
                <option value="">None</option>
                {db.tasks
                  .filter((t) => !t.completed)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--nexus-muted)] mb-1">
                  Course / Subject
                </label>
                <select
                  value={focusTimer.linkedCourseId}
                  onChange={(e) => setFocusTimerConfig({ linkedCourseId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
                >
                  <option value="">None</option>
                  {db.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--nexus-muted)] mb-1">Project</label>
                <select
                  value={focusTimer.linkedProject}
                  onChange={(e) => setFocusTimerConfig({ linkedProject: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
                >
                  <option value="">None</option>
                  {db.projects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--nexus-muted)] mb-1">Session Notes</label>
              <textarea
                rows={2}
                value={focusTimer.notes}
                onChange={(e) => setFocusTimerConfig({ notes: e.target.value })}
                placeholder="Intentions or milestones for this block..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-[var(--nexus-border)]">
              <div>
                <p className="text-xs text-[var(--nexus-muted)]">Focus Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatMinutesHuman(todayStats.minutes)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--nexus-muted)]">Sessions Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">{todayStats.count}</p>
              </div>
            </div>
            <div className="pt-4">
              <p className="text-xs font-medium text-[var(--nexus-muted)] mb-2">
                7-Day Focus Minutes
              </p>
              <SimpleBarChart data={weeklyChart} unit="m" height={135} />
            </div>
          </div>
        </section>
      </div>

      {/* Deep Focus Native Android Do Not Disturb Panel */}
      <DeepFocusPanel />

      {/* Focus History */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
        <h2 className="text-base font-semibold mb-3">Focus Session History</h2>
        {db.focusSessions.length === 0 ? (
          <p className="text-xs text-[var(--nexus-muted)] py-6 text-center">
            Completed focus blocks will appear here with linked tasks, courses, and notes.
          </p>
        ) : (
          <div className="divide-y divide-[var(--nexus-border)]/70">
            {db.focusSessions.slice(0, 12).map((rec) => {
              const task = db.tasks.find((t) => t.id === rec.linkedTaskId);
              const course = db.courses.find((c) => c.id === rec.linkedCourseId);
              return (
                <div key={rec.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {task?.title || course?.name || rec.linkedProject || `${rec.preset} Focus`}
                    </p>
                    <p className="text-xs text-[var(--nexus-muted)] truncate">
                      {rec.date} · {rec.preset}
                      {rec.notes ? ` · ${rec.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-medium tabular-nums text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] shrink-0">
                    {rec.actualMinutes}m
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
