import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  GraduationCap,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import {
  AcademicReminderConfig,
  AcademicYear,
  Assessment,
  AssessmentStatus,
  AssessmentType,
  ClassSessionKind,
  Course,
  CourseScheduleSlot,
  GradeBand,
  RevisionRecord,
  Semester,
  SyllabusItemKind,
  SyllabusStatus,
  SyllabusTopic,
} from '../../types/nexus';
import { createId, formatShortDate, getDaysRemaining, toDateKey } from '../../utils/date';
import {
  calculateGpaForCourses,
  calculateSemesterGpa,
  calculateTargetGpaScenario,
  simulateProjectedGpa,
} from '../../utils/gpa';
import { DEFAULT_ACADEMIC_REMINDER } from '../../utils/smartNotifications';
import { Modal } from '../ui/Modal';
import { AcademicReminderEditor } from '../ui/ReminderEditorSection';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface SavedGpaScenario {
  id: string;
  name: string;
  percentages: Record<string, number>;
  semGpa: number | null;
  cumGpa: number | null;
}

export const AcademicsView: React.FC = () => {
  const {
    db,
    updateDb,
    preferences,
    updatePreferences,
    confirm,
    toast,
    focusedItemId,
    setFocusedItemId,
  } = useNexus();
  const today = toDateKey();

  const [tab, setTab] = useState<'overview' | 'courses' | 'syllabus' | 'assessments' | 'calculator'>('overview');
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('all');

  // Modals
  const [yearSemModal, setYearSemModal] = useState(false);
  const [newYearName, setNewYearName] = useState('2026–2027');
  const [newSemName, setNewSemName] = useState('');
  const [newSemYearId, setNewSemYearId] = useState('');
  const [newSemStart, setNewSemStart] = useState(today);
  const [newSemEnd, setNewSemEnd] = useState(today);

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseForm, setCourseForm] = useState({
    semesterId: '',
    name: '',
    code: '',
    credits: 3,
    instructor: '',
    color: '#641F35',
    notes: '',
    syllabusSummary: '',
    scheduleSlots: [] as CourseScheduleSlot[],
  });
  const [newSlot, setNewSlot] = useState<Omit<CourseScheduleSlot, 'id'>>({
    kind: 'lecture',
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '10:30',
    location: '',
  });

  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [assessForm, setAssessForm] = useState({
    courseId: '',
    title: '',
    type: 'assignment' as AssessmentType,
    maxGrade: 100,
    obtainedGrade: '',
    weight: 15,
    dueDate: today,
    dueTime: '23:59',
    status: 'upcoming' as AssessmentStatus,
    notes: '',
    reminder: { ...DEFAULT_ACADEMIC_REMINDER } as AcademicReminderConfig,
  });

  // Scale editor modal
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleDraftName, setScaleDraftName] = useState(db.gradingScale.name);
  const [scaleDraftMax, setScaleDraftMax] = useState(db.gradingScale.maxGpa);
  const [bandsDraft, setBandsDraft] = useState<GradeBand[]>(db.gradingScale.bands);

  // Target GPA Scenario inputs
  const [desiredCumGpa, setDesiredCumGpa] = useState(3.75);
  const [upcomingCredits, setUpcomingCredits] = useState(15);

  // Syllabus & Revision Tracker state
  const [syllabusCourseFilter, setSyllabusCourseFilter] = useState<string>('all');
  const [syllabusKindFilter, setSyllabusKindFilter] = useState<'all' | SyllabusItemKind>('all');
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [topicForm, setTopicForm] = useState({
    courseId: '',
    title: '',
    chapter: '',
    itemKind: 'lecture' as SyllabusItemKind,
    status: 'not_started' as SyllabusStatus,
    difficulty: 3 as 1 | 2 | 3 | 4 | 5,
    estimatedHours: 2,
    notes: '',
  });

  const [revisionModalTopic, setRevisionModalTopic] = useState<SyllabusTopic | null>(null);
  const [revDate, setRevDate] = useState(today);
  const [revDuration, setRevDuration] = useState(30);
  const [revNotes, setRevNotes] = useState('');

  // Non-destructive GPA Simulator state
  const [simPercentages, setSimPercentages] = useState<Record<string, number>>({});
  const [scenarioName, setScenarioName] = useState('');
  const [savedScenarios, setSavedScenarios] = useState<SavedGpaScenario[]>([]);

  const currentSemester = useMemo(
    () => db.semesters.find((s) => s.isCurrent) || db.semesters[0] || null,
    [db.semesters]
  );

  const activeSemesterFilter =
    selectedSemesterId === 'all' ? db.courses : db.courses.filter((c) => c.semesterId === selectedSemesterId);

  const cumulativeGpaResult = useMemo(
    () => calculateGpaForCourses(db.courses, db.assessments, db.gradingScale),
    [db.courses, db.assessments, db.gradingScale]
  );

  const currentSemesterGpaResult = useMemo(() => {
    if (!currentSemester) return null;
    return calculateSemesterGpa(currentSemester, db.courses, db.assessments, db.gradingScale);
  }, [currentSemester, db.courses, db.assessments, db.gradingScale]);

  const targetScenario = useMemo(
    () =>
      calculateTargetGpaScenario(
        cumulativeGpaResult.totalQualityPoints,
        cumulativeGpaResult.gradedCredits,
        upcomingCredits,
        desiredCumGpa,
        db.gradingScale.maxGpa
      ),
    [cumulativeGpaResult, upcomingCredits, desiredCumGpa, db.gradingScale.maxGpa]
  );

  const simulatedGpaResult = useMemo(
    () =>
      simulateProjectedGpa(
        db.courses,
        db.assessments,
        db.gradingScale,
        simPercentages,
        currentSemester?.id
      ),
    [db.courses, db.assessments, db.gradingScale, simPercentages, currentSemester?.id]
  );

  const upcomingAssessments = useMemo(
    () =>
      db.assessments
        .filter((a) => a.status !== 'graded' && a.dueDate >= today)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [db.assessments, today]
  );

  const examCountdowns = useMemo(() => {
    return upcomingAssessments.map((a) => {
      const course = db.courses.find((c) => c.id === a.courseId);
      const daysLeft = getDaysRemaining(a.dueDate, today);
      const courseTopics = db.syllabusTopics.filter((t) => t.courseId === a.courseId);
      const unfinishedCount = courseTopics.filter(
        (t) => !(t.completed || t.status === 'completed')
      ).length;
      const unfinishedPct =
        courseTopics.length > 0 ? Math.round((unfinishedCount / courseTopics.length) * 100) : 0;
      return {
        assessment: a,
        course,
        daysLeft,
        totalTopics: courseTopics.length,
        unfinishedCount,
        unfinishedPct,
      };
    });
  }, [upcomingAssessments, db.courses, db.syllabusTopics, today]);

  const syllabusStats = useMemo(() => {
    const total = db.syllabusTopics.length;
    const completed = db.syllabusTopics.filter(
      (t) => t.completed || t.status === 'completed'
    ).length;
    const semesterPct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const needsRevisionTopics = db.syllabusTopics.filter((t) => {
      const st = t.status || (t.completed ? 'completed' : 'not_started');
      if (st === 'needs_revision') return true;
      const revs = db.revisions
        .filter((r) => r.topicId === t.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      if (revs.length > 0) {
        return getDaysRemaining(today, revs[0].date) >= 7;
      }
      return false;
    });

    const perCourse = db.courses.map((c) => {
      const items = db.syllabusTopics.filter((t) => t.courseId === c.id);
      const done = items.filter((t) => t.completed || t.status === 'completed').length;
      const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
      return { course: c, total: items.length, done, pct };
    });

    return { total, completed, semesterPct, needsRevisionTopics, perCourse };
  }, [db.syllabusTopics, db.revisions, db.courses, today]);

  const handleAddYear = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearName.trim()) return;
    const yr: AcademicYear = {
      id: createId('yr'),
      name: newYearName.trim(),
      isCurrent: db.academicYears.length === 0,
    };
    updateDb((prev) => ({ ...prev, academicYears: [...prev.academicYears, yr] }));
    setNewSemYearId(yr.id);
    setNewYearName('');
    toast('Academic year created.', 'success');
  };

  const handleAddSemester = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSemName.trim()) return;
    const yrId = newSemYearId || db.academicYears[0]?.id || '';
    const sem: Semester = {
      id: createId('sem'),
      yearId: yrId,
      name: newSemName.trim(),
      startDate: newSemStart,
      endDate: newSemEnd,
      isCurrent: db.semesters.length === 0,
    };
    updateDb((prev) => ({ ...prev, semesters: [...prev.semesters, sem] }));
    setNewSemName('');
    toast('Semester added.', 'success');
  };

  const setAsCurrentSemester = (semId: string) => {
    updateDb((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => ({ ...s, isCurrent: s.id === semId })),
    }));
  };

  const openNewCourse = () => {
    setEditingCourse(null);
    setCourseForm({
      semesterId: currentSemester?.id || '',
      name: '',
      code: '',
      credits: 3,
      instructor: '',
      color: '#641F35',
      notes: '',
      syllabusSummary: '',
      scheduleSlots: [],
    });
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setCourseForm({
      semesterId: c.semesterId,
      name: c.name,
      code: c.code,
      credits: c.credits,
      instructor: c.instructor,
      color: c.color,
      notes: c.notes,
      syllabusSummary: c.syllabusSummary,
      scheduleSlots: c.scheduleSlots,
    });
    setCourseModalOpen(true);
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseForm.name.trim()) return;
    if (editingCourse) {
      updateDb((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.id === editingCourse.id ? { ...c, ...courseForm, name: courseForm.name.trim() } : c
        ),
      }));
      toast('Course updated.', 'success');
    } else {
      const created: Course = {
        id: createId('crs'),
        ...courseForm,
        name: courseForm.name.trim(),
      };
      updateDb((prev) => ({ ...prev, courses: [...prev.courses, created] }));
      toast('Course created.', 'success');
    }
    setCourseModalOpen(false);
  };

  const deleteCourse = async (c: Course) => {
    const ok = await confirm({
      title: 'Delete Course',
      message: `Delete "${c.name}" and its linked assessments?`,
      confirmLabel: 'Delete Course',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      courses: prev.courses.filter((x) => x.id !== c.id),
      assessments: prev.assessments.filter((a) => a.courseId !== c.id),
    }));
    toast('Course removed.', 'info');
  };

  const openNewAssessment = (courseId?: string) => {
    setEditingAssessment(null);
    setAssessForm({
      courseId: courseId || db.courses[0]?.id || '',
      title: '',
      type: 'assignment',
      maxGrade: 100,
      obtainedGrade: '',
      weight: 15,
      dueDate: today,
      dueTime: '23:59',
      status: 'upcoming',
      notes: '',
      reminder: { ...DEFAULT_ACADEMIC_REMINDER },
    });
    setAssessmentModalOpen(true);
  };

  const openEditAssessment = (a: Assessment) => {
    setEditingAssessment(a);
    setAssessForm({
      courseId: a.courseId,
      title: a.title,
      type: a.type,
      maxGrade: a.maxGrade,
      obtainedGrade: a.obtainedGrade !== null ? String(a.obtainedGrade) : '',
      weight: a.weight,
      dueDate: a.dueDate,
      dueTime: a.dueTime || '23:59',
      status: a.status,
      notes: a.notes,
      reminder: a.reminder || { ...DEFAULT_ACADEMIC_REMINDER },
    });
    setAssessmentModalOpen(true);
  };

  useEffect(() => {
    if (!focusedItemId) return;
    const match = db.assessments.find((a) => a.id === focusedItemId);
    if (match) {
      setTab('assessments');
      openEditAssessment(match);
      setFocusedItemId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedItemId, db.assessments]);

  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessForm.title.trim() || !assessForm.courseId) return;
    const obtained =
      assessForm.obtainedGrade.trim() === '' ? null : Number(assessForm.obtainedGrade);
    const computedStatus: AssessmentStatus =
      obtained !== null && !Number.isNaN(obtained) ? 'graded' : assessForm.status;

    if (editingAssessment) {
      updateDb((prev) => ({
        ...prev,
        assessments: prev.assessments.map((a) =>
          a.id === editingAssessment.id
            ? {
                ...a,
                ...assessForm,
                title: assessForm.title.trim(),
                obtainedGrade: obtained,
                status: computedStatus,
              }
            : a
        ),
      }));
      toast('Assessment updated.', 'success');
    } else {
      const created: Assessment = {
        id: createId('as'),
        ...assessForm,
        title: assessForm.title.trim(),
        obtainedGrade: obtained,
        status: computedStatus,
      };
      updateDb((prev) => ({ ...prev, assessments: [...prev.assessments, created] }));
      toast('Assessment added.', 'success');
    }
    setAssessmentModalOpen(false);
  };

  const deleteAssessment = async (a: Assessment) => {
    const ok = await confirm({
      title: 'Delete Assessment',
      message: `Remove "${a.title}"?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({
      ...prev,
      assessments: prev.assessments.filter((x) => x.id !== a.id),
    }));
    toast('Assessment deleted.', 'info');
  };

  const saveGradingScale = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = [...bandsDraft]
      .filter((b) => b.letter.trim())
      .sort((a, b) => b.minPercentage - a.minPercentage);
    if (cleaned.length === 0) return;
    updateDb((prev) => ({
      ...prev,
      gradingScale: {
        ...prev.gradingScale,
        name: scaleDraftName.trim() || 'Custom Scale',
        maxGpa: Math.max(1, Number(scaleDraftMax) || 4.0),
        bands: cleaned,
      },
    }));
    setScaleModalOpen(false);
    toast('Grading scale updated and GPA recalculated.', 'success');
  };

  const handleAddSyllabusTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicForm.title.trim()) return;
    const item: SyllabusTopic = {
      id: createId('top'),
      courseId: topicForm.courseId || db.courses[0]?.id || '',
      title: topicForm.title.trim(),
      chapter: topicForm.chapter.trim() || 'Unit 1',
      itemKind: topicForm.itemKind,
      status: topicForm.status,
      difficulty: topicForm.difficulty,
      estimatedHours: Math.max(0.5, topicForm.estimatedHours),
      completed: topicForm.status === 'completed',
      notes: topicForm.notes.trim(),
    };
    updateDb((prev) => ({ ...prev, syllabusTopics: [...prev.syllabusTopics, item] }));
    setTopicModalOpen(false);
    setTopicForm({
      courseId: '',
      title: '',
      chapter: '',
      itemKind: 'lecture',
      status: 'not_started',
      difficulty: 3,
      estimatedHours: 2,
      notes: '',
    });
    toast('Syllabus item added.', 'success');
  };

  const updateSyllabusTopicStatus = (topicId: string, status: SyllabusStatus) => {
    updateDb((prev) => ({
      ...prev,
      syllabusTopics: prev.syllabusTopics.map((t) =>
        t.id === topicId ? { ...t, status, completed: status === 'completed' } : t
      ),
    }));
  };

  const openLogRevision = (topic: SyllabusTopic) => {
    setRevisionModalTopic(topic);
    setRevDate(today);
    setRevDuration(30);
    setRevNotes('');
  };

  const handleSaveRevision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionModalTopic) return;
    const count = db.revisions.filter((r) => r.topicId === revisionModalTopic.id).length;
    const rec: RevisionRecord = {
      id: createId('rev'),
      topicId: revisionModalTopic.id,
      courseId: revisionModalTopic.courseId,
      revisionNumber: count + 1,
      date: revDate || today,
      durationMinutes: Math.max(5, revDuration),
      notes: revNotes.trim(),
    };
    updateDb((prev) => ({
      ...prev,
      revisions: [rec, ...prev.revisions],
      syllabusTopics: prev.syllabusTopics.map((t) =>
        t.id === revisionModalTopic.id && t.status === 'needs_revision'
          ? { ...t, status: 'completed', completed: true }
          : t
      ),
    }));
    toast(`Logged Revision #${count + 1} for "${revisionModalTopic.title}".`, 'success');
    setRevisionModalTopic(null);
  };

  const saveGpaScenario = () => {
    const label = scenarioName.trim() || `Scenario ${savedScenarios.length + 1}`;
    setSavedScenarios((prev) => [
      {
        id: createId('scen'),
        name: label,
        percentages: { ...simPercentages },
        semGpa: simulatedGpaResult.projectedSemesterGpa,
        cumGpa: simulatedGpaResult.projectedCumulativeGpa,
      },
      ...prev,
    ]);
    setScenarioName('');
    toast(`Saved comparison scenario "${label}".`, 'success');
  };

  const remainingCreditsToDegree = Math.max(
    0,
    (preferences.academicTargetCredits || 120) - cumulativeGpaResult.gradedCredits
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--nexus-text)]">
            Academic Management & Grade Engine
          </h1>
          <p className="text-xs text-[var(--nexus-muted)] mt-0.5 tabular-nums">
            {currentSemester ? currentSemester.name : 'No active semester'} · Cumulative GPA:{' '}
            {cumulativeGpaResult.gpa !== null ? cumulativeGpaResult.gpa.toFixed(2) : '—'} /{' '}
            {db.gradingScale.maxGpa.toFixed(1)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setYearSemModal(true)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-border)] hover:bg-[var(--nexus-surface-subtle)]"
          >
            Years & Semesters
          </button>
          <button
            type="button"
            onClick={openNewCourse}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Course</span>
          </button>
          <button
            type="button"
            onClick={() => openNewAssessment()}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Assessment</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--nexus-surface-subtle)]/55 w-fit max-w-full overflow-x-auto">
        {(
          [
            ['overview', 'Academic Dashboard'],
            ['courses', 'Courses & Schedules'],
            ['syllabus', 'Syllabus & Revisions'],
            ['assessments', 'Assessments & Grades'],
            ['calculator', 'GPA Simulator & Scale'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
              tab === k
                ? 'bg-[var(--nexus-surface)] text-[var(--nexus-text)] shadow-sm'
                : 'text-[var(--nexus-muted)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Academic Dashboard */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4">
              <p className="text-xs text-[var(--nexus-muted)]">Cumulative GPA</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {cumulativeGpaResult.gpa !== null ? cumulativeGpaResult.gpa.toFixed(2) : '—'}
              </p>
              <p className="text-[11px] text-[var(--nexus-muted)] mt-1 tabular-nums">
                Scale max {db.gradingScale.maxGpa.toFixed(2)}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4">
              <p className="text-xs text-[var(--nexus-muted)]">Semester GPA</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {currentSemesterGpaResult?.gpa !== null && currentSemesterGpaResult
                  ? currentSemesterGpaResult.gpa.toFixed(2)
                  : '—'}
              </p>
              <p className="text-[11px] text-[var(--nexus-muted)] mt-1 truncate">
                {currentSemester?.name || 'No active semester'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4">
              <p className="text-xs text-[var(--nexus-muted)]">Registered Credits</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {cumulativeGpaResult.totalCredits}
              </p>
              <p className="text-[11px] text-[var(--nexus-muted)] mt-1 tabular-nums">
                {remainingCreditsToDegree} remaining of {preferences.academicTargetCredits} target
              </p>
            </div>
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4">
              <p className="text-xs text-[var(--nexus-muted)]">Active Courses</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{db.courses.length}</p>
              <p className="text-[11px] text-[var(--nexus-muted)] mt-1 tabular-nums">
                {upcomingAssessments.length} upcoming deadlines
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
              <h2 className="text-base font-semibold mb-3">Course Standing</h2>
              {cumulativeGpaResult.courseSummaries.length === 0 ? (
                <p className="text-xs text-[var(--nexus-muted)] py-8 text-center">
                  Add courses and graded assessments to track weighted course progress.
                </p>
              ) : (
                <div className="space-y-3">
                  {cumulativeGpaResult.courseSummaries.map((cs) => (
                    <div
                      key={cs.course.id}
                      className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/55 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {cs.course.code ? `${cs.course.code} — ` : ''}
                          {cs.course.name}
                        </p>
                        <p className="text-xs text-[var(--nexus-muted)] tabular-nums">
                          {cs.course.credits} credits · {cs.gradedWeight}% of grade weight recorded
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold tabular-nums text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                          {cs.weightedPercentage !== null
                            ? `${cs.weightedPercentage.toFixed(1)}% (${cs.letterGrade})`
                            : 'No grades'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--nexus-accent)]" />
                  <span>Exam & Deadline Countdown</span>
                </h2>
                <span className="text-xs text-[var(--nexus-muted)] tabular-nums">
                  {examCountdowns.length} upcoming
                </span>
              </div>
              {examCountdowns.length === 0 ? (
                <p className="text-xs text-[var(--nexus-muted)] py-8 text-center">
                  No upcoming assignments or exams.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {examCountdowns.slice(0, 6).map((item) => {
                    const urgent = item.daysLeft <= 7;
                    return (
                      <div
                        key={item.assessment.id}
                        className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                          urgent
                            ? 'border-red-300 dark:border-red-900 bg-red-50/55 dark:bg-red-950/25'
                            : 'border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/45'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{item.assessment.title}</p>
                          <p className="text-xs text-[var(--nexus-muted)] capitalize truncate tabular-nums">
                            {item.course ? item.course.code || item.course.name : 'Course'} ·{' '}
                            {item.assessment.type} · Weight {item.assessment.weight}%
                            {item.totalTopics > 0 && ` · ${item.unfinishedPct}% syllabus remaining`}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-xs font-semibold tabular-nums ${
                              urgent
                                ? 'text-red-700 dark:text-red-300'
                                : 'text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]'
                            }`}
                          >
                            {item.daysLeft === 0
                              ? 'Today'
                              : item.daysLeft === 1
                              ? '1 day left'
                              : `${item.daysLeft} days left`}
                          </p>
                          <p className="text-[11px] text-[var(--nexus-muted)] tabular-nums">
                            {formatShortDate(item.assessment.dueDate)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Courses & Weekly Timetable */}
      {tab === 'courses' && (
        <div className="space-y-4">
          {db.semesters.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--nexus-muted)]">Filter Semester:</span>
              <select
                value={selectedSemesterId}
                onChange={(e) => setSelectedSemesterId(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="all">All Semesters</option>
                {db.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeSemesterFilter.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--nexus-border)] bg-[var(--nexus-surface)] py-14 text-center">
              <GraduationCap className="w-8 h-8 mx-auto text-[var(--nexus-muted)]/50 mb-2" />
              <p className="text-sm font-medium">No courses registered yet</p>
              <button
                type="button"
                onClick={openNewCourse}
                className="mt-3 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Add First Course
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeSemesterFilter.map((course) => {
                const sem = db.semesters.find((s) => s.id === course.semesterId);
                return (
                  <div
                    key={course.id}
                    className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: course.color }}
                          />
                          <h3 className="text-base font-semibold truncate">{course.name}</h3>
                        </div>
                        <p className="text-xs text-[var(--nexus-muted)] mt-1 tabular-nums">
                          {course.code || 'No Code'} · {course.credits} Credits ·{' '}
                          {course.instructor || 'Instructor TBD'}
                          {sem ? ` · ${sem.name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCourse(course)}
                          className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-[var(--nexus-text)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCourse(course)}
                          className="p-1.5 rounded-lg text-[var(--nexus-muted)] hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {course.syllabusSummary && (
                      <p className="text-xs text-[var(--nexus-muted)]">{course.syllabusSummary}</p>
                    )}

                    {course.scheduleSlots.length > 0 && (
                      <div className="pt-2 border-t border-[var(--nexus-border)] space-y-1">
                        <p className="text-[11px] font-medium text-[var(--nexus-muted)]">Weekly Sessions</p>
                        {course.scheduleSlots.map((slot) => (
                          <p key={slot.id} className="text-xs tabular-nums">
                            <span className="capitalize font-medium">{slot.kind}</span>:{' '}
                            {DAY_NAMES[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                            {slot.location ? ` (${slot.location})` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2b: Syllabus & Revision Tracker */}
      {tab === 'syllabus' && (
        <div className="space-y-5">
          {/* Semester Syllabus Overview + Revision Alert */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--nexus-accent)]" />
                    <span>Course & Semester Syllabus Progress</span>
                  </h2>
                  <p className="text-xs text-[var(--nexus-muted)] tabular-nums mt-0.5">
                    {syllabusStats.completed} of {syllabusStats.total} syllabus items completed (
                    {syllabusStats.semesterPct}%)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTopicModalOpen(true)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Syllabus Item</span>
                </button>
              </div>

              <div className="h-2 rounded-full bg-[var(--nexus-surface-subtle)]/60 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--nexus-accent)]"
                  style={{ width: `${syllabusStats.semesterPct}%` }}
                />
              </div>

              {syllabusStats.perCourse.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {syllabusStats.perCourse.map(({ course, total, done, pct }) => (
                    <div
                      key={course.id}
                      className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/55 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium truncate">
                          {course.code ? `${course.code} — ` : ''}
                          {course.name}
                        </span>
                        <span className="tabular-nums font-semibold">
                          {done}/{total} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--nexus-border)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: course.color || 'var(--nexus-accent)' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-3">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Revision Queue ({syllabusStats.needsRevisionTopics.length})</span>
              </h2>
              {syllabusStats.needsRevisionTopics.length === 0 ? (
                <p className="text-xs text-[var(--nexus-muted)] py-4">
                  No topics flagged for revision or overdue (7+ days since last revision).
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {syllabusStats.needsRevisionTopics.map((t) => {
                    const crs = db.courses.find((c) => c.id === t.courseId);
                    return (
                      <div
                        key={t.id}
                        className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{t.title}</p>
                          <p className="text-[11px] text-[var(--nexus-muted)] truncate">
                            {crs ? crs.code || crs.name : 'General'} · {t.chapter}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openLogRevision(t)}
                          className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] shrink-0"
                        >
                          Revise
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Filter & Detailed Syllabus + Revision List */}
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={syllabusCourseFilter}
                  onChange={(e) => setSyllabusCourseFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  <option value="all">All Courses</option>
                  {db.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code ? `${c.code} — ${c.name}` : c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={syllabusKindFilter}
                  onChange={(e) => setSyllabusKindFilter(e.target.value as 'all' | SyllabusItemKind)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  <option value="all">All Types</option>
                  <option value="lecture">Lectures</option>
                  <option value="chapter">Chapters</option>
                  <option value="topic">Topics</option>
                  <option value="tutorial">Tutorials</option>
                  <option value="practical">Practical Sessions</option>
                </select>
              </div>
              <span className="text-xs text-[var(--nexus-muted)] tabular-nums">
                Total Revisions Logged: {db.revisions.length}
              </span>
            </div>

            {db.syllabusTopics.filter((t) => {
              if (syllabusCourseFilter !== 'all' && t.courseId !== syllabusCourseFilter) return false;
              if (syllabusKindFilter !== 'all' && (t.itemKind || 'topic') !== syllabusKindFilter) return false;
              return true;
            }).length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--nexus-muted)]">
                No syllabus items match your filter. Add lectures, chapters, tutorials, or practical sessions to track progress and revisions.
              </div>
            ) : (
              <div className="divide-y divide-[var(--nexus-border)]/70">
                {db.syllabusTopics
                  .filter((t) => {
                    if (syllabusCourseFilter !== 'all' && t.courseId !== syllabusCourseFilter) return false;
                    if (syllabusKindFilter !== 'all' && (t.itemKind || 'topic') !== syllabusKindFilter) return false;
                    return true;
                  })
                  .map((topic) => {
                    const crs = db.courses.find((c) => c.id === topic.courseId);
                    const status: SyllabusStatus =
                      topic.status || (topic.completed ? 'completed' : 'not_started');
                    const revs = db.revisions
                      .filter((r) => r.topicId === topic.id)
                      .sort((a, b) => b.date.localeCompare(a.date));
                    const latestRev = revs[0];
                    const daysSinceRev = latestRev ? getDaysRemaining(today, latestRev.date) : null;

                    return (
                      <div
                        key={topic.id}
                        className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateSyllabusTopicStatus(
                                topic.id,
                                status === 'completed' ? 'in_progress' : 'completed'
                              )
                            }
                            className="mt-0.5 shrink-0"
                          >
                            {status === 'completed' ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--nexus-accent)]" />
                            ) : (
                              <Circle className="w-4 h-4 text-[var(--nexus-muted)]" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                status === 'completed' ? 'line-through text-[var(--nexus-muted)]' : ''
                              }`}
                            >
                              {topic.title}
                            </p>
                            <p className="text-xs text-[var(--nexus-muted)] tabular-nums mt-0.5">
                              {crs ? crs.code || crs.name : 'General'} ·{' '}
                              <span className="capitalize">{topic.itemKind || 'topic'}</span> ·{' '}
                              {topic.chapter} · {topic.estimatedHours}h est. · Difficulty{' '}
                              {topic.difficulty}/5
                            </p>
                            {revs.length > 0 && (
                              <p className="text-[11px] text-[var(--nexus-accent-soft)] mt-1 tabular-nums">
                                Revisions: {revs.length} logged (
                                {revs
                                  .slice(0, 3)
                                  .map(
                                    (r) =>
                                      `#${r.revisionNumber} on ${formatShortDate(r.date)} (${r.durationMinutes}m)`
                                  )
                                  .join(', ')}
                                )
                                {daysSinceRev !== null && daysSinceRev >= 7 && (
                                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                                    {' '}
                                    · {daysSinceRev}d ago (needs review)
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={status}
                            onChange={(e) =>
                              updateSyllabusTopicStatus(topic.id, e.target.value as SyllabusStatus)
                            }
                            className="px-2.5 py-1 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                          >
                            <option value="not_started">Not Started</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="needs_revision">Needs Revision</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => openLogRevision(topic)}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-[var(--nexus-accent)]/40 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:bg-[var(--nexus-surface-subtle)] whitespace-nowrap"
                          >
                            Log Rev #{revs.length + 1}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateDb((prev) => ({
                                ...prev,
                                syllabusTopics: prev.syllabusTopics.filter((x) => x.id !== topic.id),
                                revisions: prev.revisions.filter((r) => r.topicId !== topic.id),
                              }))
                            }
                            className="p-1.5 text-[var(--nexus-muted)] hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Assessments */}
      {tab === 'assessments' && (
        <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] overflow-x-auto">
          {db.assessments.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--nexus-muted)]">
              No assessments added yet. Add assignments, quizzes, midterms, finals, or projects.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[var(--nexus-border)] text-xs text-[var(--nexus-muted)]">
                  <th className="py-3 px-4 font-medium">Assessment</th>
                  <th className="py-3 px-4 font-medium">Course</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Due Date</th>
                  <th className="py-3 px-4 font-medium text-right">Weight</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nexus-border)]/60 text-xs">
                {db.assessments.map((a) => {
                  const crs = db.courses.find((c) => c.id === a.courseId);
                  return (
                    <tr key={a.id} className="hover:bg-[var(--nexus-surface-subtle)]/35/40">
                      <td className="py-3 px-4 font-medium">{a.title}</td>
                      <td className="py-3 px-4 text-[var(--nexus-muted)]">
                        {crs ? crs.code || crs.name : '—'}
                      </td>
                      <td className="py-3 px-4 capitalize">{a.type}</td>
                      <td className="py-3 px-4 tabular-nums">{formatShortDate(a.dueDate)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{a.weight}%</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium">
                        {a.obtainedGrade !== null ? `${a.obtainedGrade} / ${a.maxGrade}` : `— / ${a.maxGrade}`}
                      </td>
                      <td className="py-3 px-4 capitalize">{a.status.replace('_', ' ')}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditAssessment(a)}
                          className="p-1 text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] mr-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAssessment(a)}
                          className="p-1 text-[var(--nexus-muted)] hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 4: Configurable Grade Calculator & GPA Engine */}
      {tab === 'calculator' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[var(--nexus-accent)]" />
                <span>Grading Scale: {db.gradingScale.name}</span>
              </h2>
              <p className="text-xs text-[var(--nexus-muted)] mt-0.5 tabular-nums">
                Max GPA: {db.gradingScale.maxGpa.toFixed(2)} ·{' '}
                {db.gradingScale.bands
                  .slice(0, 5)
                  .map((b) => `${b.letter} ≥ ${b.minPercentage}% (${b.gradePoints})`)
                  .join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setScaleDraftName(db.gradingScale.name);
                setScaleDraftMax(db.gradingScale.maxGpa);
                setBandsDraft(db.gradingScale.bands);
                setScaleModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--nexus-accent)] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] inline-flex items-center gap-1.5 shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Edit Grading Scale</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Step-by-step Credit-Weighted Calculation Explanation */}
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-3">
              <h3 className="text-sm font-semibold">Credit-Hour Weighted GPA Breakdown</h3>
              <div className="space-y-2 text-xs text-[var(--nexus-muted)] tabular-nums">
                {cumulativeGpaResult.explanation.map((line, i) => (
                  <p key={i} className={i === cumulativeGpaResult.explanation.length - 1 ? 'font-semibold text-[var(--nexus-text)] pt-2 border-t border-[var(--nexus-border)]' : ''}>
                    {line}
                  </p>
                ))}
              </div>
            </div>

            {/* Target GPA Scenario Simulator */}
            <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
              <h3 className="text-sm font-semibold">Target GPA Scenario Calculator</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Target Cum. GPA</label>
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    max={db.gradingScale.maxGpa}
                    value={desiredCumGpa}
                    onChange={(e) => setDesiredCumGpa(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Upcoming Credits</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={upcomingCredits}
                    onChange={(e) => setUpcomingCredits(Number(e.target.value) || 1)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Degree Target Cr.</label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={preferences.academicTargetCredits}
                    onChange={(e) =>
                      updatePreferences({ academicTargetCredits: Number(e.target.value) || 120 })
                    }
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                  />
                </div>
              </div>

              <div
                className={`p-3.5 rounded-lg border text-xs ${
                  targetScenario.feasible
                    ? 'bg-[var(--nexus-surface-subtle)]/70 border-[var(--nexus-border)]'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                }`}
              >
                <p className="font-semibold text-sm tabular-nums">
                  Required Upcoming GPA:{' '}
                  {targetScenario.requiredGpa !== null ? targetScenario.requiredGpa.toFixed(2) : '—'}
                </p>
                <p className="mt-1 text-[var(--nexus-muted)]">{targetScenario.message}</p>
              </div>
            </div>
          </div>

          {/* Non-Destructive GPA Simulator & Scenario Comparison */}
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--nexus-border)]">
              <div>
                <h3 className="text-base font-semibold">What-If GPA Simulator (Non-Destructive)</h3>
                <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
                  Adjust expected course grades to project semester and cumulative GPA without changing saved grades.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSimPercentages({})}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60">
                <p className="text-[11px] text-[var(--nexus-muted)]">Actual Semester GPA</p>
                <p className="text-lg font-semibold tabular-nums">
                  {currentSemesterGpaResult?.gpa !== null && currentSemesterGpaResult
                    ? currentSemesterGpaResult.gpa.toFixed(2)
                    : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60 border border-[var(--nexus-accent)]/30">
                <p className="text-[11px] text-[var(--nexus-muted)]">Projected Semester GPA</p>
                <p className="text-lg font-semibold tabular-nums text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                  {simulatedGpaResult.projectedSemesterGpa !== null
                    ? simulatedGpaResult.projectedSemesterGpa.toFixed(2)
                    : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60">
                <p className="text-[11px] text-[var(--nexus-muted)]">Actual Cumulative GPA</p>
                <p className="text-lg font-semibold tabular-nums">
                  {cumulativeGpaResult.gpa !== null ? cumulativeGpaResult.gpa.toFixed(2) : '—'}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60 border border-[var(--nexus-accent)]/30">
                <p className="text-[11px] text-[var(--nexus-muted)]">Projected Cumulative GPA</p>
                <p className="text-lg font-semibold tabular-nums text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]">
                  {simulatedGpaResult.projectedCumulativeGpa !== null
                    ? simulatedGpaResult.projectedCumulativeGpa.toFixed(2)
                    : '—'}
                </p>
              </div>
            </div>

            {db.courses.length === 0 ? (
              <p className="text-xs text-[var(--nexus-muted)] py-4 text-center">
                Add courses first to simulate expected grades.
              </p>
            ) : (
              <div className="space-y-2.5">
                {db.courses.map((course) => {
                  const actual = cumulativeGpaResult.courseSummaries.find(
                    (s) => s.course.id === course.id
                  );
                  const currentPct =
                    simPercentages[course.id] ??
                    (actual?.weightedPercentage !== null && actual?.weightedPercentage !== undefined
                      ? Math.round(actual.weightedPercentage)
                      : 85);
                  const simEntry = simulatedGpaResult.courseBreakdown.find(
                    (b) => b.course.id === course.id
                  );
                  return (
                    <div
                      key={course.id}
                      className="p-3 rounded-lg border border-[var(--nexus-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">
                          {course.code ? `${course.code} — ` : ''}
                          {course.name}
                        </p>
                        <p className="text-[11px] text-[var(--nexus-muted)] tabular-nums">
                          {course.credits} credits · Actual:{' '}
                          {actual?.weightedPercentage !== null && actual?.weightedPercentage !== undefined
                            ? `${actual.weightedPercentage.toFixed(1)}% (${actual.letterGrade})`
                            : 'No grades yet'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={currentPct}
                          onChange={(e) =>
                            setSimPercentages((prev) => ({
                              ...prev,
                              [course.id]: Number(e.target.value),
                            }))
                          }
                          className="w-28 accent-[var(--nexus-accent)]"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={currentPct}
                          onChange={(e) =>
                            setSimPercentages((prev) => ({
                              ...prev,
                              [course.id]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-16 px-2 py-1 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums text-right"
                        />
                        <span className="w-16 text-xs font-semibold text-right tabular-nums">
                          {simEntry ? `${simEntry.letter} (${simEntry.gradePoints.toFixed(1)})` : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Save & Compare Scenarios */}
            <div className="pt-3 border-t border-[var(--nexus-border)] space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                  placeholder="Scenario name (e.g., Target Finals, Conservative)"
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
                <button
                  type="button"
                  onClick={saveGpaScenario}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
                >
                  Save Scenario for Comparison
                </button>
              </div>

              {savedScenarios.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {savedScenarios.map((sc) => (
                    <div
                      key={sc.id}
                      className="p-3 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/50 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold">{sc.name}</p>
                        <p className="text-[11px] text-[var(--nexus-muted)] tabular-nums">
                          Sem: {sc.semGpa !== null ? sc.semGpa.toFixed(2) : '—'} · Cum:{' '}
                          {sc.cumGpa !== null ? sc.cumGpa.toFixed(2) : '—'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSimPercentages(sc.percentages)}
                          className="text-[11px] text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSavedScenarios((prev) => prev.filter((x) => x.id !== sc.id))
                          }
                          className="text-[11px] text-[var(--nexus-muted)] hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Years & Semesters Modal */}
      <Modal
        open={yearSemModal}
        onClose={() => setYearSemModal(false)}
        title="Academic Years & Semesters"
      >
        <div className="space-y-5">
          <form onSubmit={handleAddYear} className="flex gap-2">
            <input
              type="text"
              value={newYearName}
              onChange={(e) => setNewYearName(e.target.value)}
              placeholder="Academic Year (e.g., 2026–2027)"
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Add Year
            </button>
          </form>

          <form
            onSubmit={handleAddSemester}
            className="p-3.5 rounded-lg bg-[var(--nexus-surface-subtle)]/60 space-y-3"
          >
            <p className="text-xs font-semibold">Add Semester</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newSemName}
                onChange={(e) => setNewSemName(e.target.value)}
                placeholder="e.g., Spring 2027"
                className="px-2.5 py-2 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <select
                value={newSemYearId}
                onChange={(e) => setNewSemYearId(e.target.value)}
                className="px-2.5 py-2 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">Select Year</option>
                {db.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newSemStart}
                onChange={(e) => setNewSemStart(e.target.value)}
                className="px-2.5 py-2 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <input
                type="date"
                value={newSemEnd}
                onChange={(e) => setNewSemEnd(e.target.value)}
                className="px-2.5 py-2 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Add Semester
            </button>
          </form>

          <div className="space-y-2">
            {db.semesters.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg border border-[var(--nexus-border)] flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-[var(--nexus-muted)] tabular-nums">
                    {s.startDate} to {s.endDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAsCurrentSemester(s.id)}
                  className={`px-2.5 py-1 rounded ${
                    s.isCurrent
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                      : 'border border-[var(--nexus-border)]'
                  }`}
                >
                  {s.isCurrent ? 'Active' : 'Set Active'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Course Modal */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Edit Course' : 'Add Course'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Course Name *</label>
              <input
                type="text"
                required
                value={courseForm.name}
                onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Code</label>
              <input
                type="text"
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                placeholder="CS 204"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Credits</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={12}
                value={courseForm.credits}
                onChange={(e) => setCourseForm({ ...courseForm, credits: Number(e.target.value) || 3 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Semester</label>
              <select
                value={courseForm.semesterId}
                onChange={(e) => setCourseForm({ ...courseForm, semesterId: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">Unassigned</option>
                {db.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Instructor</label>
              <input
                type="text"
                value={courseForm.instructor}
                onChange={(e) => setCourseForm({ ...courseForm, instructor: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Color</label>
              <input
                type="color"
                value={courseForm.color}
                onChange={(e) => setCourseForm({ ...courseForm, color: e.target.value })}
                className="w-full h-9 p-1 rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Syllabus Overview</label>
            <input
              type="text"
              value={courseForm.syllabusSummary}
              onChange={(e) => setCourseForm({ ...courseForm, syllabusSummary: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          {/* Weekly Lecture / Tutorial / Practical Slots */}
          <div className="p-3 rounded-lg bg-[var(--nexus-surface-subtle)]/60 space-y-2">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Weekly Lectures, Tutorials & Practicals
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <select
                value={newSlot.kind}
                onChange={(e) => setNewSlot({ ...newSlot, kind: e.target.value as ClassSessionKind })}
                className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="lecture">Lecture</option>
                <option value="tutorial">Tutorial</option>
                <option value="practical">Practical</option>
              </select>
              <select
                value={newSlot.dayOfWeek}
                onChange={(e) => setNewSlot({ ...newSlot, dayOfWeek: Number(e.target.value) })}
                className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                {DAY_NAMES.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="time"
                value={newSlot.startTime}
                onChange={(e) => setNewSlot({ ...newSlot, startTime: e.target.value })}
                className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <input
                type="time"
                value={newSlot.endTime}
                onChange={(e) => setNewSlot({ ...newSlot, endTime: e.target.value })}
                className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <button
                type="button"
                onClick={() =>
                  setCourseForm({
                    ...courseForm,
                    scheduleSlots: [...courseForm.scheduleSlots, { ...newSlot, id: createId('sl') }],
                  })
                }
                className="px-2.5 py-1.5 text-xs font-medium rounded bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Add Slot
              </button>
            </div>
            {courseForm.scheduleSlots.map((sl) => (
              <div key={sl.id} className="flex items-center justify-between text-xs py-1">
                <span className="capitalize">
                  {sl.kind} · {DAY_NAMES[sl.dayOfWeek]} {sl.startTime}–{sl.endTime}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCourseForm({
                      ...courseForm,
                      scheduleSlots: courseForm.scheduleSlots.filter((x) => x.id !== sl.id),
                    })
                  }
                  className="text-red-700"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Save Course
            </button>
          </div>
        </form>
      </Modal>

      {/* Assessment Modal */}
      <Modal
        open={assessmentModalOpen}
        onClose={() => setAssessmentModalOpen(false)}
        title={editingAssessment ? 'Edit Assessment' : 'Add Assessment'}
      >
        <form onSubmit={handleSaveAssessment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Course *</label>
              <select
                required
                value={assessForm.courseId}
                onChange={(e) => setAssessForm({ ...assessForm, courseId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">Select Course</option>
                {db.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} — ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <select
                value={assessForm.type}
                onChange={(e) => setAssessForm({ ...assessForm, type: e.target.value as AssessmentType })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="assignment">Assignment</option>
                <option value="quiz">Quiz</option>
                <option value="midterm">Midterm Exam</option>
                <option value="oral">Oral Exam</option>
                <option value="practical">Practical Exam</option>
                <option value="final">Final Exam</option>
                <option value="project">Project</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Title *</label>
            <input
              type="text"
              required
              value={assessForm.title}
              onChange={(e) => setAssessForm({ ...assessForm, title: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Max Grade</label>
              <input
                type="number"
                min={1}
                step="any"
                value={assessForm.maxGrade}
                onChange={(e) => setAssessForm({ ...assessForm, maxGrade: Number(e.target.value) || 100 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Obtained (optional)</label>
              <input
                type="number"
                step="any"
                min={0}
                value={assessForm.obtainedGrade}
                onChange={(e) => setAssessForm({ ...assessForm, obtainedGrade: e.target.value })}
                placeholder="Pending"
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Weight (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={assessForm.weight}
                onChange={(e) => setAssessForm({ ...assessForm, weight: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Due Date</label>
              <input
                type="date"
                value={assessForm.dueDate}
                onChange={(e) => setAssessForm({ ...assessForm, dueDate: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Time</label>
              <input
                type="time"
                value={assessForm.dueTime}
                onChange={(e) => setAssessForm({ ...assessForm, dueTime: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select
                value={assessForm.status}
                onChange={(e) => setAssessForm({ ...assessForm, status: e.target.value as AssessmentStatus })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="upcoming">Upcoming</option>
                <option value="in_progress">In Progress</option>
                <option value="submitted">Submitted</option>
                <option value="graded">Graded</option>
              </select>
            </div>
          </div>

          <AcademicReminderEditor
            value={assessForm.reminder}
            onChange={(nextReminder) => setAssessForm({ ...assessForm, reminder: nextReminder })}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssessmentModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Save Assessment
            </button>
          </div>
        </form>
      </Modal>

      {/* Configurable Grading Scale Modal */}
      <Modal
        open={scaleModalOpen}
        onClose={() => setScaleModalOpen(false)}
        title="Configure Grading Scale & GPA Rules"
        subtitle="Customize letter thresholds and grade-point weights for your institution."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={saveGradingScale} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Scale Name</label>
              <input
                type="text"
                value={scaleDraftName}
                onChange={(e) => setScaleDraftName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Maximum GPA</label>
              <input
                type="number"
                step="0.1"
                min={1}
                max={10}
                value={scaleDraftMax}
                onChange={(e) => setScaleDraftMax(Number(e.target.value) || 4.0)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            <div className="grid grid-cols-4 gap-2 text-[11px] font-medium text-[var(--nexus-muted)]">
              <span>Letter</span>
              <span>Min %</span>
              <span>Grade Pts</span>
              <span></span>
            </div>
            {bandsDraft.map((band, idx) => (
              <div key={band.id} className="grid grid-cols-4 gap-2 items-center">
                <input
                  type="text"
                  value={band.letter}
                  onChange={(e) =>
                    setBandsDraft(
                      bandsDraft.map((b, i) => (i === idx ? { ...b, letter: e.target.value } : b))
                    )
                  }
                  className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
                <input
                  type="number"
                  step="0.5"
                  value={band.minPercentage}
                  onChange={(e) =>
                    setBandsDraft(
                      bandsDraft.map((b, i) =>
                        i === idx ? { ...b, minPercentage: Number(e.target.value) } : b
                      )
                    )
                  }
                  className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
                <input
                  type="number"
                  step="0.05"
                  value={band.gradePoints}
                  onChange={(e) =>
                    setBandsDraft(
                      bandsDraft.map((b, i) =>
                        i === idx ? { ...b, gradePoints: Number(e.target.value) } : b
                      )
                    )
                  }
                  className="px-2 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setBandsDraft(bandsDraft.filter((_, i) => i !== idx))}
                  className="text-xs text-red-700 hover:underline text-left"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setBandsDraft([
                ...bandsDraft,
                { id: createId('b'), letter: 'B', minPercentage: 70, gradePoints: 3.0 },
              ])
            }
            className="text-xs font-medium text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)] hover:underline"
          >
            + Add Grade Band
          </button>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--nexus-border)]">
              <button
                type="button"
                onClick={() => setScaleModalOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Apply Scale
              </button>
            </div>
          </form>
        </Modal>

      {/* Add Syllabus Item Modal */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title="Add Syllabus Item"
      >
        <form onSubmit={handleAddSyllabusTopic} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Course</label>
              <select
                value={topicForm.courseId}
                onChange={(e) => setTopicForm({ ...topicForm, courseId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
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
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={topicForm.itemKind}
                onChange={(e) =>
                  setTopicForm({ ...topicForm, itemKind: e.target.value as SyllabusItemKind })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="lecture">Lecture</option>
                <option value="chapter">Chapter</option>
                <option value="topic">Topic</option>
                <option value="tutorial">Tutorial</option>
                <option value="practical">Practical Session</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Title *</label>
            <input
              type="text"
              required
              value={topicForm.title}
              onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
              placeholder="e.g., Lecture 8: Dynamic Programming"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Chapter / Module</label>
              <input
                type="text"
                value={topicForm.chapter}
                onChange={(e) => setTopicForm({ ...topicForm, chapter: e.target.value })}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select
                value={topicForm.status}
                onChange={(e) =>
                  setTopicForm({ ...topicForm, status: e.target.value as SyllabusStatus })
                }
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="needs_revision">Needs Revision</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Est. Hours</label>
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={20}
                value={topicForm.estimatedHours}
                onChange={(e) =>
                  setTopicForm({ ...topicForm, estimatedHours: Number(e.target.value) || 1 })
                }
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTopicModalOpen(false)}
              className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Save Syllabus Item
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Revision Modal */}
      <Modal
        open={!!revisionModalTopic}
        onClose={() => setRevisionModalTopic(null)}
        title={
          revisionModalTopic
            ? `Log Revision #${
                db.revisions.filter((r) => r.topicId === revisionModalTopic.id).length + 1
              }`
            : 'Log Revision'
        }
        subtitle={revisionModalTopic?.title}
      >
        <form onSubmit={handleSaveRevision} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Revision Date</label>
              <input
                type="date"
                required
                value={revDate}
                onChange={(e) => setRevDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (minutes)</label>
              <input
                type="number"
                min={5}
                max={300}
                value={revDuration}
                onChange={(e) => setRevDuration(Number(e.target.value) || 30)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <textarea
              rows={2}
              value={revNotes}
              onChange={(e) => setRevNotes(e.target.value)}
              placeholder="What was reviewed or needs extra focus next time?"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRevisionModalTopic(null)}
              className="px-4 py-2 text-xs rounded-lg border border-[var(--nexus-border)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
            >
              Save Revision
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
