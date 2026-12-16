export type NavSection =
  | 'overview'
  | 'tasks'
  | 'calendar'
  | 'timeline'
  | 'study'
  | 'academics'
  | 'focus'
  | 'habits'
  | 'worship'
  | 'notes'
  | 'goals'
  | 'analytics'
  | 'settings';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'completed';

export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskReminderConfig {
  enabled: boolean;
  atScheduledTime: boolean;
  beforeStartMinutes: number | null;
  beforeDeadlineMinutes: number | null;
  customMinutesBefore?: number[];
  customDateTime?: string; // YYYY-MM-DDTHH:mm
  recurringReminders?: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  category: string;
  project: string;
  priority: Priority;
  status?: TaskStatus;
  isQuickTodo?: boolean;
  startDate: string; // YYYY-MM-DD or ''
  startTime?: string; // HH:mm or ''
  dueDate: string; // YYYY-MM-DD or ''
  dueTime: string; // HH:mm or ''
  estimatedMinutes: number;
  tags: string[];
  subtasks: Subtask[];
  recurrence: RecurrenceType;
  completed: boolean;
  completedAt: string | null;
  notes: string;
  linkedCourseId?: string;
  isUrgent?: boolean;
  isImportant?: boolean;
  reminder?: TaskReminderConfig;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface AcademicYear {
  id: string;
  name: string; // e.g., "2026–2027"
  isCurrent: boolean;
  isSample?: boolean;
}

export interface Semester {
  id: string;
  yearId: string;
  name: string; // e.g., "Fall 2026"
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isSample?: boolean;
}

export type ClassSessionKind = 'lecture' | 'tutorial' | 'practical';

export interface CourseScheduleSlot {
  id: string;
  kind: ClassSessionKind;
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
}

export type SyllabusItemKind = 'lecture' | 'chapter' | 'topic' | 'tutorial' | 'practical';
export type SyllabusStatus = 'not_started' | 'in_progress' | 'completed' | 'needs_revision';

export interface SyllabusTopic {
  id: string;
  courseId: string;
  title: string;
  chapter: string;
  itemKind?: SyllabusItemKind;
  status?: SyllabusStatus;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedHours: number;
  completed: boolean;
  notes: string;
  isSample?: boolean;
}

export interface RevisionRecord {
  id: string;
  topicId: string;
  courseId: string;
  revisionNumber: number;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  notes: string;
  isSample?: boolean;
}

export type GoalTimeframe = 'daily' | 'weekly' | 'monthly' | 'semester' | 'long_term';
export type GoalCategory = 'Academic' | 'Personal' | 'Spiritual' | 'Health' | 'Career';

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface GoalItem {
  id: string;
  title: string;
  description: string;
  category: GoalCategory;
  timeframe: GoalTimeframe;
  startDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  milestones: GoalMilestone[];
  linkedTaskIds: string[];
  linkedHabitIds: string[];
  manualProgress?: number;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  isSample?: boolean;
}

export interface Course {
  id: string;
  semesterId: string;
  name: string;
  code: string;
  credits: number;
  instructor: string;
  color: string;
  notes: string;
  syllabusSummary: string;
  scheduleSlots: CourseScheduleSlot[];
  targetGrade?: number;
  isSample?: boolean;
}

export type AssessmentType =
  | 'assignment'
  | 'quiz'
  | 'midterm'
  | 'oral'
  | 'practical'
  | 'final'
  | 'project';

export type AssessmentStatus = 'upcoming' | 'in_progress' | 'submitted' | 'graded';

export interface AcademicReminderConfig {
  enabled: boolean;
  daysBefore: number[]; // e.g., [7, 5, 3, 1, 0]
  eventDayTime?: string; // HH:mm, e.g. "08:30"
  customMinutesBefore?: number[];
  customDateTimes?: string[]; // YYYY-MM-DDTHH:mm
}

export interface Assessment {
  id: string;
  courseId: string;
  title: string;
  type: AssessmentType;
  maxGrade: number;
  obtainedGrade: number | null;
  weight: number; // percentage 0-100
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  status: AssessmentStatus;
  notes: string;
  reminder?: AcademicReminderConfig;
  isSample?: boolean;
}

export interface GradeBand {
  id: string;
  letter: string;
  minPercentage: number;
  gradePoints: number;
}

export interface GradingScaleConfig {
  id: string;
  name: string;
  maxGpa: number;
  bands: GradeBand[];
}

export type StudyMethod =
  | 'Active Recall'
  | 'Practice Problems'
  | 'Pomodoro Reading'
  | 'Concept Mapping'
  | 'Spaced Repetition'
  | 'Past Papers'
  | 'Lab Preparation';

export interface StudySession {
  id: string;
  courseId: string;
  subjectName: string;
  topic: string;
  chapter: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  priority: Priority;
  method: StudyMethod;
  completed: boolean;
  completedAt: string | null;
  notes: string;
  isRevision: boolean;
  schedulerReason?: string;
  isSample?: boolean;
}

export interface FocusSessionRecord {
  id: string;
  preset: 'pomodoro' | 'extended' | 'deep' | 'custom';
  durationMinutes: number;
  actualMinutes: number;
  mode: 'focus' | 'break';
  linkedTaskId?: string;
  linkedCourseId?: string;
  linkedProject?: string;
  notes: string;
  completedAt: string;
  date: string; // YYYY-MM-DD
  isSample?: boolean;
}

export type HabitFrequency = 'daily' | 'weekly' | 'custom_days';

export interface Habit {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  frequency: HabitFrequency;
  selectedDays: number[]; // 0..6 (Sun..Sat)
  targetPerWeek: number;
  startDate: string; // YYYY-MM-DD
  reminderTime: string; // HH:mm or ''
  color: string;
  createdAt: string;
  isSample?: boolean;
}

export interface HabitLog {
  id: string; // `${habitId}_${date}`
  habitId: string;
  date: string; // YYYY-MM-DD
  completed: boolean;
}

export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type PrayerStatus = 'none' | 'on_time' | 'later' | 'completed';

export interface SpiritualGoal {
  id: string;
  title: string;
  targetCount: number;
  unit: string;
  currentCount: number;
  isSample?: boolean;
}

export interface WorshipDayLog {
  date: string; // YYYY-MM-DD (primary key)
  prayers: Record<PrayerName, PrayerStatus>;
  morningAdhkar: boolean;
  eveningAdhkar: boolean;
  dhikrCount: number;
  dhikrPhrase: string;
  sunnahPrayers: {
    duha: boolean;
    rawatib: boolean;
    witr: boolean;
    qiyam: boolean;
  };
  fasting: boolean;
  goalChecks: Record<string, boolean>;
  notes: string;
  isSample?: boolean;
}

export interface QuranLog {
  id: string;
  date: string; // YYYY-MM-DD
  surahNumber: number;
  surahName: string;
  fromPage: number;
  toPage: number;
  pagesRead: number;
  notes: string;
  createdAt: string;
  isSample?: boolean;
}

export type NoteType = 'quick' | 'academic' | 'personal' | 'journal';

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  type: NoteType;
  folder: string;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  checklist: Subtask[];
  linkedTaskId?: string;
  linkedCourseId?: string;
  linkedStudySessionId?: string;
  linkedProject?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export type CalendarEventType =
  | 'personal'
  | 'exam'
  | 'lecture'
  | 'practical'
  | 'study'
  | 'custom';

export interface EventReminderConfig {
  enabled: boolean;
  offsetsMinutes: number[]; // e.g., [0, 15, 60, 1440]
  customDateTimes?: string[]; // YYYY-MM-DDTHH:mm
}

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  description: string;
  color: string;
  linkedCourseId?: string;
  reminder?: EventReminderConfig;
  isSample?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'task' | 'study' | 'exam' | 'habit' | 'event' | 'worship' | 'system';
  createdAt: string;
  read: boolean;
  dismissed: boolean;
  targetSection?: NavSection;
  targetItemId?: string;
  sourceKey?: string;
  sourceType?: 'task' | 'assessment' | 'event' | 'focus' | 'system';
  deliveredAt?: string;
}

