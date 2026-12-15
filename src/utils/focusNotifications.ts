import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { FocusTimerMode } from './focusTimerUtils';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';
export type ExactAlarmPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export const FOCUS_CHANNEL_ID = 'nexus_focus_timer';
export const TIMER_COMPLETION_NOTIFICATION_ID = 91001;
export const TEST_NOTIFICATION_ID = 91002;

let channelEnsured = false;

export function getFocusCompletionCopy(mode: FocusTimerMode | 'break'): { title: string; body: string } {
  if (mode === 'focus') {
    return {
      title: 'Focus Session Completed!',
      body: 'Great work! Your focus session is finished.',
    };
  }
  return {
    title: 'Break Time Is Over!',
    body: 'Your break has ended. Ready for another session?',
  };
}

export async function ensureFocusNotificationChannel(): Promise<void> {
  if (channelEnsured || !Capacitor.isNativePlatform()) return;
  if (Capacitor.getPlatform() !== 'android') {
    channelEnsured = true;
    return;
  }
  try {
    await LocalNotifications.createChannel({
      id: FOCUS_CHANNEL_ID,
      name: 'NEXUS Focus Timer',
      description: 'Focus session and break completion alerts',
      importance: 5,
      visibility: 1,
      lights: true,
      lightColor: '#641F35',
      vibration: true,
      // Omit `sound` so Android 8+ uses the system default notification sound cleanly
    });
    channelEnsured = true;
  } catch {
    // Ignore channel errors on unsupported Android versions
  }
}

function mapPermissionValue(val: string | undefined): NotificationPermissionState {
  if (val === 'granted') return 'granted';
  if (val === 'denied') return 'denied';
  return 'prompt';
}

export async function getFocusNotificationPermission(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return mapPermissionValue(res.display);
    } catch {
      return 'unsupported';
    }
  }

  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestFocusNotificationPermission(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const current = await LocalNotifications.checkPermissions();
      let mapped = mapPermissionValue(current.display);
      if (mapped !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        mapped = mapPermissionValue(req.display);
      }
      if (mapped === 'granted') {
        await ensureFocusNotificationChannel();
      }
      return mapped;
    } catch {
      return 'unsupported';
    }
  }

  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const res = await Notification.requestPermission();
    return res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'denied';
  }
}

export async function getExactAlarmPermission(): Promise<ExactAlarmPermissionState> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return 'granted';
  }
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return mapPermissionValue(res.exact_alarm);
  } catch {
    return 'unsupported';
  }
}

export async function openExactAlarmSettings(): Promise<ExactAlarmPermissionState> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return 'granted';
  }
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return mapPermissionValue(res.exact_alarm);
  } catch {
    return 'unsupported';
  }
}

export async function cancelFocusCompletionNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: TIMER_COMPLETION_NOTIFICATION_ID }],
    });
  } catch {
    // Ignore if none pending
  }
}

export async function scheduleFocusCompletionNotification(params: {
  targetEndMs: number;
  mode: FocusTimerMode | 'break';
}): Promise<{ scheduled: boolean; exact: boolean }> {
  if (!Capacitor.isNativePlatform()) {
    return { scheduled: false, exact: false };
  }
  try {
    const perm = await getFocusNotificationPermission();
    if (perm !== 'granted') {
      return { scheduled: false, exact: false };
    }

    await ensureFocusNotificationChannel();
    await cancelFocusCompletionNotification();

    const exactPerm = await getExactAlarmPermission();
    const useExact = exactPerm === 'granted';
    const copy = getFocusCompletionCopy(params.mode);
    const fireAtMs = Math.max(Date.now() + 1000, params.targetEndMs);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: TIMER_COMPLETION_NOTIFICATION_ID,
          title: copy.title,
          body: copy.body,
          channelId: FOCUS_CHANNEL_ID,
          schedule: {
            at: new Date(fireAtMs),
            allowWhileIdle: true,
          },
          autoCancel: true,
          foreground: true,
          // Never force system Settings popup mid-timer-start when exact alarm isn't yet granted
          isExactNotification: useExact,
          extra: {
            source: 'nexus_focus_timer',
            mode: params.mode,
            targetEndMs: params.targetEndMs,
          },
        },
      ],
    });

    return { scheduled: true, exact: useExact };
  } catch {
    return { scheduled: false, exact: false };
  }
}

export function showWebCompletionNotification(mode: FocusTimerMode | 'break'): boolean {
  if (Capacitor.isNativePlatform()) return false;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    const copy = getFocusCompletionCopy(mode);
    new Notification(copy.title, {
      body: copy.body,
      tag: 'nexus-focus-timer-complete',
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendTestFocusNotification(): Promise<{
  ok: boolean;
  status: NotificationPermissionState;
  message: string;
}> {
  let status = await getFocusNotificationPermission();
  if (status === 'prompt') {
    status = await requestFocusNotificationPermission();
  }

  if (status === 'unsupported') {
    return {
      ok: false,
      status,
      message: 'Notifications are not supported in this browser environment.',
    };
  }

  if (status !== 'granted') {
    return {
      ok: false,
      status,
      message:
        'Notification permission is denied. Enable notifications for NEXUS in Android App Settings or browser site settings.',
    };
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureFocusNotificationChannel();
      await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] }).catch(() => {});
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: 'NEXUS Test Notification',
            body: 'Focus timer alerts are ready. Completion notifications will appear here.',
            channelId: FOCUS_CHANNEL_ID,
            schedule: {
              at: new Date(Date.now() + 800),
              allowWhileIdle: true,
            },
            autoCancel: true,
            foreground: true,
            isExactNotification: false,
          },
        ],
      });
      return {
        ok: true,
        status,
        message: 'Test notification scheduled on this device.',
      };
    } catch {
      return {
        ok: false,
        status,
        message: 'Could not schedule native test notification on this device.',
      };
    }
  }

  try {
    new Notification('NEXUS Test Notification', {
      body: 'Focus timer browser alerts are enabled and working.',
      tag: 'nexus-focus-test',
    });
    return {
      ok: true,
      status,
      message: 'Browser test notification sent.',
    };
  } catch {
    return {
      ok: false,
      status,
      message: 'Browser blocked displaying the test notification.',
    };
  }
}
