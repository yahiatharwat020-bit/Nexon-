import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  Plus,
  Repeat,
  Search,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { Priority, RecurrenceType, Subtask, TaskItem } from '../../types/nexus';
import { addDays, createId, formatShortDate, toDateKey } from '../../utils/date';
import { DEFAULT_TASK_REMINDER } from '../../utils/smartNotifications';
import { Modal } from '../ui/Modal';
import { TaskReminderEditor } from '../ui/ReminderEditorSection';

type TaskViewTab =
  | 'list'
  | 'kanban'
  | 'matrix'
  | 'calendar'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed';
type SortKey = 'dueDate' | 'priority' | 'createdAt';
type MatrixQuadrant = 'q1' | 'q2' | 'q3' | 'q4';

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function getTaskUrgencyImportance(task: TaskItem): { urgent: boolean; important: boolean } {
  const urgent =
    task.isUrgent !== undefined
      ? task.isUrgent
      : task.priority === 'urgent' || task.priority === 'high';
  const important =
    task.isImportant !== undefined
      ? task.isImportant
      : task.priority === 'urgent' || task.priority === 'high' || task.category === 'Academic';
  return { urgent, important };
}

function getQuadrant(task: TaskItem): MatrixQuadrant {
  const { urgent, important } = getTaskUrgencyImportance(task);
  if (urgent && important) return 'q1';
  if (!urgent && important) return 'q2';
  if (urgent && !important) return 'q3';
  return 'q4';
}

const EMPTY_TASK_FORM = (
  today: string
): Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt' | 'completed' | 'completedAt'> => ({
  title: '',
  description: '',
  category: 'Academic',
  project: 'General',
  priority: 'medium',
  startDate: today,
  startTime: '',
  dueDate: today,
  dueTime: '',
  estimatedMinutes: 45,
  tags: [],
  subtasks: [],
  recurrence: 'none',
  notes: '',
  linkedCourseId: '',
  isUrgent: false,
  isImportant: true,
  reminder: { ...DEFAULT_TASK_REMINDER },
});

