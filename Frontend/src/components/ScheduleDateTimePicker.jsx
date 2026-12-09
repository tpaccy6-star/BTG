import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  Sparkles,
  X
} from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TIME_SLOTS = [
  { value: '08:00', label: '8:00 AM' },
  { value: '09:00', label: '9:00 AM' },
  { value: '10:00', label: '10:00 AM' },
  { value: '11:00', label: '11:00 AM' },
  { value: '13:00', label: '1:00 PM' },
  { value: '14:00', label: '2:00 PM' },
  { value: '15:00', label: '3:00 PM' },
  { value: '16:00', label: '4:00 PM' },
  { value: '17:00', label: '5:00 PM' },
  { value: '18:00', label: '6:00 PM' },
  { value: '19:00', label: '7:00 PM' },
  { value: '20:00', label: '8:00 PM' }
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toLocalDateTimeInput(date) {
  if (!date || Number.isNaN(date.valueOf())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function isPastDateTime(value) {
  if (!value) return false;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return false;
  return parsed.getTime() < Date.now() - 30_000;
}

function parseDateParts(value) {
  if (!value) return { dateStr: '', timeStr: '10:00', dateObj: null };
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return { dateStr: '', timeStr: '10:00', dateObj: null };
  return {
    dateStr: `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`,
    timeStr: `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`,
    dateObj: parsed
  };
}

function formatCountdown(targetDate) {
  if (!targetDate) return '';
  const diffMs = targetDate.getTime() - Date.now();
  if (diffMs <= 0) return 'In the past';
  const totalMins = Math.round(diffMs / 60_000);
  if (totalMins < 60) return `In ${totalMins} min${totalMins === 1 ? '' : 's'}`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days < 14) return remHours > 0 ? `In ${days}d ${remHours}h` : `In ${days} day${days === 1 ? '' : 's'}`;
  const weeks = Math.floor(days / 7);
  return `In ${weeks} week${weeks === 1 ? '' : 's'}`;
}

function getNextValidTimeForToday() {
  const now = new Date();
  const next = new Date(now.getTime() + 60 * 60_000);
  const roundedMins = Math.ceil(next.getMinutes() / 15) * 15;
  next.setMinutes(roundedMins, 0, 0);
  if (next.getDate() !== now.getDate()) return null;
  return `${pad2(next.getHours())}:${pad2(next.getMinutes())}`;
}

function buildSmartPresets() {
  const now = new Date();
  const presets = [];

  // 1. In 1 hour (rounded to next 5-min mark)
  const in1h = new Date(now.getTime() + 60 * 60_000);
  in1h.setMinutes(Math.ceil(in1h.getMinutes() / 5) * 5, 0, 0);
  presets.push({
    id: 'in-1h',
    label: 'In 1 Hour',
    sub: in1h.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    date: in1h
  });

  // 2. Later today (next available 4:00 PM or 6:00 PM if still in future)
  for (const hour of [16, 18]) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
    if (candidate.getTime() > now.getTime() + 30 * 60_000) {
      presets.push({
        id: `today-${hour}`,
        label: `Today · ${hour > 12 ? hour - 12 : hour} PM`,
        sub: 'Today',
        date: candidate
      });
      break;
    }
  }

  // 3. Tomorrow 10:00 AM
  const tmr10 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 10, 0, 0, 0);
  presets.push({
    id: 'tmr-10',
    label: 'Tomorrow · 10 AM',
    sub: tmr10.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    date: tmr10
  });

  // 4. Tomorrow 2:00 PM
  const tmr14 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 14, 0, 0, 0);
  presets.push({
    id: 'tmr-14',
    label: 'Tomorrow · 2 PM',
    sub: tmr14.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    date: tmr14
  });

  // 5. Next Monday 10:00 AM
  const daysUntilMon = ((8 - now.getDay()) % 7) || 7;
  const nextMon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMon, 10, 0, 0, 0);
  presets.push({
    id: 'next-mon',
    label: 'Next Mon · 10 AM',
    sub: nextMon.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    date: nextMon
  });

  return presets;
}

