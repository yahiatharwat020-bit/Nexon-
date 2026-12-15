import type { AlarmSoundId } from './sound';

export const FOCUS_MIN_MINUTES = 1;
export const FOCUS_MAX_MINUTES = 180;
export const SHORT_BREAK_MIN_MINUTES = 1;
export const SHORT_BREAK_MAX_MINUTES = 60;
export const LONG_BREAK_MIN_MINUTES = 5;
export const LONG_BREAK_MAX_MINUTES = 90;

// Backwards-compatible aliases
export const BREAK_MIN_MINUTES = SHORT_BREAK_MIN_MINUTES;
export const BREAK_MAX_MINUTES = SHORT_BREAK_MAX_MINUTES;

export type FocusTimerMode = 'focus' | 'short_break' | 'long_break';

export interface FocusTimerState {
  preset: 'pomodoro' | 'extended' | 'deep' | 'custom';
  mode: FocusTimerMode;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** Kept synced with shortBreakMinutes for legacy callers */
  breakMinutes: number;
  completedFocusCycles: number;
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
  alarmSound: AlarmSoundId;
  lastCompletedEndMs: number | null;
}

export const DEFAULT_FOCUS_TIMER_STATE: FocusTimerState = {
  preset: 'pomodoro',
  mode: 'focus',
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  breakMinutes: 5,
  completedFocusCycles: 0,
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
  alarmSound: 'chime',
  lastCompletedEndMs: null,
};

export function getPhaseDurationMinutes(state: Pick<FocusTimerState, 'mode' | 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'>): number {
  if (state.mode === 'focus') return state.focusMinutes;
  if (state.mode === 'long_break') return state.longBreakMinutes;
  return state.shortBreakMinutes;
}

export function normalizeFocusMode(mode: unknown): FocusTimerMode {
  if (mode === 'short_break' || mode === 'break') return 'short_break';
  if (mode === 'long_break') return 'long_break';
  return 'focus';
}

export function hydrateFocusTimerState(
  raw: (Partial<FocusTimerState> & { mode?: unknown }) | null | undefined,
  nowMs = Date.now()
): FocusTimerState {
  const input = raw || {};
  const mode = normalizeFocusMode(input.mode);

  const rawShortBreak =
    typeof input.shortBreakMinutes === 'number'
      ? input.shortBreakMinutes
      : typeof input.breakMinutes === 'number'
        ? input.breakMinutes
        : DEFAULT_FOCUS_TIMER_STATE.shortBreakMinutes;

  const focusMinutes = clampDuration(
    typeof input.focusMinutes === 'number' ? input.focusMinutes : DEFAULT_FOCUS_TIMER_STATE.focusMinutes,
    25,
    FOCUS_MIN_MINUTES,
    FOCUS_MAX_MINUTES
  );
  const shortBreakMinutes = clampDuration(
    rawShortBreak,
    5,
    SHORT_BREAK_MIN_MINUTES,
    SHORT_BREAK_MAX_MINUTES
  );
  const longBreakMinutes = clampDuration(
    typeof input.longBreakMinutes === 'number'
      ? input.longBreakMinutes
      : DEFAULT_FOCUS_TIMER_STATE.longBreakMinutes,
    15,
    LONG_BREAK_MIN_MINUTES,
    LONG_BREAK_MAX_MINUTES
  );

  const merged: FocusTimerState = {
    ...DEFAULT_FOCUS_TIMER_STATE,
    ...input,
    mode,
    focusMinutes,
    shortBreakMinutes,
    longBreakMinutes,
    breakMinutes: shortBreakMinutes,
    completedFocusCycles:
      typeof input.completedFocusCycles === 'number' && input.completedFocusCycles >= 0
        ? input.completedFocusCycles
        : 0,
  };

  if (merged.alarmSound !== 'chime' && merged.alarmSound !== 'bell' && merged.alarmSound !== 'pulse') {
    merged.alarmSound = 'chime';
  }

  if (merged.isRunning && merged.targetEndMs) {
    merged.remainingSeconds = computeRemainingSeconds(merged.targetEndMs, merged.remainingSeconds, nowMs);
  } else {
    const phaseMax = getPhaseDurationMinutes(merged) * 60;
    if (
      typeof merged.remainingSeconds !== 'number' ||
      Number.isNaN(merged.remainingSeconds) ||
      merged.remainingSeconds < 0
    ) {
      merged.remainingSeconds = phaseMax;
    }
  }

  return merged;
}

/**
 * Allows free multi-digit typing and temporarily empty strings while editing,
 * stripping only non-digit characters (clean on Android touch keyboards).
 */
export function sanitizeDurationDraft(raw: string): string {
  return raw.replace(/[^\d]/g, '').slice(0, 3);
}