export const TasksView: React.FC = () => {
  const { db, updateDb, confirm, toast, focusedItemId, setFocusedItemId } = useNexus();
  const today = toDateKey();

  const [viewTab, setViewTab] = useState<TaskViewTab>('list');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'done'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('dueDate');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [form, setForm] = useState(() => EMPTY_TASK_FORM(today));
  const [tagsInput, setTagsInput] = useState('');
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [validationErr, setValidationErr] = useState('');

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tasks
      .filter((t) => {
        if (viewTab === 'today' && t.dueDate !== today) return false;
        if (viewTab === 'upcoming' && (!t.dueDate || t.dueDate <= today || t.completed)) return false;
        if (viewTab === 'overdue' && (!t.dueDate || t.dueDate >= today || t.completed)) return false;
        if (viewTab === 'completed' && !t.completed) return false;

        if (filterCategory !== 'all' && t.category !== filterCategory) return false;
        if (filterPriority !== 'all' && t.priority !== filterPriority) return false;
        if (filterStatus === 'open' && t.completed) return false;
        if (filterStatus === 'done' && !t.completed) return false;

        if (q) {
          const hit =
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.project.toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') {
          return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        }
        if (sortBy === 'createdAt') {
          return b.createdAt.localeCompare(a.createdAt);
        }
        const da = a.dueDate || '9999-12-31';
        const dbDate = b.dueDate || '9999-12-31';
        return da.localeCompare(dbDate);
      });
  }, [db.tasks, viewTab, today, filterCategory, filterPriority, filterStatus, search, sortBy]);

  const openCreateModal = () => {
    setEditingTask(null);
    setForm(EMPTY_TASK_FORM(today));
    setTagsInput('');
    setNewSubtaskText('');
    setValidationErr('');
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    const { urgent, important } = getTaskUrgencyImportance(task);
    setEditingTask(task);
    setForm({
      title: task.title,
      description: task.description,
      category: task.category,
      project: task.project,
      priority: task.priority,
      startDate: task.startDate,
      startTime: task.startTime || '',
      dueDate: task.dueDate,
      dueTime: task.dueTime,
      estimatedMinutes: task.estimatedMinutes,
      tags: task.tags,
      subtasks: task.subtasks,
      recurrence: task.recurrence,
      notes: task.notes,
      linkedCourseId: task.linkedCourseId || '',
      isUrgent: urgent,
      isImportant: important,
      reminder: task.reminder || { ...DEFAULT_TASK_REMINDER },
    });
    setTagsInput(task.tags.join(', '));
    setNewSubtaskText('');
    setValidationErr('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (!focusedItemId) return;
    const match = db.tasks.find((t) => t.id === focusedItemId);
    if (match) {
      openEditModal(match);
      setFocusedItemId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedItemId, db.tasks]);

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setValidationErr('Task title is required.');
      return;
    }
    const parsedTags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nowIso = new Date().toISOString();

    if (editingTask) {
      updateDb((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === editingTask.id
            ? {
                ...t,
                ...form,
                title: form.title.trim(),
                tags: parsedTags,
                updatedAt: nowIso,
              }
            : t
        ),
      }));
      toast('Task updated.', 'success');
    } else {
      const created: TaskItem = {
        id: createId('tsk'),
        ...form,
        title: form.title.trim(),
        tags: parsedTags,
        completed: false,
        completedAt: null,
        createdAt: today,
        updatedAt: nowIso,
      };
      updateDb((prev) => ({
        ...prev,
        tasks: [created, ...prev.tasks],
        projects:
          form.project && !prev.projects.includes(form.project)
            ? [...prev.projects, form.project]
            : prev.projects,
      }));
      toast('Task created.', 'success');
    }
    setModalOpen(false);
  };

  const handleToggleComplete = (task: TaskItem) => {
    const nextDone = !task.completed;
    updateDb((prev) => {
      const updated = prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              completed: nextDone,
              completedAt: nextDone ? new Date().toISOString() : null,
              updatedAt: new Date().toISOString(),
            }
          : t
      );

      // Spawn next recurring instance when completing a recurring task
      if (nextDone && task.recurrence !== 'none' && task.dueDate) {
        const delta =
          task.recurrence === 'daily' ? 1 : task.recurrence === 'weekly' ? 7 : 30;
        const nextDue = addDays(task.dueDate, delta);
        const alreadyExists = prev.tasks.some(
          (other) => !other.completed && other.title === task.title && other.dueDate === nextDue
        );
        if (!alreadyExists) {
          updated.unshift({
            ...task,
            id: createId('tsk'),
            dueDate: nextDue,
            startDate: nextDue,
            completed: false,
            completedAt: null,
            subtasks: task.subtasks.map((st) => ({ ...st, completed: false })),
            createdAt: today,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      return { ...prev, tasks: updated };
    });
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    updateDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((st) =>
                st.id === subtaskId ? { ...st, completed: !st.completed } : st
              ),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const handleDuplicate = (task: TaskItem) => {
    const copy: TaskItem = {
      ...task,
      id: createId('tsk'),
      title: `${task.title} (Copy)`,
      completed: false,
      completedAt: null,
      subtasks: task.subtasks.map((st) => ({ ...st, id: createId('st'), completed: false })),
      createdAt: today,
      updatedAt: new Date().toISOString(),
    };
    updateDb((prev) => ({ ...prev, tasks: [copy, ...prev.tasks] }));
    toast('Task duplicated.', 'info');
  };

  const handleDelete = async (task: TaskItem) => {
    const ok = await confirm({
      title: 'Delete Task',
      message: `Are you sure you want to permanently delete "${task.title}"?`,
      confirmLabel: 'Delete Task',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== task.id) }));
    toast('Task deleted.', 'info');
  };

  const handleAddCustomCategory = () => {
    const clean = newCategoryName.trim();
    if (!clean || db.categories.includes(clean)) return;
    updateDb((prev) => ({ ...prev, categories: [...prev.categories, clean] }));
    setForm((f) => ({ ...f, category: clean }));
    setNewCategoryName('');
    toast(`Category "${clean}" added.`, 'success');
  };

  const moveTaskToQuadrant = (taskId: string, q: MatrixQuadrant) => {
    const isUrgent = q === 'q1' || q === 'q3';
    const isImportant = q === 'q1' || q === 'q2';
    updateDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              isUrgent,
              isImportant,
              priority: isUrgent && isImportant ? 'urgent' : isImportant ? 'high' : isUrgent ? 'medium' : 'low',
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const priorityLabelColor = (p: Priority) => {
    if (p === 'urgent') return 'text-red-700 dark:text-red-300 font-semibold';
    if (p === 'high') return 'text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] font-medium';
    if (p === 'medium') return 'text-[var(--nexus-accent-soft)]';
    return 'text-[var(--nexus-muted)]';
  };

  const calendarGrouped = useMemo(() => {
    const map: Record<string, TaskItem[]> = {};
    for (const t of filteredTasks) {
      const key = t.dueDate || 'Unscheduled';
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredTasks]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--nexus-text)]">
            Task Management
          </h1>
          <p className="text-xs text-[var(--nexus-muted)] mt-0.5 tabular-nums">
            {db.tasks.filter((t) => !t.completed).length} active ·{' '}
            {db.tasks.filter((t) => t.completed).length} completed
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] transition-colors inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Task</span>
        </button>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nexus-surface-subtle)]/55 overflow-x-auto">
        {(
          [
            ['list', 'List View'],
            ['kanban', 'Kanban Board'],
            ['matrix', 'Priority Matrix'],
            ['calendar', 'Calendar View'],
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['overdue', 'Overdue'],
            ['completed', 'Completed'],
          ] as [TaskViewTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setViewTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewTab === key
                ? 'bg-[var(--nexus-surface)] text-[var(--nexus-text)] shadow-sm'
                : 'text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-[var(--nexus-surface)] border border-[var(--nexus-border)] rounded-xl p-3.5">
        <div className="md:col-span-2 relative">
          <Search className="w-4 h-4 text-[var(--nexus-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, project, or tag..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
          />
        </div>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {db.categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Filter by priority"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Sort tasks"
        >
          <option value="dueDate">Sort: Due Date</option>
          <option value="priority">Sort: Priority</option>
          <option value="createdAt">Sort: Created Date</option>
        </select>
      </div>

      {/* Main Content View */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--nexus-border)] bg-[var(--nexus-surface)] py-14 text-center px-4">
          <p className="text-sm font-medium text-[var(--nexus-text)]">
            No matching tasks found
          </p>
          <p className="text-xs text-[var(--nexus-muted)] mt-1">
            Create a task or adjust your active filters to view tasks here.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
          >
            Create First Task
          </button>
        </div>
      ) : viewTab === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                title: 'To Do (Standard)',
                items: filteredTasks.filter((t) => !t.completed && (t.priority === 'low' || t.priority === 'medium')),
              },
              {
                title: 'Priority & Urgent',
                items: filteredTasks.filter((t) => !t.completed && (t.priority === 'high' || t.priority === 'urgent')),
              },
              {
                title: 'Completed',
                items: filteredTasks.filter((t) => t.completed),
              },
            ] as { title: string; items: TaskItem[] }[]
          ).map((col) => (
            <div
              key={col.title}
              className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--nexus-border)]">
                <h3 className="text-sm font-semibold text-[var(--nexus-text)]">
                  {col.title}
                </h3>
                <span className="text-xs text-[var(--nexus-muted)] tabular-nums">{col.items.length}</span>
              </div>
              <div className="space-y-2.5">
                {col.items.map((task) => (
                  <div
                    key={task.id}
                    className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60 border border-[var(--nexus-border)]/80"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(task)}
                        className="flex items-start gap-2 text-left min-w-0"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--nexus-accent)] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 mt-0.5 text-[var(--nexus-muted)] shrink-0" />
                        )}
                        <span
                          className={`text-sm font-medium ${
                            task.completed ? 'line-through text-[var(--nexus-muted)]' : 'text-[var(--nexus-text)]'
                          }`}
                        >
                          {task.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        className="text-xs text-[var(--nexus-muted)] hover:text-[var(--nexus-accent)] shrink-0"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--nexus-muted)] tabular-nums">
                      <span className={`capitalize ${priorityLabelColor(task.priority)}`}>
                        {task.priority}
                      </span>
                      {' · '}
                      {task.category}
                      {task.dueDate ? ` · ${formatShortDate(task.dueDate)}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : viewTab === 'matrix' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--nexus-muted)] px-1">
            <span>
              Eisenhower Priority Matrix — drag tasks between quadrants or use quick quadrant controls.
            </span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'open' | 'done')}
              className="px-2.5 py-1 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            >
              <option value="all">All Statuses</option>
              <option value="open">Active Only</option>
              <option value="done">Completed Only</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                {
                  key: 'q1' as MatrixQuadrant,
                  title: 'Urgent & Important',
                  subtitle: 'Do First — critical deadlines & high-impact work',
                  accent: 'border-l-4 border-l-[var(--nexus-accent)]',
                },
                {
                  key: 'q2' as MatrixQuadrant,
                  title: 'Important, Not Urgent',
                  subtitle: 'Schedule — deep study, planning & long-term growth',
                  accent: 'border-l-4 border-l-[var(--nexus-accent-soft)]',
                },
                {
                  key: 'q3' as MatrixQuadrant,
                  title: 'Urgent, Not Important',
                  subtitle: 'Delegate or Batch — time-sensitive routine tasks',
                  accent: 'border-l-4 border-l-[var(--nexus-rose)]',
                },
                {
                  key: 'q4' as MatrixQuadrant,
                  title: 'Neither Urgent nor Important',
                  subtitle: 'Defer or Eliminate — low-leverage tasks',
                  accent: 'border-l-4 border-l-[var(--nexus-muted)]',
                },
              ] as const
            ).map((quad) => {
              const items = filteredTasks.filter((t) => getQuadrant(t) === quad.key);
              return (
                <div
                  key={quad.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggingTaskId) {
                      moveTaskToQuadrant(draggingTaskId, quad.key);
                      setDraggingTaskId(null);
                    }
                  }}
                  className={`rounded-xl border border-[var(--nexus-border)] ${quad.accent} bg-[var(--nexus-surface)] p-4 flex flex-col min-h-[240px]`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2.5 mb-3 border-b border-[var(--nexus-border)]">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--nexus-text)]">
                        {quad.title}
                      </h3>
                      <p className="text-[11px] text-[var(--nexus-muted)]">
                        {quad.subtitle}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[var(--nexus-muted)]">
                      {items.length}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-[var(--nexus-muted)] border border-dashed border-[var(--nexus-border)] rounded-lg py-8">
                      Drop a task here
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((task) => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggingTaskId(task.id)}
                          onDragEnd={() => setDraggingTaskId(null)}
                          className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60 border border-[var(--nexus-border)]/80 cursor-grab active:cursor-grabbing"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(task)}
                              className="flex items-start gap-2 text-left min-w-0"
                            >
                              {task.completed ? (
                                <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--nexus-accent)] shrink-0" />
                              ) : (
                                <Circle className="w-4 h-4 mt-0.5 text-[var(--nexus-muted)] shrink-0" />
                              )}
                              <span
                                className={`text-xs font-medium ${
                                  task.completed
                                    ? 'line-through text-[var(--nexus-muted)]'
                                    : 'text-[var(--nexus-text)]'
                                }`}
                              >
                                {task.title}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              className="text-[11px] text-[var(--nexus-muted)] hover:text-[var(--nexus-accent)] shrink-0"
                            >
                              Edit
                            </button>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--nexus-muted)]">
                            <span className="tabular-nums">
                              {task.category}
                              {task.dueDate ? ` · ${formatShortDate(task.dueDate)}` : ''}
                            </span>
                            <select
                              value={quad.key}
                              onChange={(e) => moveTaskToQuadrant(task.id, e.target.value as MatrixQuadrant)}
                              aria-label="Move quadrant"
                              className="px-1.5 py-0.5 text-[10px] rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                            >
                              <option value="q1">Q1: Urgent + Important</option>
                              <option value="q2">Q2: Important</option>
                              <option value="q3">Q3: Urgent</option>
                              <option value="q4">Q4: Neither</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : viewTab === 'calendar' ? (
        <div className="space-y-4">
          {calendarGrouped.map(([dateKey, list]) => (
            <div
              key={dateKey}
              className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4"
            >
              <h3 className="text-sm font-semibold text-[var(--nexus-text)] mb-3 pb-2 border-b border-[var(--nexus-border)] tabular-nums">
                {dateKey === 'Unscheduled' ? 'Unscheduled' : `${formatShortDate(dateKey)} (${dateKey})`}
              </h3>
              <div className="divide-y divide-[var(--nexus-border)]/60">
                {list.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(task)}
                      className="flex items-center gap-3 min-w-0 text-left"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--nexus-accent)] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--nexus-muted)] shrink-0" />
                      )}
                      <span className={`text-sm truncate ${task.completed ? 'line-through text-[var(--nexus-muted)]' : ''}`}>
                        {task.title}
                      </span>
                    </button>
                    <div className="flex items-center gap-3 text-xs text-[var(--nexus-muted)] shrink-0">
                      <span className={`capitalize ${priorityLabelColor(task.priority)}`}>{task.priority}</span>
                      {task.dueTime && <span className="tabular-nums">{task.dueTime}</span>}
                      <button type="button" onClick={() => openEditModal(task)} className="hover:underline">
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] divide-y divide-[var(--nexus-border)]/70">
          {filteredTasks.map((task) => {
            const doneSubs = task.subtasks.filter((s) => s.completed).length;
            const overdue = !task.completed && task.dueDate && task.dueDate < today;
            return (
              <div key={task.id} className="p-4 hover:bg-[var(--nexus-surface-subtle)]/35/40 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(task)}
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      className="mt-0.5 shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--nexus-accent)]" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--nexus-muted)] hover:text-[var(--nexus-accent)]" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'line-through text-[var(--nexus-muted)]'
                            : 'text-[var(--nexus-text)]'
                        }`}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="text-xs text-[var(--nexus-muted)] mt-0.5 line-clamp-2">
                          {task.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--nexus-muted)] tabular-nums">
                        <span className={`capitalize ${priorityLabelColor(task.priority)}`}>
                          {task.priority}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        {task.project && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.project}</span>
                          </>
                        )}
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={overdue ? 'text-red-700 dark:text-red-300 font-medium' : ''}>
                              {overdue ? 'Overdue: ' : 'Due '}
                              {formatShortDate(task.dueDate)}
                              {task.dueTime ? ` ${task.dueTime}` : ''}
                            </span>
                          </>
                        )}
                        {task.estimatedMinutes > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{task.estimatedMinutes}m</span>
                          </>
                        )}
                        {task.recurrence !== 'none' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 capitalize">
                              <Repeat className="w-3 h-3" />
                              {task.recurrence}
                            </span>
                          </>
                        )}
                        {task.tags.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>#{task.tags.join(' #')}</span>
                          </>
                        )}
                      </div>

                      {/* Independent Subtasks */}
                      {task.subtasks.length > 0 && (
                        <div className="mt-3 pl-1 space-y-1.5 border-t border-[var(--nexus-border)]/50 pt-2">
                          <p className="text-[11px] font-medium text-[var(--nexus-muted)] tabular-nums">
                            Subtasks ({doneSubs}/{task.subtasks.length})
                          </p>
                          {task.subtasks.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => handleToggleSubtask(task.id, st.id)}
                              className="flex items-center gap-2 text-xs text-left w-full"
                            >
                              {st.completed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--nexus-accent)] shrink-0" />
                              ) : (
                                <Circle className="w-3.5 h-3.5 text-[var(--nexus-muted)] shrink-0" />
                              )}
                              <span
                                className={
                                  st.completed
                                    ? 'line-through text-[var(--nexus-muted)]'
                                    : 'text-[var(--nexus-text)]'
                                }
                              >
                                {st.title}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(task)}
                      title="Edit task"
                      className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(task)}
                      title="Duplicate task"
                      className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)]"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(task)}
                      title="Delete task"
                      className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Edit Task' : 'Create New Task'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          {validationErr && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 rounded-lg">
              {validationErr}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--nexus-text)] mb-1">
              Title *
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Complete Chapter 5 Problem Set"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--nexus-text)] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                {db.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Project</label>
              <input
                type="text"
                value={form.project}
                onChange={(e) => setForm({ ...form, project: e.target.value })}
                list="nexus-projects"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <datalist id="nexus-projects">
                {db.projects.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 px-3 py-2 rounded-lg bg-[var(--nexus-surface-subtle)]/60 text-xs">
            <span className="font-medium text-[var(--nexus-muted)]">Eisenhower Matrix:</span>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={!!form.isUrgent}
                onChange={(e) => setForm({ ...form, isUrgent: e.target.checked })}
              />
              <span>Urgent (time-sensitive)</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={!!form.isImportant}
                onChange={(e) => setForm({ ...form, isImportant: e.target.checked })}
              />
              <span>Important (high impact)</span>
            </label>
          </div>

          {/* Add custom category inline */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Add custom category..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
            <button
              type="button"
              onClick={handleAddCustomCategory}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:bg-[var(--nexus-surface-subtle)]"
            >
              Add Category
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Time</label>
              <input
                type="time"
                value={form.startTime || ''}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Due Time</label>
              <input
                type="time"
                value={form.dueTime}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Est. Minutes</label>
              <input
                type="number"
                min={5}
                max={600}
                value={form.estimatedMinutes}
                onChange={(e) => setForm({ ...form, estimatedMinutes: Number(e.target.value) || 30 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Recurrence</label>
              <select
                value={form.recurrence}
                onChange={(e) => setForm({ ...form, recurrence: e.target.value as RecurrenceType })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Linked Course</label>
              <select
                value={form.linkedCourseId || ''}
                onChange={(e) => setForm({ ...form, linkedCourseId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">None</option>
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} — ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="exam, priority"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          {/* Subtasks Editor */}
          <div className="border-t border-[var(--nexus-border)] pt-3">
            <label className="block text-xs font-medium mb-2">Subtasks & Checklist</label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={newSubtaskText}
                onChange={(e) => setNewSubtaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newSubtaskText.trim()) {
                      const item: Subtask = {
                        id: createId('st'),
                        title: newSubtaskText.trim(),
                        completed: false,
                      };
                      setForm({ ...form, subtasks: [...form.subtasks, item] });
                      setNewSubtaskText('');
                    }
                  }
                }}
                placeholder="Add a subtask..."
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newSubtaskText.trim()) return;
                  setForm({
                    ...form,
                    subtasks: [
                      ...form.subtasks,
                      { id: createId('st'), title: newSubtaskText.trim(), completed: false },
                    ],
                  });
                  setNewSubtaskText('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)]"
              >
                Add Step
              </button>
            </div>
            {form.subtasks.length > 0 && (
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {form.subtasks.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--nexus-surface-subtle)]/60 text-xs"
                  >
                    <span>{st.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          subtasks: form.subtasks.filter((x) => x.id !== st.id),
                        })
                      }
                      className="text-[var(--nexus-muted)] hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <TaskReminderEditor
            value={form.reminder}
            onChange={(nextReminder) => setForm({ ...form, reminder: nextReminder })}
            recurrence={form.recurrence}
          />

          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-[var(--nexus-border)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)]"
            >
              {editingTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