export default function ScheduleDateTimePicker({
  value = '',
  onChange,
  required = false,
  isOnline = false,
  label = 'Schedule Date & Time',
  helperText = '',
  compact = false
}) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayStr = `${todayStart.getFullYear()}-${pad2(todayStart.getMonth() + 1)}-${pad2(todayStart.getDate())}`;

  const { dateStr, timeStr, dateObj } = useMemo(() => parseDateParts(value), [value]);
  const isSelectedPast = useMemo(() => isPastDateTime(value), [value]);
  const presets = useMemo(() => buildSmartPresets(), []);

  const [viewMonth, setViewMonth] = useState(() => {
    const base = dateObj && dateObj >= todayStart ? dateObj : todayStart;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const canGoPrevMonth =
    viewMonth.getFullYear() > todayStart.getFullYear() ||
    (viewMonth.getFullYear() === todayStart.getFullYear() && viewMonth.getMonth() > todayStart.getMonth());

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const cellDate = new Date(year, month, d);
      const cellStr = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      cells.push({
        day: d,
        dateStr: cellStr,
        isPast: cellDate < todayStart,
        isToday: cellStr === todayStr
      });
    }
    return cells;
  }, [todayStart, todayStr, viewMonth]);

  const emitDateAndTime = (nextDateStr, nextTimeStr) => {
    if (!nextDateStr) {
      onChange?.('');
      return;
    }
    const chosenTime = nextTimeStr || '10:00';
    onChange?.(`${nextDateStr}T${chosenTime}`);
  };

  const handleSelectDay = (cell) => {
    if (!cell || cell.isPast) return;
    let nextTime = timeStr || '10:00';
    if (cell.isToday) {
      const testDate = new Date(`${cell.dateStr}T${nextTime}`);
      if (testDate.getTime() <= Date.now() + 60_000) {
        const autoFuture = getNextValidTimeForToday();
        if (autoFuture) {
          nextTime = autoFuture;
        }
      }
    }
    emitDateAndTime(cell.dateStr, nextTime);
  };

  const handleSelectTimeSlot = (slotVal) => {
    let targetDateStr = dateStr;
    if (!targetDateStr) {
      const candidateToday = new Date(`${todayStr}T${slotVal}`);
      if (candidateToday.getTime() > Date.now() + 60_000) {
        targetDateStr = todayStr;
      } else {
        const tmr = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() + 1);
        targetDateStr = `${tmr.getFullYear()}-${pad2(tmr.getMonth() + 1)}-${pad2(tmr.getDate())}`;
      }
    }
    emitDateAndTime(targetDateStr, slotVal);
  };

  const isSlotPast = (slotVal) => {
    if (dateStr !== todayStr) return false;
    const candidate = new Date(`${todayStr}T${slotVal}`);
    return candidate.getTime() <= Date.now() + 60_000;
  };

  const dayBeforeReminder = useMemo(() => {
    if (!dateObj || isSelectedPast) return null;
    const reminder = new Date(dateObj.getTime() - 24 * 60 * 60_000);
    return {
      immediate: reminder.getTime() <= Date.now(),
      label: reminder.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    };
  }, [dateObj, isSelectedPast]);

  return (
    <div className="space-y-3">
      {/* Header Label */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200">
          <Calendar size={14} className="text-blue-900 dark:text-yellow-400" />
          <span>
            {label}
            {required && <span className="text-[#f74f22] ml-0.5">*</span>}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
          <Clock size={10} /> Future slots only
        </span>
      </div>

      {helperText && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1.5">{helperText}</p>
      )}

      {/* 1-Tap Quick-Pick Presets */}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((preset) => {
          const presetVal = toLocalDateTimeInput(preset.date);
          const active = value === presetVal;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChange?.(presetVal);
                setViewMonth(new Date(preset.date.getFullYear(), preset.date.getMonth(), 1));
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all ${
                active
                  ? 'border-[#1a365f] bg-[#1a365f] text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400 dark:hover:border-yellow-400'
              }`}
            >
              <Sparkles size={11} className={active ? 'text-yellow-300 dark:text-slate-950' : 'text-[#f74f22]'} />
              <span>{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Interactive Scheduler Grid: Calendar + Time Slots */}
      <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'lg:grid-cols-12'} gap-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 sm:p-4`}>
        {/* Mini Calendar */}
        <div className={`${compact ? '' : 'lg:col-span-6'} rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5`}>
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={!canGoPrevMonth}
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
              }
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs font-black text-slate-900 dark:text-white tracking-tight">
              {viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              onClick={() =>
                setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
              }
              aria-label="Next month"
              className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="py-1 text-[10px] font-black uppercase tracking-wider text-slate-400"
              >
                {wd}
              </span>
            ))}

            {calendarDays.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} className="h-8" />;
              const selected = dateStr === cell.dateStr;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  disabled={cell.isPast}
                  onClick={() => handleSelectDay(cell)}
                  title={cell.isPast ? 'Past dates cannot be scheduled' : cell.dateStr}
                  className={`h-8 w-full rounded-lg text-xs font-bold tabular-nums transition-all ${
                    cell.isPast
                      ? 'text-slate-300 dark:text-slate-700 line-through cursor-not-allowed'
                      : selected
                        ? 'bg-[#1a365f] text-white dark:bg-yellow-400 dark:text-slate-950 font-black shadow-sm scale-[1.03]'
                        : cell.isToday
                          ? 'border border-[#f74f22] text-[#f74f22] dark:border-yellow-400/70 dark:text-yellow-300 hover:bg-orange-50 dark:hover:bg-slate-800'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Slots & Exact Time Input */}
        <div className={`${compact ? '' : 'lg:col-span-6'} rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col justify-between gap-3`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Choose Time
              </span>
              {dateStr === todayStr && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  Past hours disabled for today
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {TIME_SLOTS.map((slot) => {
                const disabled = isSlotPast(slot.value);
                const selected = Boolean(dateStr) && timeStr === slot.value;
                return (
                  <button
                    key={slot.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectTimeSlot(slot.value)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold tabular-nums transition-all ${
                      disabled
                        ? 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-slate-950/40 text-slate-300 dark:text-slate-700 line-through cursor-not-allowed'
                        : selected
                          ? 'border-[#1a365f] bg-[#1a365f] text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200 hover:border-blue-400 dark:hover:border-yellow-400'
                    }`}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exact Custom Time Fine-Tuning */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <Clock size={13} className="text-slate-400" />
              <span>Exact time:</span>
            </label>
            <input
              type="time"
              value={dateStr ? timeStr : ''}
              onChange={(e) => {
                if (!e.target.value) return;
                const targetDay = dateStr || todayStr;
                emitDateAndTime(targetDay, e.target.value);
              }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-blue-900 dark:focus:border-yellow-400 tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Validation Alert OR Live Schedule Preview + Reminder Timeline */}
      {isSelectedPast ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-bold text-red-700 dark:text-red-300"
        >
          <AlertCircle size={15} className="shrink-0" />
          <span>Selected date &amp; time is in the past. Please choose an upcoming time slot.</span>
        </div>
      ) : dateObj ? (
        <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 px-3.5 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1a365f] text-yellow-400">
                <Calendar size={13} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                  {dateObj.toLocaleString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit'
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatCountdown(dateObj)}
              </span>
              {!required && (
                <button
                  type="button"
                  onClick={() => onChange?.('')}
                  title="Clear schedule"
                  aria-label="Clear schedule"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {isOnline && dayBeforeReminder && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-blue-200/60 dark:border-blue-900/60 text-[10px] font-bold text-indigo-800 dark:text-indigo-300">
              <span className="inline-flex items-center gap-1 rounded-md bg-white/80 dark:bg-slate-900/70 px-2 py-0.5">
                <Mail size={10} />
                1-Day Reminder: {dayBeforeReminder.immediate ? 'Sent immediately on save' : dayBeforeReminder.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-white/80 dark:bg-slate-900/70 px-2 py-0.5">
                <Bell size={10} />
                Start Alert: Exact start time
              </span>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px] font-semibold text-slate-400">
          {required
            ? 'Pick a quick preset or choose an upcoming date & time above.'
            : 'Optional — pick a quick preset or choose an upcoming date & time above.'}
        </p>
      )}
    </div>
  );
}
