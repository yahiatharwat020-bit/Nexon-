import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { Priority, RecurrenceType, Subtask, TaskItem, TaskStatus } from '../../types/nexus';
import { addDays, createId, formatShortDate, toDateKey } from '../../utils/date';
import { DEFAULT_TASK_REMINDER } from '../../utils/smartNotifications';
import {
  applyTaskStatusFields,
  createQuickTodoTask,
  getTaskStatus,
  getTaskStatusLabel,
  isTaskImportant,
  mapSimplePriorityToFields,
} from '../../utils/taskHelpers';
import { Modal } from '../ui/Modal';
import { TaskReminderEditor } from '../ui/ReminderEditorSection';

type TaskViewTab =
  | 'list'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'completed'
  | 'kanban'
  | 'matrix'
  | 'calendar';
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

interface TaskFormState {
  title: string;
  dueDate: string;
  dueTime: string;
  important: boolean;
  status: TaskStatus;
  priority: Priority;
  description: string;
  category: string;
  project: string;
  startDate: string;
  startTime: string;
  estimatedMinutes: number;
  tags: string[];
  subtasks: Subtask[];
  recurrence: RecurrenceType;
  notes: string;
  linkedCourseId: string;
  isUrgent: boolean;
  isImportant: boolean;
  reminder: TaskItem['reminder'];
}

const EMPTY_TASK_FORM = (): TaskFormState => ({
  title: '',
  dueDate: '',
  dueTime: '',
  important: false,
  status: 'todo',
  priority: 'medium',
  description: '',
  category: 'Personal',
  project: '',
  startDate: '',
  startTime: '',
  estimatedMinutes: 0,
  tags: [],
  subtasks: [],
  recurrence: 'none',
  notes: '',
  linkedCourseId: '',
  isUrgent: false,
  isImportant: false,
  reminder: { ...DEFAULT_TASK_REMINDER },
});

