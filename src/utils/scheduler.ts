import {
  Assessment,
  CalendarEvent,
  Course,
  Priority,
  SchedulerPreferences,
  StudySession,
  SyllabusTopic,
  TaskItem,
} from '../types/nexus';
import { addDays, createId, getDaysRemaining, minutesToTime, parseDateKey, timeToMinutes, toDateKey } from './date';

export interface TimeInterval {
  start: number; // minutes from 00:00
  end: number;
  label: string;
  kind: 'event' | 'class' | 'study' | 'task';
}

export interface ProposedStudyBlock {
  tempId: string;
  courseId: string;
  subjectName: string;
  topic: string;
  chapter: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  priority: Priority;
  explanation: string;
  sourceKind: 'topic' | 'task' | 'exam_prep';
  sourceId?: string;
  accepted: boolean;
}

export interface SchedulerPlanResult {
  proposedBlocks: ProposedStudyBlock[];
  conflictsDetected: string[];
  unscheduledWarnings: string[];
  busySummaryByDay: Record<string, TimeInterval[]>;
}

const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgent: 100,
  high: 70,
  medium: 40,
  low: 20,
};

function getPreferredWindowOrder(pref: SchedulerPreferences['preferredStudyPeriod']): [number, number][] {
  switch (pref) {
    case 'morning':
      return [
        [480, 750], // 08:00 - 12:30
        [780, 1080], // 13:00 - 18:00
        [1080, 1320], // 18:00 - 22:00
      ];
    case 'afternoon':
      return [
        [780, 1080],
        [480, 750],
        [1080, 1320],
      ];
    case 'evening':
      return [
        [1020, 1350],
        [750, 1020],
        [480, 750],
      ];
    default:
      return [[420, 1380]];
  }
}

export function getBusyIntervalsForDate(
  dateKey: string,
  calendarEvents: CalendarEvent[],
  courses: Course[],
  existingSessions: StudySession[],
  tasks: TaskItem[],
  bufferMinutes: number
): TimeInterval[] {
  const intervals: TimeInterval[] = [];
  const dayOfWeek = parseDateKey(dateKey).getDay();

  // 1. Calendar Events
  for (const ev of calendarEvents) {
    if (ev.date === dateKey && ev.startTime && ev.endTime) {
      const start = timeToMinutes(ev.startTime);
      const end = Math.max(start + 15, timeToMinutes(ev.endTime));
      intervals.push({ start, end: end + bufferMinutes, label: ev.title, kind: 'event' });
    }
  }

  // 2. Recurring Course Lectures / Tutorials / Practicals
  for (const course of courses) {
    for (const slot of course.scheduleSlots) {
      if (slot.dayOfWeek === dayOfWeek) {
        const start = timeToMinutes(slot.startTime);
        const end = Math.max(start + 15, timeToMinutes(slot.endTime));
        intervals.push({
          start,
          end: end + bufferMinutes,
          label: `${course.code || course.name} (${slot.kind})`,
          kind: 'class',
        });
      }
    }
  }

  // 3. Existing Study Sessions on that date
  for (const ss of existingSessions) {
    if (ss.date === dateKey && ss.startTime) {
      const start = timeToMinutes(ss.startTime);
      const end = start + ss.durationMinutes;
      intervals.push({
        start,
        end: end + bufferMinutes,
        label: `${ss.subjectName}: ${ss.topic}`,
        kind: 'study',
      });
    }
  }

  // 4. Tasks with explicit due time on that date
  for (const t of tasks) {
    if (!t.completed && t.dueDate === dateKey && t.dueTime) {
      const end = timeToMinutes(t.dueTime);
      const dur = Math.min(120, Math.max(20, t.estimatedMinutes || 30));
      const start = Math.max(0, end - dur);
      intervals.push({ start, end, label: `Task: ${t.title}`, kind: 'task' });
    }
  }

  return intervals.sort((a, b) => a.start - b.start);
}

