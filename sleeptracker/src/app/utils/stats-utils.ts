/*
 * Numbers behind the Statistics tab for a rolling 7-day window.
 */
import { DayEntry, feelingEmoji } from '../data/app-types';
import { addDays, formatDuration, formatShortDate, formatTime, formatWeekday, fromDayKey, HOUR_MS } from './date-utils';

/** One point per day on the charts. null means nothing was logged for that value. */
export interface DayPoint {
  dayKey: string;
  label: string; // "Mon"
  date: string; // "11-29"
  hours: number | null; // exact sleep length
  hoursRounded: number | null; // rounded to the nearest 0.5 for the chart
  bed: number | null; // hours after noon of the previous day (10 = 10 PM, 13 = 1 AM)
  wake: number | null;
  sleepiness: number | null; // daily average, 1 decimal
  feeling: number | null; // daily average, 1 decimal
}

export interface StatTile {
  title: string;
  value: string;
  detail: string;
  dayKey?: string; // tiles that can be tapped to open a day
}

export interface WeekStats {
  points: DayPoint[];
  tiles: StatTile[];
  nights: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Converts a bedtime or wake time into "hours after noon of the day before the day key". */
export function hoursAfterNoon(dayKey: string, time: Date): number {
  const noon = fromDayKey(addDays(dayKey, -1));
  noon.setHours(12, 0, 0, 0);
  return (time.getTime() - noon.getTime()) / HOUR_MS;
}

/** Turns an "hours after noon" value back into a clock time like "10:45 PM". */
export function clockFromOffset(offset: number): string {
  const date = new Date(2000, 0, 1, 12, 0, 0);
  date.setTime(date.getTime() + offset * HOUR_MS);
  return formatTime(date);
}

/**
 * Builds the 7-day window ending on endDayKey.
 * getDay looks up one day's logs (SleepService.getDay).
 */
export function computeWeek(endDayKey: string, getDay: (dayKey: string) => DayEntry): WeekStats {
  const points: DayPoint[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dayKey = addDays(endDayKey, offset);
    const day = getDay(dayKey);
    const hours = day.sleep ? day.sleep.durationHours() : null;
    points.push({
      dayKey,
      label: formatWeekday(dayKey),
      date: formatShortDate(dayKey),
      hours,
      hoursRounded: hours === null ? null : Math.round(hours * 2) / 2,
      bed: day.sleep ? hoursAfterNoon(dayKey, day.sleep.sleepStart) : null,
      wake: day.sleep ? hoursAfterNoon(dayKey, day.sleep.sleepEnd) : null,
      sleepiness: day.avgSleepiness === null ? null : round1(day.avgSleepiness),
      feeling: day.avgFeeling === null ? null : round1(day.avgFeeling),
    });
  }

  const nights = points.filter((p) => p.hours !== null);
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const tiles: StatTile[] = [];

  // Order requested: duration, feeling, bedtime, wake time, longest night, shortest night.
  if (nights.length > 0) {
    tiles.push({ title: 'Average sleep', value: formatDuration(average(nights.map((p) => p.hours!)) * HOUR_MS),
      detail: nights.length + ' night' + (nights.length === 1 ? '' : 's') + ' logged' });
  } else {
    tiles.push({ title: 'Average sleep', value: '--', detail: 'No nights logged' });
  }

  const feelings = points.filter((p) => p.feeling !== null).map((p) => p.feeling!);
  tiles.push(feelings.length > 0
    ? { title: 'Average feeling', value: feelingEmoji(average(feelings)), detail: round1(average(feelings)).toFixed(1) + ' out of 5' }
    : { title: 'Average feeling', value: '--', detail: 'No feelings logged' });

  if (nights.length > 0) {
    tiles.push({ title: 'Average bedtime', value: clockFromOffset(average(nights.map((p) => p.bed!))), detail: 'Went to bed' });
    tiles.push({ title: 'Average wake time', value: clockFromOffset(average(nights.map((p) => p.wake!))), detail: 'Woke up' });
    const longest = nights.reduce((a, b) => (b.hours! > a.hours! ? b : a));
    const shortest = nights.reduce((a, b) => (b.hours! < a.hours! ? b : a));
    tiles.push({ title: 'Longest night', value: formatDuration(longest.hours! * HOUR_MS), detail: longest.date + ' ' + longest.label, dayKey: longest.dayKey });
    tiles.push({ title: 'Shortest night', value: formatDuration(shortest.hours! * HOUR_MS), detail: shortest.date + ' ' + shortest.label, dayKey: shortest.dayKey });
  } else {
    tiles.push({ title: 'Average bedtime', value: '--', detail: 'No nights logged' });
    tiles.push({ title: 'Average wake time', value: '--', detail: 'No nights logged' });
    tiles.push({ title: 'Longest night', value: '--', detail: 'No nights logged' });
    tiles.push({ title: 'Shortest night', value: '--', detail: 'No nights logged' });
  }

  return { points, tiles, nights: nights.length };
}
