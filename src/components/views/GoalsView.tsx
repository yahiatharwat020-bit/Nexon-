import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  GoalCategory,
  GoalItem,
  GoalMilestone,
  GoalTimeframe,
} from '../../types/nexus';
import { addDays, createId, formatShortDate, toDateKey } from '../../utils/date';
import { calculateGoalProgress } from '../../utils/goals';
import { Modal } from '../ui/Modal';

const TIMEFRAME_LABELS: Record<GoalTimeframe, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  semester: 'Semester',
  long_term: 'Long-Term',
};

const CATEGORIES: GoalCategory[] = ['Academic', 'Personal', 'Spiritual', 'Health', 'Career'];

export const GoalsView: React.FC = () => {
  const { db, updateDb, confirm, toast } = useNexus();
  const today = toDateKey();

  const [filterTimeframe, setFilterTimeframe] = useState<'all' | GoalTimeframe>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | GoalCategory>('all');
  const [filterStatus, setFilterStatus] = useState<'active' | 'completed' | 'all'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalItem | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Academic' as GoalCategory,
    timeframe: 'weekly' as GoalTimeframe,
    startDate: today,
    targetDate: addDays(today, 7),
    milestones: [] as GoalMilestone[],
    linkedTaskIds: [] as string[],
    linkedHabitIds: [] as string[],
    manualProgress: 0,
  });
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');

  const filteredGoals = useMemo(() => {
    return db.goals.filter((g) => {
      if (filterTimeframe !== 'all' && g.timeframe !== filterTimeframe) return false;
      if (filterCategory !== 'all' && g.category !== filterCategory) return false;
      if (filterStatus === 'active' && g.completed) return false;
      if (filterStatus === 'completed' && !g.completed) return false;
      return true;
    });
  }, [db.goals, filterTimeframe, filterCategory, filterStatus]);

  const summary = useMemo(() => {
    const active = db.goals.filter((g) => !g.completed);
    const completed = db.goals.filter((g) => g.completed);
    const avgProgress =
      db.goals.length > 0
        ? Math.round(
            db.goals.reduce(
              (sum, g) => sum + calculateGoalProgress(g, db.tasks, db.habits, db.habitLogs).percentage,
              0
            ) / db.goals.length
          )
        : 0;
    return { activeCount: active.length, completedCount: completed.length, avgProgress };
  }, [db.goals, db.tasks, db.habits, db.habitLogs]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setForm({
      title: '',
      description: '',
      category: 'Academic',
      timeframe: 'weekly',
      startDate: today,
      targetDate: addDays(today, 7),
      milestones: [],
      linkedTaskIds: [],
      linkedHabitIds: [],
      manualProgress: 0,
    });
    setNewMilestoneTitle('');
    setModalOpen(true);
  };

  const openEditModal = (g: GoalItem) => {
    setEditingGoal(g);
    setForm({
      title: g.title,
      description: g.description,
      category: g.category,
      timeframe: g.timeframe,
      startDate: g.startDate,
      targetDate: g.targetDate,
      milestones: g.milestones,
      linkedTaskIds: g.linkedTaskIds,
      linkedHabitIds: g.linkedHabitIds,
      manualProgress: g.manualProgress || 0,
    });
    setNewMilestoneTitle('');
    setModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;

    if (editingGoal) {
      updateDb((prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === editingGoal.id
            ? {
                ...g,
                ...form,
                title: form.title.trim(),
                description: form.description.trim(),
              }
            : g
        ),
      }));
      toast('Goal updated.', 'success');
    } else {
      const created: GoalItem = {
        id: createId('goal'),
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        completed: false,
        completedAt: null,
        createdAt: today,
      };
      updateDb((prev) => ({ ...prev, goals: [created, ...prev.goals] }));
      toast('Goal created.', 'success');
    }
    setModalOpen(false);
  };

  const toggleGoalComplete = (g: GoalItem) => {
    const nextDone = !g.completed;
    updateDb((prev) => ({
      ...prev,
      goals: prev.goals.map((item) =>
        item.id === g.id
          ? {
              ...item,
              completed: nextDone,
              completedAt: nextDone ? new Date().toISOString() : null,
            }
          : item
      ),
    }));
  };

  const toggleMilestone = (goalId: string, milestoneId: string) => {
    updateDb((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              milestones: g.milestones.map((m) =>
                m.id === milestoneId ? { ...m, completed: !m.completed } : m
              ),
            }
          : g
      ),
    }));
  };

  const deleteGoal = async (g: GoalItem) => {
    const ok = await confirm({
      title: 'Delete Goal',
      message: `Permanently remove "${g.title}" and its milestone checklist?`,
      confirmLabel: 'Delete Goal',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      goals: prev.goals.filter((item) => item.id !== g.id),
    }));
    toast('Goal deleted.', 'info');
  };

  const addMilestoneToForm = () => {
    const clean = newMilestoneTitle.trim();
    if (!clean) return;
    setForm((prev) => ({
      ...prev,
      milestones: [...prev.milestones, { id: createId('gm'), title: clean, completed: false }],
    }));
    setNewMilestoneTitle('');
  };

  const toggleLinkedId = (key: 'linkedTaskIds' | 'linkedHabitIds', id: string) => {
    setForm((prev) => {
      const exists = prev[key].includes(id);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((x) => x !== id) : [...prev[key], id],
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
            Goals & Milestones
          </h1>
          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 tabular-nums">
            {summary.activeCount} active · {summary.completedCount} completed · {summary.avgProgress}% average progress
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Goal</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'daily', 'weekly', 'monthly', 'semester', 'long_term'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setFilterTimeframe(tf)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                filterTimeframe === tf
                  ? 'bg-[var(--nexus-accent)] text-[#FFFDF9]'
                  : 'text-[#88776E] dark:text-[#B5A49B] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]'
              }`}
            >
              {tf === 'all' ? 'All Timeframes' : TIMEFRAME_LABELS[tf]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as 'all' | GoalCategory)}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'completed')}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] py-14 text-center px-4">
          <Target className="w-8 h-8 mx-auto text-[#88776E]/50 mb-2" />
          <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8]">
            No goals match your active filter
          </p>
          <p className="text-xs text-[#88776E] mt-1">
            Define daily, weekly, monthly, semester, or long-term goals and connect them to milestones, tasks, and habits.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
          >
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredGoals.map((goal) => {
            const prog = calculateGoalProgress(goal, db.tasks, db.habits, db.habitLogs);
            const linkedTasks = db.tasks.filter((t) => goal.linkedTaskIds.includes(t.id));
            const linkedHabits = db.habits.filter((h) => goal.linkedHabitIds.includes(h.id));
            const overdue = !goal.completed && goal.targetDate && goal.targetDate < today;

            return (
              <div
                key={goal.id}
                className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleGoalComplete(goal)}
                    className="flex items-start gap-3 text-left min-w-0"
                  >
                    {goal.completed ? (
                      <CheckCircle2 className="w-5 h-5 mt-0.5 text-[var(--nexus-accent)] shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 mt-0.5 text-[#88776E] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <h2
                        className={`text-base font-semibold ${
                          goal.completed
                            ? 'line-through text-[#88776E]'
                            : 'text-[#332823] dark:text-[#F7F1E8]'
                        }`}
                      >
                        {goal.title}
                      </h2>
                      <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 tabular-nums">
                        {TIMEFRAME_LABELS[goal.timeframe]} · {goal.category} · Target{' '}
                        <span className={overdue ? 'text-red-700 dark:text-red-300 font-medium' : ''}>
                          {formatShortDate(goal.targetDate)}
                        </span>
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      className="p-1.5 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
                      aria-label="Edit goal"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGoal(goal)}
                      className="p-1.5 rounded-lg text-[#88776E] hover:text-red-700"
                      aria-label="Delete goal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {goal.description && (
                  <p className="text-xs text-[#88776E] dark:text-[#B5A49B] leading-relaxed">
                    {goal.description}
                  </p>
                )}

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                    <span className="text-[#88776E]">{prog.sourceSummary}</span>
                    <span className="font-semibold text-[var(--nexus-accent)] dark:text-[#E9D9C7]">
                      {prog.percentage}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#E9D9C7]/60 dark:bg-[#2C221E] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--nexus-accent)] transition-all duration-300"
                      style={{ width: `${prog.percentage}%` }}
                    />
                  </div>
                </div>

                {/* Milestones */}
                {goal.milestones.length > 0 && (
                  <div className="pt-3 border-t border-[#E9D9C7]/70 dark:border-[#352925] space-y-1.5">
                    <p className="text-[11px] font-medium text-[#88776E] tabular-nums">
                      Milestones ({prog.milestonesDone}/{prog.milestonesTotal})
                    </p>
                    {goal.milestones.map((ms) => (
                      <button
                        key={ms.id}
                        type="button"
                        onClick={() => toggleMilestone(goal.id, ms.id)}
                        className="flex items-center gap-2 text-xs text-left w-full py-0.5"
                      >
                        {ms.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--nexus-accent)] shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-[#88776E] shrink-0" />
                        )}
                        <span className={ms.completed ? 'line-through text-[#88776E]' : ''}>
                          {ms.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Linked Tasks & Habits summary */}
                {(linkedTasks.length > 0 || linkedHabits.length > 0) && (
                  <div className="pt-2 border-t border-[#E9D9C7]/50 dark:border-[#352925] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#88776E] tabular-nums">
                    {linkedTasks.length > 0 && (
                      <span>
                        Linked Tasks: {prog.tasksDone}/{prog.tasksTotal} done
                      </span>
                    )}
                    {linkedHabits.length > 0 && (
                      <span>
                        Linked Habits: {linkedHabits.map((h) => h.name).join(', ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Goal' : 'Create Goal & Milestones'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Goal Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Achieve 3.8+ GPA this semester"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Timeframe</label>
              <select
                value={form.timeframe}
                onChange={(e) => setForm({ ...form, timeframe: e.target.value as GoalTimeframe })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                {Object.entries(TIMEFRAME_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as GoalCategory })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Date</label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          {/* Milestones Builder */}
          <div className="border-t border-[#E9D9C7] dark:border-[#352925] pt-3 space-y-2">
            <label className="block text-xs font-medium">Milestones / Action Steps</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addMilestoneToForm();
                  }
                }}
                placeholder="Add a milestone step..."
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
              <button
                type="button"
                onClick={addMilestoneToForm}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
              >
                Add Step
              </button>
            </div>
            {form.milestones.length > 0 && (
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {form.milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#F7F1E8]/60 dark:bg-[#2C221E] text-xs"
                  >
                    <span>{ms.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          milestones: form.milestones.filter((x) => x.id !== ms.id),
                        })
                      }
                      className="text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Link Tasks & Habits */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#E9D9C7] dark:border-[#352925] pt-3">
            <div>
              <label className="block text-xs font-medium mb-1.5">Link Existing Tasks (auto-progress)</label>
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {db.tasks.length === 0 ? (
                  <p className="text-[11px] text-[#88776E]">No tasks available to link.</p>
                ) : (
                  db.tasks.slice(0, 25).map((t) => (
                    <label key={t.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={form.linkedTaskIds.includes(t.id)}
                        onChange={() => toggleLinkedId('linkedTaskIds', t.id)}
                      />
                      <span className="truncate">{t.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5">Link Habits (auto-progress)</label>
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {db.habits.length === 0 ? (
                  <p className="text-[11px] text-[#88776E]">No habits available to link.</p>
                ) : (
                  db.habits.map((h) => (
                    <label key={h.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={form.linkedHabitIds.includes(h.id)}
                        onChange={() => toggleLinkedId('linkedHabitIds', h.id)}
                      />
                      <span className="truncate">{h.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>

          {form.milestones.length === 0 &&
            form.linkedTaskIds.length === 0 &&
            form.linkedHabitIds.length === 0 && (
              <div>
                <label className="block text-xs font-medium mb-1 tabular-nums">
                  Manual Progress ({form.manualProgress}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={form.manualProgress}
                  onChange={(e) => setForm({ ...form, manualProgress: Number(e.target.value) })}
                  className="w-full accent-[var(--nexus-accent)]"
                />
              </div>
            )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
