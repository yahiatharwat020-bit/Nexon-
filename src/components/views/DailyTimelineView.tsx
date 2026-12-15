import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Edit3,
  Plus,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  CalendarEvent,
  CalendarEventType,
  StudySession,
} from '../../types/nexus';
import {
  addDays,
  createId,
  formatMinutesHuman,
  minutesToTime,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from '../../utils/date';
import { Modal } from '../ui/Modal';

export type TimelineItemKind =
  | 'lecture'
  | 'study'
  | 'task'
  | 'focus'
  | 'event'
  | 'exam'
  | 'break';

export interface TimelineBlock {
  id: string;
  sourceId: string;
  kind: TimelineItemKind;
  title: string;
  subtitle: string;
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
  color: string;
  completed?: boolean;
  hasConflict?: boolean;
  conflictWith?: string[];
  editableEvent?: CalendarEvent;
  editableStudy?: StudySession;
}

interface FreeWindow {
  startMin: number;
  endMin: number;
  durationMin: number;
}

export const DailyTimelineView: React.FC = () => {
  const { db, updateDb, schedulerPrefs, navigateTo, confirm, toast } = useNexus();
  const today = toDateKey();

  const [selectedDate, setSelectedDate] = useState(today);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  });

  // Inline create/edit modal (either Calendar Event or Study Session)
  const [addOpen, setAddOpen] = useState(false);
  const [addTarget, setAddTarget] = useState<'event' | 'study'>('event');
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [editingStudy, setEditingStudy] = useState<StudySession | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [formCourseId, setFormCourseId] = useState('');
  const [formEventType, setFormEventType] = useState<CalendarEventType>('personal');
  const [formStart, setFormStart] = useState('09:00');
  const [formEnd, setFormEnd] = useState('10:00');
  const [formLocation, setFormLocation] = useState('');
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => {
      const n = new Date();
      setNowMinutes(n.getHours() * 60 + n.getMinutes());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const dayStartMin = Math.min(360, timeToMinutes(schedulerPrefs.workStart || '08:00')); // 06:00
  const dayEndMin = Math.max(1380, timeToMinutes(schedulerPrefs.workEnd || '21:30')); // 23:00

  // Gather all timed blocks + anytime tasks for selectedDate
  const { timedBlocks, anytimeTasks, freeWindows, conflictsCount, totalScheduledMin } = useMemo(() => {
    const blocks: TimelineBlock[] = [];
    const dow = parseDateKey(selectedDate).getDay();

    // 1. University Lectures / Tutorials / Practicals
    for (const c of db.courses) {
      for (const slot of c.scheduleSlots) {
        if (slot.dayOfWeek !== dow) continue;
        const sMin = timeToMinutes(slot.startTime);
        const eMin = Math.max(sMin + 30, timeToMinutes(slot.endTime));
        blocks.push({
          id: `lec_${c.id}_${slot.id}`,
          sourceId: c.id,
          kind: 'lecture',
          title: `${c.code ? `${c.code} · ` : ''}${c.name}`,
          subtitle: `${slot.kind.charAt(0).toUpperCase() + slot.kind.slice(1)}${slot.location ? ` · ${slot.location}` : ''}`,
          startMin: sMin,
          endMin: eMin,
          startTime: slot.startTime,
          endTime: slot.endTime,
          color: c.color || '#8B4052',
        });
      }
    }

    // 2. Study Sessions + automatic Break indicators after study blocks if breakMinutes > 0
    for (const ss of db.studySessions) {
      if (ss.date !== selectedDate) continue;
      const sMin = timeToMinutes(ss.startTime || '16:00');
      const eMin = sMin + Math.max(15, ss.durationMinutes);
      blocks.push({
        id: `ss_${ss.id}`,
        sourceId: ss.id,
        kind: 'study',
        title: `Study: ${ss.topic}`,
        subtitle: `${ss.subjectName} · ${ss.method}${ss.isRevision ? ' · Revision' : ''}`,
        startMin: sMin,
        endMin: eMin,
        startTime: minutesToTime(sMin),
        endTime: minutesToTime(eMin),
        color: '#0F766E',
        completed: ss.completed,
        editableStudy: ss,
      });

      if (schedulerPrefs.breakMinutes > 0 && eMin + schedulerPrefs.breakMinutes <= 23 * 60 + 59) {
        blocks.push({
          id: `brk_${ss.id}`,
          sourceId: ss.id,
          kind: 'break',
          title: 'Restorative Break',
          subtitle: `${schedulerPrefs.breakMinutes}m recovery buffer after study block`,
          startMin: eMin,
          endMin: eMin + schedulerPrefs.breakMinutes,
          startTime: minutesToTime(eMin),
          endTime: minutesToTime(eMin + schedulerPrefs.breakMinutes),
          color: '#88776E',
        });
      }
    }

    // 3. Calendar Events
    for (const ev of db.calendarEvents) {
      if (ev.date !== selectedDate) continue;
      const sMin = timeToMinutes(ev.startTime);
      const eMin = Math.max(sMin + 15, timeToMinutes(ev.endTime));
      blocks.push({
        id: `ev_${ev.id}`,
        sourceId: ev.id,
        kind: ev.type === 'exam' ? 'exam' : 'event',
        title: ev.title,
        subtitle: `${ev.type}${ev.location ? ` · ${ev.location}` : ''}`,
        startMin: sMin,
        endMin: eMin,
        startTime: ev.startTime,
        endTime: ev.endTime,
        color: ev.color || '#641F35',
        editableEvent: ev,
      });
    }

    // 4. Academic Exams / Deadlines
    for (const a of db.assessments) {
      if (a.dueDate !== selectedDate) continue;
      const crs = db.courses.find((c) => c.id === a.courseId);
      const startStr = a.dueTime || '09:00';
      const sMin = timeToMinutes(startStr);
      const eMin = Math.min(23 * 60 + 59, sMin + (a.type === 'final' || a.type === 'midterm' ? 90 : 30));
      blocks.push({
        id: `as_${a.id}`,
        sourceId: a.id,
        kind: 'exam',
        title: `${a.title}`,
        subtitle: `${crs ? crs.code || crs.name : 'Academic'} · ${a.type} (${a.weight}%)`,
        startMin: sMin,
        endMin: eMin,
        startTime: minutesToTime(sMin),
        endTime: minutesToTime(eMin),
        color: '#B91C1C',
      });
    }

    // 5. Tasks (timed on timeline; untimed in Anytime list)
    const untimed = [];
    for (const t of db.tasks) {
      if (t.dueDate !== selectedDate) continue;
      if (t.dueTime) {
        const sMin = timeToMinutes(t.dueTime);
        const dur = Math.max(15, t.estimatedMinutes || 30);
        const eMin = Math.min(23 * 60 + 59, sMin + dur);
        blocks.push({
          id: `tsk_${t.id}`,
          sourceId: t.id,
          kind: 'task',
          title: t.title,
          subtitle: `${t.category} · ${t.priority} priority`,
          startMin: sMin,
          endMin: eMin,
          startTime: t.dueTime,
          endTime: minutesToTime(eMin),
          color: '#641F35',
          completed: t.completed,
        });
      } else {
        untimed.push(t);
      }
    }

    // 6. Focus Sessions logged on selectedDate
    for (const fs of db.focusSessions) {
      if (fs.date !== selectedDate || fs.mode !== 'focus') continue;
      const dt = new Date(fs.completedAt);
      const endMin = Number.isNaN(dt.getTime()) ? 12 * 60 : dt.getHours() * 60 + dt.getMinutes();
      const startMin = Math.max(0, endMin - fs.actualMinutes);
      const crs = fs.linkedCourseId ? db.courses.find((c) => c.id === fs.linkedCourseId) : null;
      blocks.push({
        id: `foc_${fs.id}`,
        sourceId: fs.id,
        kind: 'focus',
        title: `Focus Block (${fs.actualMinutes}m)`,
        subtitle: `${crs ? crs.code || crs.name : fs.preset}${fs.notes ? ` · ${fs.notes}` : ''}`,
        startMin,
        endMin: Math.max(startMin + 15, endMin),
        startTime: minutesToTime(startMin),
        endTime: minutesToTime(Math.max(startMin + 15, endMin)),
        color: '#4A304D',
        completed: true,
      });
    }

    // Sort chronologically
    blocks.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

    // Detect overlaps (excluding focus logs & break buffers so recorded focus doesn't falsely flag conflicts)
    const schedulable = blocks.filter((b) => b.kind !== 'focus' && b.kind !== 'break');
    let conflictPairs = 0;
    for (let i = 0; i < schedulable.length; i++) {
      for (let j = i + 1; j < schedulable.length; j++) {
        const a = schedulable[i];
        const b = schedulable[j];
        if (b.startMin < a.endMin) {
          a.hasConflict = true;
          b.hasConflict = true;
          a.conflictWith = [...(a.conflictWith || []), b.title];
          b.conflictWith = [...(b.conflictWith || []), a.title];
          conflictPairs++;
        }
      }
    }

    // Compute available free windows within working hours
    const workStart = timeToMinutes(schedulerPrefs.workStart || '08:00');
    const workEnd = timeToMinutes(schedulerPrefs.workEnd || '21:30');
    const occupied = schedulable
      .map((b) => ({ s: Math.max(workStart, b.startMin), e: Math.min(workEnd, b.endMin) }))
      .filter((x) => x.e > x.s)
      .sort((a, b) => a.s - b.s);

    const merged: { s: number; e: number }[] = [];
    for (const iv of occupied) {
      const last = merged[merged.length - 1];
      if (!last || iv.s > last.e) {
        merged.push({ ...iv });
      } else {
        last.e = Math.max(last.e, iv.e);
      }
    }

    const gaps: FreeWindow[] = [];
    let cursor = workStart;
    for (const iv of merged) {
      if (iv.s - cursor >= 25) {
        gaps.push({ startMin: cursor, endMin: iv.s, durationMin: iv.s - cursor });
      }
      cursor = Math.max(cursor, iv.e);
    }
    if (workEnd - cursor >= 25) {
      gaps.push({ startMin: cursor, endMin: workEnd, durationMin: workEnd - cursor });
    }

    const totalSched = merged.reduce((sum, x) => sum + (x.e - x.s), 0);

    return {
      timedBlocks: blocks,
      anytimeTasks: untimed,
      freeWindows: gaps,
      conflictsCount: conflictPairs,
      totalScheduledMin: totalSched,
    };
  }, [
    selectedDate,
    db.courses,
    db.studySessions,
    db.calendarEvents,
    db.assessments,
    db.tasks,
    db.focusSessions,
    schedulerPrefs.breakMinutes,
    schedulerPrefs.workStart,
    schedulerPrefs.workEnd,
  ]);

  // Interleave timedBlocks and freeWindows into a unified chronological stream
  const timelineRows = useMemo(() => {
    type Row =
      | { rowType: 'block'; sortKey: number; block: TimelineBlock }
      | { rowType: 'free'; sortKey: number; gap: FreeWindow };

    const rows: Row[] = timedBlocks.map((b) => ({
      rowType: 'block',
      sortKey: b.startMin,
      block: b,
    }));

    for (const g of freeWindows) {
      rows.push({
        rowType: 'free',
        sortKey: g.startMin + 0.1,
        gap: g,
      });
    }

    rows.sort((a, b) => a.sortKey - b.sortKey);
    return rows;
  }, [timedBlocks, freeWindows]);

  const openScheduleModal = (
    target: 'event' | 'study',
    start = '10:00',
    end = '11:00'
  ) => {
    setEditingEvent(null);
    setEditingStudy(null);
    setAddTarget(target);
    setFormTitle('');
    setFormCourseId(db.courses[0]?.id || '');
    setFormEventType('personal');
    setFormStart(start);
    setFormEnd(end);
    setFormLocation('');
    setFormNotes('');
    setAddOpen(true);
  };

  const openEditBlock = (block: TimelineBlock) => {
    if (block.editableEvent) {
      const ev = block.editableEvent;
      setEditingEvent(ev);
      setEditingStudy(null);
      setAddTarget('event');
      setFormTitle(ev.title);
      setFormEventType(ev.type);
      setFormStart(ev.startTime);
      setFormEnd(ev.endTime);
      setFormLocation(ev.location);
      setFormNotes(ev.description);
      setAddOpen(true);
    } else if (block.editableStudy) {
      const ss = block.editableStudy;
      setEditingStudy(ss);
      setEditingEvent(null);
      setAddTarget('study');
      setFormTitle(ss.topic);
      setFormCourseId(ss.courseId);
      setFormStart(ss.startTime);
      setFormEnd(minutesToTime(timeToMinutes(ss.startTime) + ss.durationMinutes));
      setFormLocation(ss.chapter);
      setFormNotes(ss.notes);
      setAddOpen(true);
    }
  };

  const handleSaveTimelineItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const dur = timeToMinutes(formEnd) - timeToMinutes(formStart);
    if (dur < 10) {
      toast('End time must be at least 10 minutes after start time.', 'warning');
      return;
    }

    if (addTarget === 'event') {
      if (editingEvent) {
        updateDb((prev) => ({
          ...prev,
          calendarEvents: prev.calendarEvents.map((ev) =>
            ev.id === editingEvent.id
              ? {
                  ...ev,
                  title: formTitle.trim(),
                  type: formEventType,
                  date: selectedDate,
                  startTime: formStart,
                  endTime: formEnd,
                  location: formLocation.trim(),
                  description: formNotes.trim(),
                }
              : ev
          ),
        }));
        toast('Event updated.', 'success');
      } else {
        const ev: CalendarEvent = {
          id: createId('ev'),
          title: formTitle.trim(),
          type: formEventType,
          date: selectedDate,
          startTime: formStart,
          endTime: formEnd,
          location: formLocation.trim(),
          description: formNotes.trim(),
          color: '#641F35',
        };
        updateDb((prev) => ({ ...prev, calendarEvents: [...prev.calendarEvents, ev] }));
        toast('Event added to timeline & calendar.', 'success');
      }
    } else {
      const crs = db.courses.find((c) => c.id === formCourseId);
      if (editingStudy) {
        updateDb((prev) => ({
          ...prev,
          studySessions: prev.studySessions.map((ss) =>
            ss.id === editingStudy.id
              ? {
                  ...ss,
                  courseId: formCourseId,
                  subjectName: crs ? crs.name : ss.subjectName,
                  topic: formTitle.trim(),
                  chapter: formLocation.trim(),
                  date: selectedDate,
                  startTime: formStart,
                  durationMinutes: dur,
                  notes: formNotes.trim(),
                }
              : ss
          ),
        }));
        toast('Study session updated.', 'success');
      } else {
        const ss: StudySession = {
          id: createId('ss'),
          courseId: formCourseId,
          subjectName: crs ? crs.name : 'General Study',
          topic: formTitle.trim(),
          chapter: formLocation.trim(),
          date: selectedDate,
          startTime: formStart,
          durationMinutes: dur,
          difficulty: 3,
          priority: 'medium',
          method: 'Active Recall',
          completed: false,
          completedAt: null,
          notes: formNotes.trim(),
          isRevision: false,
        };
        updateDb((prev) => ({ ...prev, studySessions: [ss, ...prev.studySessions] }));
        toast('Study session added to timeline & planner.', 'success');
      }
    }
    setAddOpen(false);
  };

  const handleDeleteBlock = async (block: TimelineBlock) => {
    const ok = await confirm({
      title: 'Remove Timeline Block',
      message: `Delete "${block.title}"?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    if (block.editableEvent) {
      updateDb((prev) => ({
        ...prev,
        calendarEvents: prev.calendarEvents.filter((ev) => ev.id !== block.editableEvent!.id),
      }));
    } else if (block.editableStudy) {
      updateDb((prev) => ({
        ...prev,
        studySessions: prev.studySessions.filter((ss) => ss.id !== block.editableStudy!.id),
      }));
    }
    toast('Removed from timeline.', 'info');
  };

  const formattedDate = useMemo(
    () =>
      parseDateKey(selectedDate).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    [selectedDate]
  );

  const isToday = selectedDate === today;
  const totalFreeMin = freeWindows.reduce((s, g) => s + g.durationMin, 0);

  return (
    <div className="space-y-5">
      {/* Header & Day Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
              Daily Timeline
            </h1>
            {isToday && (
              <span className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7]">
                · Today ({minutesToTime(nowMinutes)})
              </span>
            )}
          </div>
          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 tabular-nums">
            {formattedDate} · {formatMinutesHuman(totalScheduledMin)} scheduled ·{' '}
            {formatMinutesHuman(totalFreeMin)} available
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816]"
              aria-label="Previous day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816]"
            >
              Today
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] tabular-nums"
            />
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816]"
              aria-label="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => openScheduleModal('study')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[#E9D9C7] inline-flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>+ Study Block</span>
          </button>

          <button
            type="button"
            onClick={() => openScheduleModal('event')}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Event</span>
          </button>
        </div>
      </div>

      {/* Conflict Alert Bar */}
      {conflictsCount > 0 && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{conflictsCount}</strong> schedule overlap{conflictsCount > 1 ? 's' : ''} detected on this day. Adjust times below or rebalance in Study Planner.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('study')}
            className="font-semibold underline underline-offset-2 text-left sm:text-right shrink-0"
          >
            Open Smart Rescheduler
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main Chronological Stream */}
        <div className="lg:col-span-2 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#E9D9C7] dark:border-[#352925]">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--nexus-accent)]" />
              <span>Chronological Schedule ({schedulerPrefs.workStart} – {schedulerPrefs.workEnd})</span>
            </h2>
            <span className="text-[11px] text-[#88776E] tabular-nums">
              {timedBlocks.filter((b) => b.kind !== 'break').length} blocks
            </span>
          </div>

          {timelineRows.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#88776E]">
              Your day between {schedulerPrefs.workStart} and {schedulerPrefs.workEnd} is completely open.
            </div>
          ) : (
            <div className="space-y-2.5">
              {isToday && nowMinutes < (timelineRows[0]?.sortKey || dayStartMin) && (
                <div className="flex items-center gap-2 py-1 text-[11px] font-mono text-[var(--nexus-accent)]">
                  <span className="w-2 h-2 rounded-full bg-[var(--nexus-accent)]" />
                  <span>Now · {minutesToTime(nowMinutes)}</span>
                  <div className="flex-1 h-px bg-[var(--nexus-accent)]/40" />
                </div>
              )}

              {timelineRows.map((row, idx) => {
                const nextSortKey = timelineRows[idx + 1]?.sortKey ?? dayEndMin + 60;
                const showNowAfter =
                  isToday && nowMinutes >= row.sortKey && nowMinutes < nextSortKey;

                if (row.rowType === 'free') {
                  const g = row.gap;
                  const sStr = minutesToTime(g.startMin);
                  const eStr = minutesToTime(Math.min(g.endMin, g.startMin + 60));
                  return (
                    <React.Fragment key={`gap_${g.startMin}`}>
                      <div className="px-3.5 py-2.5 rounded-lg border border-dashed border-[#E9D9C7] dark:border-[#352925] bg-[#F7F1E8]/35 dark:bg-[#161110]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-xs text-[#88776E] dark:text-[#B5A49B]">
                          <span className="font-mono tabular-nums font-medium">
                            {minutesToTime(g.startMin)} – {minutesToTime(g.endMin)}
                          </span>
                          <span>Available window · {formatMinutesHuman(g.durationMin)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openScheduleModal('study', sStr, eStr)}
                            className="text-[11px] font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] hover:underline"
                          >
                            + Study here
                          </button>
                          <span className="text-[#E9D9C7] dark:text-[#352925]">|</span>
                          <button
                            type="button"
                            onClick={() => openScheduleModal('event', sStr, eStr)}
                            className="text-[11px] font-medium text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8] hover:underline"
                          >
                            + Event
                          </button>
                        </div>
                      </div>
                      {showNowAfter && (
                        <div className="flex items-center gap-2 py-1 text-[11px] font-mono text-[var(--nexus-accent)]">
                          <span className="w-2 h-2 rounded-full bg-[var(--nexus-accent)]" />
                          <span>Now · {minutesToTime(nowMinutes)}</span>
                          <div className="flex-1 h-px bg-[var(--nexus-accent)]/40" />
                        </div>
                      )}
                    </React.Fragment>
                  );
                }

                const b = row.block;
                const isBreak = b.kind === 'break';
                const isFocus = b.kind === 'focus';
                return (
                  <React.Fragment key={b.id}>
                    <div
                      className={`p-3.5 rounded-lg border transition-colors flex items-start justify-between gap-3 ${
                        b.hasConflict
                          ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/25 dark:border-amber-700'
                          : isBreak
                          ? 'border-[#E9D9C7]/60 dark:border-[#352925] bg-[#F7F1E8]/30 dark:bg-[#2C221E]/40'
                          : 'border-[#E9D9C7] dark:border-[#352925] bg-[#F7F1E8]/55 dark:bg-[#2C221E]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-24 shrink-0 pt-0.5">
                          <p className="text-xs font-mono font-semibold tabular-nums text-[#332823] dark:text-[#F7F1E8]">
                            {b.startTime}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#88776E]">
                            to {b.endTime}
                          </p>
                        </div>

                        <div
                          className="w-1 self-stretch rounded-full shrink-0"
                          style={{ backgroundColor: b.color }}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {isBreak && <Coffee className="w-3.5 h-3.5 text-[#88776E] shrink-0" />}
                            {isFocus && <Timer className="w-3.5 h-3.5 text-[var(--nexus-accent)] shrink-0" />}
                            {b.completed && !isFocus && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--nexus-accent)] shrink-0" />
                            )}
                            <p
                              className={`text-sm font-medium truncate ${
                                b.completed && !isFocus
                                  ? 'line-through text-[#88776E]'
                                  : 'text-[#332823] dark:text-[#F7F1E8]'
                              }`}
                            >
                              {b.title}
                            </p>
                          </div>
                          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 truncate">
                            {b.subtitle}
                          </p>
                          {b.hasConflict && b.conflictWith && (
                            <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-1 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Overlaps with {b.conflictWith[0]}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {(b.editableEvent || b.editableStudy) && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditBlock(b)}
                            className="p-1.5 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
                            aria-label="Edit block"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlock(b)}
                            className="p-1.5 rounded-lg text-[#88776E] hover:text-red-700"
                            aria-label="Delete block"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {showNowAfter && (
                      <div className="flex items-center gap-2 py-1 text-[11px] font-mono text-[var(--nexus-accent)]">
                        <span className="w-2 h-2 rounded-full bg-[var(--nexus-accent)]" />
                        <span>Now · {minutesToTime(nowMinutes)}</span>
                        <div className="flex-1 h-px bg-[var(--nexus-accent)]/40" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Anytime Tasks & Free Windows Summary */}
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Flexible Tasks Due</h2>
              <span className="text-xs text-[#88776E] tabular-nums">{anytimeTasks.length}</span>
            </div>
            {anytimeTasks.length === 0 ? (
              <p className="text-xs text-[#88776E] py-4 text-center">
                No untimed tasks due on {selectedDate}.
              </p>
            ) : (
              <div className="space-y-2">
                {anytimeTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#F7F1E8]/50 dark:bg-[#2C221E] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-medium truncate ${t.completed ? 'line-through text-[#88776E]' : ''}`}>
                        {t.title}
                      </p>
                      <p className="text-[11px] text-[#88776E] tabular-nums">
                        {t.category} · {t.estimatedMinutes}m est.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('tasks', t.id)}
                      className="text-[11px] font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] shrink-0"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--nexus-accent)]" />
              <span>Open Time Windows</span>
            </h2>
            {freeWindows.length === 0 ? (
              <p className="text-xs text-[#88776E]">
                No open gaps ≥25m remain in working hours ({schedulerPrefs.workStart}–{schedulerPrefs.workEnd}).
              </p>
            ) : (
              <div className="space-y-2">
                {freeWindows.map((g) => (
                  <div
                    key={g.startMin}
                    className="p-2.5 rounded-lg bg-[#F7F1E8]/60 dark:bg-[#2C221E] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-mono font-medium tabular-nums">
                        {minutesToTime(g.startMin)} – {minutesToTime(g.endMin)}
                      </p>
                      <p className="text-[11px] text-[#88776E] tabular-nums">
                        {formatMinutesHuman(g.durationMin)} available
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openScheduleModal(
                          'study',
                          minutesToTime(g.startMin),
                          minutesToTime(Math.min(g.endMin, g.startMin + schedulerPrefs.sessionMinutes))
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[var(--nexus-accent)] text-[#FFFDF9] text-[11px] font-medium"
                    >
                      Fill Slot
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 flex items-center justify-between">
            <span className="text-xs text-[#88776E]">Need monthly overview?</span>
            <button
              type="button"
              onClick={() => navigateTo('calendar')}
              className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[#E9D9C7] inline-flex items-center gap-1 hover:underline"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Open Full Calendar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Add / Edit Timeline Item Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={
          editingEvent
            ? 'Edit Calendar Event'
            : editingStudy
            ? 'Edit Study Session'
            : addTarget === 'study'
            ? 'Schedule Study Session on Timeline'
            : 'Schedule Event on Timeline'
        }
        subtitle={`Synced directly with ${addTarget === 'study' ? 'Study Planner' : 'Calendar'} for ${selectedDate}`}
      >
        <form onSubmit={handleSaveTimelineItem} className="space-y-4">
          {!editingEvent && !editingStudy && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9D9C7]/55 dark:bg-[#2C221E] w-fit">
              <button
                type="button"
                onClick={() => setAddTarget('event')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  addTarget === 'event'
                    ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                    : 'text-[#88776E]'
                }`}
              >
                Calendar Event
              </button>
              <button
                type="button"
                onClick={() => setAddTarget('study')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  addTarget === 'study'
                    ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                    : 'text-[#88776E]'
                }`}
              >
                Study Session
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">
              {addTarget === 'study' ? 'Study Topic *' : 'Event Title *'}
            </label>
            <input
              type="text"
              required
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Start</label>
              <input
                type="time"
                required
                value={formStart}
                onChange={(e) => setFormStart(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End</label>
              <input
                type="time"
                required
                value={formEnd}
                onChange={(e) => setFormEnd(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                {addTarget === 'study' ? 'Course' : 'Type'}
              </label>
              {addTarget === 'study' ? (
                <select
                  value={formCourseId}
                  onChange={(e) => setFormCourseId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="">General Study</option>
                  {db.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={formEventType}
                  onChange={(e) => setFormEventType(e.target.value as CalendarEventType)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="personal">Personal</option>
                  <option value="exam">Exam</option>
                  <option value="lecture">Lecture</option>
                  <option value="practical">Practical</option>
                  <option value="custom">Custom</option>
                </select>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {addTarget === 'study' ? 'Chapter / Module' : 'Location'}
            </label>
            <input
              type="text"
              value={formLocation}
              onChange={(e) => setFormLocation(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              Save to Timeline
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