export interface WidgetPreferences {
  layout: 'compact' | 'expanded';
  themeId: ColorThemeId | 'follow_app';
  themeMode: 'light' | 'dark' | 'follow_app';
  showProgressPct: boolean;
  showNextTask: boolean;
  showAcademicEvent: boolean;
  showQuickActions: boolean;
}

export interface DashboardWidgetConfig {
  id: string;
  type:
    | 'daily_progress'
    | 'todays_schedule'
    | 'todays_tasks'
    | 'upcoming_deadlines'
    | 'study_overview'
    | 'focus_overview'
    | 'academic_progress'
    | 'exam_countdown'
    | 'goal_progress'
    | 'worship_overview'
    | 'habit_overview'
    | 'weekly_productivity'
    | 'monthly_productivity'
    | 'quick_actions';
  title: string;
  visible: boolean;
  size: 'half' | 'full';
  appearance: 'ivory' | 'cream' | 'bordered';
  order: number;
}

export interface SchedulerPreferences {
  workStart: string; // "08:00"
  workEnd: string; // "22:00"
  preferredStudyPeriod: 'morning' | 'afternoon' | 'evening' | 'balanced';
  maxDailyStudyHours: number;
  sessionMinutes: number;
  breakMinutes: number;
  bufferMinutes: number;
}

