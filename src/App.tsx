import React, { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { MobileNav } from './components/layout/MobileNav';
import { NotificationDrawer } from './components/layout/NotificationDrawer';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { GlobalSearchModal } from './components/ui/GlobalSearchModal';
import { MidnightRolloverDialog } from './components/ui/MidnightRolloverDialog';
import { OpeningSequence } from './components/ui/OpeningSequence';
import { QuickAddModal } from './components/ui/QuickAddModal';
import { AcademicsView } from './components/views/AcademicsView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { CalendarView } from './components/views/CalendarView';
import { DailyTimelineView } from './components/views/DailyTimelineView';
import { FocusView } from './components/views/FocusView';
import { GoalsView } from './components/views/GoalsView';
import { HabitsView } from './components/views/HabitsView';
import { NotesView } from './components/views/NotesView';
import { OverviewView } from './components/views/OverviewView';
import { SettingsView } from './components/views/SettingsView';
import { StudyPlannerView } from './components/views/StudyPlannerView';
import { TasksView } from './components/views/TasksView';
import { WorshipView } from './components/views/WorshipView';
import { NexusProvider, useNexus } from './context/NexusContext';

const ToastStack: React.FC = () => {
  const { toasts, dismissToast, alarmRinging, dismissAlarm, setActiveSection } = useNexus();
  if (toasts.length === 0 && !alarmRinging.active) return null;
  return (
    <div className="fixed bottom-16 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {alarmRinging.active && (
        <div
          role="alert"
          className="pointer-events-auto px-4 py-3 rounded-xl border-2 border-[var(--nexus-accent)] bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] shadow-xl text-xs flex items-center justify-between gap-3"
        >
          <button
            type="button"
            onClick={() => setActiveSection('focus')}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1"
          >
            <BellRing className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold truncate">{alarmRinging.title}</p>
              <p className="opacity-85 truncate">{alarmRinging.body}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={dismissAlarm}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--nexus-accent-contrast)] text-[var(--nexus-accent)] font-semibold shrink-0 hover:opacity-90"
          >
            Stop Alarm
          </button>
        </div>
      )}
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto px-4 py-3 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-text)] text-[var(--nexus-surface)] shadow-lg text-xs font-medium flex items-center justify-between gap-3"
        >
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss message"
            className="opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

const NexusWorkspace: React.FC = () => {
  const { activeSection, setActiveSection, loading, preferences } = useNexus();
  const [notifOpen, setNotifOpen] = useState(false);
  const [showOpening, setShowOpening] = useState(true);
  const [bootBackgroundReleased, setBootBackgroundReleased] = useState(false);

  const releaseBootBackground = () => {
    setBootBackgroundReleased(true);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('nexus-ready');
    }
  };

  const renderSection = () => {
    switch (activeSection) {
      case 'overview':
        return <OverviewView />;
      case 'tasks':
        return <TasksView />;
      case 'calendar':
        return <CalendarView />;
      case 'timeline':
        return <DailyTimelineView />;
      case 'study':
        return <StudyPlannerView />;
      case 'academics':
        return <AcademicsView />;
      case 'focus':
        return <FocusView />;
      case 'habits':
        return <HabitsView />;
      case 'worship':
        return <WorshipView />;
      case 'notes':
        return <NotesView />;
      case 'goals':
        return <GoalsView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OverviewView />;
    }
  };

  return (
    <div
      className={`min-h-screen flex ${
        bootBackgroundReleased
          ? 'bg-[var(--nexus-bg)] text-[var(--nexus-text)]'
          : 'bg-[#421121] text-[#FFFDF9]'
      }`}
    >
      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenNotifications={() => setNotifOpen(true)} />

        <main
          className={`flex-1 w-full max-w-[1380px] mx-auto pb-[calc(5rem+var(--nexus-safe-bottom))] lg:pb-10 pl-[var(--nexus-safe-left)] pr-[var(--nexus-safe-right)] ${
            preferences.density === 'compact' ? 'p-3 sm:p-5' : 'p-4 sm:p-6 lg:p-8'
          }`}
        >
          {loading ? (
            bootBackgroundReleased ? (
              <div className="space-y-4">
                <div className="h-32 rounded-xl bg-[var(--nexus-surface-subtle)]/50 animate-pulse" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="h-52 rounded-xl bg-[var(--nexus-surface-subtle)]/50 animate-pulse" />
                  <div className="h-52 rounded-xl bg-[var(--nexus-surface-subtle)]/50 animate-pulse" />
                </div>
              </div>
            ) : (
              <div className="min-h-[60vh] bg-[#421121]" aria-hidden="true" />
            )
          ) : (
            renderSection()
          )}
        </main>
      </div>

      <MobileNav />
      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <GlobalSearchModal />
      <QuickAddModal />
      <ConfirmDialog />
      <MidnightRolloverDialog />
      <ToastStack />
      {showOpening && (
        <OpeningSequence
          userName={preferences.userName}
          onBeforeExit={() => {
            releaseBootBackground();
            if (activeSection !== 'overview') {
              setActiveSection('overview');
            }
          }}
          onComplete={() => {
            releaseBootBackground();
            setShowOpening(false);
          }}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <NexusProvider>
      <NexusWorkspace />
    </NexusProvider>
  );
}