function findAvailableSlot(
  workStartMin: number,
  workEndMin: number,
  durationMin: number,
  busy: TimeInterval[],
  preferredPeriod: SchedulerPreferences['preferredStudyPeriod']
): number | null {
  const windows = getPreferredWindowOrder(preferredPeriod);

  for (const [winStart, winEnd] of windows) {
    const searchStart = Math.max(workStartMin, winStart);
    const searchEnd = Math.min(workEndMin, winEnd);
    if (searchEnd - searchStart < durationMin) continue;

    let candidate = searchStart;
    // Step in 15-min increments for deterministic clean schedule times
    while (candidate + durationMin <= searchEnd) {
      const candidateEnd = candidate + durationMin;
      const overlapping = busy.find((b) => candidate < b.end && candidateEnd > b.start);
      if (!overlapping) {
        return candidate;
      }
      // Jump past overlapping block rounded up to next 5 min
      candidate = Math.ceil(overlapping.end / 5) * 5;
    }
  }

  // Fallback across whole work window
  let candidate = workStartMin;
  while (candidate + durationMin <= workEndMin) {
    const candidateEnd = candidate + durationMin;
    const overlapping = busy.find((b) => candidate < b.end && candidateEnd > b.start);
    if (!overlapping) return candidate;
    candidate = Math.ceil(overlapping.end / 5) * 5;
  }

  return null;
}

interface CandidateWorkUnit {
  score: number;
  courseId: string;
  subjectName: string;
  topic: string;
  chapter: string;
  durationMinutes: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  priority: Priority;
  dueDate: string;
  sourceKind: 'topic' | 'task' | 'exam_prep';
  sourceId?: string;
  reasonParts: string[];
}