export const TasksView: React.FC = () => {
  const { db, updateDb, confirm, toast, focusedItemId, setFocusedItemId } = useNexus();
  const today = toDateKey();

  const [viewTab, setViewTab] = useState<TaskViewTab>('list');
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [quickTodoTitle, setQuickTodoTitle] = useState('');
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditTitle, setInlineEditTitle] = useState('');
  const [showCompletedGroup, setShowCompletedGroup] = useState(true);

  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState<'all' | 'important' | 'normal'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [sortBy, setSortBy] = useState<SortKey>('dueDate');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [form, setForm] = useState<TaskFormState>(() => EMPTY_TASK_FORM());
  const [tagsInput, setTagsInput] = useState('');
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [validationErr, setValidationErr] = useState('');

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.tasks
      .filter((t) => {
        const status = getTaskStatus(t);
        const important = isTaskImportant(t);

        if (viewTab === 'today' && t.dueDate !== today) return false;
        if (viewTab === 'upcoming' && (!t.dueDate || t.dueDate <= today || t.completed)) return false;
        if (viewTab === 'overdue' && (!t.dueDate || t.dueDate >= today || t.completed)) return false;
        if (viewTab === 'completed' && !t.completed) return false;

        if (filterPriority === 'important' && !important) return false;
        if (filterPriority === 'normal' && important) return false;
        if (filterStatus !== 'all' && status !== filterStatus) return false;

        if (q) {
          const hit =
            t.title.toLowerCase().includes(q) ||
            (t.description || '').toLowerCase().includes(q) ||
            (t.project || '').toLowerCase().includes(q) ||
            (t.category || '').toLowerCase().includes(q) ||
            (t.tags || []).some((tag) => tag.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') {
          return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        }
        if (sortBy === 'createdAt') {
          return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
        }
        const da = a.dueDate || '9999-12-31';
        const dbDate = b.dueDate || '9999-12-31';
        if (da !== dbDate) return da.localeCompare(dbDate);
        return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
      });
  }, [db.tasks, viewTab, today, filterPriority, filterStatus, search, sortBy]);

  const activeListTasks = useMemo(
    () => filteredTasks.filter((t) => !t.completed),
    [filteredTasks]
  );
  const completedListTasks = useMemo(
    () => filteredTasks.filter((t) => t.completed),
    [filteredTasks]
  );

  const openCreateModal = () => {
    setEditingTask(null);
    setForm(EMPTY_TASK_FORM());
    setTagsInput('');
    setNewSubtaskText('');
    setShowMoreOptions(false);
    setValidationErr('');
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    const important = isTaskImportant(task);
    const status = getTaskStatus(task);
    setEditingTask(task);
    setForm({
      title: task.title,
      dueDate: task.dueDate || '',
      dueTime: task.dueTime || '',
      important,
      status,
      priority: task.priority,
      description: task.description || '',
      category: task.category || 'Personal',
      project: task.project || '',
      startDate: task.startDate || '',
      startTime: task.startTime || '',
      estimatedMinutes: task.estimatedMinutes || 0,
      tags: task.tags || [],
      subtasks: task.subtasks || [],
      recurrence: task.recurrence || 'none',
      notes: task.notes || '',
      linkedCourseId: task.linkedCourseId || '',
      isUrgent: Boolean(task.isUrgent),
      isImportant: task.isImportant !== undefined ? task.isImportant : important,
      reminder: task.reminder || { ...DEFAULT_TASK_REMINDER },
    });
    setTagsInput((task.tags || []).join(', '));
    setNewSubtaskText('');
    setShowMoreOptions(false);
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

  const handleQuickTodoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTodoTitle.trim();
    if (!title) return;
    const created = createQuickTodoTask(title, today);
    updateDb((prev) => ({ ...prev, tasks: [created, ...prev.tasks] }));
    setQuickTodoTitle('');
    toast('Quick To-Do added.', 'success');
  };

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
    const mappedPriority = mapSimplePriorityToFields(
      form.important,
      editingTask?.priority ?? form.priority,
      showMoreOptions ? form.isUrgent : editingTask?.isUrgent
    );
    const isCompleted = form.status === 'completed';

    if (editingTask) {
      updateDb((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === editingTask.id
            ? {
                ...t,
                title: form.title.trim(),
                dueDate: form.dueDate,
                dueTime: form.dueTime,
                priority: mappedPriority.priority,
                status: form.status,
                completed: isCompleted,
                completedAt: isCompleted ? t.completedAt || nowIso : null,
                isImportant: mappedPriority.isImportant,
                isUrgent: showMoreOptions ? form.isUrgent : mappedPriority.isUrgent,
                description: form.description,
                category: form.category || 'Personal',
                project: form.project,
                startDate: form.startDate || form.dueDate || '',
                startTime: form.startTime,
                estimatedMinutes: form.estimatedMinutes,
                tags: parsedTags,
                subtasks: form.subtasks,
                recurrence: form.recurrence,
                notes: form.notes,
                linkedCourseId: form.linkedCourseId,
                reminder: form.reminder,
                updatedAt: nowIso,
              }
            : t
        ),
        projects:
          form.project && !prev.projects.includes(form.project)
            ? [...prev.projects, form.project]
            : prev.projects,
      }));
      toast('Task updated.', 'success');
    } else {
      const created: TaskItem = {
        id: createId('tsk'),
        title: form.title.trim(),
        description: form.description,
        category: form.category || 'Personal',
        project: form.project,
        priority: mappedPriority.priority,
        status: form.status,
        startDate: form.startDate || form.dueDate || '',
        startTime: form.startTime,
        dueDate: form.dueDate,
        dueTime: form.dueTime,
        estimatedMinutes: form.estimatedMinutes,
        tags: parsedTags,
        subtasks: form.subtasks,
        recurrence: form.recurrence,
        completed: isCompleted,
        completedAt: isCompleted ? nowIso : null,
        notes: form.notes,
        linkedCourseId: form.linkedCourseId || undefined,
        isUrgent: showMoreOptions ? form.isUrgent : mappedPriority.isUrgent,
        isImportant: mappedPriority.isImportant,
        reminder: form.reminder,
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

  const handleSetTaskStatus = (task: TaskItem, nextStatus: TaskStatus) => {
    const nowIso = new Date().toISOString();
    const wasDone = task.completed;
    const nextDone = nextStatus === 'completed';

    updateDb((prev) => {
      const updated = prev.tasks.map((t) =>
        t.id === task.id ? applyTaskStatusFields(t, nextStatus, nowIso) : t
      );

      if (!wasDone && nextDone && task.recurrence !== 'none' && task.dueDate) {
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
            status: 'todo',
            dueDate: nextDue,
            startDate: nextDue,
            completed: false,
            completedAt: null,
            subtasks: (task.subtasks || []).map((st) => ({ ...st, completed: false })),
            createdAt: today,
            updatedAt: nowIso,
          });
        }
      }

      return { ...prev, tasks: updated };
    });
  };

  const handleToggleComplete = (task: TaskItem) => {
    handleSetTaskStatus(task, task.completed ? 'todo' : 'completed');
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    updateDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: (t.subtasks || []).map((st) =>
                st.id === subtaskId ? { ...st, completed: !st.completed } : st
              ),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const handleStartInlineEdit = (task: TaskItem) => {
    setInlineEditId(task.id);
    setInlineEditTitle(task.title);
  };

  const handleCommitInlineEdit = (task: TaskItem) => {
    const clean = inlineEditTitle.trim();
    setInlineEditId(null);
    if (!clean || clean === task.title) return;
    updateDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, title: clean, updatedAt: new Date().toISOString() } : t
      ),
    }));
    toast('Task renamed.', 'info');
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

  const calendarGrouped = useMemo(() => {
    const map: Record<string, TaskItem[]> = {};
    for (const t of filteredTasks) {
      const key = t.dueDate || 'Unscheduled';
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredTasks]);

  const renderTaskRow = (task: TaskItem) => {
    const status = getTaskStatus(task);
    const important = isTaskImportant(task);
    const overdue = !task.completed && Boolean(task.dueDate) && task.dueDate < today;
    const subtasks = task.subtasks || [];
    const doneSubs = subtasks.filter((s) => s.completed).length;
    const isEditingInline = inlineEditId === task.id;

    return (
      <div
        key={task.id}
        className="px-4 py-3 hover:bg-[var(--nexus-surface-subtle)]/35 transition-colors"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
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

            <div className="min-w-0 flex-1">
              {isEditingInline ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={inlineEditTitle}
                    onChange={(e) => setInlineEditTitle(e.target.value)}
                    onBlur={() => handleCommitInlineEdit(task)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCommitInlineEdit(task);
                      } else if (e.key === 'Escape') {
                        setInlineEditId(null);
                      }
                    }}
                    className="flex-1 min-w-0 px-2.5 py-1 text-sm rounded-md border border-[var(--nexus-accent)] bg-[var(--nexus-surface)] text-[var(--nexus-text)] focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onDoubleClick={() => handleStartInlineEdit(task)}
                    onClick={() => openEditModal(task)}
                    className={`text-sm font-medium text-left truncate max-w-full ${
                      task.completed
                        ? 'line-through text-[var(--nexus-muted)]'
                        : 'text-[var(--nexus-text)] hover:text-[var(--nexus-accent)]'
                    }`}
                  >
                    {task.title}
                  </button>
                  {important && !task.completed && (
                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded-full bg-[var(--nexus-accent)]/12 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] shrink-0">
                      Important
                    </span>
                  )}
                </div>
              )}

              {(task.dueDate || task.dueTime || status === 'in_progress') && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--nexus-muted)] tabular-nums">
                  {status === 'in_progress' && (
                    <span className="font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                      In Progress
                    </span>
                  )}
                  {(task.dueDate || task.dueTime) && (
                    <span className={overdue ? 'text-red-700 dark:text-red-300 font-medium' : ''}>
                      {overdue ? 'Overdue · ' : ''}
                      {task.dueDate ? formatShortDate(task.dueDate) : 'Today'}
                      {task.dueTime ? ` · ${task.dueTime}` : ''}
                    </span>
                  )}
                </div>
              )}

              {subtasks.length > 0 && (
                <div className="mt-2.5 pl-1 space-y-1 border-t border-[var(--nexus-border)]/45 pt-2">
                  <p className="text-[11px] font-medium text-[var(--nexus-muted)] tabular-nums">
                    Subtasks ({doneSubs}/{subtasks.length})
                  </p>
                  {subtasks.map((st) => (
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
            <select
              value={status}
              onChange={(e) => handleSetTaskStatus(task, e.target.value as TaskStatus)}
              aria-label="Change task status"
              className="hidden sm:inline-block px-2 py-1 text-[11px] rounded-md border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
            <button
              type="button"
              onClick={() => openEditModal(task)}
              title="Edit task"
              aria-label={`Edit ${task.title}`}
              className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] hover:bg-[var(--nexus-surface-subtle)]"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleDelete(task)}
              title="Delete task"
              aria-label={`Delete ${task.title}`}
              className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--nexus-text)]">Tasks</h1>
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

      {/* Prominent Quick To-Do Bar */}
      <form
        onSubmit={handleQuickTodoSubmit}
        className="flex items-center gap-2 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-2.5 shadow-sm"
      >
        <input
          type="text"
          value={quickTodoTitle}
          onChange={(e) => setQuickTodoTitle(e.target.value)}
          placeholder="Quick To-Do — type a title and press Enter..."
          aria-label="Quick To-Do title"
          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-transparent bg-transparent text-[var(--nexus-text)] placeholder:text-[var(--nexus-muted)] focus:outline-none focus:border-[var(--nexus-border)]"
        />
        <button
          type="submit"
          disabled={!quickTodoTitle.trim()}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] disabled:opacity-45 transition-colors inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </form>

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nexus-surface-subtle)]/55 overflow-x-auto">
        {(
          [
            ['list', 'List'],
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['overdue', 'Overdue'],
            ['completed', 'Completed'],
            ['kanban', 'Board'],
            ['matrix', 'Matrix'],
            ['calendar', 'Calendar'],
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

      {/* Compact Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-[var(--nexus-surface)] border border-[var(--nexus-border)] rounded-xl p-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--nexus-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]"
          />
        </div>

        <select
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value as 'all' | 'important' | 'normal')}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Filter by priority"
        >
          <option value="all">All Priorities</option>
          <option value="important">Important Only</option>
          <option value="normal">Normal Only</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          aria-label="Sort tasks"
        >
          <option value="dueDate">Sort: Date & Time</option>
          <option value="priority">Sort: Priority</option>
          <option value="createdAt">Sort: Recently Updated</option>
        </select>
      </div>

      {/* Main Content View */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--nexus-border)] bg-[var(--nexus-surface)] py-14 text-center px-4">
          <p className="text-sm font-medium text-[var(--nexus-text)]">No matching tasks found</p>
          <p className="text-xs text-[var(--nexus-muted)] mt-1">
            Use Quick To-Do above or create a detailed task when needed.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
          >
            New Task
          </button>
        </div>
      ) : viewTab === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                status: 'todo' as TaskStatus,
                title: 'To Do',
                items: filteredTasks.filter((t) => getTaskStatus(t) === 'todo'),
              },
              {
                status: 'in_progress' as TaskStatus,
                title: 'In Progress',
                items: filteredTasks.filter((t) => getTaskStatus(t) === 'in_progress'),
              },
              {
                status: 'completed' as TaskStatus,
                title: 'Completed',
                items: filteredTasks.filter((t) => getTaskStatus(t) === 'completed'),
              },
            ]
          ).map((col) => (
            <div
              key={col.title}
              className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--nexus-border)]">
                <h3 className="text-sm font-semibold text-[var(--nexus-text)]">{col.title}</h3>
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
                    {(isTaskImportant(task) || task.dueDate) && (
                      <p className="mt-1.5 text-xs text-[var(--nexus-muted)] tabular-nums">
                        {isTaskImportant(task) && (
                          <span className="text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] font-medium">
                            Important
                          </span>
                        )}
                        {isTaskImportant(task) && task.dueDate ? ' · ' : ''}
                        {task.dueDate ? formatShortDate(task.dueDate) : ''}
                      </p>
                    )}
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
                      <h3 className="text-sm font-semibold text-[var(--nexus-text)]">{quad.title}</h3>
                      <p className="text-[11px] text-[var(--nexus-muted)]">{quad.subtitle}</p>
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
                              {task.dueDate ? formatShortDate(task.dueDate) : 'Unscheduled'}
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
                      {isTaskImportant(task) && (
                        <span className="text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] font-medium">
                          Important
                        </span>
                      )}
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
        <div className="space-y-4">
          {/* Active Tasks Section */}
          {activeListTasks.length > 0 && (
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] divide-y divide-[var(--nexus-border)]/70 overflow-hidden">
              {activeListTasks.map(renderTaskRow)}
            </div>
          )}

          {/* Separated Completed Tasks Section */}
          {completedListTasks.length > 0 && (
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)]/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCompletedGroup((v) => !v)}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] bg-[var(--nexus-surface-subtle)]/40"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showCompletedGroup ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  <span>Completed ({completedListTasks.length})</span>
                </span>
                <span>{showCompletedGroup ? 'Hide' : 'Show'}</span>
              </button>
              {showCompletedGroup && (
                <div className="divide-y divide-[var(--nexus-border)]/60 border-t border-[var(--nexus-border)]/60">
                  {completedListTasks.map(renderTaskRow)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Simplified Create / Edit Task Modal (with Expandable Legacy/Advanced Options) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Edit Task' : 'New Task'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          {validationErr && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 rounded-lg">
              {validationErr}
            </p>
          )}

          {/* Title (Required) */}
          <div>
            <label className="block text-xs font-medium text-[var(--nexus-text)] mb-1">
              Task Title *
            </label>
            <input
              type="text"
              autoFocus
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="What do you need to do?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              required
            />
          </div>

          {/* Optional Date & Time */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-[var(--nexus-text)]">
                Date & Time <span className="text-[var(--nexus-muted)] font-normal">(optional)</span>
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, dueDate: today })}
                  className="text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
                >
                  Today
                </button>
                {(form.dueDate || form.dueTime) && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, dueDate: '', dueTime: '' })}
                    className="text-[var(--nexus-muted)] hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                aria-label="Task date"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <input
                type="time"
                value={form.dueTime}
                onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
                aria-label="Task time"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          {/* Priority & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--nexus-text)] mb-1">
                Priority
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/40">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, important: false, isImportant: false })}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                    !form.important
                      ? 'bg-[var(--nexus-surface)] text-[var(--nexus-text)] shadow-sm'
                      : 'text-[var(--nexus-muted)]'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, important: true, isImportant: true })}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                    form.important
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] shadow-sm'
                      : 'text-[var(--nexus-muted)]'
                  }`}
                >
                  Important
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--nexus-text)] mb-1">
                Status
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/40">
                {(['todo', 'in_progress', 'completed'] as TaskStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setForm({ ...form, status: st })}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors ${
                      form.status === st
                        ? 'bg-[var(--nexus-surface)] text-[var(--nexus-text)] shadow-sm'
                        : 'text-[var(--nexus-muted)]'
                    }`}
                  >
                    {getTaskStatusLabel(st)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Expandable Advanced / Legacy Options */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
            >
              {showMoreOptions ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>More options (category, subtasks, recurrence & reminders)</span>
            </button>

            {showMoreOptions && (
              <div className="mt-3 pt-3 border-t border-[var(--nexus-border)] space-y-3.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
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

                <div className="flex flex-wrap items-center gap-4 px-3 py-2 rounded-lg bg-[var(--nexus-surface-subtle)]/60 text-xs">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isUrgent}
                      onChange={(e) => setForm({ ...form, isUrgent: e.target.checked })}
                    />
                    <span>Urgent (time-sensitive)</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.important}
                      onChange={(e) =>
                        setForm({ ...form, important: e.target.checked, isImportant: e.target.checked })
                      }
                    />
                    <span>Important (high impact)</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Recurrence</label>
                    <select
                      value={form.recurrence}
                      onChange={(e) => setForm({ ...form, recurrence: e.target.value as RecurrenceType })}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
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
                      value={form.linkedCourseId}
                      onChange={(e) => setForm({ ...form, linkedCourseId: e.target.value })}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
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
                    <label className="block text-xs font-medium mb-1">Est. Minutes</label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={form.estimatedMinutes}
                      onChange={(e) => setForm({ ...form, estimatedMinutes: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="exam, reading"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                  />
                </div>

                {/* Subtasks Editor */}
                <div className="border-t border-[var(--nexus-border)] pt-3">
                  <label className="block text-xs font-medium mb-2">Subtasks</label>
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
                      Add
                    </button>
                  </div>
                  {form.subtasks.length > 0 && (
                    <div className="space-y-1.5 max-h-32 overflow-y-auto">
                      {form.subtasks.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--nexus-surface-subtle)]/60 text-xs"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Check className="w-3 h-3 text-[var(--nexus-muted)]" />
                            <span>{st.title}</span>
                          </span>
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
              </div>
            )}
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
