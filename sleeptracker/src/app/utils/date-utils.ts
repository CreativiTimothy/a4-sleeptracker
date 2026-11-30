/*
 * Small date helpers shared by the whole app.
 *
 * A "day key" is a string like "2026-11-29" (local time, not UTC). Every log is
 * filed under one day key so that a day's entry can hold the night of sleep that
 * ended that morning plus every sleepiness check-in from that day.
 *
 * A logical day runs from 4 AM to 4 AM, so a bedtime check-in at 12:30 AM still
 * belongs to the day the person is ending (the day before on the calendar).
 */

export const DAY_START_HOUR = 4; // check-ins before 4 AM count toward the previous day
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Pads a number to two digits, e.g. 7 -> "07". */
function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

/** Returns the calendar day key ("YYYY-MM-DD") of a date in local time. */
export function toDayKey(date: Date): string {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

/** Turns a day key back into a Date at local midnight. */
export function fromDayKey(dayKey: string): Date {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Moves a day key forward (positive) or backward (negative) by whole days. */
export function addDays(dayKey: string, days: number): string {
  const date = fromDayKey(dayKey);
  date.setDate(date.getDate() + days);
  return toDayKey(date);
}

/** Day key using the 4 AM rule described at the top of this file. */
export function logicalDayKey(date: Date): string {
  if (date.getHours() < DAY_START_HOUR) {
    return toDayKey(new Date(date.getTime() - DAY_MS));
  }
  return toDayKey(date);
}

/** Today's logical day key. */
export function todayKey(): string {
  return toDayKey(new Date());
}

/** The window of time that belongs to a logical day (4 AM to 3:59 AM the next day). */
export function logicalDayRange(dayKey: string): { start: Date; end: Date } {
  const start = fromDayKey(dayKey);
  start.setHours(DAY_START_HOUR, 0, 0, 0);
  const end = new Date(start.getTime() + DAY_MS - 60 * 1000);
  return { start, end };
}

/** "11-29 Sunday": the title format used for a day entry (year left out for brevity). */
export function formatDayTitle(dayKey: string): string {
  const date = fromDayKey(dayKey);
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
  return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + weekday;
}

/** "11-29": short month-day label. */
export function formatShortDate(dayKey: string): string {
  const date = fromDayKey(dayKey);
  return pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

/** "Mon": short weekday name used on the chart x-axis. */
export function formatWeekday(dayKey: string): string {
  return fromDayKey(dayKey).toLocaleDateString('en-US', { weekday: 'short' });
}

/** "11:02 PM" */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** "8h 12m" from a length of time in milliseconds. */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours + 'h ' + pad(minutes) + 'm';
}

/**
 * ion-datetime reads and writes ISO strings without a time zone
 * ("2026-11-29T07:00:00"), which JavaScript treats as local time.
 */
export function toLocalIso(date: Date): string {
  return toDayKey(date) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':00';
}

/** Reads an ion-datetime value back into a Date (local time). */
export function fromLocalIso(value: string): Date {
  // Drop any time zone suffix so the value is always read as local time.
  return new Date(value.substring(0, 19));
}

/** "13:00" -> { hour: 13, minute: 0 } for reminder times stored in settings. */
export function parseClock(clock: string): { hour: number; minute: number } {
  const [hour, minute] = clock.split(':').map(Number);
  return { hour, minute };
}

/** "13:00" -> "1:00 PM" */
export function formatClock(clock: string): string {
  const { hour, minute } = parseClock(clock);
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return formatTime(date);
}

export { HOUR_MS, DAY_MS };
