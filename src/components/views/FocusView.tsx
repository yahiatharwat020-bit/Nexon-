import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { formatMinutesHuman, getLastNDays, toDateKey } from '../../utils/date';
import { SimpleBarChart } from '../ui/Charts';

type PresetKey = 'pomodoro' | 'extended' | 'deep' | 'custom';

const PRESETS: Record<Exclude<PresetKey, 'custom'>, { label: string; focus: number; brk: number }> = {
  pomodoro: { label: 'Pomodoro (25 / 5)', focus: 25, brk: 5 },
  extended: { label: 'Extended (50 / 10)', focus: 50, brk: 10 },
  deep: { label: 'Deep Focus (90 / 20)', focus: 90, brk: 20 },
};

export const FocusView: React.FC = () => {
  const {
    db,
    focusTimer,
    setFocusTimerConfig,
    startFocusTimer,
    pauseFocusTimer,
    resetFocusTimer,
    skipFocusPhase,
    completeFocusSessionEarly,
    toast,
  } = useNexus();

  const today = toDateKey();
  const [customFocus, setCustomFocus] = useState(focusTimer.focusMinutes);
  const [customBreak, setCustomBreak] = useState(focusTimer.breakMinutes);

  const selectPreset = (preset: PresetKey) => {
    if (focusTimer.isRunning) {
      toast('Pause the active timer before switching presets.', 'warning');
      return;
    }
    if (preset === 'custom') {
      const f = Math.max(5, Math.min(180, customFocus));
      const b = Math.max(1, Math.min(60, customBreak));
      setFocusTimerConfig({
        preset: 'custom',
        mode: 'focus',
        focusMinutes: f,
        breakMinutes: b,
        remainingSeconds: f * 60,
        targetEndMs: null,
      });
    } else {
      const p = PRESETS[preset];
      setFocusTimerConfig({
        preset,
        mode: 'focus',
        focusMinutes: p.focus,
        breakMinutes: p.brk,
        remainingSeconds: p.focus * 60,
        targetEndMs: null,
      });
    }
  };

  const toggleBrowserNotification = async () => {
    if (typeof Notification === 'undefined') {
      toast('Browser notifications are not supported in this browser.', 'warning');
      return;
    }
    if (!focusTimer.browserNotify) {
      if (Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        if (res !== 'granted') {
          toast('Browser notification permission was not granted.', 'info');
          return;
        }
      } else if (Notification.permission === 'denied') {
        toast('Browser notifications are blocked in browser settings.', 'warning');
        return;
      }
      setFocusTimerConfig({ browserNotify: true });
      toast('Browser notifications enabled for timer completion.', 'success');
    } else {
      setFocusTimerConfig({ browserNotify: false });
    }
  };

  const totalPhaseSeconds =
    (focusTimer.mode === 'focus' ? focusTimer.focusMinutes : focusTimer.breakMinutes) * 60;
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((totalPhaseSeconds - focusTimer.remainingSeconds) / Math.max(1, totalPhaseSeconds)) * 100))
  );

  const mins = Math.floor(focusTimer.remainingSeconds / 60);
  const secs = focusTimer.remainingSeconds % 60;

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Timer Column */}
        <section className="lg:col-span-7 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-6 flex flex-col justify-between">
          {/* Preset Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {(['pomodoro', 'extended', 'deep', 'custom'] as PresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => selectPreset(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  focusTimer.preset === key
                    ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                    : 'border-[#E9D9C7] dark:border-[#352925] text-[#332823] dark:text-[#F7F1E8] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]'
                }`}
              >
                {key === 'custom' ? 'Custom' : PRESETS[key].label}
              </button>
            ))}
          </div>

          {focusTimer.preset === 'custom' && !focusTimer.isRunning && (
            <div className="mt-4 p-3 rounded-lg bg-[#F7F1E8]/70 dark:bg-[#2C221E] flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Focus (min)</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={customFocus}
                  onChange={(e) => setCustomFocus(Number(e.target.value) || 25)}
                  className="w-20 px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Break (min)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={customBreak}
                  onChange={(e) => setCustomBreak(Number(e.target.value) || 5)}
                  className="w-20 px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <button
                type="button"
                onClick={() => selectPreset('custom')}
                className="px-3 py-1.5 text-xs font-medium rounded bg-[var(--nexus-accent)] text-[#FFFDF9]"
              >
                Apply
              </button>
            </div>
          )}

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
                  className="text-[#E9D9C7] dark:text-[#352925]"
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
                <span className="text-xs font-medium uppercase tracking-widest text-[#8B4052] dark:text-[#B77B80]">
                  {focusTimer.mode === 'focus' ? 'Focus Phase' : 'Rest Break'}
                </span>
                <span className="mt-1 text-5xl font-semibold font-mono tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
                <span className="mt-1 text-xs text-[#88776E] tabular-nums">
                  {progressPct}% elapsed
                </span>
              </div>
            </div>

            {/* Timer Controls */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {!focusTimer.isRunning ? (
                <button
                  type="button"
                  onClick={startFocusTimer}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>{progressPct > 0 ? 'Resume' : 'Start Focus'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pauseFocusTimer}
                  className="px-6 py-2.5 text-sm font-medium rounded-lg bg-[#332823] dark:bg-[#E9D9C7] text-[#FFFDF9] dark:text-[#332823] inline-flex items-center gap-2"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
              )}

              <button
                type="button"
                onClick={resetFocusTimer}
                className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={skipFocusPhase}
                className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip Phase</span>
              </button>

              {focusTimer.mode === 'focus' && progressPct > 0 && (
                <button
                  type="button"
                  onClick={completeFocusSessionEarly}
                  className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-[var(--nexus-accent)]/40 text-[var(--nexus-accent)] dark:text-[#E9D9C7] inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Log & Complete</span>
                </button>
              )}
            </div>
          </div>

          {/* Preferences Bar */}
          <div className="pt-4 border-t border-[#E9D9C7] dark:border-[#352925] flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={focusTimer.autoBreak}
                onChange={(e) => setFocusTimerConfig({ autoBreak: e.target.checked })}
              />
              <span>Auto-start break</span>
            </label>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setFocusTimerConfig({ soundEnabled: !focusTimer.soundEnabled })}
                className="inline-flex items-center gap-1.5 text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
              >
                {focusTimer.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[var(--nexus-accent)]" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span>Sound {focusTimer.soundEnabled ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleBrowserNotification}
                className="inline-flex items-center gap-1.5 text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
              >
                <Bell
                  className={`w-4 h-4 ${
                    focusTimer.browserNotify ? 'text-[var(--nexus-accent)]' : ''
                  }`}
                />
                <span>Alerts {focusTimer.browserNotify ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Session Context & Stats Column */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Link Focus Session</h2>
            <div>
              <label className="block text-xs text-[#88776E] mb-1">Task</label>
              <select
                value={focusTimer.linkedTaskId}
                onChange={(e) => setFocusTimerConfig({ linkedTaskId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
                <label className="block text-xs text-[#88776E] mb-1">Course / Subject</label>
                <select
                  value={focusTimer.linkedCourseId}
                  onChange={(e) => setFocusTimerConfig({ linkedCourseId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
                <label className="block text-xs text-[#88776E] mb-1">Project</label>
                <select
                  value={focusTimer.linkedProject}
                  onChange={(e) => setFocusTimerConfig({ linkedProject: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
              <label className="block text-xs text-[#88776E] mb-1">Session Notes</label>
              <textarea
                rows={2}
                value={focusTimer.notes}
                onChange={(e) => setFocusTimerConfig({ notes: e.target.value })}
                placeholder="Intentions or milestones for this block..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-[#E9D9C7] dark:border-[#352925]">
              <div>
                <p className="text-xs text-[#88776E]">Focus Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatMinutesHuman(todayStats.minutes)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#88776E]">Sessions Today</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">{todayStats.count}</p>
              </div>
            </div>
            <div className="pt-4">
              <p className="text-xs font-medium text-[#88776E] mb-2">7-Day Focus Minutes</p>
              <SimpleBarChart data={weeklyChart} unit="m" height={135} />
            </div>
          </div>
        </section>
      </div>

      {/* Focus History */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
        <h2 className="text-base font-semibold mb-3">Focus Session History</h2>
        {db.focusSessions.length === 0 ? (
          <p className="text-xs text-[#88776E] py-6 text-center">
            Completed focus blocks will appear here with linked tasks, courses, and notes.
          </p>
        ) : (
          <div className="divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
            {db.focusSessions.slice(0, 12).map((rec) => {
              const task = db.tasks.find((t) => t.id === rec.linkedTaskId);
              const course = db.courses.find((c) => c.id === rec.linkedCourseId);
              return (
                <div key={rec.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {task?.title || course?.name || rec.linkedProject || `${rec.preset} Focus`}
                    </p>
                    <p className="text-xs text-[#88776E] truncate">
                      {rec.date} · {rec.preset}
                      {rec.notes ? ` · ${rec.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-medium tabular-nums text-[var(--nexus-accent)] dark:text-[#E9D9C7] shrink-0">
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
