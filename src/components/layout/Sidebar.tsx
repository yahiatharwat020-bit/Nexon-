import React from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Settings,
  Target,
  Timer,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { NavSection } from '../../types/nexus';
import { NexusLogo } from '../ui/Logo';

export interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'timeline', label: 'Daily Timeline', icon: Clock },
  { id: 'study', label: 'Study Planner', icon: BookOpen },
  { id: 'academics', label: 'Academics', icon: GraduationCap },
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'habits', label: 'Habits', icon: Flame },
  { id: 'worship', label: 'Worship', icon: Compass },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { activeSection, setActiveSection, preferences, updatePreferences, focusTimer } = useNexus();
  const collapsed = preferences.sidebarCollapsed;

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 border-r border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] transition-all duration-200 ${
        collapsed ? 'w-[76px]' : 'w-[248px]'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E9D9C7] dark:border-[#352925]">
        <button
          type="button"
          onClick={() => setActiveSection('overview')}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nexus-accent)] rounded-lg"
          aria-label="Go to Overview"
        >
          <NexusLogo collapsed={collapsed} />
        </button>
        <button
          type="button"
          onClick={() => updatePreferences({ sidebarCollapsed: !collapsed })}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[var(--nexus-accent)] text-[#FFFDF9]'
                  : 'text-[#332823] dark:text-[#E9D9C7] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && item.id === 'focus' && focusTimer.isRunning && (
                <span className="ml-auto text-[11px] font-mono tabular-nums opacity-90">
                  {Math.floor(focusTimer.remainingSeconds / 60)}:
                  {String(focusTimer.remainingSeconds % 60).padStart(2, '0')}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Profile Area */}
      <div className="p-3 border-t border-[#E9D9C7] dark:border-[#352925]">
        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          className={`w-full flex items-center gap-3 p-2 rounded-lg hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors text-left ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <div className="w-9 h-9 rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] flex items-center justify-center text-sm font-semibold shrink-0">
            {(preferences.userName || 'Yahia').slice(0, 1).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                {preferences.userName || 'Yahia'}
              </p>
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] truncate">
                {preferences.userRole || 'Personal Workspace'}
              </p>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
};
