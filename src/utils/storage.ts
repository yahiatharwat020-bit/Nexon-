import {
  DashboardWidgetConfig,
  GradingScaleConfig,
  NexusDatabase,
  NexusExportData,
  ReminderPreferences,
  SchedulerPreferences,
  UserPreferences,
} from '../types/nexus';

const DB_NAME = 'nexus_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'nexus_state';
const DB_KEY = 'primary_database';

const PREFS_KEY = 'nexus_user_preferences';
const SCHEDULER_KEY = 'nexus_scheduler_preferences';
const REMINDER_KEY = 'nexus_reminder_preferences';

export const DEFAULT_GRADING_SCALE: GradingScaleConfig = {
  id: 'standard_4_0',
  name: 'Standard 4.0 Scale (Editable)',
  maxGpa: 4.0,
  bands: [
    { id: 'b1', letter: 'A+', minPercentage: 95, gradePoints: 4.0 },
    { id: 'b2', letter: 'A', minPercentage: 90, gradePoints: 4.0 },
    { id: 'b3', letter: 'A-', minPercentage: 85, gradePoints: 3.7 },
    { id: 'b4', letter: 'B+', minPercentage: 80, gradePoints: 3.3 },
    { id: 'b5', letter: 'B', minPercentage: 75, gradePoints: 3.0 },
    { id: 'b6', letter: 'B-', minPercentage: 70, gradePoints: 2.7 },
    { id: 'b7', letter: 'C+', minPercentage: 65, gradePoints: 2.3 },
    { id: 'b8', letter: 'C', minPercentage: 60, gradePoints: 2.0 },
    { id: 'b9', letter: 'D', minPercentage: 50, gradePoints: 1.0 },
    { id: 'b10', letter: 'F', minPercentage: 0, gradePoints: 0.0 },
  ],
};

export const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'w_progress', type: 'daily_progress', title: 'Daily Progress', visible: true, size: 'full', appearance: 'cream', order: 0 },
  { id: 'w_quick_actions', type: 'quick_actions', title: 'Quick Actions', visible: true, size: 'full', appearance: 'ivory', order: 1 },
  { id: 'w_schedule', type: 'todays_schedule', title: "Today's Schedule", visible: true, size: 'half', appearance: 'cream', order: 2 },
  { id: 'w_tasks', type: 'todays_tasks', title: "Today's Tasks", visible: true, size: 'half', appearance: 'cream', order: 3 },
  { id: 'w_deadlines', type: 'upcoming_deadlines', title: 'Upcoming Deadlines', visible: true, size: 'half', appearance: 'cream', order: 4 },
  { id: 'w_exams', type: 'exam_countdown', title: 'Upcoming Exam Countdown', visible: true, size: 'half', appearance: 'ivory', order: 5 },
  { id: 'w_goals', type: 'goal_progress', title: 'Goal Progress', visible: true, size: 'half', appearance: 'cream', order: 6 },
  { id: 'w_academics', type: 'academic_progress', title: 'Academic Progress', visible: true, size: 'half', appearance: 'ivory', order: 7 },
  { id: 'w_study', type: 'study_overview', title: 'Study Overview', visible: true, size: 'half', appearance: 'ivory', order: 8 },
  { id: 'w_focus', type: 'focus_overview', title: 'Focus Time Today', visible: true, size: 'half', appearance: 'ivory', order: 9 },
  { id: 'w_worship', type: 'worship_overview', title: 'Worship Tracker', visible: true, size: 'half', appearance: 'bordered', order: 10 },
  { id: 'w_habits', type: 'habit_overview', title: 'Habit Progress', visible: true, size: 'half', appearance: 'bordered', order: 11 },
  { id: 'w_monthly', type: 'monthly_productivity', title: 'Monthly Productivity Heatmap', visible: true, size: 'full', appearance: 'cream', order: 12 },
  { id: 'w_weekly', type: 'weekly_productivity', title: 'Weekly Productivity', visible: true, size: 'full', appearance: 'cream', order: 13 },
];

