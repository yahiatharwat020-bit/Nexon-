import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Check,
  Edit3,
  Flame,
  Heart,
  Plus,
  Sun,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { Habit, HabitFrequency } from '../../types/nexus';
import {
  addDays,
  createId,
  getLastNDays,
  getWeekDates,
  parseDateKey,
  toDateKey,
} from '../../utils/date';
import { calculateHabitStats, isHabitScheduledOnDate } from '../../utils/habits';
import { Modal } from '../ui/Modal';

const HABIT_ICONS = [
  { key: 'BookOpen', icon: BookOpen, label: 'Reading' },
  { key: 'Sun', icon: Sun, label: 'Morning' },
  { key: 'Activity', icon: Activity, label: 'Fitness' },
  { key: 'Heart', icon: Heart, label: 'Wellness' },
  { key: 'Award', icon: Award, label: 'Skill' },
];

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const HabitsView: React.FC = () => {
  const { db, updateDb, confirm, toast } = useNexus();
  const today = toDateKey();
  const weekDates = useMemo(() => getWeekDates(today), [today]);
  const heatmapDays = useMemo(() => getLastNDays(30, today), [today]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [form, setForm] = useState({
    name: '',
    description: '',
    icon: 'BookOpen',
    category: 'Study',
    frequency: 'daily' as HabitFrequency,
    selectedDays: [0, 1, 2, 3, 4, 5, 6] as number[],
    targetPerWeek: 5,
    startDate: today,
    reminderTime: '',
    color: '#641F35',
  });

  const openCreateModal = () => {
    setEditingHabit(null);
    setForm({
      name: '',
      description: '',
      icon: 'BookOpen',
      category: db.habitCategories[0] || 'Health',
      frequency: 'daily',
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      targetPerWeek: 7,
      startDate: today,
      reminderTime: '',
      color: '#641F35',
    });
    setModalOpen(true);
  };

  const openEditModal = (h: Habit) => {
    setEditingHabit(h);
    setForm({
      name: h.name,
      description: h.description,
      icon: h.icon,
      category: h.category,
      frequency: h.frequency,
      selectedDays: h.selectedDays,
      targetPerWeek: h.targetPerWeek,
      startDate: h.startDate,
      reminderTime: h.reminderTime,
      color: h.color,
    });
    setModalOpen(true);
  };

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const normalizedDays =
      form.frequency === 'daily'
        ? [0, 1, 2, 3, 4, 5, 6]
        : form.selectedDays.length > 0
        ? form.selectedDays
        : [1, 3, 5];

    if (editingHabit) {
      updateDb((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === editingHabit.id
            ? { ...h, ...form, name: form.name.trim(), selectedDays: normalizedDays }
            : h
        ),
      }));
      toast('Habit updated.', 'success');
    } else {
      const created: Habit = {
        id: createId('hab'),
        ...form,
        name: form.name.trim(),
        selectedDays: normalizedDays,
        createdAt: today,
      };
      updateDb((prev) => ({ ...prev, habits: [...prev.habits, created] }));
      toast('Habit created.', 'success');
    }
    setModalOpen(false);
  };

  const handleDeleteHabit = async (habit: Habit) => {
    const ok = await confirm({
      title: 'Delete Habit',
      message: `Delete "${habit.name}" and its completion history?`,
      confirmLabel: 'Delete Habit',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== habit.id),
      habitLogs: prev.habitLogs.filter((l) => l.habitId !== habit.id),
    }));
    toast('Habit deleted.', 'info');
  };

  const toggleLog = (habitId: string, dateKey: string) => {
    const logId = `${habitId}_${dateKey}`;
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
        habitLogs: [...prev.habitLogs, { id: logId, habitId, date: dateKey, completed: true }],
      };
    });
  };

  const addCustomCategory = () => {
    const clean = newCategory.trim();
    if (!clean || db.habitCategories.includes(clean)) return;
    updateDb((prev) => ({ ...prev, habitCategories: [...prev.habitCategories, clean] }));
    setForm((f) => ({ ...f, category: clean }));
    setNewCategory('');
  };

  const monthlyHeatmapStats = useMemo(() => {
    return heatmapDays.map((dk) => {
      const scheduled = db.habits.filter((h) => isHabitScheduledOnDate(h, dk));
      const done = scheduled.filter((h) =>
        db.habitLogs.some((l) => l.habitId === h.id && l.date === dk && l.completed)
      ).length;
      const ratio = scheduled.length > 0 ? done / scheduled.length : 0;
      return { dateKey: dk, done, total: scheduled.length, ratio };
    });
  }, [heatmapDays, db.habits, db.habitLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
            Habit Tracker
          </h1>
          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5">
            Streaks preserve scheduled rest days automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Habit</span>
        </button>
      </div>

      {/* 30-Day Consistency Heatmap */}
      <section className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">30-Day Habit Consistency Heatmap</h2>
          <span className="text-xs text-[#88776E] tabular-nums">
            {addDays(today, -29)} to {today}
          </span>
        </div>
        <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
          {monthlyHeatmapStats.map((cell) => {
            let bg = 'bg-[#E9D9C7]/45 dark:bg-[#2C221E]';
            if (cell.total > 0 && cell.ratio > 0) {
              if (cell.ratio >= 0.9) bg = 'bg-[var(--nexus-accent)]';
              else if (cell.ratio >= 0.5) bg = 'bg-[#8B4052]';
              else bg = 'bg-[#B77B80]';
            }
            return (
              <div
                key={cell.dateKey}
                title={`${cell.dateKey}: ${cell.done}/${cell.total} completed`}
                className={`h-7 rounded-md ${bg} flex items-center justify-center text-[10px] tabular-nums ${
                  cell.ratio >= 0.5 ? 'text-[#FFFDF9]' : 'text-[#88776E]'
                }`}
              >
                {parseDateKey(cell.dateKey).getDate()}
              </div>
            );
          })}
        </div>
      </section>

      {/* Habits List with Weekly Grid */}
      {db.habits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] py-14 text-center px-4">
          <p className="text-sm font-medium">No habits tracked yet</p>
          <p className="text-xs text-[#88776E] mt-1">
            Add daily or custom-day habits to monitor streaks and monthly consistency.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
          >
            Create First Habit
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {db.habits.map((habit) => {
            const stats = calculateHabitStats(habit, db.habitLogs, today);
            const IconComp = HABIT_ICONS.find((i) => i.key === habit.icon)?.icon || BookOpen;
            return (
              <div
                key={habit.id}
                className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 sm:p-5"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[#FFFDF9] shrink-0"
                      style={{ backgroundColor: habit.color }}
                    >
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#332823] dark:text-[#F7F1E8]">
                        {habit.name}
                      </h3>
                      {habit.description && (
                        <p className="text-xs text-[#88776E] mt-0.5">{habit.description}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#88776E] tabular-nums">
                        <span>{habit.category}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-[var(--nexus-accent)] dark:text-[#E9D9C7] font-medium">
                          <Flame className="w-3.5 h-3.5" />
                          {stats.currentStreak}d streak
                        </span>
                        <span>·</span>
                        <span>Best: {stats.longestStreak}d</span>
                        <span>·</span>
                        <span>30d rate: {stats.completionRate30Days}%</span>
                      </div>
                    </div>
                  </div>

                  {/* Weekly Checkboxes + Actions */}
                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
                    <div className="flex items-center gap-1.5">
                      {weekDates.map((dk) => {
                        const scheduled = isHabitScheduledOnDate(habit, dk);
                        const done = db.habitLogs.some(
                          (l) => l.habitId === habit.id && l.date === dk && l.completed
                        );
                        const dow = parseDateKey(dk).getDay();
                        return (
                          <button
                            key={dk}
                            type="button"
                            onClick={() => toggleLog(habit.id, dk)}
                            title={`${dk}${scheduled ? '' : ' (Rest day)'}`}
                            className={`w-8 h-10 rounded-lg border flex flex-col items-center justify-center text-[10px] transition-colors ${
                              done
                                ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[#FFFDF9]'
                                : scheduled
                                ? 'border-[#E9D9C7] dark:border-[#352925] text-[#332823] dark:text-[#F7F1E8] hover:border-[var(--nexus-accent)]'
                                : 'border-dashed border-[#E9D9C7]/60 dark:border-[#352925]/60 text-[#88776E] opacity-55'
                            }`}
                          >
                            <span>{DAY_LABELS[dow]}</span>
                            <span className="mt-0.5">
                              {done ? <Check className="w-3 h-3" /> : '·'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(habit)}
                        className="p-1.5 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
                        aria-label="Edit habit"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHabit(habit)}
                        className="p-1.5 rounded-lg text-[#88776E] hover:text-red-700"
                        aria-label="Delete habit"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Habit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'Create Habit'}
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Habit Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                {db.habitCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Icon</label>
              <select
                value={form.icon}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                {HABIT_ICONS.map((i) => (
                  <option key={i.key} value={i.key}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Color</label>
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="w-full h-9 p-1 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="New habit category..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
            <button
              type="button"
              onClick={addCustomCategory}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Add Category
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Frequency</label>
              <select
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value as HabitFrequency })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                <option value="daily">Daily</option>
                <option value="custom_days">Specific Days</option>
                <option value="weekly">Weekly Target</option>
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
              <label className="block text-xs font-medium mb-1">Reminder</label>
              <input
                type="time"
                value={form.reminderTime}
                onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          {form.frequency === 'custom_days' && (
            <div>
              <label className="block text-xs font-medium mb-1.5">Scheduled Days</label>
              <div className="flex gap-1.5">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => {
                  const active = form.selectedDays.includes(idx);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          selectedDays: active
                            ? form.selectedDays.filter((x) => x !== idx)
                            : [...form.selectedDays, idx],
                        })
                      }
                      className={`flex-1 py-1.5 text-xs rounded-md border ${
                        active
                          ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                          : 'border-[#E9D9C7] dark:border-[#352925]'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {form.frequency === 'weekly' && (
            <div>
              <label className="block text-xs font-medium mb-1">Weekly Target (days/week)</label>
              <input
                type="number"
                min={1}
                max={7}
                value={form.targetPerWeek}
                onChange={(e) => setForm({ ...form, targetPerWeek: Number(e.target.value) || 3 })}
                className="w-28 px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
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
              {editingHabit ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
