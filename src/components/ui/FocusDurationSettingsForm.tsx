import React, { useEffect, useState } from 'react';
import {
  FOCUS_MAX_MINUTES,
  FOCUS_MIN_MINUTES,
  inspectDurationDraft,
  LONG_BREAK_MAX_MINUTES,
  LONG_BREAK_MIN_MINUTES,
  sanitizeDurationDraft,
  SHORT_BREAK_MAX_MINUTES,
  SHORT_BREAK_MIN_MINUTES,
  validateAndCommitDurationDraft,
} from '../../utils/focusTimerUtils';
import { useNexus } from '../../context/NexusContext';

interface FocusDurationSettingsFormProps {
  compact?: boolean;
  onCommitted?: (values: {
    focusMinutes: number;
    shortBreakMinutes: number;
    longBreakMinutes: number;
  }) => void;
}

export const FocusDurationSettingsForm: React.FC<FocusDurationSettingsFormProps> = ({
  compact = false,
  onCommitted,
}) => {
  const { focusTimer, setFocusTimerConfig, toast } = useNexus();

  // Temporary string draft state — completely decoupled from validated timer numbers
  // so users can freely select, backspace, clear temporarily, and enter multi-digit numbers.
  const [focusDraft, setFocusDraft] = useState<string>(() => String(focusTimer.focusMinutes));
  const [shortBreakDraft, setShortBreakDraft] = useState<string>(() =>
    String(focusTimer.shortBreakMinutes)
  );
  const [longBreakDraft, setLongBreakDraft] = useState<string>(() =>
    String(focusTimer.longBreakMinutes)
  );
  const [commitNotice, setCommitNotice] = useState<string | null>(null);

  useEffect(() => {
    setFocusDraft(String(focusTimer.focusMinutes));
  }, [focusTimer.focusMinutes]);

  useEffect(() => {
    setShortBreakDraft(String(focusTimer.shortBreakMinutes));
  }, [focusTimer.shortBreakMinutes]);

  useEffect(() => {
    setLongBreakDraft(String(focusTimer.longBreakMinutes));
  }, [focusTimer.longBreakMinutes]);

  const focusCheck = inspectDurationDraft(
    focusDraft,
    'Focus duration',
    FOCUS_MIN_MINUTES,
    FOCUS_MAX_MINUTES
  );
  const shortBreakCheck = inspectDurationDraft(
    shortBreakDraft,
    'Short break',
    SHORT_BREAK_MIN_MINUTES,
    SHORT_BREAK_MAX_MINUTES
  );
  const longBreakCheck = inspectDurationDraft(
    longBreakDraft,
    'Long break',
    LONG_BREAK_MIN_MINUTES,
    LONG_BREAK_MAX_MINUTES
  );

  const commitAll = (opts?: { forceResetPhase?: boolean; showAppliedToast?: boolean }) => {
    const fRes = validateAndCommitDurationDraft(
      focusDraft,
      focusTimer.focusMinutes,
      'Focus duration',
      FOCUS_MIN_MINUTES,
      FOCUS_MAX_MINUTES
    );
    const sRes = validateAndCommitDurationDraft(
      shortBreakDraft,
      focusTimer.shortBreakMinutes,
      'Short break',
      SHORT_BREAK_MIN_MINUTES,
      SHORT_BREAK_MAX_MINUTES
    );
    const lRes = validateAndCommitDurationDraft(
      longBreakDraft,
      focusTimer.longBreakMinutes,
      'Long break',
      LONG_BREAK_MIN_MINUTES,
      LONG_BREAK_MAX_MINUTES
    );

    setFocusDraft(String(fRes.value));
    setShortBreakDraft(String(sRes.value));
    setLongBreakDraft(String(lRes.value));

    const notices = [fRes.adjustmentNotice, sRes.adjustmentNotice, lRes.adjustmentNotice].filter(
      Boolean
    ) as string[];
    setCommitNotice(notices.length > 0 ? notices[0] : null);

    const changed =
      fRes.value !== focusTimer.focusMinutes ||
      sRes.value !== focusTimer.shortBreakMinutes ||
      lRes.value !== focusTimer.longBreakMinutes;

    const activePhaseChanged =
      (focusTimer.mode === 'focus' && fRes.value !== focusTimer.focusMinutes) ||
      (focusTimer.mode === 'short_break' && sRes.value !== focusTimer.shortBreakMinutes) ||
      (focusTimer.mode === 'long_break' && lRes.value !== focusTimer.longBreakMinutes);

    if (changed || opts?.forceResetPhase) {
      const nextRemaining =
        focusTimer.mode === 'focus'
          ? fRes.value * 60
          : focusTimer.mode === 'long_break'
            ? lRes.value * 60
            : sRes.value * 60;

      const matchesPomodoro = fRes.value === 25 && sRes.value === 5 && lRes.value === 15;
      const matchesExtended = fRes.value === 50 && sRes.value === 10 && lRes.value === 25;
      const matchesDeep = fRes.value === 90 && sRes.value === 20 && lRes.value === 30;
      const resolvedPreset = matchesPomodoro
        ? 'pomodoro'
        : matchesExtended
          ? 'extended'
          : matchesDeep
            ? 'deep'
            : 'custom';

      setFocusTimerConfig({
        preset: focusTimer.preset === 'custom' ? 'custom' : resolvedPreset,
        focusMinutes: fRes.value,
        shortBreakMinutes: sRes.value,
        longBreakMinutes: lRes.value,
        breakMinutes: sRes.value,
        ...(!focusTimer.isRunning && (activePhaseChanged || opts?.forceResetPhase)
          ? { remainingSeconds: nextRemaining, targetEndMs: null }
          : {}),
      });
    }

    onCommitted?.({
      focusMinutes: fRes.value,
      shortBreakMinutes: sRes.value,
      longBreakMinutes: lRes.value,
    });

    if (opts?.showAppliedToast) {
      if (notices.length > 0) {
        toast(notices[0], 'warning');
      } else {
        toast(
          `Durations saved: ${fRes.value}m focus / ${sRes.value}m short / ${lRes.value}m long.`,
          'success'
        );
      }
    }
  };

  const disabled = focusTimer.isRunning;

  return (
    <div
      className={`${
        compact ? 'mt-4 p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/75' : 'space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={compact ? 'nexus-focus-dur' : 'nexus-settings-focus-dur'}
            className="block text-[11px] text-[var(--nexus-muted)] mb-1"
          >
            Focus (min)
          </label>
          <input
            id={compact ? 'nexus-focus-dur' : 'nexus-settings-focus-dur'}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            disabled={disabled}
            aria-label="Focus duration in minutes"
            aria-invalid={Boolean(focusCheck.message)}
            value={focusDraft}
            onChange={(e) => {
              setCommitNotice(null);
              setFocusDraft(sanitizeDurationDraft(e.target.value));
            }}
            onBlur={() => commitAll()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
                commitAll({ forceResetPhase: !disabled, showAppliedToast: true });
              }
            }}
            placeholder="25"
            className={`w-22 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border bg-[var(--nexus-surface)] text-[var(--nexus-text)] disabled:opacity-55 ${
              focusCheck.message
                ? 'border-[var(--nexus-accent-soft)]'
                : 'border-[var(--nexus-border)]'
            }`}
          />
        </div>

        <div>
          <label
            htmlFor={compact ? 'nexus-short-break-dur' : 'nexus-settings-short-break-dur'}
            className="block text-[11px] text-[var(--nexus-muted)] mb-1"
          >
            Short Break (min)
          </label>
          <input
            id={compact ? 'nexus-short-break-dur' : 'nexus-settings-short-break-dur'}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            disabled={disabled}
            aria-label="Short break duration in minutes"
            aria-invalid={Boolean(shortBreakCheck.message)}
            value={shortBreakDraft}
            onChange={(e) => {
              setCommitNotice(null);
              setShortBreakDraft(sanitizeDurationDraft(e.target.value));
            }}
            onBlur={() => commitAll()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
                commitAll({ forceResetPhase: !disabled, showAppliedToast: true });
              }
            }}
            placeholder="5"
            className={`w-22 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border bg-[var(--nexus-surface)] text-[var(--nexus-text)] disabled:opacity-55 ${
              shortBreakCheck.message
                ? 'border-[var(--nexus-accent-soft)]'
                : 'border-[var(--nexus-border)]'
            }`}
          />
        </div>

        <div>
          <label
            htmlFor={compact ? 'nexus-long-break-dur' : 'nexus-settings-long-break-dur'}
            className="block text-[11px] text-[var(--nexus-muted)] mb-1"
          >
            Long Break (min)
          </label>
          <input
            id={compact ? 'nexus-long-break-dur' : 'nexus-settings-long-break-dur'}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            disabled={disabled}
            aria-label="Long break duration in minutes"
            aria-invalid={Boolean(longBreakCheck.message)}
            value={longBreakDraft}
            onChange={(e) => {
              setCommitNotice(null);
              setLongBreakDraft(sanitizeDurationDraft(e.target.value));
            }}
            onBlur={() => commitAll()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
                commitAll({ forceResetPhase: !disabled, showAppliedToast: true });
              }
            }}
            placeholder="15"
            className={`w-22 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border bg-[var(--nexus-surface)] text-[var(--nexus-text)] disabled:opacity-55 ${
              longBreakCheck.message
                ? 'border-[var(--nexus-accent-soft)]'
                : 'border-[var(--nexus-border)]'
            }`}
          />
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => commitAll({ forceResetPhase: true, showAppliedToast: true })}
          className="px-3 py-1.5 text-xs font-medium rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] disabled:opacity-50"
        >
          Apply
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--nexus-muted)]">
          Limits: Focus {FOCUS_MIN_MINUTES}–{FOCUS_MAX_MINUTES}m · Short {SHORT_BREAK_MIN_MINUTES}–
          {SHORT_BREAK_MAX_MINUTES}m · Long {LONG_BREAK_MIN_MINUTES}–{LONG_BREAK_MAX_MINUTES}m
          {disabled ? ' (pause active timer to edit)' : ''}
        </span>
      </div>

      {(focusCheck.message || shortBreakCheck.message || longBreakCheck.message || commitNotice) && (
        <p role="status" className="mt-1.5 text-[11px] font-medium text-[var(--nexus-accent-soft)]">
          {focusCheck.message || shortBreakCheck.message || longBreakCheck.message || commitNotice}
        </p>
      )}
    </div>
  );
};