export const DEFAULT_DATABASE: NexusDatabase = {
  tasks: [],
  categories: ['Academic', 'Personal', 'Work', 'Health', 'Spiritual', 'Other'],
  habitCategories: ['Health', 'Mindfulness', 'Study', 'Spiritual', 'Productivity'],
  projects: ['General', 'Semester Capstone', 'Personal Growth'],
  academicYears: [],
  semesters: [],
  courses: [],
  syllabusTopics: [],
  revisions: [],
  assessments: [],
  gradingScale: DEFAULT_GRADING_SCALE,
  studySessions: [],
  focusSessions: [],
  habits: [],
  habitLogs: [],
  worshipLogs: [],
  spiritualGoals: [],
  quranLogs: [],
  notes: [],
  noteFolders: ['General', 'Lectures', 'Journal', 'Ideas'],
  calendarEvents: [],
  goals: [],
  notifications: [],
  dashboardWidgets: DEFAULT_WIDGETS,
  backups: [],
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'light',
  colorTheme: 'burgundy_ivory',
  accentColor: '#641F35',
  fontFamily: 'Manrope',
  density: 'comfortable',
  userName: 'Yahia',
  userRole: 'Personal Workspace',
  dailyGoal: 'Complete priority coursework and preserve calm focus.',
  quranDailyGoalPages: 4,
  academicTargetCredits: 120,
  sidebarCollapsed: false,
  lastBackupAt: null,
  backupReminderDays: 7,
};

export const DEFAULT_SCHEDULER_PREFS: SchedulerPreferences = {
  workStart: '08:00',
  workEnd: '21:30',
  preferredStudyPeriod: 'morning',
  maxDailyStudyHours: 6,
  sessionMinutes: 50,
  breakMinutes: 10,
  bufferMinutes: 15,
};

export const DEFAULT_REMINDER_PREFS: ReminderPreferences = {
  enabled: true,
  browserNotifications: false,
  leadMinutes: 30,
  taskReminders: true,
  studyReminders: true,
  examReminders: true,
  habitReminders: true,
  eventReminders: true,
  worshipReminders: true,
  prayerReminderNote: 'Quiet reflection before each prayer window.',
};

function openNexusDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function mergeWidgets(existing?: DashboardWidgetConfig[]): DashboardWidgetConfig[] {
  if (!Array.isArray(existing) || existing.length === 0) return DEFAULT_WIDGETS;
  const existingTypes = new Set(existing.map((w) => w.type));
  const missing = DEFAULT_WIDGETS.filter((w) => !existingTypes.has(w.type)).map((w, idx) => ({
    ...w,
    order: existing.length + idx,
  }));
  return [...existing, ...missing];
}

function sanitizeDatabase(raw: unknown): NexusDatabase {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DATABASE };
  const obj = raw as Partial<NexusDatabase>;
  return {
    tasks: Array.isArray(obj.tasks) ? obj.tasks : [],
    categories: Array.isArray(obj.categories) && obj.categories.length > 0 ? obj.categories : DEFAULT_DATABASE.categories,
    habitCategories:
      Array.isArray(obj.habitCategories) && obj.habitCategories.length > 0
        ? obj.habitCategories
        : DEFAULT_DATABASE.habitCategories,
    projects: Array.isArray(obj.projects) && obj.projects.length > 0 ? obj.projects : DEFAULT_DATABASE.projects,
    academicYears: Array.isArray(obj.academicYears) ? obj.academicYears : [],
    semesters: Array.isArray(obj.semesters) ? obj.semesters : [],
    courses: Array.isArray(obj.courses) ? obj.courses : [],
    syllabusTopics: Array.isArray(obj.syllabusTopics) ? obj.syllabusTopics : [],
    revisions: Array.isArray(obj.revisions) ? obj.revisions : [],
    assessments: Array.isArray(obj.assessments) ? obj.assessments : [],
    gradingScale:
      obj.gradingScale && Array.isArray(obj.gradingScale.bands) && obj.gradingScale.bands.length > 0
        ? obj.gradingScale
        : DEFAULT_GRADING_SCALE,
    studySessions: Array.isArray(obj.studySessions) ? obj.studySessions : [],
    focusSessions: Array.isArray(obj.focusSessions) ? obj.focusSessions : [],
    habits: Array.isArray(obj.habits) ? obj.habits : [],
    habitLogs: Array.isArray(obj.habitLogs) ? obj.habitLogs : [],
    worshipLogs: Array.isArray(obj.worshipLogs) ? obj.worshipLogs : [],
    spiritualGoals: Array.isArray(obj.spiritualGoals) ? obj.spiritualGoals : [],
    quranLogs: Array.isArray(obj.quranLogs) ? obj.quranLogs : [],
    notes: Array.isArray(obj.notes) ? obj.notes : [],
    noteFolders: Array.isArray(obj.noteFolders) && obj.noteFolders.length > 0 ? obj.noteFolders : DEFAULT_DATABASE.noteFolders,
    calendarEvents: Array.isArray(obj.calendarEvents) ? obj.calendarEvents : [],
    goals: Array.isArray(obj.goals) ? obj.goals : [],
    notifications: Array.isArray(obj.notifications) ? obj.notifications : [],
    dashboardWidgets: mergeWidgets(obj.dashboardWidgets),
    backups: Array.isArray(obj.backups) ? obj.backups : [],
  };
}

