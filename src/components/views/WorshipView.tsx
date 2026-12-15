import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Compass, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { SURAHS, TOTAL_MUSHAF_PAGES } from '../../data/surahs';
import { PrayerName, PrayerStatus, QuranLog, SpiritualGoal, WorshipDayLog } from '../../types/nexus';
import { addDays, createId, formatShortDate, getLastNDays, toDateKey } from '../../utils/date';

const PRAYERS: PrayerName[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const DHIKR_PHRASES = ['SubhanAllah', 'Alhamdulillah', 'Allahu Akbar', 'Astaghfirullah'];

const createEmptyWorshipDay = (dateKey: string): WorshipDayLog => ({
  date: dateKey,
  prayers: { Fajr: 'none', Dhuhr: 'none', Asr: 'none', Maghrib: 'none', Isha: 'none' },
  morningAdhkar: false,
  eveningAdhkar: false,
  dhikrCount: 0,
  dhikrPhrase: 'SubhanAllah',
  sunnahPrayers: { duha: false, rawatib: false, witr: false, qiyam: false },
  fasting: false,
  goalChecks: {},
  notes: '',
});

export const WorshipView: React.FC = () => {
  const { db, updateDb, preferences, updatePreferences, reminderPrefs, updateReminderPrefs, toast } =
    useNexus();
  const today = toDateKey();
  const [selectedDate, setSelectedDate] = useState(today);

  // Quran Log Form
  const [surahNum, setSurahNum] = useState(1);
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(4);
  const [quranNotes, setQuranNotes] = useState('');

  // Custom Spiritual Goal Form
  const [goalTitle, setGoalTitle] = useState('');

  const dayLog: WorshipDayLog = useMemo(() => {
    return (
      db.worshipLogs.find((w) => w.date === selectedDate) || createEmptyWorshipDay(selectedDate)
    );
  }, [db.worshipLogs, selectedDate]);

  const updateDayLog = (updater: (prev: WorshipDayLog) => WorshipDayLog) => {
    updateDb((prev) => {
      const idx = prev.worshipLogs.findIndex((w) => w.date === selectedDate);
      const base = idx >= 0 ? prev.worshipLogs[idx] : createEmptyWorshipDay(selectedDate);
      const next = updater(base);
      const updatedList =
        idx >= 0
          ? prev.worshipLogs.map((w, i) => (i === idx ? next : w))
          : [...prev.worshipLogs, next];
      return { ...prev, worshipLogs: updatedList };
    });
  };

  const setPrayerStatus = (prayer: PrayerName, status: PrayerStatus) => {
    updateDayLog((prev) => ({
      ...prev,
      prayers: { ...prev.prayers, [prayer]: status },
    }));
  };

  const prayersDoneToday = PRAYERS.filter((p) => dayLog.prayers[p] !== 'none').length;

  const weeklyPrayerStats = useMemo(() => {
    const days = getLastNDays(7, today);
    let completed = 0;
    let onTime = 0;
    for (const dk of days) {
      const log = db.worshipLogs.find((w) => w.date === dk);
      if (!log) continue;
      for (const p of PRAYERS) {
        if (log.prayers[p] !== 'none') completed++;
        if (log.prayers[p] === 'on_time') onTime++;
      }
    }
    return { completed, totalPossible: 35, onTime };
  }, [db.worshipLogs, today]);

  const handleLogQuran = (e: React.FormEvent) => {
    e.preventDefault();
    const surah = SURAHS.find((s) => s.number === surahNum) || SURAHS[0];
    const start = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, fromPage));
    const end = Math.max(start, Math.min(TOTAL_MUSHAF_PAGES, toPage));
    const pagesRead = end - start + 1;

    const entry: QuranLog = {
      id: createId('ql'),
      date: selectedDate,
      surahNumber: surah.number,
      surahName: surah.name,
      fromPage: start,
      toPage: end,
      pagesRead,
      notes: quranNotes.trim(),
      createdAt: new Date().toISOString(),
    };
    updateDb((prev) => ({ ...prev, quranLogs: [entry, ...prev.quranLogs] }));
    setQuranNotes('');
    toast(`Recorded ${pagesRead} page${pagesRead > 1 ? 's' : ''} of Quran reading.`, 'success');
  };

  const totalPagesRead = useMemo(
    () => db.quranLogs.reduce((sum, q) => sum + q.pagesRead, 0),
    [db.quranLogs]
  );
  const khatmaCompletedPages = totalPagesRead % TOTAL_MUSHAF_PAGES;
  const khatmaProgressPct =
    totalPagesRead > 0 && khatmaCompletedPages === 0
      ? 100
      : Math.round((khatmaCompletedPages / TOTAL_MUSHAF_PAGES) * 100);
  const remainingKhatmaPages =
    totalPagesRead > 0 && khatmaCompletedPages === 0
      ? 0
      : TOTAL_MUSHAF_PAGES - khatmaCompletedPages;
  const estDaysToFinish =
    preferences.quranDailyGoalPages > 0
      ? Math.ceil(remainingKhatmaPages / preferences.quranDailyGoalPages)
      : null;

  const todayPages = useMemo(
    () => db.quranLogs.filter((q) => q.date === selectedDate).reduce((s, q) => s + q.pagesRead, 0),
    [db.quranLogs, selectedDate]
  );

  const handleAddSpiritualGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const goal: SpiritualGoal = {
      id: createId('sg'),
      title: goalTitle.trim(),
      targetCount: 1,
      unit: 'daily',
      currentCount: 0,
    };
    updateDb((prev) => ({ ...prev, spiritualGoals: [...prev.spiritualGoals, goal] }));
    setGoalTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Calm Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--nexus-text)] flex items-center gap-2">
            <Compass className="w-5 h-5 text-[var(--nexus-accent)]" />
            <span>Worship & Spiritual Reflection</span>
          </h1>
          <p className="text-xs text-[var(--nexus-muted)] mt-0.5">
            A calm space to nurture consistency in daily prayers, Quran reading, and remembrance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs text-[var(--nexus-muted)]">Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
          />
        </div>
      </div>

      {/* Daily Prayers Tracker */}
      <section className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Five Daily Prayers</h2>
            <p className="text-xs text-[var(--nexus-muted)] tabular-nums mt-0.5">
              {formatShortDate(selectedDate)}: {prayersDoneToday} of 5 recorded · 7-day total:{' '}
              {weeklyPrayerStats.completed} / {weeklyPrayerStats.totalPossible} ({weeklyPrayerStats.onTime}{' '}
              on time)
            </p>
          </div>
          <div className="h-2 w-40 rounded-full bg-[var(--nexus-border)] overflow-hidden">
            <div
              className="h-full bg-[var(--nexus-accent)] transition-all"
              style={{ width: `${(prayersDoneToday / 5) * 100}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {PRAYERS.map((prayer) => {
            const current = dayLog.prayers[prayer];
            return (
              <div
                key={prayer}
                className="p-3.5 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/55 space-y-2.5"
              >
                <p className="text-sm font-semibold text-center">{prayer}</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      ['on_time', 'Prayed on time'],
                      ['later', 'Completed later'],
                      ['completed', 'Completed'],
                      ['none', 'Not recorded'],
                    ] as [PrayerStatus, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPrayerStatus(prayer, val)}
                      className={`py-1.5 px-2 text-[11px] rounded-md border transition-colors ${
                        current === val
                          ? val === 'none'
                            ? 'bg-[var(--nexus-border)] text-[var(--nexus-text)] border-transparent font-medium'
                            : 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)] font-medium'
                          : 'border-transparent text-[var(--nexus-muted)] hover:bg-[var(--nexus-surface)]/70'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quran Tracker & Dhikr */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Quran Reading */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--nexus-accent)]" />
                <span>Quran Reading Tracker</span>
              </h2>
              <p className="text-xs text-[var(--nexus-muted)] mt-0.5 tabular-nums">
                Today: {todayPages} / {preferences.quranDailyGoalPages} pages · Khatma:{' '}
                {khatmaCompletedPages} / {TOTAL_MUSHAF_PAGES} pages ({khatmaProgressPct}%)
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--nexus-muted)]">Daily Goal:</span>
              <input
                type="number"
                min={1}
                max={50}
                value={preferences.quranDailyGoalPages}
                onChange={(e) =>
                  updatePreferences({ quranDailyGoalPages: Math.max(1, Number(e.target.value) || 2) })
                }
                className="w-14 px-2 py-1 text-xs rounded border border-[var(--nexus-border)] bg-transparent tabular-nums"
              />
              <span className="text-[var(--nexus-muted)]">pgs</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full bg-[var(--nexus-border)] overflow-hidden">
              <div
                className="h-full bg-[var(--nexus-accent)] transition-all"
                style={{ width: `${khatmaProgressPct}%` }}
              />
            </div>
            {estDaysToFinish !== null && remainingKhatmaPages > 0 && (
              <p className="text-[11px] text-[var(--nexus-muted)] tabular-nums">
                At {preferences.quranDailyGoalPages} pages/day, estimated Khatma completion in{' '}
                {estDaysToFinish} days ({formatShortDate(addDays(today, estDaysToFinish))}).
              </p>
            )}
          </div>

          <form
            onSubmit={handleLogQuran}
            className="p-3.5 rounded-lg bg-[var(--nexus-surface-subtle)]/60 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">Surah</label>
                <select
                  value={surahNum}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    const s = SURAHS.find((x) => x.number === num);
                    setSurahNum(num);
                    if (s) {
                      setFromPage(s.startPage);
                      setToPage(Math.min(TOTAL_MUSHAF_PAGES, s.startPage + 2));
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                >
                  {SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.name} (p. {s.startPage})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">From Page</label>
                <input
                  type="number"
                  min={1}
                  max={TOTAL_MUSHAF_PAGES}
                  value={fromPage}
                  onChange={(e) => setFromPage(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">To Page</label>
                <input
                  type="number"
                  min={1}
                  max={TOTAL_MUSHAF_PAGES}
                  value={toPage}
                  onChange={(e) => setToPage(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={quranNotes}
                onChange={(e) => setQuranNotes(e.target.value)}
                placeholder="Optional reflection note..."
                className="flex-1 px-3 py-1.5 text-xs rounded border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
              >
                Log Reading
              </button>
            </div>
          </form>

          {db.quranLogs.length > 0 && (
            <div className="divide-y divide-[var(--nexus-border)]/60 max-h-44 overflow-y-auto">
              {db.quranLogs.slice(0, 8).map((q) => (
                <div key={q.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-medium">
                      Surah {q.surahName} · pp. {q.fromPage}–{q.toPage}
                    </span>
                    <span className="text-[var(--nexus-muted)] ml-2">({q.date})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-medium">{q.pagesRead} pgs</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateDb((prev) => ({
                          ...prev,
                          quranLogs: prev.quranLogs.filter((x) => x.id !== q.id),
                        }))
                      }
                      className="text-[var(--nexus-muted)] hover:text-red-700"
                      aria-label="Remove reading log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Adhkar, Dhikr Counter, Sunnah & Fasting */}
        <section className="lg:col-span-5 space-y-5">
          {/* Interactive Dhikr Counter */}
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Dhikr Counter</h2>
              <button
                type="button"
                onClick={() => updateDayLog((prev) => ({ ...prev, dhikrCount: 0 }))}
                className="text-xs text-[var(--nexus-muted)] hover:text-[var(--nexus-text)] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <select
              value={dayLog.dhikrPhrase}
              onChange={(e) => updateDayLog((prev) => ({ ...prev, dhikrPhrase: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
            >
              {DHIKR_PHRASES.map((ph) => (
                <option key={ph} value={ph}>
                  {ph}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                updateDayLog((prev) => ({ ...prev, dhikrCount: prev.dhikrCount + 1 }))
              }
              className="w-full py-6 rounded-xl bg-[var(--nexus-surface-subtle)] border border-[var(--nexus-border)] hover:border-[var(--nexus-accent)] transition-colors text-center"
            >
              <span className="block text-4xl font-semibold font-mono tabular-nums text-[var(--nexus-accent)] dark:text-[var(--nexus-text)]">
                {dayLog.dhikrCount}
              </span>
              <span className="block text-xs text-[var(--nexus-muted)] mt-1">
                Tap to count · {dayLog.dhikrPhrase}
              </span>
            </button>
          </div>

          {/* Adhkar, Sunnah, Fasting & Spiritual Goals */}
          <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface)] p-5 space-y-3">
            <h2 className="text-base font-semibold">Daily Devotions & Goals</h2>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                ['Morning Adhkar', dayLog.morningAdhkar, () => updateDayLog((p) => ({ ...p, morningAdhkar: !p.morningAdhkar }))],
                ['Evening Adhkar', dayLog.eveningAdhkar, () => updateDayLog((p) => ({ ...p, eveningAdhkar: !p.eveningAdhkar }))],
                ['Fasting Today', dayLog.fasting, () => updateDayLog((p) => ({ ...p, fasting: !p.fasting }))],
                ['Duha Prayer', dayLog.sunnahPrayers.duha, () => updateDayLog((p) => ({ ...p, sunnahPrayers: { ...p.sunnahPrayers, duha: !p.sunnahPrayers.duha } }))],
                ['Sunnah Rawatib', dayLog.sunnahPrayers.rawatib, () => updateDayLog((p) => ({ ...p, sunnahPrayers: { ...p.sunnahPrayers, rawatib: !p.sunnahPrayers.rawatib } }))],
                ['Witr / Qiyam', dayLog.sunnahPrayers.witr, () => updateDayLog((p) => ({ ...p, sunnahPrayers: { ...p.sunnahPrayers, witr: !p.sunnahPrayers.witr } }))],
              ].map(([label, active, handler]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={handler as () => void}
                  className={`p-2.5 rounded-lg border text-left flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] border-[var(--nexus-accent)]'
                      : 'border-[var(--nexus-border)]'
                  }`}
                >
                  <Check className={`w-3.5 h-3.5 ${active ? 'opacity-100' : 'opacity-25'}`} />
                  <span>{label as string}</span>
                </button>
              ))}
            </div>

            {/* Custom Spiritual Goals */}
            <div className="pt-3 border-t border-[var(--nexus-border)] space-y-2">
              <form onSubmit={handleAddSpiritualGoal} className="flex gap-2">
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Add personal spiritual goal..."
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              {db.spiritualGoals.map((g) => {
                const checked = !!dayLog.goalChecks[g.id];
                return (
                  <div key={g.id} className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        updateDayLog((p) => ({
                          ...p,
                          goalChecks: { ...p.goalChecks, [g.id]: !checked },
                        }))
                      }
                      className="flex items-center gap-2 text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          checked ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]' : 'border-[var(--nexus-muted)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span>{g.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDb((prev) => ({
                          ...prev,
                          spiritualGoals: prev.spiritualGoals.filter((x) => x.id !== g.id),
                        }))
                      }
                      className="text-[var(--nexus-muted)] hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Gentle Reminder Note */}
            <div className="pt-3 border-t border-[var(--nexus-border)]">
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Personal Reminder Note
              </label>
              <input
                type="text"
                value={reminderPrefs.prayerReminderNote}
                onChange={(e) => updateReminderPrefs({ prayerReminderNote: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
