import React, { useState } from 'react';
import { AlertCircle, Shield, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';

interface DeepFocusPanelProps {
  compact?: boolean;
}

export const DeepFocusPanel: React.FC<DeepFocusPanelProps> = ({ compact = false }) => {
  const {
    deepFocusStatus,
    deepFocusPrefs,
    updateDeepFocusPrefs,
    openDeepFocusPolicySettings,
    activateDeepFocus,
    deactivateDeepFocus,
    emergencyExitDeepFocus,
    refreshDeepFocusStatus,
  } = useNexus();

  const [permissionPromptOpen, setPermissionPromptOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const isAndroid = deepFocusStatus.supported && deepFocusStatus.platform === 'android';
  const isActive = deepFocusStatus.nexusDeepFocusActive;

  const handleToggleDeepFocus = async () => {
    if (isActive) {
      setBusy(true);
      try {
        await deactivateDeepFocus({ reason: 'manual' });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!isAndroid) {
      await activateDeepFocus();
      return;
    }

    if (!deepFocusStatus.permissionGranted) {
      setPermissionPromptOpen(true);
      return;
    }

    setBusy(true);
    try {
      const res = await activateDeepFocus();
      if (res.needsPermission) {
        setPermissionPromptOpen(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPolicySettings = async () => {
    await openDeepFocusPolicySettings();
    setPermissionPromptOpen(false);
  };

  const permissionStatusText = !isAndroid
    ? 'Android app required'
    : deepFocusStatus.permissionGranted
      ? 'Notification Policy Access Granted'
      : 'Permission Needed (Do Not Disturb Access)';

  return (
    <div
      className={`rounded-xl border ${
        isActive
          ? 'border-[var(--nexus-accent)] bg-[var(--nexus-surface)]'
          : 'border-[var(--nexus-border)] bg-[var(--nexus-surface)]'
      } ${compact ? 'p-4' : 'p-5'} space-y-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isActive
                ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                : 'bg-[var(--nexus-surface-subtle)] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]'
            }`}
          >
            {isActive ? <ShieldCheck className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[var(--nexus-text)]">
                Deep Focus (Android Do Not Disturb)
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide ${
                  isActive
                    ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                    : 'bg-[var(--nexus-surface-subtle)] text-[var(--nexus-muted)]'
                }`}
              >
                {isActive ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
              Minimizes interruptions using Android&apos;s native Do Not Disturb interruption filter
              and restores your previous state afterward.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleDeepFocus()}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 ${
              isActive
                ? 'border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)] text-[var(--nexus-text)] hover:border-[var(--nexus-accent)]'
                : 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)]'
            }`}
          >
            {busy ? 'Updating...' : isActive ? 'Turn Off Deep Focus' : 'Activate Deep Focus'}
          </button>

          {isActive && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void emergencyExitDeepFocus()}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-red-400/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5"
            >
              <ShieldOff className="w-3.5 h-3.5" />
              <span>Emergency Exit</span>
            </button>
          )}
        </div>
      </div>

      {/* Permission & System DND Status Strip */}
      <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/75 border border-[var(--nexus-border)]/80 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isAndroid && deepFocusStatus.permissionGranted ? (
              <ShieldCheck className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-[var(--nexus-accent-soft)] shrink-0" />
            )}
            <span className="text-[var(--nexus-text)] font-medium">{permissionStatusText}</span>
          </div>

          <div className="flex items-center gap-2">
            {isAndroid && !deepFocusStatus.permissionGranted && (
              <button
                type="button"
                onClick={() => setPermissionPromptOpen(true)}
                className="px-2.5 py-1 text-[11px] font-medium rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Grant Access
              </button>
            )}
            {isAndroid && (
              <button
                type="button"
                onClick={() => void refreshDeepFocusStatus()}
                className="px-2 py-1 text-[11px] rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
              >
                Refresh Status
              </button>
            )}
          </div>
        </div>

        {isAndroid && (
          <p className="text-[11px] text-[var(--nexus-muted)]">
            System status: <span className="text-[var(--nexus-text)]">{deepFocusStatus.filterLabel}</span>
            {deepFocusStatus.preexistingDnd && isActive
              ? ' (Your pre-existing Do Not Disturb mode was preserved and will stay active when Deep Focus ends.)'
              : ''}
          </p>
        )}

        {!isAndroid && (
          <p className="text-[11px] text-[var(--nexus-muted)] leading-relaxed">
            Running in web preview. Native Android Do Not Disturb control activates when installed
            via the Android APK; NEXUS never fakes Do Not Disturb in the browser.
          </p>
        )}
      </div>

      {/* Explicit Permission Explanation Before Opening Android Settings */}
      {permissionPromptOpen && (
        <div
          role="region"
          aria-label="Android Do Not Disturb permission explanation"
          className="p-3.5 rounded-lg border border-[var(--nexus-accent)]/50 bg-[var(--nexus-bg)] space-y-2.5 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[var(--nexus-text)]">
                Why NEXUS Needs Do Not Disturb Access
              </p>
              <p className="text-[11px] text-[var(--nexus-muted)] leading-relaxed">
                Android protects system Do Not Disturb behind a special setting called
                &ldquo;Notification Policy Access.&rdquo; Granting access lets NEXUS turn Priority
                Do Not Disturb on during Deep Focus and restore your previous state afterward.
                NEXUS does not read notification content, and Android may still allow priority
                exceptions (such as alarms or starred contacts) based on your device settings.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPermissionPromptOpen(false)}
              className="px-3 py-1.5 text-[11px] font-medium rounded border border-[var(--nexus-border)] text-[var(--nexus-muted)]"
            >
              Not Now
            </button>
            <button
              type="button"
              onClick={() => void handleOpenPolicySettings()}
              className="px-3 py-1.5 text-[11px] font-semibold rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Open Android DND Settings
            </button>
          </div>
        </div>
      )}

      {/* Automation & Emergency Exit Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={deepFocusPrefs.autoActivateOnFocusStart}
            onChange={(e) =>
              updateDeepFocusPrefs({ autoActivateOnFocusStart: e.target.checked })
            }
          />
          <span className="text-[var(--nexus-text)]">
            Auto-activate when starting Focus Timer
          </span>
        </label>

        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={deepFocusPrefs.autoDeactivateOnTimerEnd}
            onChange={(e) =>
              updateDeepFocusPrefs({ autoDeactivateOnTimerEnd: e.target.checked })
            }
          />
          <span className="text-[var(--nexus-text)]">
            Auto-restore when focus session ends
          </span>
        </label>
      </div>

      <p className="text-[11px] text-[var(--nexus-muted)] leading-relaxed">
        Note: Android may still allow alarms, repeat callers, or system exceptions configured in
        your device&apos;s Do Not Disturb preferences. If Do Not Disturb is already enabled on your
        phone before starting Deep Focus, NEXUS preserves it instead of overriding it.
      </p>
    </div>
  );
};
