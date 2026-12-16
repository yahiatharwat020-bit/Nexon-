import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Flame,
  Target,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  CalendarEvent,
  CalendarEventType,
  GoalCategory,
  GoalItem,
  GoalTimeframe,
  Habit,
  NoteItem,
  NoteType,
  Priority,
  StudyMethod,
  StudySession,
  TaskItem,
} from '../../types/nexus';
import { createId, toDateKey } from '../../utils/date';
import { DEFAULT_EVENT_REMINDER, DEFAULT_TASK_REMINDER } from '../../utils/smartNotifications';
import { Modal } from './Modal';

type QuickType = 'task' | 'note' | 'event' | 'study' | 'habit' | 'goal';

export const QuickAddModal: React.FC = () => {
  const { db, updateDb, quickAddOpen, setQuickAddOpen, toast } = useNexus();
  const today = toDateKey();

  const [kind, setKind] = useState<QuickType>('task');

  // Task state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<Priority>('medium');
  const [taskCategory, setTaskCategory] = useState('Academic');
  const [taskDueDate, setTaskDueDate] = useState(today);
  const [taskDueTime, setTaskDueTime] = useState('');
  const [taskReminderOn, setTaskReminderOn] = useState(true);

  // Note state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('quick');
  const [noteContent, setNoteContent] = useState('');

  // Event state
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<CalendarEventType>('personal');
  const [evDate, setEvDate] = useState(today);
  const [evStart, setEvStart] = useState('10:00');
  const [evEnd, setEvEnd] = useState('11:00');
  const [evReminderOn, setEvReminderOn] = useState(true);

  // Study Session state
  const [studyTopic, setStudyTopic] = useState('');
  const [studyCourseId, setStudyCourseId] = useState('');
  const [studyDate, setStudyDate] = useState(today);
  const [studyStart, setStudyStart] = useState('16:00');
  const [studyMinutes, setStudyMinutes] = useState(50);

  // Habit state
  const [habitName, setHabitName] = useState('');
  const [habitCategory, setHabitCategory] = useState('Productivity');

  // Goal state
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTimeframe, setGoalTimeframe] = useState<GoalTimeframe>('weekly');
  const [goalCategory, setGoalCategory] = useState<GoalCategory>('Academic');
  const [goalTargetDate, setGoalTargetDate] = useState(today);

  const resetAndClose = () => {
    setTaskTitle('');
    setNoteTitle('');
    setNoteContent('');
    setEvTitle('');
    setStudyTopic('');
    setHabitName('');
    setGoalTitle('');
    setQuickAddOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (kind === 'task') {
      if (!taskTitle.trim()) return;
      const now = new Date().toISOString();
      const created: TaskItem = {
        id: createId('tsk'),
        title: taskTitle.trim(),
        description: '',
        category: taskCategory,
        project: 'General',
        priority: taskPriority,
        status: 'todo',
        isUrgent: taskPriority === 'urgent' || taskPriority === 'high',
        isImportant: taskPriority === 'urgent' || taskPriority === 'high' || taskCategory === 'Academic',
        startDate: today,
        dueDate: taskDueDate,
        dueTime: taskDueTime,
        estimatedMinutes: 30,
        tags: [],
        subtasks: [],
        recurrence: 'none',
        completed: false,
        completedAt: null,
        notes: '',
        createdAt: now,
        updatedAt: now,
        reminder: { ...DEFAULT_TASK_REMINDER, enabled: taskReminderOn },
      };
      updateDb((prev) => ({ ...prev, tasks: [created, ...prev.tasks] }));
      toast('Task added.', 'success');
      resetAndClose();
      return;
    }

    if (kind === 'note') {
      if (!noteTitle.trim()) return;
      const now = new Date().toISOString();
      const created: NoteItem = {
        id: createId('nt'),
        title: noteTitle.trim(),
        content: noteContent.trim(),
        type: noteType,
        folder: 'General',
        tags: [],
        pinned: false,
        archived: false,
        checklist: [],
        createdAt: now,
        updatedAt: now,
      };
      updateDb((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
      toast('Note saved.', 'success');
      resetAndClose();
      return;
    }

    if (kind === 'event') {
      if (!evTitle.trim()) return;
      if (evEnd <= evStart) {
        toast('End time must be after start time.', 'warning');
        return;
      }
      const created: CalendarEvent = {
        id: createId('ev'),
        title: evTitle.trim(),
        type: evType,
        date: evDate,
        startTime: evStart,
        endTime: evEnd,
        location: '',
        description: '',
        color: '#641F35',
        reminder: { ...DEFAULT_EVENT_REMINDER, enabled: evReminderOn },
      };
      updateDb((prev) => ({ ...prev, calendarEvents: [...prev.calendarEvents, created] }));
      toast('Calendar event scheduled.', 'success');
      resetAndClose();
      return;
    }

    if (kind === 'study') {
      if (!studyTopic.trim()) return;
      const course = db.courses.find((c) => c.id === studyCourseId);
      const created: StudySession = {
        id: createId('ss'),
        courseId: studyCourseId,
        subjectName: course ? course.name : 'General Study',
        topic: studyTopic.trim(),
        chapter: '',
        date: studyDate,
        startTime: studyStart,
        durationMinutes: Math.max(15, studyMinutes),
        difficulty: 3,
        priority: 'medium',
        method: 'Active Recall' as StudyMethod,
        completed: false,
        completedAt: null,
        notes: '',
        isRevision: false,
      };
      updateDb((prev) => ({ ...prev, studySessions: [created, ...prev.studySessions] }));
      toast('Study session added.', 'success');
      resetAndClose();
      return;
    }

    if (kind === 'habit') {
      if (!habitName.trim()) return;
      const created: Habit = {
        id: createId('hab'),
        name: habitName.trim(),
        description: '',
        icon: 'CheckCircle',
        category: habitCategory,
        frequency: 'daily',
        selectedDays: [0, 1, 2, 3, 4, 5, 6],
        targetPerWeek: 7,
        startDate: today,
        reminderTime: '',
        color: '#641F35',
        createdAt: today,
      };
      updateDb((prev) => ({ ...prev, habits: [...prev.habits, created] }));
      toast('Habit created.', 'success');
      resetAndClose();
      return;
    }

    if (kind === 'goal') {
      if (!goalTitle.trim()) return;
      const created: GoalItem = {
        id: createId('goal'),
        title: goalTitle.trim(),
        description: '',
        category: goalCategory,
        timeframe: goalTimeframe,
        startDate: today,
        targetDate: goalTargetDate || today,
        milestones: [],
        linkedTaskIds: [],
        linkedHabitIds: [],
        completed: false,
        completedAt: null,
        createdAt: today,
      };
      updateDb((prev) => ({ ...prev, goals: [created, ...prev.goals] }));
      toast('Goal created.', 'success');
      resetAndClose();
    }
  };

  const tabs: { key: QuickType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'task', label: 'Task', icon: CheckSquare },
    { key: 'note', label: 'Note', icon: FileText },
    { key: 'event', label: 'Event', icon: CalendarDays },
    { key: 'study', label: 'Study', icon: BookOpen },
    { key: 'habit', label: 'Habit', icon: Flame },
    { key: 'goal', label: 'Goal', icon: Target },
  ];

  return (
    <Modal
      open={quickAddOpen}
      onClose={() => setQuickAddOpen(false)}
      title="Quick Add to NEXUS"
      subtitle="Create a record from anywhere without leaving your current workspace."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = kind === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setKind(t.key)}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                    : 'border-[var(--nexus-border)] text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {kind === 'task' && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="What needs to get done?"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Category</label>
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    {db.categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as Priority)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Due Date</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Time (opt.)</label>
                  <input
                    type="time"
                    value={taskDueTime}
                    onChange={(e) => setTaskDueTime(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--nexus-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={taskReminderOn}
                  onChange={(e) => setTaskReminderOn(e.target.checked)}
                />
                <span>Schedule smart reminder (at time & 30m before)</span>
              </label>
            </>
          )}

          {kind === 'note' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Note Title *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Quick thought or lecture note"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type</label>
                  <select
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as NoteType)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="quick">Quick Note</option>
                    <option value="academic">Academic</option>
                    <option value="personal">Personal</option>
                    <option value="journal">Journal</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Content</label>
                <textarea
                  rows={3}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write your note..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
              </div>
            </>
          )}

          {kind === 'event' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">Event Title *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Meeting, exam, or personal block"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Type</label>
                  <select
                    value={evType}
                    onChange={(e) => setEvType(e.target.value as CalendarEventType)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="personal">Personal</option>
                    <option value="exam">Exam</option>
                    <option value="lecture">Lecture</option>
                    <option value="practical">Practical</option>
                    <option value="study">Study</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Date</label>
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Start</label>
                  <input
                    type="time"
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">End</label>
                  <input
                    type="time"
                    value={evEnd}
                    onChange={(e) => setEvEnd(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[var(--nexus-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={evReminderOn}
                  onChange={(e) => setEvReminderOn(e.target.checked)}
                />
                <span>Notify 15 minutes before event starts</span>
              </label>
            </>
          )}

          {kind === 'study' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Study Topic *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={studyTopic}
                    onChange={(e) => setStudyTopic(e.target.value)}
                    placeholder="e.g., Dynamic Programming Practice"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Course</label>
                  <select
                    value={studyCourseId}
                    onChange={(e) => setStudyCourseId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="">General Study</option>
                    {db.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code ? `${c.code} — ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Date</label>
                  <input
                    type="date"
                    value={studyDate}
                    onChange={(e) => setStudyDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Start Time</label>
                  <input
                    type="time"
                    value={studyStart}
                    onChange={(e) => setStudyStart(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Minutes</label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={studyMinutes}
                    onChange={(e) => setStudyMinutes(Number(e.target.value) || 50)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                  />
                </div>
              </div>
            </>
          )}

          {kind === 'habit' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1">Habit Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  placeholder="e.g., Evening Review (15 min)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <select
                  value={habitCategory}
                  onChange={(e) => setHabitCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  {db.habitCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {kind === 'goal' && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">Goal Title *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="e.g., Complete Algorithms Chapter 7 & Practice"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Timeframe</label>
                  <select
                    value={goalTimeframe}
                    onChange={(e) => setGoalTimeframe(e.target.value as GoalTimeframe)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="semester">Semester</option>
                    <option value="long_term">Long-Term</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Category</label>
                  <select
                    value={goalCategory}
                    onChange={(e) => setGoalCategory(e.target.value as GoalCategory)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Personal">Personal</option>
                    <option value="Spiritual">Spiritual</option>
                    <option value="Health">Health</option>
                    <option value="Career">Career</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Target Date</label>
                  <input
                    type="date"
                    value={goalTargetDate}
                    onChange={(e) => setGoalTargetDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--nexus-border)]">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Save {tabs.find((t) => t.key === kind)?.label}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
