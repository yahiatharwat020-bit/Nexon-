import type { FocusSessionRecord } from '../types/nexus';
import { toDateKey } from './date';

export const DAILY_FOCUS_COUNTER_KEY = 'nexus_daily_focus_counter_v1';
export const DEFAULT_DAILY_FOCUS_GOAL = 4;
export const MIN_DAILY_FOCUS_GOAL = 1;
export const MAX_DAILY_FOCUS_GOAL = 20;

export interface DailyFocusCounterState {
  /** Local calendar date YYYY-MM-DD currently tracked by the daily counter */
  activeDateKey: string;
  /** Accumulated sessions carried forward when the user taps "Continue" at midnight */
  carriedOverCount: number;
  /** Number of today's focusSessions already recorded before clicking "Start New Day" */
  resetBaselineOffset: number;
  /** Date key for which the midnight prompt was already answered/dismissed */
  promptHandledDateKey: string | null;
  /** Daily session target for compact progress bar */
  dailyGoalSessions: number;
}

export interface MidnightPromptInfo {
  previousDateKey: string;
  todayDateKey: string;
  previousCount: number;
  timerIsActive: boolean;
}

export function clampDailyGoal(goal: unknown): number {
  const num = typeof goal === 'number' ? goal : Number(goal);
  if (!Number.isFinite(num) || Number.isNaN(num)) return DEFAULT_DAILY_FOCUS_GOAL;
  return Math.max(MIN_DAILY_FOCUS_GOAL, Math.min(MAX_DAILY_FOCUS_GOAL, Math.round(num)));
}

export function createDefaultDailyCounterState(todayKey = toDateKey()): DailyFocusCounterState {
  return {
    activeDateKey: todayKey,
    carriedOverCount: 0,
    resetBaselineOffset: 0,
    promptHandledDateKey: null,
    dailyGoalSessions: DEFAULT_DAILY_FOCUS_GOAL,
  };
}

export function loadDailyCounterState(todayKey = toDateKey()): DailyFocusCounterState {
  try {
    const raw = localStorage.getItem(DAILY_FOCUS_COUNTER_KEY);
    if (!raw) return createDefaultDailyCounterState(todayKey);
    const parsed = JSON.parse(raw) as Partial<DailyFocusCounterState>;
    return {
      activeDateKey:
        typeof parsed.activeDateKey === 'string' && parsed.activeDateKey
          ? parsed.activeDateKey
          : todayKey,
      carriedOverCount:
        typeof parsed.carriedOverCount === 'number' && parsed.carriedOverCount >= 0
          ? Math.floor(parsed.carriedOverCount)
          : 0,
      resetBaselineOffset:
        typeof parsed.resetBaselineOffset === 'number' && parsed.resetBaselineOffset >= 0
          ? Math.floor(parsed.resetBaselineOffset)
          : 0,
      promptHandledDateKey:
        typeof parsed.promptHandledDateKey === 'string' && parsed.promptHandledDateKey
          ? parsed.promptHandledDateKey
          : null,
      dailyGoalSessions: clampDailyGoal(parsed.dailyGoalSessions),
    };
  } catch {
    return createDefaultDailyCounterState(todayKey);
  }
}

