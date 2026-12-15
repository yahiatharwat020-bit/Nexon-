import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Plus,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { CalendarEvent, CalendarEventType } from '../../types/nexus';
import {
  addDays,
  createId,
  formatShortDate,
  getMonthGridDates,
  getWeekDates,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from '../../utils/date';
import { isHabitScheduledOnDate } from '../../utils/habits';
import { checkTimeConflict } from '../../utils/scheduler';
import { DEFAULT_EVENT_REMINDER } from '../../utils/smartNotifications';
import { Modal } from '../ui/Modal';
import { EventReminderEditor } from '../ui/ReminderEditorSection';

type CalendarMode = 'monthly' | 'weekly' | 'daily';

type UnifiedCategory =
  | 'task'
  | 'exam'
  | 'lecture'
  | 'practical'
  | 'study'
  | 'personal'
  | 'habit'
  | 'custom';

interface UnifiedCalendarEntry {
  id: string;
  sourceId: string;
  kind: UnifiedCategory;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  subtitle: string;
  color: string;
  editableEvent?: CalendarEvent;
}

const ALL_TYPES: { key: UnifiedCategory; label: string; color: string }[] = [
  { key: 'task', label: 'Tasks', color: '#641F35' },
  { key: 'exam', label: 'Exams & Deadlines', color: '#B91C1C' },
  { key: 'lecture', label: 'Lectures & Tutorials', color: '#8B4052' },
  { key: 'practical', label: 'Practical Sessions', color: '#4B5563' },
  { key: 'study', label: 'Study Sessions', color: '#0F766E' },
  { key: 'personal', label: 'Personal Events', color: '#7C2D12' },
  { key: 'habit', label: 'Habits', color: '#6D28D9' },
  { key: 'custom', label: 'Custom Events', color: '#332823' },
];

export const CalendarView: React.FC = () => {
  const { db, updateDb, navigateTo, confirm, toast, focusedItemId, setFocusedItemId } = useNexus();
  const today = toDateKey();

  const [mode, setMode] = useState<CalendarMode>('monthly');
  const [selectedDate, setSelectedDate] = useState(today);
  const [visibleTypes, setVisibleTypes] = useState<Set<UnifiedCategory>>(
    () => new Set(ALL_TYPES.map((t) => t.key))
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [detailItem, setDetailItem] = useState<UnifiedCalendarEntry | null>(null);

  const [form, setForm] = useState<Omit<CalendarEvent, 'id'>>({
    title: '',
    type: 'personal',
    date: today,
    startTime: '10:00',
    endTime: '11:00',
    location: '',
    description: '',
    color: '#641F35',
    linkedCourseId: '',
    reminder: { ...DEFAULT_EVENT_REMINDER },
  });
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  const activeAnchorDate = useMemo(() => parseDateKey(selectedDate), [selectedDate]);
  const monthGrid = useMemo(
    () => getMonthGridDates(activeAnchorDate.getFullYear(), activeAnchorDate.getMonth()),
    [activeAnchorDate]
  );
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const visibleDateSet = useMemo(() => {
    if (mode === 'daily') return [selectedDate];
    if (mode === 'weekly') return weekDates;
    return monthGrid.map((c) => c.dateKey);
  }, [mode, selectedDate, weekDates, monthGrid]);

  // Build unified calendar entries for visible dates
  const entriesByDate = useMemo(() => {
    const map: Record<string, UnifiedCalendarEntry[]> = {};
    for (const dk of visibleDateSet) map[dk] = [];
    const dateLookup = new Set(visibleDateSet);

    // 1. Calendar Events
    if (
      visibleTypes.has('personal') ||
      visibleTypes.has('exam') ||
      visibleTypes.has('lecture') ||
      visibleTypes.has('practical') ||
      visibleTypes.has('study') ||
      visibleTypes.has('custom')
    ) {
      for (const ev of db.calendarEvents) {
        if (!dateLookup.has(ev.date)) continue;
        if (!visibleTypes.has(ev.type)) continue;
        map[ev.date].push({
          id: `cal_${ev.id}`,
          sourceId: ev.id,
          kind: ev.type,
          title: ev.title,
          date: ev.date,
          startTime: ev.startTime,
          endTime: ev.endTime,
          subtitle: ev.location || ev.type,
          color: ev.color || 'var(--nexus-accent)',
          editableEvent: ev,
        });
      }
    }

    // 2. Tasks with due dates
    if (visibleTypes.has('task')) {
      for (const t of db.tasks) {
        if (!t.dueDate || !dateLookup.has(t.dueDate)) continue;
        map[t.dueDate].push({
          id: `tsk_${t.id}`,
          sourceId: t.id,
          kind: 'task',
          title: `${t.completed ? '✓ ' : ''}${t.title}`,
          date: t.dueDate,
          startTime: t.dueTime || '',
          endTime: '',
          subtitle: `${t.category} · ${t.priority}`,
          color: '#641F35',
        });
      }
    }

    // 3. Academic Assessments (Exams, Deadlines)
    if (visibleTypes.has('exam')) {
      for (const a of db.assessments) {
        if (!a.dueDate || !dateLookup.has(a.dueDate)) continue;
        const course = db.courses.find((c) => c.id === a.courseId);
        map[a.dueDate].push({
          id: `as_${a.id}`,
          sourceId: a.id,
          kind: 'exam',
          title: a.title,
          date: a.dueDate,
          startTime: a.dueTime || '09:00',
          endTime: '',
          subtitle: `${course ? course.code || course.name : 'Course'} · ${a.type}`,
          color: '#B91C1C',
        });
      }
    }

    // 4. Recurring Course Lectures, Tutorials, Practicals
    for (const dk of visibleDateSet) {
      const dow = parseDateKey(dk).getDay();
      for (const course of db.courses) {
        for (const slot of course.scheduleSlots) {
          if (slot.dayOfWeek !== dow) continue;
          const kind: UnifiedCategory = slot.kind === 'practical' ? 'practical' : 'lecture';
          if (!visibleTypes.has(kind)) continue;
          map[dk].push({
            id: `crs_${course.id}_${slot.id}_${dk}`,
            sourceId: course.id,
            kind,
            title: `${course.code || course.name} (${slot.kind})`,
            date: dk,
            startTime: slot.startTime,
            endTime: slot.endTime,
            subtitle: slot.location || course.name,
            color: course.color || 'var(--nexus-accent-soft)',
          });
        }
      }
    }

    // 5. Study Sessions
    if (visibleTypes.has('study')) {
      for (const ss of db.studySessions) {
        if (!dateLookup.has(ss.date)) continue;
        map[ss.date].push({
          id: `ss_${ss.id}`,
          sourceId: ss.id,
          kind: 'study',
          title: `Study: ${ss.topic}`,
          date: ss.date,
          startTime: ss.startTime,
          endTime: '',
          subtitle: `${ss.subjectName} · ${ss.durationMinutes}m`,
          color: '#0F766E',
        });
      }
    }

    // 6. Scheduled Habits
    if (visibleTypes.has('habit')) {
      for (const dk of visibleDateSet) {
        for (const habit of db.habits) {
          if (!isHabitScheduledOnDate(habit, dk)) continue;
          const done = db.habitLogs.some(
            (l) => l.habitId === habit.id && l.date === dk && l.completed
          );
          map[dk].push({
            id: `hab_${habit.id}_${dk}`,
            sourceId: habit.id,
            kind: 'habit',
            title: `${done ? '✓ ' : ''}${habit.name}`,
            date: dk,
            startTime: habit.reminderTime || '',
            endTime: '',
            subtitle: habit.category,
            color: habit.color || '#6D28D9',
          });
        }
      }
    }

    for (const dk of visibleDateSet) {
      map[dk].sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'));
    }

    return map;
  }, [
    visibleDateSet,
    visibleTypes,
    db.calendarEvents,
    db.tasks,
    db.assessments,
    db.courses,
    db.studySessions,
    db.habits,
    db.habitLogs,
  ]);

  const toggleType = (key: UnifiedCategory) => {
    setVisibleTypes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const evaluateConflict = (
    date: string,
    startTime: string,
    endTime: string,
    ignoreId?: string
  ) => {
    const dur = Math.max(15, timeToMinutes(endTime) - timeToMinutes(startTime));
    const conflict = checkTimeConflict(
      date,
      startTime,
      dur,
      db.calendarEvents,
      db.courses,
      db.studySessions,
      ignoreId
    );
    setConflictWarning(conflict);
  };

  const openCreateModal = (dateStr = selectedDate) => {
    setEditingEvent(null);
    const initial = {
      title: '',
      type: 'personal' as CalendarEventType,
      date: dateStr,
      startTime: '10:00',
      endTime: '11:00',
      location: '',
      description: '',
      color: '#641F35',
      linkedCourseId: '',
      reminder: { ...DEFAULT_EVENT_REMINDER },
    };
    setForm(initial);
    evaluateConflict(initial.date, initial.startTime, initial.endTime);
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      type: ev.type,
      date: ev.date,
      startTime: ev.startTime,
      endTime: ev.endTime,
      location: ev.location,
      description: ev.description,
      color: ev.color,
      linkedCourseId: ev.linkedCourseId || '',
      reminder: ev.reminder || { ...DEFAULT_EVENT_REMINDER },
    });
    evaluateConflict(ev.date, ev.startTime, ev.endTime, ev.id);
    setModalOpen(true);
  };

  useEffect(() => {
    if (!focusedItemId) return;
    const ev = db.calendarEvents.find((item) => item.id === focusedItemId);
    if (ev) {
      setSelectedDate(ev.date);
      setDetailItem({
        id: `cal_${ev.id}`,
        sourceId: ev.id,
        kind: ev.type,
        title: ev.title,
        date: ev.date,
        startTime: ev.startTime,
        endTime: ev.endTime,
        subtitle: ev.location || ev.type,
        color: ev.color || 'var(--nexus-accent)',
        editableEvent: ev,
      });
      setFocusedItemId(null);
    }
  }, [focusedItemId, db.calendarEvents, setFocusedItemId]);

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (timeToMinutes(form.endTime) <= timeToMinutes(form.startTime)) {
      toast('End time must be after start time.', 'warning');
      return;
    }

    if (conflictWarning) {
      const proceed = await confirm({
        title: 'Schedule Conflict Detected',
        message: `${conflictWarning}. Do you still want to save this event at the overlapping time?`,
        confirmLabel: 'Save Anyway',
      });
      if (!proceed) return;
    }

    if (editingEvent) {
      updateDb((prev) => ({
        ...prev,
        calendarEvents: prev.calendarEvents.map((ev) =>
          ev.id === editingEvent.id ? { ...ev, ...form, title: form.title.trim() } : ev
        ),
      }));
      toast('Event updated.', 'success');
    } else {
      const created: CalendarEvent = {
        id: createId('ev'),
        ...form,
        title: form.title.trim(),
      };
      updateDb((prev) => ({
        ...prev,
        calendarEvents: [...prev.calendarEvents, created],
      }));
      toast('Event created.', 'success');
    }
    setModalOpen(false);
  };

  const handleDeleteEvent = async (ev: CalendarEvent) => {
    const ok = await confirm({
      title: 'Delete Event',
      message: `Remove "${ev.title}" from your calendar?`,
      confirmLabel: 'Delete Event',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.filter((x) => x.id !== ev.id),
    }));
    setDetailItem(null);
    toast('Event deleted.', 'info');
  };

  const shiftPeriod = (dir: -1 | 1) => {
    if (mode === 'daily') {
      setSelectedDate(addDays(selectedDate, dir));
    } else if (mode === 'weekly') {
      setSelectedDate(addDays(selectedDate, dir * 7));
    } else {
      const d = parseDateKey(selectedDate);
      d.setMonth(d.getMonth() + dir);
      setSelectedDate(toDateKey(d));
    }
  };

  const headerTitle = useMemo(() => {
    if (mode === 'daily') {
      return activeAnchorDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (mode === 'weekly') {
      return `${formatShortDate(weekDates[0])} – ${formatShortDate(weekDates[6])}`;
    }
    return activeAnchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [mode, activeAnchorDate, weekDates]);

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              className="p-2 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:bg-[var(--nexus-surface-subtle)]"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:bg-[var(--nexus-surface-subtle)]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              className="p-2 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:bg-[var(--nexus-surface-subtle)]"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h1 className="text-lg sm:text-xl font-semibold text-[var(--nexus-text)]">
            {headerTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nexus-surface-subtle)]/55">
            {(['daily', 'weekly', 'monthly'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  mode === m
                    ? 'bg-[var(--nexus-surface)] text-[var(--nexus-text)] shadow-sm'
                    : 'text-[var(--nexus-muted)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => navigateTo('timeline')}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:bg-[var(--nexus-surface-subtle)] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Timeline</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Event</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-[var(--nexus-surface)] border border-[var(--nexus-border)] rounded-xl p-3">
        <span className="text-xs font-medium text-[var(--nexus-muted)] mr-1">Show:</span>
        {ALL_TYPES.map((t) => {
          const active = visibleTypes.has(t.key);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => toggleType(t.key)}
              className={`px-2.5 py-1 text-xs rounded-md border transition-colors inline-flex items-center gap-1.5 ${
                active
                  ? 'border-[var(--nexus-text)]/25 bg-[var(--nexus-surface-subtle)] text-[var(--nexus-text)] font-medium'
                  : 'border-transparent text-[var(--nexus-muted)] opacity-55'
              }`}
            >
              <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: t.color }} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar Views */}
      {mode === 'monthly' && (
        <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--nexus-border)] bg-[var(--nexus-bg)]/60 dark:bg-[#241C19]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div
                key={d}
                className="py-2.5 text-center text-xs font-medium text-[var(--nexus-muted)]"
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--nexus-border)]/60">
            {monthGrid.map(({ dateKey, inMonth }) => {
              const items = entriesByDate[dateKey] || [];
              const isToday = dateKey === today;
              const isSelected = dateKey === selectedDate;
              return (
                <div
                  key={dateKey}
                  onClick={() => setSelectedDate(dateKey)}
                  className={`min-h-[104px] p-1.5 sm:p-2 cursor-pointer transition-colors ${
                    !inMonth ? 'opacity-45 bg-[var(--nexus-bg)]/30' : ''
                  } ${isSelected ? 'bg-[var(--nexus-surface-subtle)]/80' : ''}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-medium tabular-nums px-1.5 py-0.5 rounded ${
                        isToday
                          ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                          : 'text-[var(--nexus-text)]'
                      }`}
                    >
                      {parseDateKey(dateKey).getDate()}
                    </span>
                    {items.length > 0 && (
                      <span className="text-[10px] text-[var(--nexus-muted)] tabular-nums hidden sm:inline">
                        {items.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {items.slice(0, 3).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailItem(item);
                        }}
                        className="w-full text-left px-1.5 py-0.5 rounded text-[11px] truncate text-white block"
                        style={{ backgroundColor: item.color }}
                      >
                        {item.startTime ? `${item.startTime} ` : ''}
                        {item.title}
                      </button>
                    ))}
                    {items.length > 3 && (
                      <p className="text-[10px] text-[var(--nexus-muted)] pl-1 tabular-nums">
                        +{items.length - 3} more
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'weekly' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((dk) => {
            const items = entriesByDate[dk] || [];
            const isToday = dk === today;
            return (
              <div
                key={dk}
                className={`rounded-xl border p-3 bg-[var(--nexus-surface)] ${
                  isToday
                    ? 'border-[var(--nexus-accent)]'
                    : 'border-[var(--nexus-border)]'
                }`}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--nexus-border)]">
                  <div>
                    <p className="text-xs font-medium text-[var(--nexus-muted)]">
                      {parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short' })}
                    </p>
                    <p className="text-sm font-semibold tabular-nums">
                      {parseDateKey(dk).getDate()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal(dk)}
                    className="p-1 rounded text-[var(--nexus-muted)] hover:text-[var(--nexus-accent)]"
                    aria-label={`Add event on ${dk}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-[var(--nexus-muted)] py-4 text-center">Clear day</p>
                  ) : (
                    items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="w-full text-left p-2 rounded-lg text-xs border border-[var(--nexus-border)]/70 bg-[var(--nexus-surface-subtle)]/50 hover:border-[var(--nexus-accent)] transition-colors"
                      >
                        <p className="font-medium text-[var(--nexus-text)] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--nexus-muted)] tabular-nums truncate mt-0.5">
                          {item.startTime || 'All day'} · {item.kind}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mode === 'daily' && (
        <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--nexus-border)]">
            <h2 className="text-base font-semibold">
              Schedule for {formatShortDate(selectedDate)}
            </h2>
            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
            >
              + Add Event
            </button>
          </div>
          {(entriesByDate[selectedDate] || []).length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--nexus-muted)]">
              No items scheduled for this date.
            </div>
          ) : (
            <div className="space-y-2.5">
              {(entriesByDate[selectedDate] || []).map((item) => (
                <div
                  key={item.id}
                  onClick={() => setDetailItem(item)}
                  className="p-3.5 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/45 flex items-center justify-between gap-4 cursor-pointer hover:border-[var(--nexus-accent)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--nexus-text)] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--nexus-muted)] capitalize">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[var(--nexus-muted)] shrink-0">
                    {item.startTime
                      ? item.endTime
                        ? `${item.startTime}–${item.endTime}`
                        : item.startTime
                      : 'Anytime'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Day Agenda Summary (visible below monthly view for instant clarity) */}
      {mode === 'monthly' && (
        <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--nexus-text)]">
              Agenda for {formatShortDate(selectedDate)} ({selectedDate})
            </h3>
            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
            >
              + Add Event Here
            </button>
          </div>
          {(entriesByDate[selectedDate] || []).length === 0 ? (
            <p className="text-xs text-[var(--nexus-muted)]">Nothing scheduled on this day.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {(entriesByDate[selectedDate] || []).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDetailItem(item)}
                  className="p-3 rounded-lg border border-[var(--nexus-border)] text-left flex items-center justify-between gap-3 hover:bg-[var(--nexus-surface-subtle)]/50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.title}</p>
                      <p className="text-[11px] text-[var(--nexus-muted)] truncate capitalize">
                        {item.kind} · {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[var(--nexus-muted)] shrink-0">
                    {item.startTime || '—'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Event Details Modal */}
      <Modal
        open={!!detailItem}
        onClose={() => setDetailItem(null)}
        title={detailItem?.title || 'Event Details'}
        subtitle={detailItem ? `${detailItem.date} · ${detailItem.kind}` : undefined}
      >
        {detailItem && (
          <div className="space-y-4">
            <div className="space-y-2 text-sm text-[var(--nexus-text)]">
              <div className="flex items-center gap-2 text-xs text-[var(--nexus-muted)]">
                <Clock className="w-4 h-4" />
                <span className="tabular-nums">
                  {detailItem.startTime
                    ? detailItem.endTime
                      ? `${detailItem.startTime} – ${detailItem.endTime}`
                      : detailItem.startTime
                    : 'All day / flexible'}
                </span>
              </div>
              {detailItem.subtitle && (
                <div className="flex items-center gap-2 text-xs text-[var(--nexus-muted)]">
                  <MapPin className="w-4 h-4" />
                  <span>{detailItem.subtitle}</span>
                </div>
              )}
              {detailItem.editableEvent?.description && (
                <p className="text-xs text-[var(--nexus-muted)] pt-2 border-t border-[var(--nexus-border)]">
                  {detailItem.editableEvent.description}
                </p>
              )}
            </div>

            {detailItem.editableEvent ? (
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--nexus-border)]">
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(detailItem.editableEvent!)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-red-300 text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ev = detailItem.editableEvent!;
                    setDetailItem(null);
                    openEditModal(ev);
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Event</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-[var(--nexus-muted)] pt-2 border-t border-[var(--nexus-border)]">
                Synced automatically from its respective module (Tasks, Academics, Study Planner, or Habits).
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Calendar Event Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEvent ? 'Edit Event' : 'Create Calendar Event'}
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          {conflictWarning && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{conflictWarning}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">Event Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              placeholder="e.g., Physics Midterm Exam"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Event Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as CalendarEventType })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="personal">Personal Event</option>
                <option value="exam">Exam</option>
                <option value="lecture">Lecture</option>
                <option value="practical">Practical Session</option>
                <option value="study">Study Session</option>
                <option value="custom">Custom Event</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Color</label>
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="w-full h-9 rounded-lg border border-[var(--nexus-border)] p-1 bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm({ ...form, date: nextDate });
                  evaluateConflict(nextDate, form.startTime, form.endTime, editingEvent?.id);
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => {
                  const st = e.target.value;
                  setForm({ ...form, startTime: st });
                  evaluateConflict(form.date, st, form.endTime, editingEvent?.id);
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => {
                  const et = e.target.value;
                  setForm({ ...form, endTime: et });
                  evaluateConflict(form.date, form.startTime, et, editingEvent?.id);
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              placeholder="Room / Hall / Online"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          <EventReminderEditor
            value={form.reminder}
            onChange={(nextReminder) => setForm({ ...form, reminder: nextReminder })}
          />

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
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              {editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
