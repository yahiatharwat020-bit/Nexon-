import React, { useState } from 'react';
import { Bell, BellOff, Plus, X } from 'lucide-react';
import type {
  AcademicReminderConfig,
  EventReminderConfig,
  RecurrenceType,
  TaskReminderConfig,
} from '../../types/nexus';
import {
  DEFAULT_ACADEMIC_REMINDER,
  DEFAULT_EVENT_REMINDER,
  DEFAULT_TASK_REMINDER,
} from '../../utils/smartNotifications';

interface TaskReminderEditorProps {
  value: TaskReminderConfig | undefined;
  onChange: (next: TaskReminderConfig) => void;
  recurrence: RecurrenceType;
}

export const TaskReminderEditor: React.FC<TaskReminderEditorProps> = ({
  value,
  onChange,
  recurrence,
}) => {
  const cfg = value ?? DEFAULT_TASK_REMINDER;
  const [customMinutesInput, setCustomMinutesInput] = useState('45');

  const addCustomOffset = () => {
    const mins = Number(customMinutesInput);
    if (!Number.isFinite(mins) || mins <= 0) return;
    const rounded = Math.round(mins);
    const existing = cfg.customMinutesBefore || [];
    if (existing.includes(rounded)) return;
    onChange({ ...cfg, customMinutesBefore: [...existing, rounded].sort((a, b) => a - b) });
  };

  return (
    <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/45 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {cfg.enabled ? (
            <Bell className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
          ) : (
            <BellOff className="w-4 h-4 text-[var(--nexus-muted)]" />
          )}
          <span className="text-xs font-semibold text-[var(--nexus-text)]">
            Smart Task Reminders
          </span>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => onChange({ ...cfg, enabled: e.target.checked })}
          />
          <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>

      {cfg.enabled && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.atScheduledTime}
                onChange={(e) => onChange({ ...cfg, atScheduledTime: e.target.checked })}
              />
              <span>Notify at scheduled due time</span>
            </label>

            {recurrence !== 'none' && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.recurringReminders !== false}
                  onChange={(e) => onChange({ ...cfg, recurringReminders: e.target.checked })}
                />
                <span>Repeat reminders on recurring dates</span>
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Before Start Time
              </label>
              <select
                value={cfg.beforeStartMinutes ?? ''}
                onChange={(e) =>
                  onChange({
                    ...cfg,
                    beforeStartMinutes: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">Off</option>
                <option value="5">5 minutes before</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Before Deadline
              </label>
              <select
                value={cfg.beforeDeadlineMinutes ?? ''}
                onChange={(e) =>
                  onChange({
                    ...cfg,
                    beforeDeadlineMinutes: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              >
                <option value="">Off</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
                <option value="60">1 hour before</option>
                <option value="120">2 hours before</option>
                <option value="1440">1 day before</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Custom Exact Date & Time (optional)
              </label>
              <input
                type="datetime-local"
                value={cfg.customDateTime || ''}
                onChange={(e) => onChange({ ...cfg, customDateTime: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Extra Minutes Before Deadline
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={10080}
                  value={customMinutesInput}
                  onChange={(e) => setCustomMinutesInput(e.target.value)}
                  className="w-24 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
                <button
                  type="button"
                  onClick={addCustomOffset}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:border-[var(--nexus-accent)] inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>

          {(cfg.customMinutesBefore || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(cfg.customMinutesBefore || []).map((mins) => (
                <span
                  key={mins}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[11px] tabular-nums"
                >
                  <span>{mins}m before</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...cfg,
                        customMinutesBefore: (cfg.customMinutesBefore || []).filter(
                          (m) => m !== mins
                        ),
                      })
                    }
                    className="text-[var(--nexus-muted)] hover:text-red-700"
                    aria-label={`Remove ${mins} minute reminder`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface AcademicReminderEditorProps {
  value: AcademicReminderConfig | undefined;
  onChange: (next: AcademicReminderConfig) => void;
}

const PRESET_DAYS_BEFORE = [7, 5, 3, 1, 0];

export const AcademicReminderEditor: React.FC<AcademicReminderEditorProps> = ({
  value,
  onChange,
}) => {
  const cfg = value ?? DEFAULT_ACADEMIC_REMINDER;
  const [customDaysInput, setCustomDaysInput] = useState('2');
  const [customDtInput, setCustomDtInput] = useState('');

  const toggleDay = (day: number) => {
    const exists = cfg.daysBefore.includes(day);
    const next = exists
      ? cfg.daysBefore.filter((d) => d !== day)
      : [...cfg.daysBefore, day].sort((a, b) => b - a);
    onChange({ ...cfg, daysBefore: next });
  };

  const addCustomDay = () => {
    const day = Number(customDaysInput);
    if (!Number.isFinite(day) || day < 0 || day > 90) return;
    const rounded = Math.round(day);
    if (cfg.daysBefore.includes(rounded)) return;
    onChange({
      ...cfg,
      daysBefore: [...cfg.daysBefore, rounded].sort((a, b) => b - a),
    });
  };

  const addCustomDateTime = () => {
    if (!customDtInput) return;
    const existing = cfg.customDateTimes || [];
    if (existing.includes(customDtInput)) return;
    onChange({ ...cfg, customDateTimes: [...existing, customDtInput] });
    setCustomDtInput('');
  };

  return (
    <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/45 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {cfg.enabled ? (
            <Bell className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
          ) : (
            <BellOff className="w-4 h-4 text-[var(--nexus-muted)]" />
          )}
          <span className="text-xs font-semibold text-[var(--nexus-text)]">
            Academic & Exam Countdown Reminders
          </span>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => onChange({ ...cfg, enabled: e.target.checked })}
          />
          <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>

      {cfg.enabled && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] text-[var(--nexus-muted)] mb-1.5">
              Advance Countdown Alerts
            </label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...PRESET_DAYS_BEFORE, ...cfg.daysBefore]))
                .sort((a, b) => b - a)
                .map((d) => {
                  const active = cfg.daysBefore.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDay(d)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                          : 'border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]'
                      }`}
                    >
                      {d === 0 ? 'Event day' : d === 1 ? '1 day before' : `${d} days before`}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Alert Time of Day
              </label>
              <input
                type="time"
                value={cfg.eventDayTime || '08:30'}
                onChange={(e) => onChange({ ...cfg, eventDayTime: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
                Add Custom Days Before
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={customDaysInput}
                  onChange={(e) => setCustomDaysInput(e.target.value)}
                  className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
                />
                <button
                  type="button"
                  onClick={addCustomDay}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:border-[var(--nexus-accent)]"
                >
                  + Add Day
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--nexus-muted)] mb-1">
              Add Specific Date & Time Alert
            </label>
            <div className="flex gap-2">
              <input
                type="datetime-local"
                value={customDtInput}
                onChange={(e) => setCustomDtInput(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)]"
              />
              <button
                type="button"
                onClick={addCustomDateTime}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:border-[var(--nexus-accent)]"
              >
                Add
              </button>
            </div>
            {(cfg.customDateTimes || []).length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(cfg.customDateTimes || []).map((dt) => (
                  <span
                    key={dt}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[11px] tabular-nums"
                  >
                    <span>{dt.replace('T', ' ')}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...cfg,
                          customDateTimes: (cfg.customDateTimes || []).filter((x) => x !== dt),
                        })
                      }
                      className="text-[var(--nexus-muted)] hover:text-red-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface EventReminderEditorProps {
  value: EventReminderConfig | undefined;
  onChange: (next: EventReminderConfig) => void;
}

const PRESET_EVENT_OFFSETS = [
  { mins: 0, label: 'At start' },
  { mins: 10, label: '10 min' },
  { mins: 15, label: '15 min' },
  { mins: 30, label: '30 min' },
  { mins: 60, label: '1 hour' },
  { mins: 1440, label: '1 day' },
];

export const EventReminderEditor: React.FC<EventReminderEditorProps> = ({
  value,
  onChange,
}) => {
  const cfg = value ?? DEFAULT_EVENT_REMINDER;
  const [customMinInput, setCustomMinInput] = useState('45');

  const toggleOffset = (mins: number) => {
    const exists = cfg.offsetsMinutes.includes(mins);
    const next = exists
      ? cfg.offsetsMinutes.filter((m) => m !== mins)
      : [...cfg.offsetsMinutes, mins].sort((a, b) => a - b);
    onChange({ ...cfg, offsetsMinutes: next });
  };

  const addCustomOffset = () => {
    const mins = Number(customMinInput);
    if (!Number.isFinite(mins) || mins < 0) return;
    const rounded = Math.round(mins);
    if (cfg.offsetsMinutes.includes(rounded)) return;
    onChange({
      ...cfg,
      offsetsMinutes: [...cfg.offsetsMinutes, rounded].sort((a, b) => a - b),
    });
  };

  return (
    <div className="rounded-xl border border-[var(--nexus-border)] bg-[var(--nexus-surface-subtle)]/45 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {cfg.enabled ? (
            <Bell className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[var(--nexus-accent-soft)]" />
          ) : (
            <BellOff className="w-4 h-4 text-[var(--nexus-muted)]" />
          )}
          <span className="text-xs font-semibold text-[var(--nexus-text)]">
            Event Notifications
          </span>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => onChange({ ...cfg, enabled: e.target.checked })}
          />
          <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
        </label>
      </div>

      {cfg.enabled && (
        <div className="space-y-2.5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {PRESET_EVENT_OFFSETS.map((p) => {
              const active = cfg.offsetsMinutes.includes(p.mins);
              return (
                <button
                  key={p.mins}
                  type="button"
                  onClick={() => toggleOffset(p.mins)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)]'
                      : 'border-[var(--nexus-border)] bg-[var(--nexus-surface)] text-[var(--nexus-text)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            {cfg.offsetsMinutes
              .filter((m) => !PRESET_EVENT_OFFSETS.some((p) => p.mins === m))
              .map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleOffset(m)}
                  className="px-2.5 py-1 rounded-md border bg-[var(--nexus-accent)] border-[var(--nexus-accent)] text-[var(--nexus-accent-contrast)] text-[11px] font-medium"
                >
                  {m}m before ×
                </button>
              ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={10080}
              value={customMinInput}
              onChange={(e) => setCustomMinInput(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] tabular-nums"
            />
            <button
              type="button"
              onClick={addCustomOffset}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--nexus-border)] bg-[var(--nexus-surface)] hover:border-[var(--nexus-accent)]"
            >
              + Custom Min Before
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
