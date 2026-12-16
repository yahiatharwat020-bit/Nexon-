import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FocusTimerMode, useNexus } from '../../context/NexusContext';
import { formatMinutesHuman, getLastNDays, toDateKey } from '../../utils/date';
import { MAX_DAILY_FOCUS_GOAL, MIN_DAILY_FOCUS_GOAL } from '../../utils/focusDailyCounter';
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
    restartCurrentFocusSession,
    skipFocusPhase,
    completeFocusSessionEarly,
    alarmRinging,
    dismissAlarm,
    dailyFocusSessionsCount,
    dailyFocusGoalSessions,
    setDailyFocusGoal,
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
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [completionPulse, setCompletionPulse] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const standardRingRef = useRef<SVGCircleElement | null>(null);
  const fullScreenRingRef = useRef<SVGCircleElement | null>(null);
  const prevCompletedEndRef = useRef<number | null>(focusTimer.lastCompletedEndMs);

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
  const elapsedSeconds = Math.max(0, totalPhaseSeconds - focusTimer.remainingSeconds);
  const progressRatio = Math.min(1, Math.max(0, elapsedSeconds / Math.max(1, totalPhaseSeconds)));
  const progressPct = Math.round(progressRatio * 100);
  const ringCircumference = 2 * Math.PI * 88;

  // Trigger brief gentle pulse when a phase completes
  useEffect(() => {
    if (
      focusTimer.lastCompletedEndMs &&
      focusTimer.lastCompletedEndMs !== prevCompletedEndRef.current
    ) {
      prevCompletedEndRef.current = focusTimer.lastCompletedEndMs;
      setCompletionPulse(true);
      const t = window.setTimeout(() => setCompletionPulse(false), 1400);
      return () => window.clearTimeout(t);
    }
    prevCompletedEndRef.current = focusTimer.lastCompletedEndMs;
  }, [focusTimer.lastCompletedEndMs]);

  // Independent 60fps SVG stroke interpolation driven strictly by targetEndMs (visual-only)
  useEffect(() => {
    const applyRatioToRings = (ratio: number) => {
      const offset = String(ringCircumference * (1 - ratio));
      if (standardRingRef.current) {
        standardRingRef.current.setAttribute('stroke-dashoffset', offset);
      }
      if (fullScreenRingRef.current) {
        fullScreenRingRef.current.setAttribute('stroke-dashoffset', offset);
      }
    };

    if (!focusTimer.isRunning || !focusTimer.targetEndMs || prefersReducedMotion) {
      applyRatioToRings(progressRatio);
      return;
    }

    let rafId = 0;
    const totalMs = Math.max(1000, totalPhaseSeconds * 1000);
    const targetEnd = focusTimer.targetEndMs;

    const frame = () => {
      const remMs = Math.max(0, targetEnd - Date.now());
      const ratio = Math.min(1, Math.max(0, 1 - remMs / totalMs));
      applyRatioToRings(ratio);
      if (remMs > 0) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    focusTimer.isRunning,
    focusTimer.targetEndMs,
    totalPhaseSeconds,
    progressRatio,
    ringCircumference,
    prefersReducedMotion,
    isFullScreen,
  ]);

  // Support Android hardware back and Escape key to exit Full-Screen without interrupting timer state
  useEffect(() => {
    if (!isFullScreen) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setIsFullScreen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('nexus:back', onBack);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('nexus:back', onBack);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullScreen]);

  const mins = Math.floor(focusTimer.remainingSeconds / 60);
  const secs = focusTimer.remainingSeconds % 60;
  const formattedClock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isNative = Capacitor.isNativePlatform();
  const isAndroid = Capacitor.getPlatform() === 'android';

  const linkedTaskTitle = useMemo(
    () => db.tasks.find((t) => t.id === focusTimer.linkedTaskId)?.title || '',
    [db.tasks, focusTimer.linkedTaskId]
  );
  const linkedCourseLabel = useMemo(() => {
    const crs = db.courses.find((c) => c.id === focusTimer.linkedCourseId);
    return crs ? (crs.code ? `${crs.code} — ${crs.name}` : crs.name) : '';
  }, [db.courses, focusTimer.linkedCourseId]);

  const activeSessionLabel =
    linkedTaskTitle || linkedCourseLabel || focusTimer.linkedProject || 'Unlinked Focus Block';

  const permissionLabel = (() => {
    if (notificationPermission === 'granted') return 'Allowed';
    if (notificationPermission === 'denied') return 'Denied';
    if (notificationPermission === 'unsupported') return 'Unsupported';
    return 'Not enabled';
  })();

  const phaseTitle =
    focusTimer.mode === 'focus'
      ? 'Focus Session'
      : focusTimer.mode === 'long_break'
        ? 'Long Break'
        : 'Short Break';

  const isBreakMode = focusTimer.mode !== 'focus';

  const todayStats = useMemo(() => {
    const todays = db.focusSessions.filter((s) => s.date === today && s.mode === 'focus');
    return {
      minutes: todays.reduce((sum, s) => sum + s.actualMinutes, 0),
      count: dailyFocusSessionsCount,
    };
  }, [db.focusSessions, today, dailyFocusSessionsCount]);

  const dailyGoalPct = Math.min(
    100,
    Math.round((dailyFocusSessionsCount / Math.max(1, dailyFocusGoalSessions)) * 100)
  );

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

  const handleFullScreenEndSession = () => {
    if (focusTimer.mode === 'focus' && elapsedSeconds >= 60) {
      completeFocusSessionEarly();
    } else {
      resetFocusTimer();
    }
  };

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
            <div className="flex flex-wrap items-start justify-between gap-2">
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

              <button
                type="button"
                onClick={() => setIsFullScreen(true)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--nexus-accent)]/45 bg-[var(--nexus-surface-subtle)]/70 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:bg-[var(--nexus-surface-subtle)] inline-flex items-center gap-1.5 shrink-0 transition-colors"
                aria-label="Open Full Screen Focus Timer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Full Screen</span>
              </button>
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
            <motion.div
              animate={
                completionPulse && !prefersReducedMotion
                  ? { scale: [1, 1.03, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className="relative w-56 h-56 flex items-center justify-center"
            >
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
                  ref={standardRingRef}
                  cx="100"
                  cy="100"
                  r="88"
                  fill="none"
                  stroke={isBreakMode ? 'var(--nexus-accent-soft, #8B4052)' : 'var(--nexus-accent, #641F35)'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - progressRatio)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <motion.span
                  key={focusTimer.mode}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="text-xs font-medium uppercase tracking-widest text-[var(--nexus-accent-soft)]"
                >
                  {phaseTitle}
                </motion.span>
                <span className="mt-1 text-5xl font-semibold font-mono tabular-nums text-[var(--nexus-text)]">
                  {formattedClock}
                </span>
                <span className="mt-1 text-xs text-[var(--nexus-muted)] tabular-nums">
                  {progressPct}% elapsed
                </span>
              </div>
            </motion.div>

            {/* Timer Controls */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {!focusTimer.isRunning ? (
                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  type="button"
                  onClick={() => startFocusTimer()}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>{progressPct > 0 ? 'Resume' : `Start ${phaseTitle.split(' ')[0]}`}</span>
                </motion.button>
              ) : (
                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  type="button"
                  onClick={pauseFocusTimer}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--nexus-text)] text-[var(--nexus-surface)] inline-flex items-center gap-2 transition-colors"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </motion.button>
              )}

              <button
                type="button"
                onClick={restartCurrentFocusSession}
                title="Restart active phase from full duration without resetting daily completed sessions"
                className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restart Session</span>
              </button>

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
                  ? 'A live Android countdown notification keeps running in the background or when the app is closed, with Pause, Resume, Reset, and Stop Alarm controls plus system Audio Focus for completion alarms.'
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

          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-[var(--nexus-muted)]">Focus Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatMinutesHuman(todayStats.minutes)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--nexus-muted)]">Sessions Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {todayStats.count}
                  <span className="text-xs font-normal text-[var(--nexus-muted)]">
                    {' '}
                    / {dailyFocusGoalSessions} goal
                  </span>
                </p>
              </div>
            </div>

            {/* Compact Daily Session Counter & Goal Progress */}
            <div className="pt-3 pb-4 border-y border-[var(--nexus-border)] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--nexus-text)]">
                  Daily Session Goal ({dailyGoalPct}%)
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease daily session goal"
                    disabled={dailyFocusGoalSessions <= MIN_DAILY_FOCUS_GOAL}
                    onClick={() => setDailyFocusGoal(dailyFocusGoalSessions - 1)}
                    className="w-6 h-6 rounded border border-[var(--nexus-border)] flex items-center justify-center text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] disabled:opacity-40"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-xs font-mono tabular-nums px-1 min-w-[2.2rem] text-center">
                    {dailyFocusGoalSessions}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase daily session goal"
                    disabled={dailyFocusGoalSessions >= MAX_DAILY_FOCUS_GOAL}
                    onClick={() => setDailyFocusGoal(dailyFocusGoalSessions + 1)}
                    className="w-6 h-6 rounded border border-[var(--nexus-border)] flex items-center justify-center text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-[var(--nexus-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--nexus-accent)] transition-all duration-300"
                  style={{ width: `${dailyGoalPct}%` }}
                />
              </div>
            </div>

            <div>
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

      {/* Immersive Full-Screen Focus Mode Overlay */}
      <AnimatePresence>
        {isFullScreen && (
          <motion.div
            key="nexus-fullscreen-focus"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
            transition={{ duration: prefersReducedMotion ? 0.05 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[90] bg-[var(--nexus-bg)] text-[var(--nexus-text)] flex flex-col justify-between pt-[var(--nexus-safe-top)] pb-[var(--nexus-safe-bottom)] px-6 py-6 overflow-y-auto select-none"
            role="dialog"
            aria-modal="true"
            aria-label="Full-Screen Focus Timer"
          >
            {/* Top Bar */}
            <div className="w-full max-w-4xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-3 py-1 rounded-md text-xs font-semibold uppercase tracking-wider border ${
                    isBreakMode
                      ? 'border-[var(--nexus-accent-soft)]/50 bg-[var(--nexus-surface)] text-[var(--nexus-accent-soft)]'
                      : 'border-[var(--nexus-accent)] bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                  }`}
                >
                  {phaseTitle}
                </span>
                {deepFocusStatus.nexusDeepFocusActive && (
                  <span className="px-2.5 py-1 rounded-md text-[11px] font-medium border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--nexus-accent)]" />
                    <span>Deep Focus DND</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsFullScreen(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1.5 transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Full Screen</span>
              </button>
            </div>

            {/* Center Timer Stage */}
            <div className="flex-1 flex flex-col items-center justify-center py-6 max-w-2xl mx-auto w-full text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--nexus-muted)]">
                Active Focus Target
              </p>
              <h2 className="mt-1.5 text-lg sm:text-xl font-semibold text-[var(--nexus-text)] max-w-md truncate">
                {activeSessionLabel}
              </h2>

              <motion.div
                animate={
                  completionPulse && !prefersReducedMotion
                    ? { scale: [1, 1.035, 1] }
                    : focusTimer.isRunning && !prefersReducedMotion
                      ? { scale: 1 }
                      : { scale: 0.99 }
                }
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="relative w-72 h-72 sm:w-80 sm:h-80 my-8 flex items-center justify-center"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-4 rounded-full pointer-events-none transition-opacity duration-500"
                  style={{
                    opacity: focusTimer.isRunning ? 0.22 : 0.08,
                    background:
                      'radial-gradient(circle, var(--nexus-accent, #641F35) 0%, transparent 72%)',
                  }}
                />
                <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90 relative z-10">
                  <circle
                    cx="100"
                    cy="100"
                    r="88"
                    fill="none"
                    stroke="currentColor"
                    className="text-[var(--nexus-border)]"
                    strokeWidth="6.5"
                  />
                  <circle
                    ref={fullScreenRingRef}
                    cx="100"
                    cy="100"
                    r="88"
                    fill="none"
                    stroke={
                      isBreakMode
                        ? 'var(--nexus-accent-soft, #8B4052)'
                        : 'var(--nexus-accent, #641F35)'
                    }
                    strokeWidth="7.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringCircumference * (1 - progressRatio)}
                  />
                </svg>

                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6">
                  <span className="text-6xl sm:text-7xl font-semibold font-mono tabular-nums tracking-tight text-[var(--nexus-text)]">
                    {formattedClock}
                  </span>
                  <span className="mt-2 text-xs text-[var(--nexus-muted)] tabular-nums">
                    {progressPct}% complete · Cycle #{focusTimer.completedFocusCycles + 1}
                  </span>
                </div>
              </motion.div>

              {alarmRinging.active && (
                <div className="mb-6 px-4 py-3 rounded-xl border border-[var(--nexus-accent)] bg-[var(--nexus-surface)] flex items-center gap-3">
                  <BellRing className="w-4 h-4 text-[var(--nexus-accent)] shrink-0" />
                  <span className="text-xs font-medium">{alarmRinging.title}</span>
                  <button
                    type="button"
                    onClick={dismissAlarm}
                    className="px-3 py-1 text-xs font-semibold rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
                  >
                    Stop Alarm
                  </button>
                </div>
              )}

              {/* Focused Controls */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                {!focusTimer.isRunning ? (
                  <motion.button
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    type="button"
                    onClick={() => startFocusTimer()}
                    className="px-8 py-3.5 text-sm font-semibold rounded-xl bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-2 shadow-lg transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>{progressPct > 0 ? 'Resume' : 'Start Focus'}</span>
                  </motion.button>
                ) : (
                  <motion.button
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    type="button"
                    onClick={pauseFocusTimer}
                    className="px-8 py-3.5 text-sm font-semibold rounded-xl bg-[var(--nexus-text)] text-[var(--nexus-surface)] inline-flex items-center gap-2 shadow-lg transition-colors"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </motion.button>
                )}

                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  type="button"
                  onClick={restartCurrentFocusSession}
                  className="px-4 py-3.5 text-xs font-semibold rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-2 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Restart</span>
                </motion.button>

                <motion.button
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  type="button"
                  onClick={handleFullScreenEndSession}
                  className="px-5 py-3.5 text-xs font-semibold rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-2 transition-colors"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>
                    {focusTimer.mode === 'focus' && elapsedSeconds >= 60
                      ? 'End & Save Session'
                      : 'End Session'}
                  </span>
                </motion.button>
              </div>
            </div>

            {/* Bottom Minimal Status */}
            <div className="w-full max-w-4xl mx-auto flex items-center justify-center text-[11px] text-[var(--nexus-muted)]">
              <span>
                {isNative
                  ? 'Press Back or Exit Full Screen anytime — your timer continues uninterrupted.'
                  : 'Press Esc or Exit Full Screen anytime — your timer continues uninterrupted.'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
