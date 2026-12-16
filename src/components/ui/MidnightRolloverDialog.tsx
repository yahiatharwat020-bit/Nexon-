import React from 'react';
import { CalendarClock } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';

export const MidnightRolloverDialog: React.FC = () => {
  const { midnightPrompt, resolveMidnightPrompt } = useNexus();

  if (!midnightPrompt) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 dark:bg-black/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nexus-midnight-title"
      aria-describedby="nexus-midnight-desc"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] flex items-center justify-center shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="nexus-midnight-title"
              className="text-base font-semibold text-[var(--nexus-text)]"
            >
              A New Day Has Started
            </h2>
            <p
              id="nexus-midnight-desc"
              className="mt-1.5 text-sm text-[var(--nexus-muted)] leading-relaxed"
            >
              Would you like to continue your current counter or start a new day?
            </p>
            {midnightPrompt.previousCount > 0 && (
              <p className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] tabular-nums">
                Previous counter: {midnightPrompt.previousCount} completed{' '}
                {midnightPrompt.previousCount === 1 ? 'session' : 'sessions'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--nexus-border)]">
          <button
            type="button"
            onClick={() => resolveMidnightPrompt('start_new_day')}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)] transition-colors"
          >
            Start New Day
          </button>
          <button
            type="button"
            onClick={() => resolveMidnightPrompt('continue')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] transition-colors"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};
