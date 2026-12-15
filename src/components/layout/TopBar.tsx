import React from 'react';
import { Bell, Moon, Plus, Search, Sun, Timer } from 'lucide-react';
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
    hasSampleData,
    clearSampleData,
  } = useNexus();

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);

  return (
    <header className="sticky top-0 z-30 pt-[var(--nexus-safe-top)] min-h-14 lg:min-h-16 px-4 lg:px-8 flex items-center justify-between gap-3 border-b border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9]/95 dark:bg-[#1F1816]/95 backdrop-blur-sm">
      <div className="flex items-center gap-3 min-w-0 h-14 lg:h-16">
        <div className="lg:hidden">
          <NexusLogo variant="icon" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#88776E] dark:text-[#B5A49B]">
            <span className="hidden sm:inline">NEXUS</span>
            <span className="hidden sm:inline" aria-hidden="true">/</span>
            <span className="text-sm sm:text-base font-semibold text-[#332823] dark:text-[#F7F1E8] truncate">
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
          className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#F7F1E8]/60 dark:bg-[#2C221E] text-[#88776E] dark:text-[#B5A49B] hover:border-[var(--nexus-accent)]/50 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Search workspace...</span>
          <span className="hidden lg:inline text-[10px] font-mono opacity-75">⌘K</span>
        </button>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Quick Add"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Quick Add</span>
        </button>

        {hasSampleData && (
          <button
            type="button"
            onClick={clearSampleData}
            className="hidden xl:inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#8B4052] dark:text-[#E9D9C7] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors whitespace-nowrap shrink-0"
          >
            Clear Sample Data
          </button>
        )}

        {focusTimer.isRunning && (
          <button
            type="button"
            onClick={() => setActiveSection('focus')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[#E9D9C7] whitespace-nowrap shrink-0"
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
          className="p-2 rounded-lg text-[#332823] dark:text-[#E9D9C7] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors"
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
          className="relative p-2 rounded-lg text-[#332823] dark:text-[#E9D9C7] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors"
        >
          <Bell className="w-[18px] h-[18px]" />
          {unreadNotificationsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--nexus-accent)] text-[#FFFDF9] text-[10px] font-semibold flex items-center justify-center tabular-nums">
              {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