export function generateRuleBasedSchedule(params: {
  startDate?: string;
  horizonDays: number;
  prefs: SchedulerPreferences;
  tasks: TaskItem[];
  courses: Course[];
  topics: SyllabusTopic[];
  assessments: Assessment[];
  calendarEvents: CalendarEvent[];
  existingSessions: StudySession[];
  rescheduleMissedSessions?: boolean;
}): SchedulerPlanResult {
  const startDate = params.startDate || toDateKey();
  const horizonDays = Math.max(1, Math.min(14, params.horizonDays));
  const { prefs, tasks, courses, topics, assessments, calendarEvents, existingSessions } = params;

  const workStartMin = timeToMinutes(prefs.workStart);
  const workEndMin = timeToMinutes(prefs.workEnd);
  const maxDailyMin = Math.max(30, prefs.maxDailyStudyHours * 60);
  const sessionBlockMin = Math.max(25, Math.min(120, prefs.sessionMinutes));

  const workQueue: CandidateWorkUnit[] = [];
  const conflictsDetected: string[] = [];
  const unscheduledWarnings: string[] = [];

  // Map nearest upcoming exam per course
  const courseExamUrgency: Record<string, { title: string; daysLeft: number; date: string }> = {};
  for (const a of assessments) {
    if (a.status !== 'graded' && a.dueDate >= startDate) {
      const daysLeft = getDaysRemaining(a.dueDate, startDate);
      if (
        !courseExamUrgency[a.courseId] ||
        daysLeft < courseExamUrgency[a.courseId].daysLeft
      ) {
        courseExamUrgency[a.courseId] = { title: a.title, daysLeft, date: a.dueDate };
      }
    }
  }

  // 1. Collect unfinished syllabus topics
  for (const topic of topics) {
    if (topic.completed) continue;
    const course = courses.find((c) => c.id === topic.courseId);
    const examInfo = courseExamUrgency[topic.courseId];
    const reasonParts: string[] = [];
    let score = topic.difficulty * 15;
    reasonParts.push(`Difficulty ${topic.difficulty}/5`);

    let priority: Priority = topic.difficulty >= 4 ? 'high' : 'medium';
    if (examInfo && examInfo.daysLeft <= 14) {
      const boost = Math.max(10, (15 - examInfo.daysLeft) * 8);
      score += boost;
      if (examInfo.daysLeft <= 4) priority = 'urgent';
      else if (examInfo.daysLeft <= 8) priority = 'high';
      reasonParts.push(`${examInfo.title} due in ${examInfo.daysLeft}d`);
    }

    workQueue.push({
      score,
      courseId: topic.courseId,
      subjectName: course ? course.name : 'General Study',
      topic: topic.title,
      chapter: topic.chapter || 'Syllabus',
      durationMinutes: Math.min(sessionBlockMin, Math.max(30, Math.round(topic.estimatedHours * 60))),
      difficulty: topic.difficulty,
      priority,
      dueDate: examInfo?.date || addDays(startDate, horizonDays),
      sourceKind: 'topic',
      sourceId: topic.id,
      reasonParts,
    });
  }

  // 2. Collect open tasks (especially Academic / high-priority)
  for (const task of tasks) {
    if (task.completed) continue;
    const course = courses.find((c) => c.id === task.linkedCourseId);
    let score = PRIORITY_WEIGHT[task.priority];
    const reasonParts: string[] = [`${task.priority.toUpperCase()} priority task`];

    if (task.dueDate) {
      const daysLeft = getDaysRemaining(task.dueDate, startDate);
      if (daysLeft <= 0) {
        score += 90;
        reasonParts.push('Due today or overdue');
      } else if (daysLeft <= 7) {
        score += (8 - daysLeft) * 10;
        reasonParts.push(`Due in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`);
      }
    }

    workQueue.push({
      score,
      courseId: task.linkedCourseId || '',
      subjectName: course ? course.name : task.category,
      topic: task.title,
      chapter: task.project || 'Task Execution',
      durationMinutes: Math.min(90, Math.max(25, task.estimatedMinutes || sessionBlockMin)),
      difficulty: task.priority === 'urgent' ? 5 : task.priority === 'high' ? 4 : 3,
      priority: task.priority,
      dueDate: task.dueDate || addDays(startDate, horizonDays),
      sourceKind: 'task',
      sourceId: task.id,
      reasonParts,
    });
  }

  // 3. Optionally pull unfinished past study sessions into the queue
  if (params.rescheduleMissedSessions) {
    for (const ss of existingSessions) {
      if (!ss.completed && ss.date < startDate) {
        workQueue.push({
          score: PRIORITY_WEIGHT[ss.priority] + 35,
          courseId: ss.courseId,
          subjectName: ss.subjectName,
          topic: `${ss.topic} (Rescheduled)`,
          chapter: ss.chapter,
          durationMinutes: ss.durationMinutes,
          difficulty: ss.difficulty,
          priority: ss.priority,
          dueDate: addDays(startDate, 3),
          sourceKind: 'exam_prep',
          sourceId: ss.id,
          reasonParts: [`Rescheduled from ${ss.date}`, `${ss.priority} priority`],
        });
      }
    }
  }

  // Sort deterministically by highest score, then earliest due date
  workQueue.sort((a, b) => b.score - a.score || a.dueDate.localeCompare(b.dueDate));

  const busySummaryByDay: Record<string, TimeInterval[]> = {};
  const plannedMinutesByDay: Record<string, number> = {};
  const proposedBlocks: ProposedStudyBlock[] = [];

  for (let d = 0; d < horizonDays; d++) {
    const dk = addDays(startDate, d);
    const busy = getBusyIntervalsForDate(dk, calendarEvents, courses, existingSessions, tasks, prefs.bufferMinutes);
    busySummaryByDay[dk] = [...busy];
    const existingStudyMins = existingSessions
      .filter((s) => s.date === dk)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    plannedMinutesByDay[dk] = existingStudyMins;

    // Detect existing overlaps to report cleanly
    for (let i = 0; i < busy.length - 1; i++) {
      if (busy[i].end - prefs.bufferMinutes > busy[i + 1].start) {
        conflictsDetected.push(
          `${dk}: "${busy[i].label}" overlaps with "${busy[i + 1].label}"`
        );
      }
    }
  }

  for (const unit of workQueue) {
    let placed = false;
    for (let d = 0; d < horizonDays; d++) {
      const dk = addDays(startDate, d);
      if (plannedMinutesByDay[dk] + unit.durationMinutes > maxDailyMin) {
        continue;
      }

      const slotStart = findAvailableSlot(
        workStartMin,
        workEndMin,
        unit.durationMinutes,
        busySummaryByDay[dk],
        prefs.preferredStudyPeriod
      );

      if (slotStart !== null) {
        const slotEnd = slotStart + unit.durationMinutes;
        const startTime = minutesToTime(slotStart);
        const endTime = minutesToTime(slotEnd);

        // Reserve slot + break time so next session respects breaks
        busySummaryByDay[dk].push({
          start: slotStart,
          end: slotEnd + prefs.breakMinutes,
          label: `${unit.subjectName}: ${unit.topic}`,
          kind: 'study',
        });
        busySummaryByDay[dk].sort((a, b) => a.start - b.start);
        plannedMinutesByDay[dk] += unit.durationMinutes;

        proposedBlocks.push({
          tempId: createId('prop'),
          courseId: unit.courseId,
          subjectName: unit.subjectName,
          topic: unit.topic,
          chapter: unit.chapter,
          date: dk,
          startTime,
          endTime,
          durationMinutes: unit.durationMinutes,
          difficulty: unit.difficulty,
          priority: unit.priority,
          explanation: `${unit.reasonParts.join(' · ')}. Placed in ${prefs.preferredStudyPeriod} open window with ${prefs.breakMinutes}m break buffer.`,
          sourceKind: unit.sourceKind,
          sourceId: unit.sourceId,
          accepted: true,
        });
        placed = true;
        break;
      }
    }

    if (!placed) {
      unscheduledWarnings.push(
        `Could not fit "${unit.topic}" (${unit.durationMinutes}m) within daily ${prefs.maxDailyStudyHours}h limit across the next ${horizonDays} days.`
      );
    }
  }

  return {
    proposedBlocks,
    conflictsDetected,
    unscheduledWarnings,
    busySummaryByDay,
  };
}

