import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  RefreshCw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  RevisionRecord,
  Priority,
  StudyMethod,
  StudySession,
  SyllabusItemKind,
  SyllabusStatus,
  SyllabusTopic,
} from '../../types/nexus';
import {
  addDays,
  createId,
  formatMinutesHuman,
  formatShortDate,
  getDaysRemaining,
  getLastNDays,
  toDateKey,
} from '../../utils/date';
import {
  checkTimeConflict,
  generateRescheduleSuggestions,
  generateRuleBasedSchedule,
  ProposedStudyBlock,
  ReschedulePlanResult,
  RescheduleSuggestion,
  RescheduleTrigger,
  SchedulerPlanResult,
} from '../../utils/scheduler';
import { SimpleBarChart, SimpleDonutChart } from '../ui/Charts';
import { Modal } from '../ui/Modal';

const STUDY_METHODS: StudyMethod[] = [
  'Active Recall',
  'Practice Problems',
  'Pomodoro Reading',
  'Concept Mapping',
  'Spaced Repetition',
  'Past Papers',
  'Lab Preparation',
];

export const StudyPlannerView: React.FC = () => {
  const { db, updateDb, schedulerPrefs, updateSchedulerPrefs, confirm, toast } = useNexus();
  const today = toDateKey();

  const [tab, setTab] = useState<'sessions' | 'syllabus' | 'stats'>('sessions');

  // Session Modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [sessionForm, setSessionForm] = useState({
    courseId: '',
    subjectName: '',
    topic: '',
    chapter: '',
    date: today,
    startTime: '16:00',
    durationMinutes: 50,
    difficulty: 3 as 1 | 2 | 3 | 4 | 5,
    priority: 'medium' as Priority,
    method: 'Active Recall' as StudyMethod,
    notes: '',
    isRevision: false,
  });
  const [sessionConflict, setSessionConflict] = useState<string | null>(null);

  // Syllabus Topic Modal
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [topicForm, setTopicForm] = useState({
    courseId: '',
    title: '',
    chapter: '',
    itemKind: 'topic' as SyllabusItemKind,
    difficulty: 3 as 1 | 2 | 3 | 4 | 5,
    estimatedHours: 2,
    notes: '',
  });

  // Rule-Based Smart Scheduler Modal
  const [schedulerOpen, setSchedulerOpen] = useState(false);
  const [horizonDays, setHorizonDays] = useState(5);
  const [rescheduleMissed, setRescheduleMissed] = useState(true);
  const [planResult, setPlanResult] = useState<SchedulerPlanResult | null>(null);

  // Smart Rescheduler Modal
  const [reschedulerOpen, setReschedulerOpen] = useState(false);
  const [reschedTrigger, setReschedTrigger] = useState<RescheduleTrigger>('missed_tasks');
  const [overrunItemId, setOverrunItemId] = useState('');
  const [extraMinutes, setExtraMinutes] = useState(45);
  const [unexpectedDate, setUnexpectedDate] = useState(today);
  const [unexpectedStart, setUnexpectedStart] = useState('14:00');
  const [unexpectedEnd, setUnexpectedEnd] = useState('16:00');
  const [changedTaskId, setChangedTaskId] = useState('');
  const [newDeadlineDate, setNewDeadlineDate] = useState(addDays(today, 2));
  const [reducedDate, setReducedDate] = useState(today);
  const [reducedMaxHours, setReducedMaxHours] = useState(2);
  const [reschedPlan, setReschedPlan] = useState<ReschedulePlanResult | null>(null);

  const openNewSession = () => {
    setEditingSession(null);
    const firstCourse = db.courses[0];
    const init = {
      courseId: firstCourse?.id || '',
      subjectName: firstCourse?.name || 'General Study',
      topic: '',
      chapter: '',
      date: today,
      startTime: '16:00',
      durationMinutes: schedulerPrefs.sessionMinutes,
      difficulty: 3 as 1 | 2 | 3 | 4 | 5,
      priority: 'medium' as Priority,
      method: 'Active Recall' as StudyMethod,
      notes: '',
      isRevision: false,
    };
    setSessionForm(init);
    setSessionConflict(
      checkTimeConflict(
        init.date,
        init.startTime,
        init.durationMinutes,
        db.calendarEvents,
        db.courses,
        db.studySessions
      )
    );
    setSessionModalOpen(true);
  };

  const openEditSession = (ss: StudySession) => {
    setEditingSession(ss);
    setSessionForm({
      courseId: ss.courseId,
      subjectName: ss.subjectName,
      topic: ss.topic,
      chapter: ss.chapter,
      date: ss.date,
      startTime: ss.startTime,
      durationMinutes: ss.durationMinutes,
      difficulty: ss.difficulty,
      priority: ss.priority,
      method: ss.method,
      notes: ss.notes,
      isRevision: ss.isRevision,
    });
    setSessionConflict(
      checkTimeConflict(
        ss.date,
        ss.startTime,
        ss.durationMinutes,
        db.calendarEvents,
        db.courses,
        db.studySessions,
        ss.id
      )
    );
    setSessionModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.topic.trim()) return;
    if (sessionConflict) {
      const ok = await confirm({
        title: 'Time Conflict Detected',
        message: `${sessionConflict}. Save this study session anyway?`,
        confirmLabel: 'Save Anyway',
      });
      if (!ok) return;
    }

    if (editingSession) {
      updateDb((prev) => ({
        ...prev,
        studySessions: prev.studySessions.map((s) =>
          s.id === editingSession.id
            ? { ...s, ...sessionForm, topic: sessionForm.topic.trim() }
            : s
        ),
      }));
      toast('Study session updated.', 'success');
    } else {
      const created: StudySession = {
        id: createId('ss'),
        ...sessionForm,
        topic: sessionForm.topic.trim(),
        completed: false,
        completedAt: null,
      };
      updateDb((prev) => ({
        ...prev,
        studySessions: [created, ...prev.studySessions],
      }));
      toast('Study session scheduled.', 'success');
    }
    setSessionModalOpen(false);
  };

  const toggleSessionComplete = (ss: StudySession) => {
    updateDb((prev) => ({
      ...prev,
      studySessions: prev.studySessions.map((item) =>
        item.id === ss.id
          ? {
              ...item,
              completed: !item.completed,
              completedAt: !item.completed ? new Date().toISOString() : null,
            }
          : item
      ),
    }));
  };

  const deleteSession = async (ss: StudySession) => {
    const ok = await confirm({
      title: 'Delete Study Session',
      message: `Delete "${ss.topic}" scheduled on ${ss.date}?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      studySessions: prev.studySessions.filter((s) => s.id !== ss.id),
    }));
    toast('Study session deleted.', 'info');
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicForm.title.trim()) return;
    const item: SyllabusTopic = {
      id: createId('top'),
      courseId: topicForm.courseId || db.courses[0]?.id || '',
      title: topicForm.title.trim(),
      chapter: topicForm.chapter.trim() || 'Module 1',
      itemKind: topicForm.itemKind,
      status: 'not_started',
      difficulty: topicForm.difficulty,
      estimatedHours: Math.max(0.5, topicForm.estimatedHours),
      completed: false,
      notes: topicForm.notes,
    };
    updateDb((prev) => ({ ...prev, syllabusTopics: [...prev.syllabusTopics, item] }));
    setTopicModalOpen(false);
    setTopicForm({
      courseId: '',
      title: '',
      chapter: '',
      itemKind: 'topic',
      difficulty: 3,
      estimatedHours: 2,
      notes: '',
    });
    toast('Syllabus topic added.', 'success');
  };

  const updateTopicStatus = (topicId: string, status: SyllabusStatus) => {
    updateDb((prev) => ({
      ...prev,
      syllabusTopics: prev.syllabusTopics.map((t) =>
        t.id === topicId ? { ...t, status, completed: status === 'completed' } : t
      ),
    }));
  };

  const quickLogRevision = (topic: SyllabusTopic) => {
    const existingCount = db.revisions.filter((r) => r.topicId === topic.id).length;
    const rec: RevisionRecord = {
      id: createId('rev'),
      topicId: topic.id,
      courseId: topic.courseId,
      revisionNumber: existingCount + 1,
      date: today,
      durationMinutes: 30,
      notes: `Revision #${existingCount + 1} logged from Study Planner`,
    };
    updateDb((prev) => ({
      ...prev,
      revisions: [rec, ...prev.revisions],
      syllabusTopics: prev.syllabusTopics.map((t) =>
        t.id === topic.id && t.status === 'needs_revision'
          ? { ...t, status: 'completed', completed: true }
          : t
      ),
    }));
    toast(`Logged Revision #${existingCount + 1} for "${topic.title}".`, 'success');
  };

  const runSmartRescheduler = (triggerOverride?: RescheduleTrigger) => {
    const trig = triggerOverride || reschedTrigger;
    const res = generateRescheduleSuggestions({
      trigger: trig,
      startDate: today,
      horizonDays: 7,
      prefs: schedulerPrefs,
      tasks: db.tasks,
      courses: db.courses,
      assessments: db.assessments,
      calendarEvents: db.calendarEvents,
      existingSessions: db.studySessions,
      overrunItemId,
      extraMinutes,
      unexpectedDate,
      unexpectedStart,
      unexpectedEnd,
      changedTaskId,
      newDeadlineDate,
      reducedDate,
      reducedMaxHours,
    });
    setReschedPlan(res);
  };

  const updateReschedSuggestion = (tempId: string, patch: Partial<RescheduleSuggestion>) => {
    if (!reschedPlan) return;
    setReschedPlan({
      ...reschedPlan,
      suggestions: reschedPlan.suggestions.map((s) =>
        s.tempId === tempId ? { ...s, ...patch } : s
      ),
    });
  };

  const applyReschedulePlan = async () => {
    if (!reschedPlan) return;
    const accepted = reschedPlan.suggestions.filter((s) => s.accepted);
    if (accepted.length === 0) {
      toast('Select at least one proposed adjustment to apply.', 'warning');
      return;
    }

    const ok = await confirm({
      title: 'Apply Smart Rescheduling',
      message: `Apply ${accepted.length} schedule adjustment${
        accepted.length > 1 ? 's' : ''
      } to your Study Planner & Timeline?`,
      confirmLabel: 'Confirm & Apply',
    });
    if (!ok) return;

    updateDb((prev) => {
      let nextSessions = [...prev.studySessions];
      for (const s of accepted) {
        if (s.action === 'move_session' && s.targetSessionId) {
          nextSessions = nextSessions.map((existing) =>
            existing.id === s.targetSessionId
              ? {
                  ...existing,
                  date: s.proposedDate,
                  startTime: s.proposedStartTime,
                  schedulerReason: s.explanation,
                }
              : existing
          );
        } else {
          nextSessions.unshift({
            id: createId('ss'),
            courseId: s.courseId,
            subjectName: s.subjectName,
            topic: s.topic,
            chapter: s.chapter,
            date: s.proposedDate,
            startTime: s.proposedStartTime,
            durationMinutes: s.durationMinutes,
            difficulty: s.difficulty,
            priority: s.priority,
            method: 'Active Recall',
            completed: false,
            completedAt: null,
            notes: s.explanation,
            isRevision: false,
            schedulerReason: s.explanation,
          });
        }
      }
      return { ...prev, studySessions: nextSessions };
    });

    setReschedulerOpen(false);
    setReschedPlan(null);
    toast(`Applied ${accepted.length} rescheduled study blocks.`, 'success');
  };

  const runSmartScheduler = () => {
    const result = generateRuleBasedSchedule({
      startDate: today,
      horizonDays,
      prefs: schedulerPrefs,
      tasks: db.tasks,
      courses: db.courses,
      topics: db.syllabusTopics,
      assessments: db.assessments,
      calendarEvents: db.calendarEvents,
      existingSessions: db.studySessions,
      rescheduleMissedSessions: rescheduleMissed,
    });
    setPlanResult(result);
  };

  const updateProposedBlock = (tempId: string, patch: Partial<ProposedStudyBlock>) => {
    if (!planResult) return;
    setPlanResult({
      ...planResult,
      proposedBlocks: planResult.proposedBlocks.map((b) =>
        b.tempId === tempId ? { ...b, ...patch } : b
      ),
    });
  };

  const approveAndSaveSchedule = async () => {
    if (!planResult) return;
    const accepted = planResult.proposedBlocks.filter((b) => b.accepted);
    if (accepted.length === 0) {
      toast('Select at least one proposed block to save.', 'warning');
      return;
    }

    const ok = await confirm({
      title: 'Confirm Approved Study Schedule',
      message: `Add ${accepted.length} scheduled study block${
        accepted.length > 1 ? 's' : ''
      } to your Study Planner and Calendar? Existing sessions will remain untouched.`,
      confirmLabel: 'Save Approved Schedule',
    });
    if (!ok) return;

    const newSessions: StudySession[] = accepted.map((b) => ({
      id: createId('ss'),
      courseId: b.courseId,
      subjectName: b.subjectName,
      topic: b.topic,
      chapter: b.chapter,
      date: b.date,
      startTime: b.startTime,
      durationMinutes: b.durationMinutes,
      difficulty: b.difficulty,
      priority: b.priority,
      method: b.sourceKind === 'exam_prep' ? 'Past Papers' : 'Active Recall',
      completed: false,
      completedAt: null,
      notes: b.explanation,
      isRevision: b.sourceKind === 'exam_prep',
      schedulerReason: b.explanation,
    }));

    updateDb((prev) => ({
      ...prev,
      studySessions: [...newSessions, ...prev.studySessions],
    }));

    setSchedulerOpen(false);
    setPlanResult(null);
    toast(`Saved ${newSessions.length} scheduled study sessions.`, 'success');
  };

  // Statistics calculations (100% real user data)
  const stats = useMemo(() => {
    const completed = db.studySessions.filter((s) => s.completed);
    const totalMinutes = completed.reduce((s, x) => s + x.durationMinutes, 0);
    const last7 = getLastNDays(7, today);
    const last7Set = new Set(last7);
    const weeklyMinutes = completed
      .filter((s) => last7Set.has(s.date))
      .reduce((s, x) => s + x.durationMinutes, 0);
    const activeStudyDays = new Set(completed.filter((s) => last7Set.has(s.date)).map((s) => s.date)).size;

    const bySubjectMap: Record<string, number> = {};
    for (const s of completed) {
      bySubjectMap[s.subjectName] = (bySubjectMap[s.subjectName] || 0) + s.durationMinutes;
    }
    const palette = ['#641F35', '#8B4052', '#B77B80', '#332823', '#88776E'];
    const subjectSlices = Object.entries(bySubjectMap).map(([label, mins], idx) => ({
      label,
      value: Math.round((mins / 60) * 10) / 10,
      color: palette[idx % palette.length],
    }));

    const weeklyBars = last7.map((dk) => {
      const mins = completed
        .filter((s) => s.date === dk)
        .reduce((sum, x) => sum + x.durationMinutes, 0);
      return {
        label: dk.slice(5),
        value: Math.round((mins / 60) * 10) / 10,
        hint: `${dk}: ${formatMinutesHuman(mins)}`,
      };
    });

    return {
      totalMinutes,
      weeklyMinutes,
      completedCount: completed.length,
      remainingTopics: db.syllabusTopics.filter((t) => !t.completed).length,
      consistencyPct: Math.round((activeStudyDays / 7) * 100),
      subjectSlices,
      weeklyBars,
    };
  }, [db.studySessions, db.syllabusTopics, today]);

  const sortedSessions = useMemo(
    () =>
      [...db.studySessions].sort(
        (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
      ),
    [db.studySessions]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
            Study Planner & Rule-Based Scheduler
          </h1>
          <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 tabular-nums">
            {formatMinutesHuman(stats.totalMinutes)} completed total · {stats.remainingTopics}{' '}
            remaining syllabus topics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setReschedulerOpen(true);
              runSmartRescheduler();
            }}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--nexus-accent)]" />
            <span>Smart Reschedule</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSchedulerOpen(true);
              runSmartScheduler();
            }}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[#F7F1E8] dark:border-[#B77B80] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <CalendarClock className="w-4 h-4" />
            <span>Smart Schedule (Rule-Based)</span>
          </button>
          <button
            type="button"
            onClick={openNewSession}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] hover:bg-[var(--nexus-accent-hover)] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9D9C7]/55 dark:bg-[#2C221E] w-fit">
        {(
          [
            ['sessions', 'Study Sessions'],
            ['syllabus', 'Syllabus Topics'],
            ['stats', 'Study Statistics'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === k
                ? 'bg-[#FFFDF9] dark:bg-[#1F1816] text-[#332823] dark:text-[#F7F1E8] shadow-sm'
                : 'text-[#88776E] dark:text-[#B5A49B]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sessions List */}
      {tab === 'sessions' && (
        <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816]">
          {sortedSessions.length === 0 ? (
            <div className="py-14 text-center px-4">
              <p className="text-sm font-medium">No study sessions scheduled yet</p>
              <p className="text-xs text-[#88776E] mt-1">
                Create a study session manually or use the rule-based Smart Scheduler to map open time slots.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
              {sortedSessions.map((ss) => (
                <div key={ss.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSessionComplete(ss)}
                      className="mt-0.5 shrink-0"
                      aria-label={ss.completed ? 'Mark session incomplete' : 'Complete session'}
                    >
                      {ss.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--nexus-accent)]" />
                      ) : (
                        <Circle className="w-5 h-5 text-[#88776E]" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          ss.completed
                            ? 'line-through text-[#88776E]'
                            : 'text-[#332823] dark:text-[#F7F1E8]'
                        }`}
                      >
                        {ss.topic}
                      </p>
                      <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5 tabular-nums">
                        {ss.subjectName} · {ss.chapter || 'General'} · {formatShortDate(ss.date)} at{' '}
                        {ss.startTime} ({ss.durationMinutes}m) · {ss.method} · Difficulty{' '}
                        {ss.difficulty}/5
                      </p>
                      {ss.schedulerReason && (
                        <p className="text-[11px] text-[#8B4052] dark:text-[#B77B80] mt-1">
                          Scheduler rationale: {ss.schedulerReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditSession(ss)}
                      className="p-1.5 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(ss)}
                      className="p-1.5 rounded-lg text-[#88776E] hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Syllabus Topics */}
      {tab === 'syllabus' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setTopicModalOpen(true)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Syllabus Topic</span>
            </button>
          </div>
          <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] divide-y divide-[#E9D9C7]/70 dark:divide-[#352925]">
            {db.syllabusTopics.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#88776E]">
                Add course syllabus topics with difficulty and estimated hours so the Smart Scheduler can plan them automatically.
              </div>
            ) : (
              db.syllabusTopics.map((topic) => {
                const course = db.courses.find((c) => c.id === topic.courseId);
                const status: SyllabusStatus =
                  topic.status || (topic.completed ? 'completed' : 'not_started');
                const revs = db.revisions
                  .filter((r) => r.topicId === topic.id)
                  .sort((a, b) => b.date.localeCompare(a.date));
                const lastRevDate = revs[0]?.date;
                const staleRevision =
                  lastRevDate ? getDaysRemaining(today, lastRevDate) >= 7 : false;

                return (
                  <div key={topic.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateTopicStatus(topic.id, topic.completed ? 'in_progress' : 'completed')
                      }
                      className="flex items-start gap-3 text-left min-w-0"
                    >
                      {topic.completed ? (
                        <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--nexus-accent)] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 mt-0.5 text-[#88776E] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            topic.completed ? 'line-through text-[#88776E]' : ''
                          }`}
                        >
                          {topic.title}
                        </p>
                        <p className="text-xs text-[#88776E] tabular-nums">
                          {course ? course.code || course.name : 'General'} ·{' '}
                          <span className="capitalize">{topic.itemKind || 'topic'}</span> ·{' '}
                          {topic.chapter} · Est. {topic.estimatedHours}h · Difficulty{' '}
                          {topic.difficulty}/5
                          {revs.length > 0 && ` · ${revs.length} rev${revs.length > 1 ? 's' : ''} (last ${formatShortDate(lastRevDate!)})`}
                        </p>
                        {(status === 'needs_revision' || staleRevision) && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                            {staleRevision
                              ? `Not revised in ${getDaysRemaining(today, lastRevDate!)} days`
                              : 'Marked for revision'}
                          </p>
                        )}
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={status}
                        onChange={(e) => updateTopicStatus(topic.id, e.target.value as SyllabusStatus)}
                        className="px-2 py-1 text-[11px] rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="needs_revision">Needs Revision</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => quickLogRevision(topic)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] whitespace-nowrap"
                      >
                        + Log Rev #{revs.length + 1}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDb((prev) => ({
                            ...prev,
                            syllabusTopics: prev.syllabusTopics.filter((t) => t.id !== topic.id),
                          }))
                        }
                        className="p-1.5 text-[#88776E] hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Study Stats */}
      {tab === 'stats' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Total Study Hours</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(stats.totalMinutes)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Weekly Study Hours</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatMinutesHuman(stats.weeklyMinutes)}
              </p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">Completed Sessions</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{stats.completedCount}</p>
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4">
              <p className="text-xs text-[#88776E]">7-Day Consistency</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{stats.consistencyPct}%</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h3 className="text-sm font-semibold mb-3">Weekly Study Hours</h3>
              <SimpleBarChart data={stats.weeklyBars} unit="h" />
            </div>
            <div className="rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5">
              <h3 className="text-sm font-semibold mb-3">Subject Distribution (Hours)</h3>
              <SimpleDonutChart
                slices={stats.subjectSlices}
                centerValue={formatMinutesHuman(stats.totalMinutes)}
                centerLabel="Completed"
              />
            </div>
          </div>
        </div>
      )}

      {/* Session Modal */}
      <Modal
        open={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        title={editingSession ? 'Edit Study Session' : 'Schedule Study Session'}
      >
        <form onSubmit={handleSaveSession} className="space-y-4">
          {sessionConflict && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sessionConflict}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Course / Subject</label>
              <select
                value={sessionForm.courseId}
                onChange={(e) => {
                  const crs = db.courses.find((c) => c.id === e.target.value);
                  setSessionForm({
                    ...sessionForm,
                    courseId: e.target.value,
                    subjectName: crs ? crs.name : sessionForm.subjectName,
                  });
                }}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                <option value="">Custom Subject</option>
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} — ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Subject Name</label>
              <input
                type="text"
                required
                value={sessionForm.subjectName}
                onChange={(e) => setSessionForm({ ...sessionForm, subjectName: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Topic *</label>
              <input
                type="text"
                required
                value={sessionForm.topic}
                onChange={(e) => setSessionForm({ ...sessionForm, topic: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Chapter / Module</label>
              <input
                type="text"
                value={sessionForm.chapter}
                onChange={(e) => setSessionForm({ ...sessionForm, chapter: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <input
                type="date"
                value={sessionForm.date}
                onChange={(e) => {
                  const d = e.target.value;
                  setSessionForm({ ...sessionForm, date: d });
                  setSessionConflict(
                    checkTimeConflict(
                      d,
                      sessionForm.startTime,
                      sessionForm.durationMinutes,
                      db.calendarEvents,
                      db.courses,
                      db.studySessions,
                      editingSession?.id
                    )
                  );
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Start Time</label>
              <input
                type="time"
                value={sessionForm.startTime}
                onChange={(e) => {
                  const t = e.target.value;
                  setSessionForm({ ...sessionForm, startTime: t });
                  setSessionConflict(
                    checkTimeConflict(
                      sessionForm.date,
                      t,
                      sessionForm.durationMinutes,
                      db.calendarEvents,
                      db.courses,
                      db.studySessions,
                      editingSession?.id
                    )
                  );
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (min)</label>
              <input
                type="number"
                min={15}
                max={240}
                value={sessionForm.durationMinutes}
                onChange={(e) => setSessionForm({ ...sessionForm, durationMinutes: Number(e.target.value) || 45 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Study Method</label>
              <select
                value={sessionForm.method}
                onChange={(e) => setSessionForm({ ...sessionForm, method: e.target.value as StudyMethod })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                {STUDY_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Difficulty (1-5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={sessionForm.difficulty}
                onChange={(e) =>
                  setSessionForm({
                    ...sessionForm,
                    difficulty: Math.min(5, Math.max(1, Number(e.target.value) || 3)) as 1 | 2 | 3 | 4 | 5,
                  })
                }
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority</label>
              <select
                value={sessionForm.priority}
                onChange={(e) => setSessionForm({ ...sessionForm, priority: e.target.value as Priority })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={sessionForm.isRevision}
              onChange={(e) => setSessionForm({ ...sessionForm, isRevision: e.target.checked })}
            />
            <span>Mark as Revision Session</span>
          </label>

          <div className="flex justify-end gap-3 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
            <button
              type="button"
              onClick={() => setSessionModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              {editingSession ? 'Save Changes' : 'Add Session'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Syllabus Topic Modal */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title="Add Syllabus Topic"
      >
        <form onSubmit={handleAddTopic} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Course</label>
              <select
                value={topicForm.courseId}
                onChange={(e) => setTopicForm({ ...topicForm, courseId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                <option value="">General</option>
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} — ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Item Kind</label>
              <select
                value={topicForm.itemKind}
                onChange={(e) =>
                  setTopicForm({ ...topicForm, itemKind: e.target.value as SyllabusItemKind })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              >
                <option value="topic">Topic</option>
                <option value="lecture">Lecture</option>
                <option value="chapter">Chapter</option>
                <option value="tutorial">Tutorial</option>
                <option value="practical">Practical Session</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Topic Title *</label>
            <input
              type="text"
              required
              value={topicForm.title}
              onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Chapter / Unit</label>
              <input
                type="text"
                value={topicForm.chapter}
                onChange={(e) => setTopicForm({ ...topicForm, chapter: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Difficulty (1-5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={topicForm.difficulty}
                onChange={(e) =>
                  setTopicForm({
                    ...topicForm,
                    difficulty: Math.min(5, Math.max(1, Number(e.target.value) || 3)) as 1 | 2 | 3 | 4 | 5,
                  })
                }
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Est. Hours</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={20}
                value={topicForm.estimatedHours}
                onChange={(e) => setTopicForm({ ...topicForm, estimatedHours: Number(e.target.value) || 1 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTopicModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9]"
            >
              Save Topic
            </button>
          </div>
        </form>
      </Modal>

      {/* Rule-Based Smart Scheduler Modal */}
      <Modal
        open={schedulerOpen}
        onClose={() => setSchedulerOpen(false)}
        title="Rule-Based Smart Scheduler"
        subtitle="Deterministic local scheduling using deadlines, priorities, exam dates, and open calendar windows."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          {/* Scheduler Parameters */}
          <div className="p-4 rounded-xl bg-[#F7F1E8]/70 dark:bg-[#2C221E] border border-[#E9D9C7] dark:border-[#352925] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" />
                Scheduling Rules & Constraints
              </span>
              <button
                type="button"
                onClick={runSmartScheduler}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Recompute Plan</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Work Start</label>
                <input
                  type="time"
                  value={schedulerPrefs.workStart}
                  onChange={(e) => updateSchedulerPrefs({ workStart: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Work End</label>
                <input
                  type="time"
                  value={schedulerPrefs.workEnd}
                  onChange={(e) => updateSchedulerPrefs({ workEnd: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Preferred Window</label>
                <select
                  value={schedulerPrefs.preferredStudyPeriod}
                  onChange={(e) =>
                    updateSchedulerPrefs({
                      preferredStudyPeriod: e.target.value as typeof schedulerPrefs.preferredStudyPeriod,
                    })
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="balanced">Balanced</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Max Daily Hours</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={schedulerPrefs.maxDailyStudyHours}
                  onChange={(e) =>
                    updateSchedulerPrefs({ maxDailyStudyHours: Number(e.target.value) || 4 })
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Session (min)</label>
                <input
                  type="number"
                  min={25}
                  max={120}
                  value={schedulerPrefs.sessionMinutes}
                  onChange={(e) =>
                    updateSchedulerPrefs({ sessionMinutes: Number(e.target.value) || 50 })
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Break (min)</label>
                <input
                  type="number"
                  min={5}
                  max={45}
                  value={schedulerPrefs.breakMinutes}
                  onChange={(e) =>
                    updateSchedulerPrefs({ breakMinutes: Number(e.target.value) || 10 })
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Buffer (min)</label>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={schedulerPrefs.bufferMinutes}
                  onChange={(e) =>
                    updateSchedulerPrefs({ bufferMinutes: Number(e.target.value) || 15 })
                  }
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#88776E] mb-1">Horizon (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={horizonDays}
                  onChange={(e) => setHorizonDays(Math.max(1, Math.min(14, Number(e.target.value) || 5)))}
                  className="w-full px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={rescheduleMissed}
                onChange={(e) => setRescheduleMissed(e.target.checked)}
              />
              <span>Include unfinished past study sessions for rescheduling</span>
            </label>
          </div>

          {/* Existing Calendar Conflicts & Warnings */}
          {planResult && planResult.conflictsDetected.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Existing Calendar Overlaps Detected:</p>
              {planResult.conflictsDetected.map((c, i) => (
                <p key={i}>• {c}</p>
              ))}
            </div>
          )}

          {planResult && planResult.unscheduledWarnings.length > 0 && (
            <div className="p-3 rounded-lg bg-[#F7F1E8] dark:bg-[#2C221E] border border-[#E9D9C7] dark:border-[#352925] text-xs space-y-1">
              <p className="font-semibold">Capacity Warnings (Unscheduled Items):</p>
              {planResult.unscheduledWarnings.map((w, i) => (
                <p key={i}>• {w}</p>
              ))}
            </div>
          )}

          {/* Proposed Blocks */}
          <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
            {!planResult || planResult.proposedBlocks.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#88776E]">
                No open syllabus topics or pending tasks found to schedule. Add tasks or syllabus topics first.
              </div>
            ) : (
              planResult.proposedBlocks.map((block) => (
                <div
                  key={block.tempId}
                  className={`p-3.5 rounded-lg border transition-colors ${
                    block.accepted
                      ? 'border-[var(--nexus-accent)]/40 bg-[#FFFDF9] dark:bg-[#161110]'
                      : 'border-[#E9D9C7] dark:border-[#352925] opacity-55'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => updateProposedBlock(block.tempId, { accepted: !block.accepted })}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          block.accepted
                            ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[#FFFDF9]'
                            : 'border-[#88776E]'
                        }`}
                        aria-label={block.accepted ? 'Exclude block' : 'Include block'}
                      >
                        {block.accepted && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8]">
                          {block.topic}
                        </p>
                        <p className="text-xs text-[#88776E] mt-0.5">{block.subjectName}</p>
                        <p className="text-[11px] text-[#8B4052] dark:text-[#B77B80] mt-1">
                          Why: {block.explanation}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="date"
                        value={block.date}
                        onChange={(e) => updateProposedBlock(block.tempId, { date: e.target.value })}
                        className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-transparent tabular-nums"
                      />
                      <input
                        type="time"
                        value={block.startTime}
                        onChange={(e) => updateProposedBlock(block.tempId, { startTime: e.target.value })}
                        className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-transparent tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#E9D9C7] dark:border-[#352925]">
            <span className="text-xs text-[#88776E] tabular-nums">
              {planResult?.proposedBlocks.filter((b) => b.accepted).length || 0} blocks selected
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSchedulerOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={approveAndSaveSchedule}
                disabled={!planResult || planResult.proposedBlocks.filter((b) => b.accepted).length === 0}
                className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] disabled:opacity-40"
              >
                Approve & Save Schedule
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Smart Rescheduling Modal */}
      <Modal
        open={reschedulerOpen}
        onClose={() => setReschedulerOpen(false)}
        title="Smart Rescheduling Assistant"
        subtitle="Adapt your schedule deterministically when plans shift, without overloading upcoming days."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#F7F1E8]/70 dark:bg-[#2C221E] border border-[#E9D9C7] dark:border-[#352925] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Select Rescheduling Scenario</span>
              <button
                type="button"
                onClick={() => runSmartRescheduler()}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Calculate Adjustments</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  ['missed_tasks', 'Missed Tasks / Sessions'],
                  ['overrun_task', 'Task Took Longer'],
                  ['unexpected_event', 'Unexpected Event'],
                  ['changed_deadline', 'Changed Deadline'],
                  ['reduced_availability', 'Reduced Available Time'],
                ] as [RescheduleTrigger, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setReschedTrigger(key);
                    runSmartRescheduler(key);
                  }}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                    reschedTrigger === key
                      ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[#FFFDF9]'
                      : 'border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {reschedTrigger === 'overrun_task' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[#88776E] mb-1">Task or Study Session</label>
                  <select
                    value={overrunItemId}
                    onChange={(e) => setOverrunItemId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  >
                    <option value="">General Work Extension</option>
                    {db.tasks
                      .filter((t) => !t.completed)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          Task: {t.title}
                        </option>
                      ))}
                    {db.studySessions
                      .filter((s) => !s.completed)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          Study: {s.topic}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Extra Minutes Needed</label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    step={15}
                    value={extraMinutes}
                    onChange={(e) => setExtraMinutes(Number(e.target.value) || 45)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110] tabular-nums"
                  />
                </div>
              </div>
            )}

            {reschedTrigger === 'unexpected_event' && (
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Date</label>
                  <input
                    type="date"
                    value={unexpectedDate}
                    onChange={(e) => setUnexpectedDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Start</label>
                  <input
                    type="time"
                    value={unexpectedStart}
                    onChange={(e) => setUnexpectedStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">End</label>
                  <input
                    type="time"
                    value={unexpectedEnd}
                    onChange={(e) => setUnexpectedEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                </div>
              </div>
            )}

            {reschedTrigger === 'changed_deadline' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Task or Assessment</label>
                  <select
                    value={changedTaskId}
                    onChange={(e) => setChangedTaskId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  >
                    <option value="">General Priority Prep</option>
                    {db.tasks
                      .filter((t) => !t.completed)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          Task: {t.title}
                        </option>
                      ))}
                    {db.assessments
                      .filter((a) => a.status !== 'graded')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          Exam/Due: {a.title}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">New Deadline Date</label>
                  <input
                    type="date"
                    value={newDeadlineDate}
                    onChange={(e) => setNewDeadlineDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                </div>
              </div>
            )}

            {reschedTrigger === 'reduced_availability' && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E9D9C7] dark:border-[#352925]">
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Constrained Date</label>
                  <input
                    type="date"
                    value={reducedDate}
                    onChange={(e) => setReducedDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#88776E] mb-1">Available Study Hours</label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    step={0.5}
                    value={reducedMaxHours}
                    onChange={(e) => setReducedMaxHours(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110] tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {reschedPlan && (
            <div className="text-xs font-medium text-[#332823] dark:text-[#F7F1E8]">
              {reschedPlan.summary}
            </div>
          )}

          {reschedPlan && reschedPlan.warnings.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
              {reschedPlan.warnings.map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}

          <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
            {reschedPlan && reschedPlan.suggestions.length > 0 ? (
              reschedPlan.suggestions.map((sug) => (
                <div
                  key={sug.tempId}
                  className={`p-3.5 rounded-lg border transition-colors ${
                    sug.accepted
                      ? 'border-[var(--nexus-accent)]/40 bg-[#FFFDF9] dark:bg-[#161110]'
                      : 'border-[#E9D9C7] dark:border-[#352925] opacity-55'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => updateReschedSuggestion(sug.tempId, { accepted: !sug.accepted })}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                          sug.accepted
                            ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[#FFFDF9]'
                            : 'border-[#88776E]'
                        }`}
                      >
                        {sug.accepted && <Check className="w-3.5 h-3.5" />}
                      </button>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8]">
                          {sug.topic}
                        </p>
                        <p className="text-xs text-[#88776E] tabular-nums mt-0.5">
                          {sug.action === 'move_session' && sug.originalDate
                            ? `Moving from ${sug.originalDate} ${sug.originalTime || ''} → `
                            : 'New block · '}
                          {sug.durationMinutes}m · {sug.subjectName}
                        </p>
                        <p className="text-[11px] text-[#8B4052] dark:text-[#B77B80] mt-1">
                          Why: {sug.explanation}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="date"
                        value={sug.proposedDate}
                        onChange={(e) =>
                          updateReschedSuggestion(sug.tempId, { proposedDate: e.target.value })
                        }
                        className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-transparent tabular-nums"
                      />
                      <input
                        type="time"
                        value={sug.proposedStartTime}
                        onChange={(e) =>
                          updateReschedSuggestion(sug.tempId, { proposedStartTime: e.target.value })
                        }
                        className="px-2 py-1 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-transparent tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-[#88776E]">
                Adjust parameters above and click Calculate Adjustments to review proposals.
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#E9D9C7] dark:border-[#352925]">
            <span className="text-xs text-[#88776E] tabular-nums">
              {reschedPlan?.suggestions.filter((s) => s.accepted).length || 0} changes selected
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReschedulerOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyReschedulePlan}
                disabled={
                  !reschedPlan || reschedPlan.suggestions.filter((s) => s.accepted).length === 0
                }
                className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] disabled:opacity-40"
              >
                Review & Apply Changes
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