export function clampDuration(value: number, fallback: number, min: number, max: number): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface DurationValidationResult {
  valid: boolean;
  value: number;
  error: string | null;
  wasAdjusted: boolean;
  adjustmentNotice: string | null;
}

/**
 * Checks a draft string without modifying the input buffer (used for non-blocking validation feedback).
 */
export function inspectDurationDraft(
  draft: string,
  label: string,
  min: number,
  max: number
): { isEmpty: boolean; isOutOfRange: boolean; message: string | null } {
  const trimmed = draft.trim();
  if (!trimmed) {
    return {
      isEmpty: true,
      isOutOfRange: false,
      message: `Enter ${min}–${max} min for ${label.toLowerCase()}.`,
    };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    return {
      isEmpty: false,
      isOutOfRange: true,
      message: `${label} must be between ${min} and ${max} minutes.`,
    };
  }
  return { isEmpty: false, isOutOfRange: false, message: null };
}

/**
 * Validates and commits a draft string when editing finishes, Apply is tapped, or Start is clicked.
 */
export function validateAndCommitDurationDraft(
  draft: string,
  fallback: number,
  label: string,
  min: number,
  max: number
): DurationValidationResult {
  const safeFallback = clampDuration(fallback, min, min, max);
  const trimmed = draft.trim();
  if (!trimmed) {
    return {
      valid: false,
      value: safeFallback,
      error: `${label} cannot be empty (restored ${safeFallback}m).`,
      wasAdjusted: true,
      adjustmentNotice: `${label} cannot be empty — restored to ${safeFallback}m.`,
    };
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) {
    return {
      valid: false,
      value: safeFallback,
      error: `${label} must be a whole number (${min}–${max}m).`,
      wasAdjusted: true,
      adjustmentNotice: `${label} adjusted to ${safeFallback}m.`,
    };
  }

  if (parsed < min || parsed > max) {
    const clamped = clampDuration(parsed, safeFallback, min, max);
    return {
      valid: false,
      value: clamped,
      error: `${label} must be ${min}–${max} minutes (adjusted to ${clamped}m).`,
      wasAdjusted: true,
      adjustmentNotice: `${label} must be ${min}–${max} min — adjusted to ${clamped}m.`,
    };
  }

  return {
    valid: true,
    value: parsed,
    error: null,
    wasAdjusted: false,
    adjustmentNotice: null,
  };
}

export function parseDurationDraft(
  draft: string,
  fallback: number,
  min: number,
  max: number
): number {
  const trimmed = draft.trim();
  if (!trimmed) return clampDuration(fallback, fallback, min, max);
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) return clampDuration(fallback, fallback, min, max);
  return clampDuration(parsed, fallback, min, max);
}

export function computeRemainingSeconds(
  targetEndMs: number | null,
  fallbackRemaining: number,
  nowMs = Date.now()
): number {
  if (!targetEndMs) return Math.max(0, fallbackRemaining);
  return Math.max(0, Math.ceil((targetEndMs - nowMs) / 1000));
}

export function computePhaseCompletionTransition(
  prev: FocusTimerState,
  nowMs = Date.now()
): { nextState: FocusTimerState; completedMode: FocusTimerMode; completedEndMs: number } | null {
  if (!prev.isRunning || !prev.targetEndMs) return null;
  if (prev.lastCompletedEndMs === prev.targetEndMs) return null;

  const remaining = computeRemainingSeconds(prev.targetEndMs, prev.remainingSeconds, nowMs);
  if (remaining > 0) return null;

  const completedEndMs = prev.targetEndMs;
  const completedMode = prev.mode;

  let nextCycles = prev.completedFocusCycles;
  let nextMode: FocusTimerMode;
  if (completedMode === 'focus') {
    nextCycles += 1;
    // Every 4th completed focus block transitions to long break; otherwise short break
    nextMode = nextCycles % 4 === 0 ? 'long_break' : 'short_break';
  } else {
    nextMode = 'focus';
  }

  const nextSeconds =
    getPhaseDurationMinutes({
      mode: nextMode,
      focusMinutes: prev.focusMinutes,
      shortBreakMinutes: prev.shortBreakMinutes,
      longBreakMinutes: prev.longBreakMinutes,
    }) * 60;

  const shouldAutoRunBreak = prev.autoBreak && nextMode !== 'focus';

  return {
    completedMode,
    completedEndMs,
    nextState: {
      ...prev,
      mode: nextMode,
      completedFocusCycles: nextCycles,
      isRunning: shouldAutoRunBreak,
      remainingSeconds: nextSeconds,
      targetEndMs: shouldAutoRunBreak ? nowMs + nextSeconds * 1000 : null,
      lastCompletedEndMs: completedEndMs,
    },
  };
}
