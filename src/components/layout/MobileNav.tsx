import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckSquare, LayoutDashboard, Menu, Timer, X } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { NavSection } from '../../types/nexus';
import { NAV_ITEMS } from './Sidebar';

const PRIMARY_MOBILE: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'focus', label: 'Focus', icon: Timer },
];

export const MobileNav: React.FC = () => {
  const { activeSection, setActiveSection, hasSampleData, clearSampleData } = useNexus();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setDrawerOpen(false);
    };
    window.addEventListener('nexus:back', onBack);
    return () => window.removeEventListener('nexus:back', onBack);
  }, [drawerOpen]);

  const isSecondaryActive = !PRIMARY_MOBILE.some((p) => p.id === activeSection);

  return (
    <>
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 dark:bg-black/65 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="absolute bottom-[calc(4rem+var(--nexus-safe-bottom))] inset-x-3 bg-[var(--nexus-surface)] border border-[var(--nexus-border)] rounded-xl p-4 shadow-2xl max-h-[70vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-[var(--nexus-border)]">
              <span className="text-sm font-semibold text-[var(--nexus-text)]">
                All Sections
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--nexus-muted)]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setDrawerOpen(false);
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors ${
                      active
                        ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                        : 'bg-[var(--nexus-surface-subtle)]/70 text-[var(--nexus-text)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            {hasSampleData && (
              <button
                type="button"
                onClick={() => {
                  clearSampleData();
                  setDrawerOpen(false);
                }}
                className="mt-3 w-full py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] text-[var(--nexus-accent-soft)] dark:text-[var(--nexus-text)]"
              >
                Clear Sample Data
              </button>
            )}
          </div>
        </div>
      )}

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[calc(3.5rem+var(--nexus-safe-bottom))] pb-[var(--nexus-safe-bottom)] bg-[var(--nexus-surface)] border-t border-[var(--nexus-border)] flex items-center justify-around px-1"
        aria-label="Mobile navigation"
      >
        {PRIMARY_MOBILE.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveSection(item.id);
                setDrawerOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors min-w-[56px] ${
                active
                  ? 'text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]'
                  : 'text-[var(--nexus-muted)]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors min-w-[56px] ${
            isSecondaryActive || drawerOpen
              ? 'text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]'
              : 'text-[var(--nexus-muted)]'
          }`}
        >
          <Menu className="w-[18px] h-[18px]" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
};