export async function loadDatabase(): Promise<NexusDatabase> {
  try {
    const db = await openNexusDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DB_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(sanitizeDatabase(req.result));
        } else {
          // Fallback migration check from localStorage if any
          const fallback = localStorage.getItem('nexus_db_fallback');
          if (fallback) {
            try {
              resolve(sanitizeDatabase(JSON.parse(fallback)));
              return;
            } catch {
              // ignore corrupt fallback
            }
          }
          resolve({ ...DEFAULT_DATABASE });
        }
      };
      req.onerror = () => resolve({ ...DEFAULT_DATABASE });
    });
  } catch {
    const fallback = localStorage.getItem('nexus_db_fallback');
    if (fallback) {
      try {
        return sanitizeDatabase(JSON.parse(fallback));
      } catch {
        return { ...DEFAULT_DATABASE };
      }
    }
    return { ...DEFAULT_DATABASE };
  }
}

export async function saveDatabase(data: NexusDatabase): Promise<void> {
  try {
    const db = await openNexusDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(data, DB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      localStorage.setItem('nexus_db_fallback', JSON.stringify(data));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
}

export function loadLocalPrefs<T>(key: string, defaults: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (key === PREFS_KEY) {
      if (parsed.userName === 'Scholar') {
        parsed.userName = 'Yahia';
      }
      if (!parsed.colorTheme) {
        parsed.colorTheme = 'burgundy_ivory';
      }
    }
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveLocalPrefs<T>(key: string, prefs: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export const PrefKeys = {
  USER: PREFS_KEY,
  SCHEDULER: SCHEDULER_KEY,
  REMINDER: REMINDER_KEY,
};

export function validateNexusImport(raw: unknown): { valid: boolean; error?: string; data?: NexusExportData } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid JSON structure: expected a root object.' };
  }
  const obj = raw as Partial<NexusExportData>;
  if (obj.app !== 'NEXUS') {
    return { valid: false, error: 'File is not a valid NEXUS export (missing "app": "NEXUS").' };
  }
  if (!obj.database || typeof obj.database !== 'object' || Array.isArray(obj.database)) {
    return { valid: false, error: 'Backup file is missing database records.' };
  }
  const dbCheck = obj.database as Partial<NexusDatabase>;
  const requiredArrays: (keyof Omit<NexusDatabase, 'gradingScale' | 'backups'>)[] = [
    'tasks',
    'courses',
    'assessments',
    'studySessions',
    'habits',
    'notes',
    'calendarEvents',
    'focusSessions',
    'habitLogs',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(dbCheck[key])) {
      return { valid: false, error: `Invalid or missing "${key}" collection in backup file.` };
    }
  }

  // Validate grading scale if provided
  if (dbCheck.gradingScale) {
    if (
      typeof dbCheck.gradingScale !== 'object' ||
      !Array.isArray(dbCheck.gradingScale.bands) ||
      dbCheck.gradingScale.bands.length === 0
    ) {
      return { valid: false, error: 'Backup file has a corrupted gradingScale definition.' };
    }
  }

  // Validate task entries minimally so malformed items don't break rendering
  for (const t of dbCheck.tasks || []) {
    if (!t || typeof t !== 'object' || typeof (t as { id?: unknown }).id !== 'string' || typeof (t as { title?: unknown }).title !== 'string') {
      return { valid: false, error: 'Backup file contains malformed task records.' };
    }
  }

  const sanitizedPrefs: UserPreferences = {
    ...DEFAULT_USER_PREFERENCES,
    ...(obj.preferences && typeof obj.preferences === 'object' ? obj.preferences : {}),
  };
  if (sanitizedPrefs.userName === 'Scholar') {
    sanitizedPrefs.userName = 'Yahia';
  }

  return {
    valid: true,
    data: {
      version: typeof obj.version === 'number' ? obj.version : 1,
      app: 'NEXUS',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      database: sanitizeDatabase(obj.database),
      preferences: sanitizedPrefs,
      schedulerPrefs: {
        ...DEFAULT_SCHEDULER_PREFS,
        ...(obj.schedulerPrefs && typeof obj.schedulerPrefs === 'object' ? obj.schedulerPrefs : {}),
      },
      reminderPrefs: {
        ...DEFAULT_REMINDER_PREFS,
        ...(obj.reminderPrefs && typeof obj.reminderPrefs === 'object' ? obj.reminderPrefs : {}),
      },
    },
  };
}