export function saveDailyCounterState(state: DailyFocusCounterState): void {
  try {
    localStorage.setItem(DAILY_FOCUS_COUNTER_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function countFocusSessionsOnDate(
  focusSessions: FocusSessionRecord[],
  dateKey: string
): number {
  let count = 0;
  for (const s of focusSessions) {
    if (s.mode === 'focus' && s.date === dateKey) {
      count += 1;
    }
  }
  return count;
}

export function getFocusMinutesOnDate(
  focusSessions: FocusSessionRecord[],
  dateKey: string
): number {
  let mins = 0;
  for (const s of focusSessions) {
    if (s.mode === 'focus' && s.date === dateKey) {
      mins += s.actualMinutes;
    }
  }
  return mins;
}

/**
 * Computes the user-visible daily focus session count.
 * When activeDateKey === todayKey, reflects carriedOver + (sessionsToday - resetBaselineOffset).
 * Before a midnight prompt is answered, also exposes previousCount for the prompt context.
 */
export function getDisplayedDailyFocusCount(
  state: DailyFocusCounterState,
  focusSessions: FocusSessionRecord[],
  todayKey = toDateKey()
): number {
  if (todayKey > state.activeDateKey) {
    const prevRaw = countFocusSessionsOnDate(focusSessions, state.activeDateKey);
    const prevCount = state.carriedOverCount + Math.max(0, prevRaw - state.resetBaselineOffset);
    const todayRaw = countFocusSessionsOnDate(focusSessions, todayKey);
    return prevCount + todayRaw;
  }
  const todayRaw = countFocusSessionsOnDate(focusSessions, todayKey);
  return state.carriedOverCount + Math.max(0, todayRaw - state.resetBaselineOffset);
}

/**
 * Checks whether a local calendar day rollover occurred and whether the Midnight Dialog should show.
 * Returns either a MidnightPromptInfo or a silent auto-advance state if there was nothing active/carried.
 */
export function evaluateMidnightRollover(
  state: DailyFocusCounterState,
  focusSessions: FocusSessionRecord[],
  timerIsActive: boolean,
  todayKey = toDateKey()
): {
  prompt: MidnightPromptInfo | null;
  autoUpdatedState: DailyFocusCounterState | null;
} {
  if (state.activeDateKey === todayKey) {
    return { prompt: null, autoUpdatedState: null };
  }

  // Backward date/timezone change (e.g., traveling west or adjusting device clock back):
  // silently realign activeDateKey without triggering a false "New Day" rollover prompt.
  if (todayKey < state.activeDateKey) {
    return {
      prompt: null,
      autoUpdatedState: {
        ...state,
        activeDateKey: todayKey,
        resetBaselineOffset: 0,
        promptHandledDateKey: null,
      },
    };
  }

  const prevRaw = countFocusSessionsOnDate(focusSessions, state.activeDateKey);
  const previousCount = state.carriedOverCount + Math.max(0, prevRaw - state.resetBaselineOffset);

  if (state.promptHandledDateKey === todayKey) {
    return { prompt: null, autoUpdatedState: null };
  }

  if (previousCount > 0 || timerIsActive) {
    return {
      prompt: {
        previousDateKey: state.activeDateKey,
        todayDateKey: todayKey,
        previousCount,
        timerIsActive,
      },
      autoUpdatedState: null,
    };
  }

  // Nothing accumulated yesterday and no active timer — silently advance to the new local date
  return {
    prompt: null,
    autoUpdatedState: {
      ...state,
      activeDateKey: todayKey,
      carriedOverCount: 0,
      resetBaselineOffset: 0,
      promptHandledDateKey: todayKey,
    },
  };
}

export function resolveMidnightContinue(
  state: DailyFocusCounterState,
  focusSessions: FocusSessionRecord[],
  todayKey = toDateKey()
): DailyFocusCounterState {
  const prevRaw = countFocusSessionsOnDate(focusSessions, state.activeDateKey);
  const carriedCount =
    state.activeDateKey === todayKey
      ? state.carriedOverCount
      : state.carriedOverCount + Math.max(0, prevRaw - state.resetBaselineOffset);

  return {
    ...state,
    activeDateKey: todayKey,
    carriedOverCount: carriedCount,
    resetBaselineOffset: 0,
    promptHandledDateKey: todayKey,
  };
}

export function resolveMidnightStartNewDay(
  state: DailyFocusCounterState,
  focusSessions: FocusSessionRecord[],
  todayKey = toDateKey()
): DailyFocusCounterState {
  const alreadyRecordedToday = countFocusSessionsOnDate(focusSessions, todayKey);
  return {
    ...state,
    activeDateKey: todayKey,
    carriedOverCount: 0,
    resetBaselineOffset: alreadyRecordedToday,
    promptHandledDateKey: todayKey,
  };
}
