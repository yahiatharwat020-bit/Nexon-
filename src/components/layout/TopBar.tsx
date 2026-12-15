import React from 'react';
import { Bell, Moon, Plus, Search, Shield, Sun, Timer } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { NexusLogo } from '../ui/Logo';
import { NAV_ITEMS } from './Sidebar';

interface TopBarProps {
  onOpenNotifications: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenNotifications }) => {
  const {
    activeSection,
    setActiveSection,
    setGlobalSearchOpen,
    setQuickAddOpen,
    preferences,
    updatePreferences,
    unreadNotificationsCount,
    focusTimer,
    deepFocusStatus,
    hasSampleData,
    clearSampleData,
  } = useNexus();

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);

  return (
    <header className="sticky top-0 z-30 pt-[var(--nexus-safe-top)] min-h-14 lg:min-h-16 px-4 lg:px-8 flex items-center justify-between gap-3 border-b border-[var(--nexus-border)] bg-[var(--nexus-surface)]/95 backdrop-blur-sm">
      <div className="flex items-center gap-3 min-w-0 h-14 lg:h-16">
        <div className="lg:hidden">
          <NexusLogo variant="icon" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--nexus-muted)]">
            <span className="hidden sm:inline">NEXUS</span>
            <span className="hidden sm:inline" aria-hidden="true">/</span>
            <span className="text-sm sm:text-base font-semibold text-[var(--nexus-text)] truncate">
              {currentNav?.label || 'Overview'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setGlobalSearchOpen(true)}
          aria-label="Global Search"
          className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/60 text-[var(--nexus-muted)] hover:border-[var(--nexus-accent)]/50 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Search workspace...</span>
          <span className="hidden lg:inline text-[10px] font-mono opacity-75">⌘K</span>
        </button>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Quick Add"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Quick Add</span>
        </button>

        {hasSampleData && (
          <button
            type="button"
            onClick={clearSampleData}
            className="hidden xl:inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] text-[var(--nexus-accent-soft)] dark:text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)] transition-colors whitespace-nowrap shrink-0"
          >
            Clear Sample Data
          </button>
        )}

        {deepFocusStatus.nexusDeepFocusActive && (
          <button
            type="button"
            onClick={() => setActiveSection('focus')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] whitespace-nowrap shrink-0"
            title="Deep Focus (Android Do Not Disturb) is active"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Deep Focus ON</span>
          </button>
        )}

        {focusTimer.isRunning && (
          <button
            type="button"
            onClick={() => setActiveSection('focus')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] whitespace-nowrap shrink-0"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>
              {Math.floor(focusTimer.remainingSeconds / 60)}:
              {String(focusTimer.remainingSeconds % 60).padStart(2, '0')}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            updatePreferences({ theme: preferences.theme === 'light' ? 'dark' : 'light' })
          }
          aria-label="Toggle light or dark theme"
          className="p-2 rounded-lg text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)] transition-colors"
        >
          {preferences.theme === 'light' ? (
            <Moon className="w-[18px] h-[18px]" />
          ) : (
            <Sun className="w-[18px] h-[18px]" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Open notifications"
          className="relative p-2 rounded-lg text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)] transition-colors"
        >
          <Bell className="w-[18px] h-[18px]" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] text-[10px] font-semibold flex items-center justify-center tabular-nums">
              {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
