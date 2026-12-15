import { Capacitor, registerPlugin } from '@capacitor/core';

export interface DeepFocusStatus {
  supported: boolean;
  platform: 'android' | 'ios' | 'web';
  permissionGranted: boolean;
  currentFilter: number;
  filterLabel: string;
  systemDndActive: boolean;
  nexusDeepFocusActive: boolean;
  preexistingDnd: boolean;
}

export interface DeepFocusEnableResult extends DeepFocusStatus {
  activated: boolean;
  permissionRequired?: boolean;
  preservedPreexistingDnd?: boolean;
}

export interface DeepFocusDisableResult extends DeepFocusStatus {
  deactivated: boolean;
  restoredPreviousState?: boolean;
  preservedPreexistingDnd?: boolean;
  permissionRevoked?: boolean;
}

interface DeepFocusNativePlugin {
  getStatus(): Promise<DeepFocusStatus>;
  openPolicyAccessSettings(): Promise<{ opened: boolean }>;
  enableDeepFocus(): Promise<DeepFocusEnableResult>;
  disableDeepFocus(): Promise<DeepFocusDisableResult>;
}

const DeepFocusNative = registerPlugin<DeepFocusNativePlugin>('DeepFocus');

export interface DeepFocusPreferences {
  autoActivateOnFocusStart: boolean;
  autoDeactivateOnTimerEnd: boolean;
}

const DEEP_FOCUS_PREFS_KEY = 'nexus_deep_focus_preferences';

export const DEFAULT_DEEP_FOCUS_PREFS: DeepFocusPreferences = {
  autoActivateOnFocusStart: false,
  autoDeactivateOnTimerEnd: true,
};

export function loadDeepFocusPreferences(): DeepFocusPreferences {
  try {
    const raw = localStorage.getItem(DEEP_FOCUS_PREFS_KEY);
    if (!raw) return DEFAULT_DEEP_FOCUS_PREFS;
    return {
      ...DEFAULT_DEEP_FOCUS_PREFS,
      ...(JSON.parse(raw) as Partial<DeepFocusPreferences>),
    };
  } catch {
    return DEFAULT_DEEP_FOCUS_PREFS;
  }
}

export function saveDeepFocusPreferences(prefs: DeepFocusPreferences): void {
  try {
    localStorage.setItem(DEEP_FOCUS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function getUnsupportedDeepFocusStatus(): DeepFocusStatus {
  const plat = Capacitor.getPlatform();
  return {
    supported: false,
    platform: plat === 'ios' ? 'ios' : plat === 'android' ? 'android' : 'web',
    permissionGranted: false,
    currentFilter: 1,
    filterLabel: 'Android app required for native Do Not Disturb',
    systemDndActive: false,
    nexusDeepFocusActive: false,
    preexistingDnd: false,
  };
}

export function isAndroidNativeDeepFocusAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getDeepFocusStatus(): Promise<DeepFocusStatus> {
  if (!isAndroidNativeDeepFocusAvailable()) {
    return getUnsupportedDeepFocusStatus();
  }
  try {
    return await DeepFocusNative.getStatus();
  } catch {
    return getUnsupportedDeepFocusStatus();
  }
}

export async function openDeepFocusPolicyAccessSettings(): Promise<boolean> {
  if (!isAndroidNativeDeepFocusAvailable()) return false;
  try {
    const res = await DeepFocusNative.openPolicyAccessSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function enableNativeDeepFocus(): Promise<DeepFocusEnableResult> {
  if (!isAndroidNativeDeepFocusAvailable()) {
    return {
      ...getUnsupportedDeepFocusStatus(),
      activated: false,
      permissionRequired: false,
    };
  }
  return await DeepFocusNative.enableDeepFocus();
}

export async function disableNativeDeepFocus(): Promise<DeepFocusDisableResult> {
  if (!isAndroidNativeDeepFocusAvailable()) {
    return {
      ...getUnsupportedDeepFocusStatus(),
      deactivated: false,
    };
  }
  return await DeepFocusNative.disableDeepFocus();
}
