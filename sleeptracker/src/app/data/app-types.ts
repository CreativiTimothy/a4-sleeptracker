/*
 * Shared types and constants that are not tied to a single page.
 */
import { OvernightSleepData } from './overnight-sleep-data';
import { StanfordSleepinessData } from './stanford-sleepiness-data';
import { SleepData } from './sleep-data';

/** The 5-point feeling (mood) scale shown as tappable emojis. */
export const FEELINGS = [
  { value: 1, emoji: '😢', label: 'Very sad' },
  { value: 2, emoji: '😟', label: 'Somewhat sad' },
  { value: 3, emoji: '😐', label: 'Neutral' },
  { value: 4, emoji: '🙂', label: 'Somewhat happy' },
  { value: 5, emoji: '😄', label: 'Very happy' },
];

/** Emoji for a feeling value. Averages are rounded to the nearest face. */
export function feelingEmoji(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const index = Math.min(5, Math.max(1, Math.round(value))) - 1;
  return FEELINGS[index].emoji;
}

/** One day in the Log tab: the night that ended that morning plus that day's check-ins. */
export interface DayEntry {
  dayKey: string;
  sleep: OvernightSleepData | null;
  checkIns: StanfordSleepinessData[];
  timeline: SleepData[]; // every log in the day, oldest first
  avgSleepiness: number | null;
  avgFeeling: number | null;
}

/** Everything on the Settings tab. Saved in the same SQLite database as the logs. */
export interface AppSettings {
  appearance: 'system' | 'light' | 'dark';
  accent: 'indigo' | 'lavender' | 'teal' | 'rose';
  logFeelings: boolean;
  logDiary: boolean;
  notificationsEnabled: boolean;
  vibrationEnabled: boolean;
  reminderTimes: string[]; // "HH:mm" in 24-hour time
  bedtimeReminderEnabled: boolean;
  bedtimeReminderTime: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: 'system',
  accent: 'indigo',
  logFeelings: true,
  logDiary: true,
  notificationsEnabled: false, // turned on by the user so the permission prompt has context
  vibrationEnabled: true,
  reminderTimes: ['13:00', '17:00'], // afternoon slump and late afternoon
  bedtimeReminderEnabled: false,
  bedtimeReminderTime: '22:30',
};

export const ACCENTS: { id: AppSettings['accent']; name: string; color: string }[] = [
  { id: 'indigo', name: 'Indigo', color: '#5b5fc7' },
  { id: 'lavender', name: 'Lavender', color: '#9b7fd4' },
  { id: 'teal', name: 'Teal', color: '#1f9e9a' },
  { id: 'rose', name: 'Rose', color: '#d65a7e' },
];

/** How one log is stored as a row in the SQLite "logs" table (also the export file format). */
export interface LogRow {
  id: string;
  type: 'overnight' | 'sleepiness';
  logged_at: number; // milliseconds since 1970
  day_key: string;
  sleep_start: number | null;
  sleep_end: number | null;
  sleepiness: number | null;
  feeling: number | null;
  diary: string | null;
  deleted_at: number | null;
}

export const DIARY_MAX_LENGTH = 2000;
export const TRASH_DAYS = 30; // Recently deleted logs are removed for good after this many days