export interface ReminderPreferences {
  enabled: boolean;
  browserNotifications: boolean;
  leadMinutes: number;
  taskReminders: boolean;
  studyReminders: boolean;
  examReminders: boolean;
  habitReminders: boolean;
  eventReminders: boolean;
  worshipReminders: boolean;
  prayerReminderNote: string;
}

export type ColorThemeId =
  | 'burgundy_ivory'
  | 'monochrome'
  | 'forest_sage'
  | 'midnight_blue'
  | 'mocha_sand';

export interface UserPreferences {
  theme: 'light' | 'dark';
  colorTheme?: ColorThemeId;
  accentColor: '#641F35' | '#7C2D12' | '#1E3A5F' | '#2D4F3E' | '#4A304D';
  fontFamily: 'Manrope' | 'DM Sans' | 'Plus Jakarta Sans';
  density: 'comfortable' | 'compact';
  userName: string;
  userRole: string;
  dailyGoal: string;
  quranDailyGoalPages: number;
  academicTargetCredits: number;
  sidebarCollapsed: boolean;
  lastBackupAt?: string | null;
  backupReminderDays?: number; // 0 = off, 7, 14, 30
}

export interface BackupSnapshot {
  id: string;
  label: string;
  createdAt: string;
  payload: NexusExportData;
}

export interface NexusDatabase {
  tasks: TaskItem[];
  categories: string[];
  habitCategories: string[];
  projects: string[];
  academicYears: AcademicYear[];
  semesters: Semester[];
  courses: Course[];
  syllabusTopics: SyllabusTopic[];
  revisions: RevisionRecord[];
  assessments: Assessment[];
  gradingScale: GradingScaleConfig;
  studySessions: StudySession[];
  focusSessions: FocusSessionRecord[];
  habits: Habit[];
  habitLogs: HabitLog[];
  worshipLogs: WorshipDayLog[];
  spiritualGoals: SpiritualGoal[];
  quranLogs: QuranLog[];
  notes: NoteItem[];
  noteFolders: string[];
  calendarEvents: CalendarEvent[];
  goals: GoalItem[];
  notifications: AppNotification[];
  dashboardWidgets: DashboardWidgetConfig[];
  backups: BackupSnapshot[];
}

export interface NexusExportData {
  version: number;
  app: 'NEXUS';
  exportedAt: string;
  database: Omit<NexusDatabase, 'backups'>;
  preferences: UserPreferences;
  schedulerPrefs: SchedulerPreferences;
  reminderPrefs: ReminderPreferences;
}
