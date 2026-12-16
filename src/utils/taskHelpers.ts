import { Priority, TaskItem, TaskStatus } from '../types/nexus';
import { createId, toDateKey } from './date';

export function getTaskStatus(task: Pick<TaskItem, 'completed' | 'status'>): TaskStatus {
  if (task.completed) return 'completed';
  if (task.status === 'in_progress') return 'in_progress';
  return 'todo';
}

export function getTaskStatusLabel(status: TaskStatus): string {
  if (status === 'completed') return 'Completed';
  if (status === 'in_progress') return 'In Progress';
  return 'To Do';
}

export function isTaskImportant(
  task: Pick<TaskItem, 'priority' | 'isImportant'>
): boolean {
  return (
    task.isImportant === true ||
    task.priority === 'high' ||
    task.priority === 'urgent'
  );
}

export function getSimplePriorityLabel(
  task: Pick<TaskItem, 'priority' | 'isImportant'>
): 'Important' | 'Normal' {
  return isTaskImportant(task) ? 'Important' : 'Normal';
}

export function mapSimplePriorityToFields(
  important: boolean,
  existingPriority?: Priority,
  existingUrgent?: boolean
): { priority: Priority; isImportant: boolean; isUrgent: boolean } {
  if (important) {
    return {
      priority: existingPriority === 'urgent' ? 'urgent' : 'high',
      isImportant: true,
      isUrgent: Boolean(existingUrgent || existingPriority === 'urgent'),
    };
  }
  return {
    priority: existingPriority === 'low' ? 'low' : 'medium',
    isImportant: false,
    isUrgent: false,
  };
}

export function applyTaskStatusFields(
  task: TaskItem,
  nextStatus: TaskStatus,
  nowIso = new Date().toISOString()
): TaskItem {
  const completed = nextStatus === 'completed';
  return {
    ...task,
    status: nextStatus,
    completed,
    completedAt: completed ? task.completedAt || nowIso : null,
    updatedAt: nowIso,
  };
}

export function createQuickTodoTask(title: string, todayKey = toDateKey()): TaskItem {
  const cleanTitle = title.trim();
  const nowIso = new Date().toISOString();
  return {
    id: createId('tsk'),
    title: cleanTitle,
    description: '',
    category: 'Personal',
    project: '',
    priority: 'medium',
    status: 'todo',
    isQuickTodo: true,
    startDate: '',
    startTime: '',
    dueDate: '',
    dueTime: '',
    estimatedMinutes: 0,
    tags: [],
    subtasks: [],
    recurrence: 'none',
    completed: false,
    completedAt: null,
    notes: '',
    isUrgent: false,
    isImportant: false,
    createdAt: todayKey,
    updatedAt: nowIso,
  };
}
