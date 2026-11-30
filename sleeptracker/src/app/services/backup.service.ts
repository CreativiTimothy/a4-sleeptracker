import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { AppSettings, DIARY_MAX_LENGTH, LogRow } from '../data/app-types';
import { SleepService } from './sleep.service';
import { SettingsService } from './settings.service';
import { todayKey } from '../utils/date-utils';

/** The JSON file written by Export and read by Import. */
export interface BackupFile {
  app: 'sleeptracker';
  formatVersion: 1;
  exportedAt: string;
  settings: AppSettings;
  activeSleepStart: number | null;
  logs: LogRow[];
}

/*
 * Export and import of all data (logs, Recently deleted, and settings) as one JSON file.
 * - Phone: the file is written with Capacitor Filesystem, then the Share sheet lets the user
 *   save it to Files / Google Drive or attach it to an email.
 * - Browser: the file is downloaded.
 * Import checks every field before touching anything, so a wrong or damaged file can't break the app.
 */
@Injectable({
  providedIn: 'root'
})
export class BackupService {
  constructor(private sleepService: SleepService, private settingsService: SettingsService) {}

  /** Builds the backup and hands it to the user. */
  async exportData(): Promise<void> {
    const backup: BackupFile = {
      app: 'sleeptracker',
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: this.settingsService.settings(),
      activeSleepStart: this.sleepService.activeSleepStart()?.getTime() ?? null,
      logs: this.sleepService.exportRows(),
    };
    const json = JSON.stringify(backup, null, 2);
    const fileName = 'sleeptracker-backup-' + todayKey() + '.json';

    if (Capacitor.isNativePlatform()) {
      // Write to the app's cache folder, then open the share sheet with that file.
      const file = await Filesystem.writeFile({
        path: fileName, data: json, directory: Directory.Cache, encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'Sleep Tracker backup',
        text: 'My Sleep Tracker data (' + backup.logs.length + ' logs)',
        files: [file.uri],
        dialogTitle: 'Save or send your backup',
      });
    } else {
      // Browser: make a temporary link to the text and "click" it to download.
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000); // free the memory once the download has started
    }
  }

  /**
   * Reads and checks a backup file. Throws an Error with a readable message if anything is wrong.
   * Nothing is changed until applyImport() is called.
   */
  parse(text: string): BackupFile {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('This file is not a Sleep Tracker backup (it is not valid JSON).');
    }
    const file = data as Partial<BackupFile>;
    if (!file || typeof file !== 'object' || file.app !== 'sleeptracker') {
      throw new Error('This file is not a Sleep Tracker backup.');
    }
    if (file.formatVersion !== 1) {
      throw new Error('This backup was made by a newer version of the app.');
    }
    if (!Array.isArray(file.logs)) {
      throw new Error('The backup has no logs list.');
    }

    const ids = new Set<string>();
    file.logs.forEach((row, index) => {
      const problem = this.checkRow(row);
      if (problem) {
        throw new Error('Log #' + (index + 1) + ' is damaged: ' + problem);
      }
      if (ids.has(row.id)) {
        throw new Error('Log #' + (index + 1) + ' is a duplicate.');
      }
      ids.add(row.id);
    });

    return {
      app: 'sleeptracker',
      formatVersion: 1,
      exportedAt: String(file.exportedAt ?? ''),
      settings: this.cleanSettings(file.settings),
      activeSleepStart: typeof file.activeSleepStart === 'number' ? file.activeSleepStart : null,
      logs: file.logs,
    };
  }

  /** Replaces everything with the backup's contents. */
  async applyImport(backup: BackupFile): Promise<void> {
    await this.sleepService.importRows(backup.logs, backup.activeSleepStart);
    await this.settingsService.replaceAll(backup.settings);
  }

  /** Returns a description of the first problem in a row, or null if it is fine. */
  private checkRow(row: LogRow): string | null {
    const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    if (!row || typeof row !== 'object') return 'not an object';
    if (typeof row.id !== 'string' || row.id.length === 0) return 'missing id';
    if (row.type !== 'overnight' && row.type !== 'sleepiness') return 'unknown type';
    if (!isNumber(row.logged_at)) return 'bad logged time';
    if (typeof row.day_key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.day_key)) return 'bad day';
    if (row.deleted_at !== null && !isNumber(row.deleted_at)) return 'bad deleted time';
    if (row.type === 'overnight') {
      if (!isNumber(row.sleep_start) || !isNumber(row.sleep_end)) return 'missing bed or wake time';
      if (row.sleep_end! <= row.sleep_start!) return 'wake-up is before bedtime';
    } else {
      if (!Number.isInteger(row.sleepiness) || row.sleepiness! < 1 || row.sleepiness! > 7) return 'sleepiness must be 1 to 7';
      if (row.feeling !== null && (!Number.isInteger(row.feeling) || row.feeling < 1 || row.feeling > 5)) return 'feeling must be 1 to 5';
      if (row.diary !== null && (typeof row.diary !== 'string' || row.diary.length > DIARY_MAX_LENGTH)) return 'diary note is too long';
    }
    return null;
  }

  /** Keeps only known settings with the right types (anything else falls back to the default). */
  private cleanSettings(raw: unknown): AppSettings {
    const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const current = this.settingsService.settings();
    const pick = <K extends keyof AppSettings>(key: K, valid: (v: unknown) => boolean): AppSettings[K] =>
      (valid(s[key]) ? s[key] : current[key]) as AppSettings[K];
    const isBool = (v: unknown) => typeof v === 'boolean';
    const isClock = (v: unknown) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
    return {
      appearance: pick('appearance', (v) => v === 'system' || v === 'light' || v === 'dark'),
      accent: pick('accent', (v) => ['indigo', 'lavender', 'teal', 'rose'].includes(v as string)),
      logFeelings: pick('logFeelings', isBool),
      logDiary: pick('logDiary', isBool),
      notificationsEnabled: pick('notificationsEnabled', isBool),
      vibrationEnabled: pick('vibrationEnabled', isBool),
      reminderTimes: pick('reminderTimes', (v) => Array.isArray(v) && v.length <= 10 && v.every(isClock)),
      bedtimeReminderEnabled: pick('bedtimeReminderEnabled', isBool),
      bedtimeReminderTime: pick('bedtimeReminderTime', isClock),
    };
  }
}
