import React, { useEffect } from 'react';
import { Bell, Check, Trash2, X } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose }) => {
  const {
    db,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    setActiveSection,
    reminderPrefs,
  } = useNexus();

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

  const visible = db.notifications.filter((n) => !n.dismissed);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 dark:bg-black/60"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full pt-[var(--nexus-safe-top)] pb-[var(--nexus-safe-bottom)] bg-[var(--nexus-surface)] border-l border-[var(--nexus-border)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Notifications"
      >
        <div className="px-5 py-4 border-b border-[var(--nexus-border)] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--nexus-text)]">
              Reminders & Notifications
            </h2>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              Active while NEXUS is open in your browser
            </p>
          </div>
          <div className="flex items-center gap-1">
            {visible.length > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:bg-[var(--nexus-surface-subtle)]"
              >
                Mark all read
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

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {!reminderPrefs.enabled && (
            <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)] text-xs text-[var(--nexus-muted)]">
              In-app reminders are currently paused in Settings.
            </div>
          )}

          {visible.length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="w-8 h-8 mx-auto text-[var(--nexus-muted)]/50 mb-3" />
              <p className="text-sm font-medium text-[var(--nexus-text)]">
                No active notifications
              </p>
              <p className="text-xs text-[var(--nexus-muted)] mt-1">
                Task deadlines, exam reminders, and timer alerts appear here.
              </p>
            </div>
          ) : (
            visible.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  item.read
                    ? 'border-[var(--nexus-border)]/70 bg-[var(--nexus-surface)]'
                    : 'border-[var(--nexus-accent)]/35 bg-[var(--nexus-surface-subtle)]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--nexus-text)]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--nexus-muted)] mt-1">
                      {item.message}
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--nexus-muted)]">
                      <span className="capitalize">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(item.createdAt).toLocaleTimeString('en-US', {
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
                              setActiveSection(item.targetSection!);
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
                    <button
                      type="button"
                      onClick={() => dismissNotification(item.id)}
                      title="Dismiss"
                      className="p-1.5 rounded-md text-[var(--nexus-muted)] hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
