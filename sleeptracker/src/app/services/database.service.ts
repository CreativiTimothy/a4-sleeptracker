import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { LogRow } from '../data/app-types';

/*
 * Permanent storage (Option 2: backing up logged data).
 *
 * Uses the Capacitor community SQLite plugin from the "Databases and Local Storage" lecture:
 * - On a phone or emulator, data lives in a real SQLite database file on the device.
 * - In the browser (ionic serve), the same plugin runs SQLite in WebAssembly through the
 *   <jeep-sqlite> web component and saves the database into IndexedDB.
 * Either way, everything logged is still there after the app is closed or the page is refreshed.
 *
 * Two tables:
 * - logs: one row per overnight sleep or sleepiness check-in (see LogRow in app-types.ts)
 * - settings: key/value pairs, with values saved as JSON text
 */

const DB_NAME = 'sleeptracker';
const DB_VERSION = 1;

const CREATE_TABLES = `
CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL,
  logged_at INTEGER NOT NULL,
  day_key TEXT NOT NULL,
  sleep_start INTEGER,
  sleep_end INTEGER,
  sleepiness INTEGER,
  feeling INTEGER,
  diary TEXT,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_logs_day ON logs (day_key);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

const INSERT_LOG = `INSERT OR REPLACE INTO logs
  (id, type, logged_at, day_key, sleep_start, sleep_end, sleepiness, feeling, diary, deleted_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

@Injectable({
  providedIn: 'root'
})
export class DatabaseService {
  private sqlite = new SQLiteConnection(CapacitorSQLite); // wrapper object from the plugin
  private db: SQLiteDBConnection | null = null;
  private isWeb = Capacitor.getPlatform() === 'web'; // 'web', 'ios', or 'android'

  /** False if the database could not be opened. The app then still works, but only in memory. */
  available = false;

  /** Opens (or creates) the database and its tables. Called once when the app starts. */
  async init(): Promise<void> {
    try {
      if (this.isWeb) {
        await this.initWebStore();
      }

      // Reuse an existing connection (e.g. after a live reload) instead of opening a second one.
      const consistency = await this.sqlite.checkConnectionsConsistency();
      const exists = (await this.sqlite.isConnection(DB_NAME, false)).result;
      if (consistency.result && exists) {
        this.db = await this.sqlite.retrieveConnection(DB_NAME, false);
      } else {
        this.db = await this.sqlite.createConnection(DB_NAME, false, 'no-encryption', DB_VERSION, false);
      }

      await this.db.open();
      await this.db.execute(CREATE_TABLES);
      await this.saveWebStore();
      this.available = true;
    } catch (error) {
      console.error('SQLite could not be opened, falling back to memory only', error);
      this.available = false;
    }
  }

  /** The browser version needs the <jeep-sqlite> element on the page before the store can start. */
  private async initWebStore(): Promise<void> {
    if (!document.querySelector('jeep-sqlite')) {
      const jeepEl = document.createElement('jeep-sqlite');
      jeepEl.setAttribute('autosave', 'true'); // write changes to IndexedDB automatically
      document.body.appendChild(jeepEl);
    }
    await customElements.whenDefined('jeep-sqlite');
    await this.sqlite.initWebStore();
  }

  /** In the browser, copies the in-memory database into IndexedDB so it survives a refresh. */
  private async saveWebStore(): Promise<void> {
    if (this.isWeb) {
      await this.sqlite.saveToStore(DB_NAME);
    }
  }

  /** Every saved log, including ones in Recently deleted. */
  async getAllLogs(): Promise<LogRow[]> {
    if (!this.db || !this.available) {
      return [];
    }
    const result = await this.db.query('SELECT * FROM logs');
    return (result.values ?? []) as LogRow[];
  }

  /** Inserts or updates one or more logs in a single transaction. */
  async saveLogs(rows: LogRow[]): Promise<void> {
    if (!this.db || !this.available || rows.length === 0) {
      return;
    }
    const set = rows.map((row) => ({ statement: INSERT_LOG, values: this.rowValues(row) }));
    await this.db.executeSet(set, true); // true = run inside a transaction (all or nothing)
    await this.saveWebStore();
  }

  /** Permanently removes logs by id (used when Recently deleted items expire). */
  async deleteLogs(ids: string[]): Promise<void> {
    if (!this.db || !this.available || ids.length === 0) {
      return;
    }
    const set = ids.map((id) => ({ statement: 'DELETE FROM logs WHERE id = ?', values: [id] }));
    await this.db.executeSet(set, true);
    await this.saveWebStore();
  }

  /** Replaces every log with a new list (used by Import and Erase all data). */
  async replaceAllLogs(rows: LogRow[]): Promise<void> {
    if (!this.db || !this.available) {
      return;
    }
    const set = [
      { statement: 'DELETE FROM logs', values: [] as unknown[] },
      ...rows.map((row) => ({ statement: INSERT_LOG, values: this.rowValues(row) })),
    ];
    await this.db.executeSet(set, true);
    await this.saveWebStore();
  }

  /** Reads one setting. Returns null when it was never saved. */
  async getSetting<T>(key: string): Promise<T | null> {
    if (!this.db || !this.available) {
      return null;
    }
    const result = await this.db.query('SELECT value FROM settings WHERE key = ?', [key]);
    const row = result.values?.[0];
    return row ? (JSON.parse(row.value) as T) : null;
  }

  /** Saves one setting as JSON text. */
  async setSetting(key: string, value: unknown): Promise<void> {
    if (!this.db || !this.available) {
      return;
    }
    await this.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
    await this.saveWebStore();
  }

  /** Column values in the same order as INSERT_LOG. */
  private rowValues(row: LogRow): unknown[] {
    return [row.id, row.type, row.logged_at, row.day_key, row.sleep_start, row.sleep_end,
      row.sleepiness, row.feeling, row.diary, row.deleted_at];
  }
}
