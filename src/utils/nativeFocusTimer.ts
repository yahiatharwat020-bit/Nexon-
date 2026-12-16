import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { AlarmSoundId } from './sound';
import type { FocusTimerMode, FocusTimerState } from './focusTimerUtils';

export interface NativeFocusTimerSnapshot {
  hasNativeSession: boolean;
  isRunning: boolean;
  isPaused: boolean;
  isAlarmRinging: boolean;
  mode: FocusTimerMode;
  preset: FocusTimerState['preset'];
  targetLabel: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  remainingSeconds: number;
  targetEndMs: number;
  completedFocusCycles: number;
  autoBreak: boolean;
  soundEnabled: boolean;
  alarmSound: AlarmSoundId;
  lastCompletedEndMs: number;
  alarmMode: FocusTimerMode;
  alarmTitle: string;
  alarmBody: string;
  pendingCompletionEndMs: number;
  pendingCompletionMode: FocusTimerMode;
  pendingCompletionMinutes: number;
}

export interface PendingNativeCompletion {
  hasPending: boolean;
  completedEndMs: number;
  completedMode: FocusTimerMode;
  completedMinutes: number;
}

interface NexusFocusTimerPluginInterface {
  startTimer(options: {
    mode: FocusTimerMode;
    preset: FocusTimerState['preset'];
    targetLabel: string;
    focusMinutes: number;
    shortBreakMinutes: number;
    longBreakMinutes: number;
    remainingSeconds: number;
    targetEndMs: number;
    completedFocusCycles: number;
    autoBreak: boolean;
    soundEnabled: boolean;
    alarmSound: AlarmSoundId;
  }): Promise<{ started: boolean }>;
  pauseTimer(): Promise<{ paused: boolean }>;
  resetTimer(): Promise<{ reset: boolean }>;
  dismissAlarm(): Promise<{ dismissed: boolean }>;
  getState(): Promise<NativeFocusTimerSnapshot>;
  consumePendingCompletion(): Promise<PendingNativeCompletion>;
  addListener(
    eventName: 'timerStateChanged',
    listenerFunc: (snapshot: NativeFocusTimerSnapshot) => void
  ): Promise<PluginListenerHandle>;
}

const NexusFocusTimerNative = registerPlugin<NexusFocusTimerPluginInterface>('NexusFocusTimer');

export function isAndroidNativeFocusTimerAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function startNativeFocusTimerService(options: {
  mode: FocusTimerMode;
  preset: FocusTimerState['preset'];
  targetLabel: string;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  remainingSeconds: number;
  targetEndMs: number;
  completedFocusCycles: number;
  autoBreak: boolean;
  soundEnabled: boolean;
  alarmSound: AlarmSoundId;
}): Promise<boolean> {
  if (!isAndroidNativeFocusTimerAvailable()) return false;
  try {
    const res = await NexusFocusTimerNative.startTimer(options);
    return Boolean(res?.started);
  } catch {
    return false;
  }
}

export async function pauseNativeFocusTimerService(): Promise<boolean> {
  if (!isAndroidNativeFocusTimerAvailable()) return false;
  try {
    const res = await NexusFocusTimerNative.pauseTimer();
    return Boolean(res?.paused);
  } catch {
    return false;
  }
}

export async function resetNativeFocusTimerService(): Promise<boolean> {
  if (!isAndroidNativeFocusTimerAvailable()) return false;
  try {
    const res = await NexusFocusTimerNative.resetTimer();
    return Boolean(res?.reset);
  } catch {
    return false;
  }
}

export async function dismissNativeFocusAlarm(): Promise<boolean> {
  if (!isAndroidNativeFocusTimerAvailable()) return false;
  try {
    const res = await NexusFocusTimerNative.dismissAlarm();
    return Boolean(res?.dismissed);
  } catch {
    return false;
  }
}

export async function getNativeFocusTimerSnapshot(): Promise<NativeFocusTimerSnapshot | null> {
  if (!isAndroidNativeFocusTimerAvailable()) return null;
  try {
    return await NexusFocusTimerNative.getState();
  } catch {
    return null;
  }
}

export async function consumePendingNativeFocusCompletion(): Promise<PendingNativeCompletion | null> {
  if (!isAndroidNativeFocusTimerAvailable()) return null;
  try {
    const res = await NexusFocusTimerNative.consumePendingCompletion();
    return res?.hasPending ? res : null;
  } catch {
    return null;
  }
}

export async function subscribeNativeFocusTimerChanges(
  onChanged: (snapshot: NativeFocusTimerSnapshot) => void
): Promise<(() => void) | null> {
  if (!isAndroidNativeFocusTimerAvailable()) return null;
  try {
    const handle = await NexusFocusTimerNative.addListener('timerStateChanged', onChanged);
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}
