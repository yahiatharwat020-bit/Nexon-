import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  Clock,
  History,
  Trash2,
  X,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useNexus } from '../../context/NexusContext';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

type DrawerTab = 'recent' | 'upcoming' | 'history';

function formatTimeUntil(triggerMs: number): string {
  const diffMs = triggerMs - Date.now();
  if (diffMs <= 60_000) return 'Due soon';
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `In ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    const remMin = mins % 60;
    return remMin > 0 ? `In ${hrs}h ${remMin}m` : `In ${hrs}h`;
  }
  const days = Math.round(hrs / 24);
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose }) => {
  const {
    db,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    clearNotificationHistory,
    navigateTo,
    reminderPrefs,
    upcomingReminders,
    notificationPermission,
    exactAlarmPermission,
    requestReminderPermissions,
    openAndroidExactAlarmSettings,
  } = useNexus();

  const [tab, setTab] = useState<DrawerTab>('recent');

  useEffect(() => {
    if (!open) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('nexus:back', onBack);
    return () => window.removeEventListener('nexus:back', onBack);
  }, [open, onClose]);

  if (!open) return null;

  const visibleRecent = db.notifications.filter((n) => !n.dismissed);
  const allHistory = db.notifications;
  const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

  const renderCategoryBadge = (category: string) => (
    <span className="px-1.5 py-0.5 rounded bg-[var(--nexus-surface-subtle)] border border-[var(--nexus-border)] text-[10px] font-medium capitalize text-[var(--nexus-text)]">
      {category}
    </span>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 dark:bg-black/60"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full pt-[var(--nexus-safe-top)] pb-[var(--nexus-safe-bottom)] bg-[var(--nexus-surface)] border-l border-[var(--nexus-border)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Notification Center"
      >
        <div className="px-5 py-4 border-b border-[var(--nexus-border)] flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--nexus-text)]">
              Notification Center
            </h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              Smart task, exam, event, and focus alerts
            </p>
          </div>
          <div className="flex items-center gap-1">
            {tab === 'recent' && visibleRecent.some((n) => !n.read) && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:bg-[var(--nexus-surface-subtle)]"
              >
                Mark all read
              </button>
            )}
            {tab === 'history' && allHistory.length > 0 && (
              <button
                type="button"
                onClick={clearNotificationHistory}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                Clear history
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[var(--nexus-muted)] hover:bg-[var(--nexus-surface-subtle)]"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-[var(--nexus-border)] flex items-center gap-1.5">
          {(
            [
              { key: 'recent' as DrawerTab, label: `Inbox (${visibleRecent.length})`, icon: Bell },
              {
                key: 'upcoming' as DrawerTab,
                label: `Upcoming (${upcomingReminders.length})`,
                icon: CalendarClock,
              },
              { key: 'history' as DrawerTab, label: `History (${allHistory.length})`, icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                    : 'text-[var(--nexus-muted)] hover:bg-[var(--nexus-surface-subtle)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {!reminderPrefs.enabled && (
            <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)] text-xs text-[var(--nexus-muted)]">
              Smart reminders are currently paused in Settings.
            </div>
          )}

          {reminderPrefs.enabled && notificationPermission !== 'granted' && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs space-y-2">
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  System notification permission is {notificationPermission === 'denied' ? 'blocked' : 'not enabled'}. Scheduled alerts appear inside NEXUS while open, and require system permission for background delivery.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void requestReminderPermissions()}
                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Enable System Notifications
              </button>
            </div>
          )}

          {isAndroid && notificationPermission === 'granted' && exactAlarmPermission !== 'granted' && (
            <div className="p-3 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/60 text-xs space-y-1.5">
              <p className="text-[var(--nexus-text)]">
                Exact alarm permission is off on this Android device, so background reminders may be batched slightly by Android battery optimization.
              </p>
              <button
                type="button"
                onClick={() => void openAndroidExactAlarmSettings()}
                className="font-semibold text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
              >
                Open Alarms & Reminders Settings
              </button>
            </div>
          )}

          {tab === 'upcoming' ? (
            upcomingReminders.length === 0 ? (
              <div className="py-16 text-center">
                <CalendarClock className="w-8 h-8 mx-auto text-[var(--nexus-muted)]/50 mb-3" />
                <p className="text-sm font-medium text-[var(--nexus-text)]">
                  No upcoming scheduled reminders
                </p>
                <p className="text-xs text-[var(--nexus-muted)] mt-1">
                  Enable reminders on tasks, academic assessments, or calendar events to queue them here.
                </p>
              </div>
            ) : (
              upcomingReminders.slice(0, 40).map((rem) => (
                <div
                  key={rem.sourceKey}
                  className="p-3.5 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:border-[var(--nexus-accent)] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {renderCategoryBadge(rem.category)}
                        <span className="text-[11px] font-semibold text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] tabular-nums">
                          {formatTimeUntil(rem.triggerAtMs)}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[var(--nexus-text)] truncate">
                        {rem.title}
                      </p>
                      <p className="text-xs text-[var(--nexus-muted)] mt-0.5">{rem.body}</p>
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--nexus-muted)] tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>
                          {new Date(rem.triggerAtMs).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigateTo(rem.targetSection, rem.itemId);
                        onClose();
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[var(--nexus-border)] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:bg-[var(--nexus-surface-subtle)] shrink-0"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))
            )
          ) : (tab === 'recent' ? visibleRecent : allHistory).length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="w-8 h-8 mx-auto text-[var(--nexus-muted)]/50 mb-3" />
              <p className="text-sm font-medium text-[var(--nexus-text)]">
                {tab === 'recent' ? 'No active notifications' : 'Notification history is empty'}
              </p>
              <p className="text-xs text-[var(--nexus-muted)] mt-1">
                Task alerts, exam countdowns, calendar notifications, and timer completions appear here.
              </p>
            </div>
          ) : (
            (tab === 'recent' ? visibleRecent : allHistory).map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  item.read
                    ? 'border-[var(--nexus-border)]/70 bg-[var(--nexus-surface)]'
                    : 'border-[var(--nexus-accent)]/40 bg-[var(--nexus-surface-subtle)]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {renderCategoryBadge(item.category)}
                      {!item.read && (
                        <span className="text-[10px] font-semibold text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                          Unread
                        </span>
                      )}
                      {item.dismissed && tab === 'history' && (
                        <span className="text-[10px] text-[var(--nexus-muted)]">Dismissed</span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[var(--nexus-text)]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--nexus-muted)] mt-1">
                      {item.message}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--nexus-muted)]">
                      <span>
                        {new Date(item.deliveredAt || item.createdAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      {item.targetSection && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigateTo(item.targetSection!, item.targetItemId || null);
                              markNotificationRead(item.id);
                              onClose();
                            }}
                            className="font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
                          >
                            Open {item.targetSection}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(item.id)}
                        title="Mark as read"
                        className="p-1.5 rounded-md text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!item.dismissed && (
                      <button
                        type="button"
                        onClick={() => dismissNotification(item.id)}
                        title="Dismiss"
                        className="p-1.5 rounded-md text-[var(--nexus-muted)] hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