export function checkTimeConflict(
  dateKey: string,
  startTime: string,
  durationMinutes: number,
  calendarEvents: CalendarEvent[],
  courses: Course[],
  existingSessions: StudySession[],
  ignoreId?: string
): string | null {
  if (!dateKey || !startTime) return null;
  const start = timeToMinutes(startTime);
  const end = start + Math.max(15, durationMinutes);
  const dayOfWeek = parseDateKey(dateKey).getDay();

  for (const ev of calendarEvents) {
    if (ev.id === ignoreId) continue;
    if (ev.date === dateKey && ev.startTime && ev.endTime) {
      const evS = timeToMinutes(ev.startTime);
      const evE = timeToMinutes(ev.endTime);
      if (start < evE && end > evS) {
        return `Overlaps with event "${ev.title}" (${ev.startTime}–${ev.endTime})`;
      }
    }
  }

  for (const course of courses) {
    for (const slot of course.scheduleSlots) {
      if (slot.dayOfWeek === dayOfWeek) {
        const slS = timeToMinutes(slot.startTime);
        const slE = timeToMinutes(slot.endTime);
        if (start < slE && end > slS) {
          return `Overlaps with ${course.code || course.name} ${slot.kind} (${slot.startTime}–${slot.endTime})`;
        }
      }
    }
  }

  for (const ss of existingSessions) {
    if (ss.id === ignoreId) continue;
    if (ss.date === dateKey && ss.startTime) {
      const ssS = timeToMinutes(ss.startTime);
      const ssE = ssS + ss.durationMinutes;
      if (start < ssE && end > ssS) {
        return `Overlaps with study session "${ss.topic}" (${ss.startTime})`;
      }
    }
  }

  return null;
}

export type RescheduleTrigger =
  | 'missed_tasks'
  | 'overrun_task'
  | 'unexpected_event'
  | 'changed_deadline'
  | 'reduced_availability';

export interface RescheduleSuggestion {
  tempId: string;
  action: 'move_session' | 'create_block';
  targetSessionId?: string;
  courseId: string;
  subjectName: string;
  topic: string;
  chapter: string;
  originalDate?: string;
  originalTime?: string;
  proposedDate: string;
  proposedStartTime: string;
  proposedEndTime: string;
  durationMinutes: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  priority: Priority;
  explanation: string;
  accepted: boolean;
}

export interface ReschedulePlanResult {
  suggestions: RescheduleSuggestion[];
  summary: string;
  warnings: string[];
}

