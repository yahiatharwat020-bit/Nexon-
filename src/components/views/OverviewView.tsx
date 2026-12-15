import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  LayoutGrid,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { MOTIVATIONAL_QUOTES, TOTAL_MUSHAF_PAGES } from '../../data/surahs';
import { DashboardWidgetConfig, PrayerName, TaskItem } from '../../types/nexus';
import { computeMonthlyReport, getYearMonth } from '../../utils/analytics';
import {
  formatLongDate,
  formatMinutesHuman,
  formatShortDate,
  getDaysRemaining,
  getLastNDays,
  getTimeGreeting,
  parseDateKey,
  toDateKey,
} from '../../utils/date';
import { calculateGoalProgress } from '../../utils/goals';
import { calculateGpaForCourses, calculateSemesterGpa } from '../../utils/gpa';
import { calculateHabitStats, isHabitScheduledOnDate } from '../../utils/habits';
import { DEFAULT_WIDGETS } from '../../utils/storage';
import { SimpleBarChart } from '../ui/Charts';
import { Modal } from '../ui/Modal';
import { MonthlyHeatmap } from '../ui/MonthlyHeatmap';

const PRAYERS: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export const OverviewView: React.FC = () => {
  const {
    db,
    updateDb,
    preferences,
    updatePreferences,
    setActiveSection,
    navigateTo,
    setQuickAddOpen,
    startFocusTimer,
    focusTimer,
    loadSampleData,
    createBackup,
    exportJson,
    toast,
  } = useNexus();

  const today = toDateKey();
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(preferences.dailyGoal);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [backupBannerDismissed, setBackupBannerDismissed] = useState(false);

  const quote = useMemo(() => {
    const dayNum = parseDateKey(today).getDate();
    return MOTIVATIONAL_QUOTES[dayNum % MOTIVATIONAL_QUOTES.length];
  }, [today]);

  // Daily Tasks stats
  const todaysTasks = useMemo(
    () => db.tasks.filter((t) => t.dueDate === today || (!t.dueDate && !t.completed)),
    [db.tasks, today]
  );
  const todayDueTasks = useMemo(() => db.tasks.filter((t) => t.dueDate === today), [db.tasks, today]);
  const todayCompletedTasks = useMemo(
    () => todayDueTasks.filter((t) => t.completed).length,
    [todayDueTasks]
  );

  // Study today
  const todayStudySessions = useMemo(
    () => db.studySessions.filter((s) => s.date === today),
    [db.studySessions, today]
  );
  const completedStudyMinutes = useMemo(
    () => todayStudySessions.filter((s) => s.completed).reduce((sum, s) => sum + s.durationMinutes, 0),
    [todayStudySessions]
  );
  const plannedStudyMinutes = useMemo(
    () => todayStudySessions.reduce((sum, s) => sum + s.durationMinutes, 0),
    [todayStudySessions]
  );

  // Focus today
  const todayFocusSessions = useMemo(
    () => db.focusSessions.filter((f) => f.date === today && f.mode === 'focus'),
    [db.focusSessions, today]
  );
  const todayFocusMinutes = useMemo(
    () => todayFocusSessions.reduce((sum, f) => sum + f.actualMinutes, 0),
    [todayFocusSessions]
  );

  // Habits today
  const todayScheduledHabits = useMemo(
    () => db.habits.filter((h) => isHabitScheduledOnDate(h, today)),
    [db.habits, today]
  );
  const todayCompletedHabitsCount = useMemo(() => {
    const doneIds = new Set(
      db.habitLogs.filter((l) => l.date === today && l.completed).map((l) => l.habitId)
    );
    return todayScheduledHabits.filter((h) => doneIds.has(h.id)).length;
  }, [db.habitLogs, today, todayScheduledHabits]);

  // Worship today
  const todayWorship = useMemo(
    () => db.worshipLogs.find((w) => w.date === today),
    [db.worshipLogs, today]
  );
  const prayersCompletedCount = useMemo(() => {
    if (!todayWorship) return 0;
    return PRAYERS.filter((p) => todayWorship.prayers[p] !== 'none').length;
  }, [todayWorship]);
  const todayQuranPages = useMemo(
    () => db.quranLogs.filter((q) => q.date === today).reduce((s, q) => s + q.pagesRead, 0),
    [db.quranLogs, today]
  );
  const totalQuranPages = useMemo(
    () => db.quranLogs.reduce((s, q) => s + q.pagesRead, 0),
    [db.quranLogs]
  );

  // Overall Daily Completion %
  const overallDailyPct = useMemo(() => {
    const factors: number[] = [];
    if (todayDueTasks.length > 0) factors.push(todayCompletedTasks / todayDueTasks.length);
    if (todayScheduledHabits.length > 0)
      factors.push(todayCompletedHabitsCount / todayScheduledHabits.length);
    if (todayStudySessions.length > 0) {
      const doneStudy = todayStudySessions.filter((s) => s.completed).length;
      factors.push(doneStudy / todayStudySessions.length);
    }
    if (factors.length === 0) return 0;
    return Math.round((factors.reduce((a, b) => a + b, 0) / factors.length) * 100);
  }, [
    todayDueTasks.length,
    todayCompletedTasks,
    todayScheduledHabits.length,
    todayCompletedHabitsCount,
    todayStudySessions,
  ]);

  // Upcoming Deadlines (Assessments + Tasks)
  const upcomingDeadlines = useMemo(() => {
    const items: { id: string; title: string; subtitle: string; date: string; kind: 'task' | 'assessment' }[] = [];
    for (const a of db.assessments) {
      if (a.status !== 'graded' && a.dueDate >= today) {
        const course = db.courses.find((c) => c.id === a.courseId);
        items.push({
          id: a.id,
          title: a.title,
          subtitle: `${course ? course.code || course.name : 'Course'} · ${a.type}`,
          date: a.dueDate,
          kind: 'assessment',
        });
      }
    }
    for (const t of db.tasks) {
      if (!t.completed && t.dueDate && t.dueDate >= today) {
        items.push({
          id: t.id,
          title: t.title,
          subtitle: `${t.category} · ${t.priority}`,
          date: t.dueDate,
          kind: 'task',
        });
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [db.assessments, db.courses, db.tasks, today]);

  // Weekly 7-day charts
  const last7Days = useMemo(() => getLastNDays(7, today), [today]);
  const weeklyTaskBars = useMemo(
    () =>
      last7Days.map((dk) => {
        const count = db.tasks.filter(
          (t) => t.completed && (t.completedAt?.startsWith(dk) || t.dueDate === dk)
        ).length;
        return {
          label: parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short' }),
          value: count,
          hint: `${formatShortDate(dk)}: ${count} completed`,
        };
      }),
    [db.tasks, last7Days]
  );

  const weeklyStudyFocusBars = useMemo(
    () =>
      last7Days.map((dk) => {
        const studyMins = db.studySessions
          .filter((s) => s.date === dk && s.completed)
          .reduce((s, item) => s + item.durationMinutes, 0);
        const focusMins = db.focusSessions
          .filter((f) => f.date === dk && f.mode === 'focus')
          .reduce((s, item) => s + item.actualMinutes, 0);
        return {
          label: parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short' }),
          value: Math.round((studyMins / 60) * 10) / 10,
          secondaryValue: Math.round((focusMins / 60) * 10) / 10,
          hint: `${formatShortDate(dk)}: ${formatMinutesHuman(studyMins)} study · ${formatMinutesHuman(focusMins)} focus`,
        };
      }),
    [db.studySessions, db.focusSessions, last7Days]
  );

  const isWorkspaceEmpty =
    db.tasks.length === 0 &&
    db.courses.length === 0 &&
    db.habits.length === 0 &&
    db.studySessions.length === 0 &&
    db.notes.length === 0;

  // Today's combined schedule for Today's Schedule widget
  const todaysCombinedSchedule = useMemo(() => {
    const weekday = parseDateKey(today).getDay();
    const items: { id: string; time: string; title: string; meta: string; kind: string }[] = [];

    for (const c of db.courses) {
      for (const slot of c.scheduleSlots) {
        if (slot.dayOfWeek === weekday) {
          items.push({
            id: `slot_${c.id}_${slot.id}`,
            time: slot.startTime,
            title: `${c.code || c.name} (${slot.kind})`,
            meta: `${slot.startTime}–${slot.endTime}${slot.location ? ` · ${slot.location}` : ''}`,
            kind: 'Class',
          });
        }
      }
    }
    for (const s of todayStudySessions) {
      items.push({
        id: s.id,
        time: s.startTime,
        title: s.topic,
        meta: `${s.subjectName} · ${s.durationMinutes}m${s.completed ? ' · Done' : ''}`,
        kind: 'Study',
      });
    }
    for (const ev of db.calendarEvents.filter((e) => e.date === today)) {
      items.push({
        id: ev.id,
        time: ev.startTime || '09:00',
        title: ev.title,
        meta: `${ev.startTime}–${ev.endTime}${ev.location ? ` · ${ev.location}` : ''}`,
        kind: 'Event',
      });
    }
    for (const t of db.tasks.filter((t) => !t.completed && t.dueDate === today && t.dueTime)) {
      items.push({
        id: t.id,
        time: t.dueTime,
        title: t.title,
        meta: `${t.category} · ${t.priority}`,
        kind: 'Task',
      });
    }
    return items.sort((a, b) => a.time.localeCompare(b.time));
  }, [db.courses, db.calendarEvents, db.tasks, todayStudySessions, today]);

  // Exam countdown items
  const upcomingExams = useMemo(() => {
    return db.assessments
      .filter(
        (a) =>
          a.status !== 'graded' &&
          a.dueDate >= today &&
          (a.type === 'midterm' || a.type === 'final' || a.type === 'oral' || a.type === 'practical' || a.type === 'quiz')
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5)
      .map((exam) => {
        const course = db.courses.find((c) => c.id === exam.courseId);
        const courseTopics = db.syllabusTopics.filter((t) => t.courseId === exam.courseId);
        const unfinishedPct =
          courseTopics.length > 0
            ? Math.round(
                (courseTopics.filter((t) => !t.completed && t.status !== 'completed').length /
                  courseTopics.length) *
                  100
              )
            : null;
        return {
          exam,
          course,
          daysLeft: getDaysRemaining(exam.dueDate, today),
          unfinishedPct,
        };
      });
  }, [db.assessments, db.courses, db.syllabusTopics, today]);

  // Active goals
  const activeGoalsWithProgress = useMemo(() => {
    return db.goals
      .filter((g) => !g.completed)
      .slice(0, 4)
      .map((goal) => ({
        goal,
        progress: calculateGoalProgress(goal, db.tasks, db.habits, db.habitLogs),
      }));
  }, [db.goals, db.tasks, db.habits, db.habitLogs]);

  // Academic Progress summary
  const academicOverview = useMemo(() => {
    const cumGpa = calculateGpaForCourses(db.courses, db.assessments, db.gradingScale);
    const activeSem = db.semesters.find((s) => s.isCurrent) || db.semesters[0];
    const semGpa = activeSem
      ? calculateSemesterGpa(activeSem, db.courses, db.assessments, db.gradingScale)
      : null;
    const totalTopics = db.syllabusTopics.length;
    const doneTopics = db.syllabusTopics.filter(
      (t) => t.completed || t.status === 'completed'
    ).length;
    const syllabusPct = totalTopics > 0 ? Math.round((doneTopics / totalTopics) * 100) : 0;
    return { cumGpa, semGpa, activeSem, totalTopics, doneTopics, syllabusPct };
  }, [db.courses, db.assessments, db.gradingScale, db.semesters, db.syllabusTopics]);

  // Current month compact report
  const currentMonthReport = useMemo(
    () => computeMonthlyReport(getYearMonth(today), db),
    [today, db]
  );

  // Backup overdue check
  const backupOverdueDays = useMemo(() => {
    const interval = preferences.backupReminderDays ?? 7;
    if (interval <= 0) return null;
    const totalRecords =
      db.tasks.length + db.courses.length + db.notes.length + db.goals.length + db.habits.length;
    if (totalRecords < 3) return null;
    if (!preferences.lastBackupAt) return interval;
    const diffMs = Date.now() - new Date(preferences.lastBackupAt).getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return diffDays >= interval ? diffDays : null;
  }, [
    preferences.backupReminderDays,
    preferences.lastBackupAt,
    db.tasks.length,
    db.courses.length,
    db.notes.length,
    db.goals.length,
    db.habits.length,
  ]);

  const handleQuickExportBackup = () => {
    const payload = exportJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Backup JSON exported and reminder reset.', 'success');
  };

  const toggleTask = (task: TaskItem) => {
    updateDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? new Date().toISOString() : null,
              updatedAt: today,
            }
          : t
      ),
    }));
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTaskTitle.trim();
    if (!title) return;
    const nowIso = new Date().toISOString();
    const newTask: TaskItem = {
      id: `tsk_${Date.now().toString(36)}`,
      title,
      description: '',
      category: 'Personal',
      project: 'General',
      priority: 'medium',
      startDate: today,
      dueDate: today,
      dueTime: '',
      estimatedMinutes: 30,
      tags: [],
      subtasks: [],
      recurrence: 'none',
      completed: false,
      completedAt: null,
      notes: '',
      createdAt: today,
      updatedAt: nowIso,
    };
    updateDb((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    setQuickTaskTitle('');
    toast('Task added for today.', 'success');
  };

  const toggleHabitToday = (habitId: string) => {
    const logId = `${habitId}_${today}`;
    updateDb((prev) => {
      const existing = prev.habitLogs.find((l) => l.id === logId);
      if (existing) {
        return {
          ...prev,
          habitLogs: prev.habitLogs.map((l) =>
            l.id === logId ? { ...l, completed: !l.completed } : l
          ),
        };
      }
      return {
        ...prev,
        habitLogs: [...prev.habitLogs, { id: logId, habitId, date: today, completed: true }],
      };
    });
  };

  const sortedWidgets = useMemo(
    () => [...db.dashboardWidgets].sort((a, b) => a.order - b.order),
    [db.dashboardWidgets]
  );

  const updateWidget = (id: string, patch: Partial<DashboardWidgetConfig>) => {
    updateDb((prev) => ({
      ...prev,
      dashboardWidgets: prev.dashboardWidgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const moveWidget = (id: string, dir: -1 | 1) => {
    const ordered = [...sortedWidgets];
    const idx = ordered.findIndex((w) => w.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    [ordered[idx], ordered[targetIdx]] = [ordered[targetIdx], ordered[idx]];
    const reassigned = ordered.map((w, i) => ({ ...w, order: i }));
    updateDb((prev) => ({ ...prev, dashboardWidgets: reassigned }));
  };

  const getWidgetSurfaceClass = (appearance: DashboardWidgetConfig['appearance']) => {
    if (appearance === 'ivory') {
      return 'bg-[#F7F1E8]/85 dark:bg-[#241C19] border border-[#E9D9C7] dark:border-[#352925]';
    }
    if (appearance === 'bordered') {
      return 'bg-transparent border border-[#E9D9C7] dark:border-[#352925]';
    }
    return 'bg-[#FFFDF9] dark:bg-[#1F1816] border border-[#E9D9C7] dark:border-[#352925]';
  };

  const renderWidgetBody = (widget: DashboardWidgetConfig) => {
    switch (widget.type) {
      case 'daily_progress':
        return (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            <div className="md:col-span-1 flex flex-col justify-between">
              <span className="text-xs font-medium text-[#88776E] dark:text-[#B5A49B]">
                Overall Daily Completion
              </span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {overallDailyPct}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full rounded-full bg-[#E9D9C7] dark:bg-[#352925] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--nexus-accent)] transition-all duration-300"
                  style={{ width: `${overallDailyPct}%` }}
                />
              </div>
            </div>

            <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 md:pt-0 md:pl-5 border-t md:border-t-0 md:border-l border-[#E9D9C7] dark:border-[#352925]">
              <div>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Tasks Today</p>
                <p className="mt-1 text-xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {todayCompletedTasks} / {todayDueTasks.length}
                </p>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-1">
                  {db.tasks.filter((t) => !t.completed).length} open across workspace
                </p>
              </div>
              <div>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Study Progress</p>
                <p className="mt-1 text-xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {formatMinutesHuman(completedStudyMinutes)}
                </p>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-1 tabular-nums">
                  of {formatMinutesHuman(plannedStudyMinutes)} planned today
                </p>
              </div>
              <div>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Habit Completion</p>
                <p className="mt-1 text-xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {todayCompletedHabitsCount} / {todayScheduledHabits.length}
                </p>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-1">
                  scheduled for today
                </p>
              </div>
            </div>
          </div>
        );

      case 'todays_tasks':
        return (
          <div>
            <form onSubmit={handleQuickAddTask} className="flex gap-2 mb-4">
              <input
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Quick add a task for today..."
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110] text-[#332823] dark:text-[#F7F1E8] placeholder:text-[#88776E] focus:outline-none focus:border-[var(--nexus-accent)]"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {todaysTasks.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
                  No tasks scheduled for today yet.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('tasks')}
                  className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
                >
                  Open Task Manager
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
                {todaysTasks.slice(0, 6).map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleTask(task)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--nexus-accent)] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#88776E] group-hover:text-[var(--nexus-accent)] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm truncate ${
                            task.completed
                              ? 'line-through text-[#88776E]'
                              : 'text-[#332823] dark:text-[#F7F1E8]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">
                          <span className="capitalize">{task.priority}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{task.category}</span>
                          {task.dueTime && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="tabular-nums">{task.dueTime}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection('tasks')}
                      className="text-xs text-[#88776E] hover:text-[var(--nexus-accent)] shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'upcoming_deadlines':
        return upcomingDeadlines.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
              No upcoming assignments, exams, or task deadlines.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
            {upcomingDeadlines.map((item) => {
              const daysLeft = getDaysRemaining(item.date, today);
              return (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#88776E] dark:text-[#B5A49B] capitalize truncate">
                      {item.subtitle}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        daysLeft <= 2
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-[var(--nexus-accent)] dark:text-[#E9D9C7]'
                      }`}
                    >
                      {daysLeft === 0 ? 'Today' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft}d left`}
                    </span>
                    <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                      {formatShortDate(item.date)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        );

      case 'study_overview':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[#88776E] dark:text-[#B5A49B]">
              <span>Completed: {formatMinutesHuman(completedStudyMinutes)}</span>
              <span className="tabular-nums">
                Remaining:{' '}
                {formatMinutesHuman(Math.max(0, plannedStudyMinutes - completedStudyMinutes))}
              </span>
            </div>
            {todayStudySessions.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
                  No study sessions scheduled for today.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('study')}
                  className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
                >
                  Plan study sessions
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {todayStudySessions.map((ss) => (
                  <div
                    key={ss.id}
                    className="p-3 rounded-lg bg-[#F7F1E8]/70 dark:bg-[#2C221E] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                        {ss.topic}
                      </p>
                      <p className="text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                        {ss.subjectName} · {ss.startTime} · {ss.durationMinutes}m
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] shrink-0">
                      {ss.completed ? 'Done' : 'Planned'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'focus_overview':
        return (
          <div className="flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Focus Time Today</p>
                <p className="mt-1 text-2xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {formatMinutesHuman(todayFocusMinutes)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#88776E] dark:text-[#B5A49B]">Completed Sessions</p>
                <p className="mt-1 text-2xl font-semibold text-[#332823] dark:text-[#F7F1E8] tabular-nums">
                  {todayFocusSessions.length}
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#E9D9C7] dark:border-[#352925] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums">
                <Clock className="w-4 h-4" />
                <span>
                  {focusTimer.isRunning
                    ? `Active: ${Math.floor(focusTimer.remainingSeconds / 60)}m remaining`
                    : `Preset: ${focusTimer.focusMinutes}m / ${focusTimer.breakMinutes}m`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!focusTimer.isRunning) startFocusTimer();
                  setActiveSection('focus');
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{focusTimer.isRunning ? 'Open Timer' : 'Quick Start'}</span>
              </button>
            </div>
          </div>
        );

      case 'worship_overview':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-5 gap-2">
              {PRAYERS.map((prayer) => {
                const status = todayWorship?.prayers[prayer] || 'none';
                const done = status !== 'none';
                return (
                  <button
                    key={prayer}
                    type="button"
                    onClick={() => setActiveSection('worship')}
                    className={`py-2 px-1 rounded-lg text-center border transition-colors ${
                      done
                        ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                        : 'border-[#E9D9C7] dark:border-[#352925] text-[#332823] dark:text-[#F7F1E8]'
                    }`}
                  >
                    <p className="text-[11px] font-medium">{prayer}</p>
                    <p className="text-[10px] opacity-80 mt-0.5">
                      {status === 'on_time' ? 'On time' : done ? 'Done' : 'Pending'}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-[#88776E] dark:text-[#B5A49B] pt-2 border-t border-[#E9D9C7] dark:border-[#352925] tabular-nums">
              <span>Prayers today: {prayersCompletedCount} / 5</span>
              <span>
                Quran today: {todayQuranPages} / {preferences.quranDailyGoalPages} pages · Total{' '}
                {totalQuranPages} / {TOTAL_MUSHAF_PAGES}
              </span>
            </div>
          </div>
        );

      case 'habit_overview':
        return todayScheduledHabits.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
              No habits scheduled for today.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('habits')}
              className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
            >
              Create a Habit
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {todayScheduledHabits.slice(0, 5).map((habit) => {
              const done = db.habitLogs.some(
                (l) => l.habitId === habit.id && l.date === today && l.completed
              );
              const stats = calculateHabitStats(habit, db.habitLogs, today);
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-3 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleHabitToday(habit.id)}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                        done
                          ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[#FFFDF9]'
                          : 'border-[#88776E]/50 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-sm text-[#332823] dark:text-[#F7F1E8] truncate">
                      {habit.name}
                    </span>
                  </button>
                  <span className="inline-flex items-center gap-1 text-xs text-[#88776E] dark:text-[#B5A49B] tabular-nums shrink-0">
                    <Flame className="w-3.5 h-3.5 text-[#8B4052]" />
                    {stats.currentStreak}d
                  </span>
                </div>
              );
            })}
          </div>
        );

      case 'weekly_productivity':
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-medium text-[#88776E] dark:text-[#B5A49B] mb-2">
                Tasks Completed (Last 7 Days)
              </p>
              <SimpleBarChart
                data={weeklyTaskBars}
                height={155}
                emptyText="Complete tasks to populate your 7-day trend."
              />
            </div>
            <div>
              <p className="text-xs font-medium text-[#88776E] dark:text-[#B5A49B] mb-2">
                Study Hours (Burgundy) & Focus Hours (Rose)
              </p>
              <SimpleBarChart
                data={weeklyStudyFocusBars}
                unit="h"
                height={155}
                emptyText="Log study or focus sessions to see weekly hours."
              />
            </div>
          </div>
        );

      case 'quick_actions':
        return (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <Plus className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">Quick Add</p>
              <p className="text-[11px] text-[#88776E]">Task, note, goal</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('timeline')}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <Clock className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">Daily Timeline</p>
              <p className="text-[11px] text-[#88776E]">Hour-by-hour view</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('study')}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <BookOpen className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">Study Planner</p>
              <p className="text-[11px] text-[#88776E]">Auto-plan & reschedule</p>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!focusTimer.isRunning) startFocusTimer();
                setActiveSection('focus');
              }}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <Play className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">
                {focusTimer.isRunning ? 'Focus Active' : 'Start Focus'}
              </p>
              <p className="text-[11px] text-[#88776E] tabular-nums">
                {focusTimer.focusMinutes}m block
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('goals')}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <Target className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">Goals</p>
              <p className="text-[11px] text-[#88776E]">Milestones & targets</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('analytics')}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:border-[var(--nexus-accent)] text-left transition-colors"
            >
              <Calendar className="w-4 h-4 text-[var(--nexus-accent)] mb-1.5" />
              <p className="text-xs font-semibold text-[#332823] dark:text-[#F7F1E8]">Reports</p>
              <p className="text-[11px] text-[#88776E]">Monthly & Weekly</p>
            </button>
          </div>
        );

      case 'todays_schedule':
        return todaysCombinedSchedule.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
              No timed classes, study sessions, or events scheduled for today.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('timeline')}
              className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
            >
              Open Daily Timeline
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
            {todaysCombinedSchedule.slice(0, 6).map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-semibold tabular-nums text-[var(--nexus-accent)] dark:text-[#E9D9C7] w-11 shrink-0">
                    {entry.time}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                      {entry.title}
                    </p>
                    <p className="text-xs text-[#88776E] dark:text-[#B5A49B] truncate">
                      {entry.meta}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded bg-[#F7F1E8] dark:bg-[#2C221E] text-[#88776E] shrink-0">
                  {entry.kind}
                </span>
              </div>
            ))}
          </div>
        );

      case 'exam_countdown':
        return upcomingExams.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
              No upcoming quizzes or exams scheduled.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {upcomingExams.map(({ exam, course, daysLeft, unfinishedPct }) => (
              <div
                key={exam.id}
                onClick={() => navigateTo('academics', course?.id || null)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                  daysLeft <= 7
                    ? 'border-[#8B4052]/50 bg-[#8B4052]/10'
                    : 'border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9]/80 dark:bg-[#1F1816]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                    {exam.title}
                  </p>
                  <p className="text-xs text-[#88776E] dark:text-[#B5A49B] truncate">
                    {course ? course.code || course.name : 'Course'} · {exam.weight}% weight
                    {unfinishedPct !== null ? ` · ${unfinishedPct}% syllabus left` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      daysLeft <= 7
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-[var(--nexus-accent)] dark:text-[#E9D9C7]'
                    }`}
                  >
                    {daysLeft === 0 ? 'Today' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft}d left`}
                  </span>
                  <p className="text-[11px] text-[#88776E] tabular-nums">
                    {formatShortDate(exam.dueDate)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        );

      case 'goal_progress':
        return activeGoalsWithProgress.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B]">
              No active goals yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveSection('goals')}
              className="mt-2 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
            >
              Create a Goal
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {activeGoalsWithProgress.map(({ goal, progress }) => (
              <div key={goal.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                    {goal.title}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--nexus-accent)] dark:text-[#E9D9C7] shrink-0">
                    {progress.percentage}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#E9D9C7] dark:bg-[#352925] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--nexus-accent)] transition-all"
                    style={{ width: `${progress.percentage}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B] truncate">
                  {goal.timeframe.replace('_', '-')} · {progress.sourceSummary}
                </p>
              </div>
            ))}
          </div>
        );

      case 'academic_progress':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <p className="text-[11px] text-[#88776E]">Cumulative GPA</p>
                <p className="text-xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8] mt-0.5">
                  {academicOverview.cumGpa.gpa !== null
                    ? academicOverview.cumGpa.gpa.toFixed(2)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#88776E]">
                  {academicOverview.activeSem ? academicOverview.activeSem.name : 'Semester GPA'}
                </p>
                <p className="text-xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8] mt-0.5">
                  {academicOverview.semGpa?.gpa !== null && academicOverview.semGpa?.gpa !== undefined
                    ? academicOverview.semGpa.gpa.toFixed(2)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#88776E]">Syllabus Done</p>
                <p className="text-xl font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8] mt-0.5">
                  {academicOverview.syllabusPct}%
                </p>
              </div>
            </div>
            <div className="space-y-1.5 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
              <div className="flex items-center justify-between text-xs text-[#88776E]">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[var(--nexus-accent)]" />
                  <span>
                    {db.courses.length} active courses · {academicOverview.cumGpa.gradedCredits} graded credits
                  </span>
                </span>
                <span className="tabular-nums">
                  {academicOverview.doneTopics}/{academicOverview.totalTopics} topics
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#E9D9C7] dark:bg-[#352925] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--nexus-accent)]"
                  style={{ width: `${academicOverview.syllabusPct}%` }}
                />
              </div>
            </div>
          </div>
        );

      case 'monthly_productivity':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E]">
                <p className="text-[11px] text-[#88776E]">Task Completion</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {currentMonthReport.taskCompletionRate}%
                </p>
                <p className="text-[11px] text-[#88776E] tabular-nums">
                  {currentMonthReport.tasksCompleted}/{currentMonthReport.tasksPlanned} tasks
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E]">
                <p className="text-[11px] text-[#88776E]">Focus Logged</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatMinutesHuman(currentMonthReport.focusTotalMinutes)}
                </p>
                <p className="text-[11px] text-[#88776E] tabular-nums">
                  avg {currentMonthReport.focusDailyAvgMinutes}m/day
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E]">
                <p className="text-[11px] text-[#88776E]">Study Hours</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatMinutesHuman(currentMonthReport.studyTotalMinutes)}
                </p>
                <p className="text-[11px] text-[#88776E] tabular-nums">
                  {currentMonthReport.studyActiveDays} active days
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#F7F1E8]/75 dark:bg-[#2C221E]">
                <p className="text-[11px] text-[#88776E]">Habit Consistency</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {currentMonthReport.habitConsistencyPct}%
                </p>
                <p className="text-[11px] text-[#88776E] tabular-nums">
                  best streak {currentMonthReport.bestHabitLongestStreak}d
                </p>
              </div>
            </div>
            <div className="lg:col-span-7">
              <MonthlyHeatmap report={currentMonthReport} compact />
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Backup Reminder Banner if overdue */}
      {backupOverdueDays !== null && !backupBannerDismissed && (
        <div className="rounded-xl border border-[#8B4052]/40 bg-[#F7F1E8] dark:bg-[#241C19] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <ShieldAlert className="w-4 h-4 text-[#8B4052] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {preferences.lastBackupAt
                ? `Your last workspace backup was ${backupOverdueDays} days ago.`
                : 'You have not created a local backup or JSON export yet.'}{' '}
              Keep your data safe offline.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickExportBackup}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                createBackup();
                setBackupBannerDismissed(true);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Save Snapshot
            </button>
            <button
              type="button"
              onClick={() => setBackupBannerDismissed(true)}
              className="px-2 py-1.5 text-xs text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Welcome & Daily Goal Header */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#8B4052] dark:text-[#B77B80]">
              {formatLongDate()}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#332823] dark:text-[#F7F1E8]">
              {getTimeGreeting()}, {preferences.userName || 'Yahia'}
            </h1>
            <p className="text-sm text-[#88776E] dark:text-[#B5A49B] max-w-2xl">
              {quote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isWorkspaceEmpty && (
              <button
                type="button"
                onClick={loadSampleData}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#332823] dark:text-[#F7F1E8] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors whitespace-nowrap"
              >
                Load Sample Workspace
              </button>
            )}
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize Dashboard</span>
            </button>
          </div>
        </div>

        {/* Customizable Daily Goal */}
        <div className="mt-5 pt-4 border-t border-[#E9D9C7] dark:border-[#352925] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <span className="text-xs font-medium text-[#88776E] dark:text-[#B5A49B]">
              Today&apos;s Primary Focus
            </span>
            {editingGoal ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updatePreferences({ dailyGoal: goalDraft.trim() || preferences.dailyGoal });
                  setEditingGoal(false);
                }}
                className="mt-1 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110] text-[#332823] dark:text-[#F7F1E8]"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] mt-0.5">
                {preferences.dailyGoal}
              </p>
            )}
          </div>
          {!editingGoal && (
            <button
              type="button"
              onClick={() => {
                setGoalDraft(preferences.dailyGoal);
                setEditingGoal(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Daily Goal</span>
            </button>
          )}
        </div>
      </section>

      {/* Customizable Widget Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {sortedWidgets
          .filter((w) => w.visible)
          .map((widget) => (
            <section
              key={widget.id}
              className={`rounded-xl p-5 ${
                widget.size === 'full' ? 'lg:col-span-2' : 'lg:col-span-1'
              } ${getWidgetSurfaceClass(widget.appearance)}`}
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-base font-semibold text-[#332823] dark:text-[#F7F1E8]">
                  {widget.title}
                </h2>
                <div className="flex items-center gap-1 text-xs">
                  {widget.type === 'todays_tasks' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('tasks')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      View all
                    </button>
                  )}
                  {widget.type === 'upcoming_deadlines' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('calendar')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      Calendar
                    </button>
                  )}
                  {widget.type === 'worship_overview' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('worship')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      Open Worship
                    </button>
                  )}
                  {widget.type === 'habit_overview' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('habits')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      All Habits
                    </button>
                  )}
                  {widget.type === 'todays_schedule' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('timeline')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      Daily Timeline
                    </button>
                  )}
                  {widget.type === 'goal_progress' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('goals')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      All Goals
                    </button>
                  )}
                  {(widget.type === 'academic_progress' || widget.type === 'exam_countdown') && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('academics')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      Academics
                    </button>
                  )}
                  {widget.type === 'monthly_productivity' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('analytics')}
                      className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
                    >
                      Full Report
                    </button>
                  )}
                </div>
              </div>
              {renderWidgetBody(widget)}
            </section>
          ))}
      </div>

      {/* Customize Dashboard Modal */}
      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Overview Dashboard"
        subtitle="Show, hide, reorder, resize, and restyle widgets. Changes save automatically."
      >
        <div className="space-y-3">
          {sortedWidgets.map((w, idx) => (
            <div
              key={w.id}
              className="p-3 rounded-lg border border-[#E9D9C7] dark:border-[#352925] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => updateWidget(w.id, { visible: !w.visible })}
                  className={`p-1.5 rounded-md ${
                    w.visible
                      ? 'bg-[var(--nexus-accent)] text-[#FFFDF9]'
                      : 'bg-[#F7F1E8] dark:bg-[#2C221E] text-[#88776E]'
                  }`}
                  aria-label={w.visible ? 'Hide widget' : 'Show widget'}
                >
                  {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <span className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                  {w.title}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={w.size}
                  onChange={(e) =>
                    updateWidget(w.id, { size: e.target.value as 'half' | 'full' })
                  }
                  className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  aria-label="Widget width"
                >
                  <option value="half">Half Width</option>
                  <option value="full">Full Width</option>
                </select>
                <select
                  value={w.appearance}
                  onChange={(e) =>
                    updateWidget(w.id, {
                      appearance: e.target.value as DashboardWidgetConfig['appearance'],
                    })
                  }
                  className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  aria-label="Widget appearance"
                >
                  <option value="cream">Soft Cream</option>
                  <option value="ivory">Warm Ivory</option>
                  <option value="bordered">Minimal Border</option>
                </select>
                <button
                  type="button"
                  onClick={() => moveWidget(w.id, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded border border-[#E9D9C7] dark:border-[#352925] disabled:opacity-30"
                  aria-label="Move widget up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveWidget(w.id, 1)}
                  disabled={idx === sortedWidgets.length - 1}
                  className="p-1.5 rounded border border-[#E9D9C7] dark:border-[#352925] disabled:opacity-30"
                  aria-label="Move widget down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          <div className="pt-3 flex items-center justify-between border-t border-[#E9D9C7] dark:border-[#352925]">
            <button
              type="button"
              onClick={() => {
                updateDb((prev) => ({ ...prev, dashboardWidgets: DEFAULT_WIDGETS }));
                toast('Dashboard layout reset to default.', 'info');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default Layout</span>
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