export function generateRescheduleSuggestions(params: {
  trigger: RescheduleTrigger;
  startDate?: string;
  horizonDays?: number;
  prefs: SchedulerPreferences;
  tasks: TaskItem[];
  courses: Course[];
  assessments: Assessment[];
  calendarEvents: CalendarEvent[];
  existingSessions: StudySession[];
  // Trigger-specific parameters
  overrunItemId?: string;
  extraMinutes?: number;
  unexpectedDate?: string;
  unexpectedStart?: string;
  unexpectedEnd?: string;
  changedTaskId?: string;
  newDeadlineDate?: string;
  reducedDate?: string;
  reducedMaxHours?: number;
}): ReschedulePlanResult {
  const startDate = params.startDate || toDateKey();
  const horizonDays = Math.max(3, Math.min(14, params.horizonDays || 7));
  const { prefs, tasks, courses, assessments, calendarEvents, existingSessions } = params;

  const workStartMin = timeToMinutes(prefs.workStart);
  const workEndMin = timeToMinutes(prefs.workEnd);
  const defaultMaxDailyMin = Math.max(30, prefs.maxDailyStudyHours * 60);

  // Prepare mutable busy & daily load map across horizon
  const busyByDay: Record<string, TimeInterval[]> = {};
  const studyMinsByDay: Record<string, number> = {};
  const capByDay: Record<string, number> = {};

  for (let d = 0; d < horizonDays; d++) {
    const dk = addDays(startDate, d);
    const busy = getBusyIntervalsForDate(
      dk,
      calendarEvents,
      courses,
      existingSessions,
      tasks,
      prefs.bufferMinutes
    );
    if (
      params.trigger === 'unexpected_event' &&
      params.unexpectedDate === dk &&
      params.unexpectedStart &&
      params.unexpectedEnd
    ) {
      const us = timeToMinutes(params.unexpectedStart);
      const ue = Math.max(us + 15, timeToMinutes(params.unexpectedEnd));
      busy.push({
        start: us,
        end: ue + prefs.bufferMinutes,
        label: 'Unexpected Event',
        kind: 'event',
      });
      busy.sort((a, b) => a.start - b.start);
    }

    busyByDay[dk] = busy;
    studyMinsByDay[dk] = existingSessions
      .filter((s) => !s.completed && s.date === dk)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    capByDay[dk] =
      params.trigger === 'reduced_availability' && params.reducedDate === dk
        ? Math.max(0, (params.reducedMaxHours ?? 2) * 60)
        : defaultMaxDailyMin;
  }

  const placeInNextAvailableDay = (
    durationMinutes: number,
    minDate: string,
    maxDate?: string
  ): { date: string; startMin: number } | null => {
    for (let d = 0; d < horizonDays; d++) {
      const dk = addDays(startDate, d);
      if (dk < minDate) continue;
      if (maxDate && dk > maxDate) continue;
      if (studyMinsByDay[dk] + durationMinutes > capByDay[dk]) continue;

      const slot = findAvailableSlot(
        workStartMin,
        workEndMin,
        durationMinutes,
        busyByDay[dk],
        prefs.preferredStudyPeriod
      );
      if (slot !== null) {
        busyByDay[dk].push({
          start: slot,
          end: slot + durationMinutes + prefs.breakMinutes,
          label: 'Proposed Reschedule',
          kind: 'study',
        });
        busyByDay[dk].sort((a, b) => a.start - b.start);
        studyMinsByDay[dk] += durationMinutes;
        return { date: dk, startMin: slot };
      }
    }
    return null;
  };

  const suggestions: RescheduleSuggestion[] = [];
  const warnings: string[] = [];

  if (params.trigger === 'missed_tasks') {
    const missedSessions = existingSessions.filter((s) => !s.completed && s.date < startDate);
    const missedTasks = tasks
      .filter((t) => !t.completed && t.dueDate && t.dueDate < startDate)
      .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

    for (const ss of missedSessions) {
      const placed = placeInNextAvailableDay(ss.durationMinutes, startDate);
      if (placed) {
        suggestions.push({
          tempId: createId('res'),
          action: 'move_session',
          targetSessionId: ss.id,
          courseId: ss.courseId,
          subjectName: ss.subjectName,
          topic: ss.topic,
          chapter: ss.chapter,
          originalDate: ss.date,
          originalTime: ss.startTime,
          proposedDate: placed.date,
          proposedStartTime: minutesToTime(placed.startMin),
          proposedEndTime: minutesToTime(placed.startMin + ss.durationMinutes),
          durationMinutes: ss.durationMinutes,
          difficulty: ss.difficulty,
          priority: ss.priority,
          explanation: `Missed session from ${ss.date}. Moved to open ${prefs.preferredStudyPeriod} window with ${prefs.breakMinutes}m break buffer without exceeding daily ${prefs.maxDailyStudyHours}h cap.`,
          accepted: true,
        });
      } else {
        warnings.push(`Could not place missed session "${ss.topic}" within ${horizonDays} days.`);
      }
    }

    for (const t of missedTasks) {
      const dur = Math.min(90, Math.max(25, t.estimatedMinutes || prefs.sessionMinutes));
      const crs = courses.find((c) => c.id === t.linkedCourseId);
      const placed = placeInNextAvailableDay(dur, startDate);
      if (placed) {
        suggestions.push({
          tempId: createId('res'),
          action: 'create_block',
          courseId: t.linkedCourseId || '',
          subjectName: crs ? crs.name : t.category,
          topic: `Catch-up: ${t.title}`,
          chapter: t.project || 'Overdue Task',
          originalDate: t.dueDate,
          proposedDate: placed.date,
          proposedStartTime: minutesToTime(placed.startMin),
          proposedEndTime: minutesToTime(placed.startMin + dur),
          durationMinutes: dur,
          difficulty: t.priority === 'urgent' ? 5 : 4,
          priority: t.priority,
          explanation: `Overdue task (was due ${t.dueDate}). Scheduled into next conflict-free slot respecting working hours (${prefs.workStart}–${prefs.workEnd}).`,
          accepted: true,
        });
      } else {
        warnings.push(`Insufficient open capacity for overdue task "${t.title}".`);
      }
    }

    return {
      suggestions,
      warnings,
      summary:
        suggestions.length > 0
          ? `Found ${suggestions.length} recovery slot${suggestions.length > 1 ? 's' : ''} for missed sessions and overdue tasks.`
          : 'No missed sessions or overdue tasks found requiring rescheduling.',
    };
  }

  if (params.trigger === 'overrun_task') {
    const extra = Math.max(15, Math.min(180, params.extraMinutes || 45));
    const targetTask = tasks.find((t) => t.id === params.overrunItemId);
    const targetSession = existingSessions.find((s) => s.id === params.overrunItemId);

    const title = targetTask
      ? `${targetTask.title} (Extension)`
      : targetSession
      ? `${targetSession.topic} (Continuation)`
      : 'Extended Work Continuation';
    const subjectName = targetTask
      ? courses.find((c) => c.id === targetTask.linkedCourseId)?.name || targetTask.category
      : targetSession?.subjectName || 'Study Block';
    const courseId = targetTask?.linkedCourseId || targetSession?.courseId || '';

    const placed = placeInNextAvailableDay(extra, startDate);
    if (placed) {
      suggestions.push({
        tempId: createId('res'),
        action: 'create_block',
        courseId,
        subjectName,
        topic: title,
        chapter: 'Overrun Allocation',
        proposedDate: placed.date,
        proposedStartTime: minutesToTime(placed.startMin),
        proposedEndTime: minutesToTime(placed.startMin + extra),
        durationMinutes: extra,
        difficulty: 4,
        priority: targetTask?.priority || targetSession?.priority || 'high',
        explanation: `Allocated ${extra}m continuation block to absorb overrun while preserving ${prefs.breakMinutes}m breaks and avoiding schedule conflicts.`,
        accepted: true,
      });
    } else {
      warnings.push(`Could not fit an extra ${extra}m block within the next ${horizonDays} days.`);
    }

    return {
      suggestions,
      warnings,
      summary:
        suggestions.length > 0
          ? `Scheduled ${extra}m follow-up window for "${title}".`
          : 'No open window available for this extension.',
    };
  }

  if (params.trigger === 'unexpected_event') {
    const targetDate = params.unexpectedDate || startDate;
    const us = timeToMinutes(params.unexpectedStart || '14:00');
    const ue = Math.max(us + 15, timeToMinutes(params.unexpectedEnd || '16:00'));

    const impacted = existingSessions.filter((s) => {
      if (s.completed || s.date !== targetDate || !s.startTime) return false;
      const ssStart = timeToMinutes(s.startTime);
      const ssEnd = ssStart + s.durationMinutes;
      return ssStart < ue && ssEnd > us;
    });

    for (const ss of impacted) {
      studyMinsByDay[targetDate] = Math.max(0, (studyMinsByDay[targetDate] || 0) - ss.durationMinutes);
      const placed = placeInNextAvailableDay(ss.durationMinutes, targetDate);
      if (placed) {
        suggestions.push({
          tempId: createId('res'),
          action: 'move_session',
          targetSessionId: ss.id,
          courseId: ss.courseId,
          subjectName: ss.subjectName,
          topic: ss.topic,
          chapter: ss.chapter,
          originalDate: ss.date,
          originalTime: ss.startTime,
          proposedDate: placed.date,
          proposedStartTime: minutesToTime(placed.startMin),
          proposedEndTime: minutesToTime(placed.startMin + ss.durationMinutes),
          durationMinutes: ss.durationMinutes,
          difficulty: ss.difficulty,
          priority: ss.priority,
          explanation: `Displaced by unexpected event (${params.unexpectedStart}–${params.unexpectedEnd} on ${targetDate}). Moved to next conflict-free window.`,
          accepted: true,
        });
      } else {
        warnings.push(`No free slot found for displaced session "${ss.topic}".`);
      }
    }

    return {
      suggestions,
      warnings,
      summary:
        impacted.length === 0
          ? `No existing study sessions overlap ${params.unexpectedStart}–${params.unexpectedEnd} on ${targetDate}.`
          : `Proposed ${suggestions.length} replacement slot${suggestions.length > 1 ? 's' : ''} for sessions displaced by the unexpected event.`,
    };
  }

  if (params.trigger === 'changed_deadline') {
    const deadlineDate = params.newDeadlineDate || addDays(startDate, 2);
    const task = tasks.find((t) => t.id === params.changedTaskId);
    const assessment = assessments.find((a) => a.id === params.changedTaskId);
    const label = task?.title || assessment?.title || 'Priority Deadline Prep';
    const courseId = task?.linkedCourseId || assessment?.courseId || '';
    const crs = courses.find((c) => c.id === courseId);
    const dur = Math.min(90, Math.max(40, task?.estimatedMinutes || prefs.sessionMinutes));

    const placed = placeInNextAvailableDay(dur, startDate, deadlineDate >= startDate ? deadlineDate : undefined);
    if (placed) {
      suggestions.push({
        tempId: createId('res'),
        action: 'create_block',
        courseId,
        subjectName: crs ? crs.name : task?.category || 'Academic',
        topic: `Deadline Focus: ${label}`,
        chapter: `Due ${deadlineDate}`,
        proposedDate: placed.date,
        proposedStartTime: minutesToTime(placed.startMin),
        proposedEndTime: minutesToTime(placed.startMin + dur),
        durationMinutes: dur,
        difficulty: 4,
        priority: 'urgent',
        explanation: `Adjusted for updated deadline (${deadlineDate}). Prioritized before cutoff while respecting breaks and daily limits.`,
        accepted: true,
      });
    } else {
      warnings.push(`No open capacity before ${deadlineDate} without exceeding daily study limits.`);
    }

    return {
      suggestions,
      warnings,
      summary:
        suggestions.length > 0
          ? `Prepared deadline-aligned study block before ${deadlineDate}.`
          : 'Could not fit an additional block before the new deadline.',
    };
  }

  // reduced_availability
  const redDate = params.reducedDate || startDate;
  const maxMins = Math.max(0, (params.reducedMaxHours ?? 2) * 60);
  const daySessions = existingSessions
    .filter((s) => !s.completed && s.date === redDate)
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  let keptMins = 0;
  for (const ss of daySessions) {
    if (keptMins + ss.durationMinutes <= maxMins) {
      keptMins += ss.durationMinutes;
      continue;
    }
    // Needs to move to a subsequent day
    const nextDay = addDays(redDate, 1);
    const placed = placeInNextAvailableDay(ss.durationMinutes, nextDay);
    if (placed) {
      suggestions.push({
        tempId: createId('res'),
        action: 'move_session',
        targetSessionId: ss.id,
        courseId: ss.courseId,
        subjectName: ss.subjectName,
        topic: ss.topic,
        chapter: ss.chapter,
        originalDate: ss.date,
        originalTime: ss.startTime,
        proposedDate: placed.date,
        proposedStartTime: minutesToTime(placed.startMin),
        proposedEndTime: minutesToTime(placed.startMin + ss.durationMinutes),
        durationMinutes: ss.durationMinutes,
        difficulty: ss.difficulty,
        priority: ss.priority,
        explanation: `Shifted from ${redDate} due to reduced ${params.reducedMaxHours ?? 2}h limit. Kept highest-priority blocks on ${redDate} and balanced this into ${placed.date}.`,
        accepted: true,
      });
    } else {
      warnings.push(`Could not re-place "${ss.topic}" within the upcoming ${horizonDays} days.`);
    }
  }

  return {
    suggestions,
    warnings,
    summary:
      suggestions.length > 0
        ? `Rebalanced ${suggestions.length} session${suggestions.length > 1 ? 's' : ''} off ${redDate} to honor your ${params.reducedMaxHours ?? 2}h availability.`
        : `Your schedule on ${redDate} already fits within ${params.reducedMaxHours ?? 2}h.`,
  };
}
