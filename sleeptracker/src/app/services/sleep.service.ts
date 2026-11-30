import { Injectable, signal } from '@angular/core';
import { SleepData } from '../data/sleep-data';
import { OvernightSleepData } from '../data/overnight-sleep-data';
import { StanfordSleepinessData } from '../data/stanford-sleepiness-data';
import { DayEntry, LogRow, TRASH_DAYS } from '../data/app-types';
import { DatabaseService } from './database.service';
import { SettingsService } from './settings.service';
import { addDays, DAY_MS, fromDayKey, HOUR_MS, todayKey, toDayKey } from '../utils/date-utils';

const ACTIVE_SLEEP_KEY = 'active-sleep-start';

/** Result of checking a night of sleep before it is saved (error prevention). */
export interface SleepValidation {
	wakeBeforeBed:boolean; // woke up at or before going to bed: both fields turn red
	errors:string[]; // problems that block saving
	warnings:string[]; // unusual but possible values: the user is asked to confirm
}

@Injectable({
  providedIn: 'root'
})
export class SleepService {
	/* The starter's fake data is replaced by a "Load sample data" button in Settings, so this starts off. */
	private static LoadDefaultData:boolean = false;
	public static AllSleepData:SleepData[] = [];
	public static AllOvernightData:OvernightSleepData[] = [];
	public static AllSleepinessData:StanfordSleepinessData[] = [];
	public static DeletedSleepData:SleepData[] = []; // logs in "Recently deleted"

	/*
	 * Pages can't watch the static arrays above, so every change bumps this signal.
	 * Pages read changes() inside computed() values, and Angular redraws them when it changes.
	 */
	readonly changes = signal<number>(0);

	/* When the user tapped "Start sleep". null when no night is in progress. */
	readonly activeSleepStart = signal<Date | null>(null);

	constructor(private database:DatabaseService, private settingsService:SettingsService) {
		if(SleepService.LoadDefaultData) {
			this.addDefaultData();
		SleepService.LoadDefaultData = false;
	}
	}

	/** Opens the database and loads everything that was saved last time. Runs once at app start. */
	async init():Promise<void> {
		await this.database.init();
		await this.settingsService.init();

		SleepService.AllSleepData = [];
		SleepService.AllOvernightData = [];
		SleepService.AllSleepinessData = [];
		SleepService.DeletedSleepData = [];
		const rows = await this.database.getAllLogs();
		for (const row of rows) {
			const record = this.fromRow(row);
			if (record.deletedAt) {
				SleepService.DeletedSleepData.push(record);
			} else {
				this.addToActive(record);
			}
		}

		const activeStart = await this.database.getSetting<number>(ACTIVE_SLEEP_KEY);
		this.activeSleepStart.set(activeStart ? new Date(activeStart) : null);

		await this.purgeExpired();
		this.bump();
	}

	private addDefaultData() {
		var goToBed = new Date();
		goToBed.setDate(goToBed.getDate() - 1); //set to yesterday
		goToBed.setHours(1, 3, 0); //1:03am
		var wakeUp = new Date();
		wakeUp.setTime(goToBed.getTime() + 8 * 60 * 60 * 1000); //Sleep for exactly eight hours, waking up at 9:03am
		this.logOvernightData(new OvernightSleepData(goToBed, wakeUp)); // add that person was asleep 1am-9am yesterday
		var sleepinessDate = new Date();
		sleepinessDate.setDate(sleepinessDate.getDate() - 1); //set to yesterday
		sleepinessDate.setHours(14, 38, 0); //2:38pm
		this.logSleepinessData(new StanfordSleepinessData(4, sleepinessDate)); // add sleepiness at 2pm
		goToBed = new Date();
		goToBed.setDate(goToBed.getDate() - 1); //set to yesterday
		goToBed.setHours(23, 11, 0); //11:11pm
		wakeUp = new Date();
		wakeUp.setTime(goToBed.getTime() + 9 * 60 * 60 * 1000); //Sleep for exactly nine hours
		this.logOvernightData(new OvernightSleepData(goToBed, wakeUp));
	}

	public async logOvernightData(sleepData:OvernightSleepData) {
		SleepService.AllSleepData.push(sleepData);
		SleepService.AllOvernightData.push(sleepData);
		await this.save([sleepData]); // also write it to SQLite
	}

	public async logSleepinessData(sleepData:StanfordSleepinessData) {
		SleepService.AllSleepData.push(sleepData);
		SleepService.AllSleepinessData.push(sleepData);
		await this.save([sleepData]); // also write it to SQLite
	}

	/** Saves an edited log (e.g. a changed time, emoji, or diary note). */
	async updateLog(record:SleepData, keepDay = false):Promise<void> {
		if (!keepDay) {
			record.dayKey = record.computeDayKey(); // a changed time can move it to another day
		}
		await this.save([record]);
	}

	/** Moves logs to Recently deleted. Returns them so an Undo button can restore them. */
	async deleteLogs(records:SleepData[]):Promise<SleepData[]> {
		const now = new Date();
		for (const record of records) {
			this.removeFromActive(record);
			record.deletedAt = now;
			SleepService.DeletedSleepData.push(record);
		}
		await this.save(records);
		return records;
	}

	/** Deletes every log in one day entry. */
	async deleteDay(dayKey:string):Promise<SleepData[]> {
		return this.deleteLogs(SleepService.AllSleepData.filter((r) => r.dayKey === dayKey));
	}

	/**
	 * Brings logs back from Recently deleted.
	 * A night of sleep is skipped if its day already has another night or it would overlap one.
	 * Returns how many logs could not be restored.
	 */
	async restoreLogs(records:SleepData[]):Promise<number> {
		const restored:SleepData[] = [];
		for (const record of records) {
			if (record instanceof OvernightSleepData) {
				const check = this.validateSleep(record.sleepStart, record.sleepEnd, record.id, false);
				if (check.errors.length > 0) {
					continue;
				}
			}
			SleepService.DeletedSleepData = SleepService.DeletedSleepData.filter((r) => r.id !== record.id);
			record.deletedAt = null;
			this.addToActive(record);
			restored.push(record);
		}
		await this.save(restored);
		return records.length - restored.length;
	}

	/** Restores every deleted log of one day. */
	async restoreDay(dayKey:string):Promise<number> {
		return this.restoreLogs(SleepService.DeletedSleepData.filter((r) => r.dayKey === dayKey));
	}

	/** Removes logs that have been in Recently deleted for more than 30 days. */
	private async purgeExpired():Promise<void> {
		const cutoff = Date.now() - TRASH_DAYS * DAY_MS;
		const expired = SleepService.DeletedSleepData.filter((r) => r.deletedAt && r.deletedAt.getTime() < cutoff);
		SleepService.DeletedSleepData = SleepService.DeletedSleepData.filter((r) => !expired.includes(r));
		await this.database.deleteLogs(expired.map((r) => r.id));
	}

	/* Reading data for the pages */

	/** Every day that has at least one log, newest first. */
	getDays():DayEntry[] {
		return this.groupIntoDays(SleepService.AllSleepData);
	}

	/** One day entry (an empty one if nothing is logged yet). */
	getDay(dayKey:string):DayEntry {
		return this.buildDay(dayKey, SleepService.AllSleepData.filter((r) => r.dayKey === dayKey));
	}

	/** Days that have deleted logs, for the Recently deleted page. */
	getDeletedDays():DayEntry[] {
		return this.groupIntoDays(SleepService.DeletedSleepData);
	}

	getDeletedDay(dayKey:string):DayEntry {
		return this.buildDay(dayKey, SleepService.DeletedSleepData.filter((r) => r.dayKey === dayKey));
	}

	/** The night of sleep filed under a day, if there is one. */
	sleepForDay(dayKey:string):OvernightSleepData | null {
		return SleepService.AllOvernightData.find((s) => s.dayKey === dayKey) ?? null;
	}

	/** The most recent night of sleep (shown on the Log tab as "Last night"). */
	latestSleep():OvernightSleepData | null {
		let latest:OvernightSleepData | null = null;
		for (const sleep of SleepService.AllOvernightData) {
			if (!latest || sleep.sleepEnd > latest.sleepEnd) {
				latest = sleep;
			}
		}
		return latest;
	}

	/** The last sleepiness rating, used as the starting value of the wheel picker (1 if none yet). */
	lastSleepiness():number {
		let latest:StanfordSleepinessData | null = null;
		for (const checkIn of SleepService.AllSleepinessData) {
			if (!latest || checkIn.loggedAt > latest.loggedAt) {
				latest = checkIn;
			}
		}
		return latest ? latest.sleepiness : 1;
	}

	/* Error prevention for nights of sleep */

	/**
	 * Checks a night before saving it.
	 * ignoreId skips the night being edited so it doesn't conflict with itself.
	 */
	validateSleep(start:Date, end:Date, ignoreId?:string, includeWarnings = true):SleepValidation {
		const result:SleepValidation = { wakeBeforeBed: false, errors: [], warnings: [] };
		const now = Date.now() + 60 * 1000; // one minute of slack for clocks

		if (end.getTime() <= start.getTime()) {
			result.wakeBeforeBed = true;
			result.errors.push('When you woke up can\'t be before (or the same as) when you went to bed.');
		}
		if (start.getTime() > now || end.getTime() > now) {
			result.errors.push('Times in the future can\'t be logged yet.');
		}

		const others = SleepService.AllOvernightData.filter((s) => s.id !== ignoreId);
		const dayKey = toDayKey(end);
		if (others.some((s) => s.dayKey === dayKey)) {
			result.errors.push('A night of sleep ending on this day is already logged. Edit that one instead.');
		}
		const overlap = others.find((s) => start < s.sleepEnd && end > s.sleepStart);
		if (overlap && !result.wakeBeforeBed) {
			result.errors.push('This overlaps another night of sleep (' + overlap.rangeString() + ').');
		}

		if (includeWarnings && !result.wakeBeforeBed) {
			const hours = (end.getTime() - start.getTime()) / HOUR_MS;
			if (hours > 14) {
				result.warnings.push('That is more than 14 hours of sleep.');
			} else if (hours < 1) {
				result.warnings.push('That is less than 1 hour of sleep.');
			}
		}
		return result;
	}

	/* Start / Stop button */

	/** Remembers the bedtime. Saved to the database so it survives the app being closed overnight. */
	async startSleep(at:Date = new Date()):Promise<void> {
		this.activeSleepStart.set(at);
		await this.database.setSetting(ACTIVE_SLEEP_KEY, at.getTime());
	}

	/** Forgets the bedtime without saving a night (e.g. Start was tapped by accident). */
	async cancelActiveSleep():Promise<void> {
		this.activeSleepStart.set(null);
		await this.database.setSetting(ACTIVE_SLEEP_KEY, null);
	}

	/* Sample data, erase, import, and export */

	/** Adds about two weeks of believable example logs to days that have nothing logged. */
	async loadSampleData():Promise<number> {
		// Example diary notes for each check-in of the day (morning, 1 PM, 5 PM, bedtime).
		const notes = [
			['Woke up twice in the night, room was too warm.', 'Alarm went off and I felt groggy.', 'Actually felt rested this morning!'],
			['Classic afternoon slump after lunch.', 'Walked outside at lunch and felt a lot better.', 'Had a second coffee to get through class.'],
			['Long day of classes, really tired by the evening.', 'Good workout today.', 'Took a short nap after class.'],
			['Couldn\'t stop thinking about my exam tomorrow.', 'Scrolled on my phone in bed for too long.', 'Felt calm. Meditated for 10 minutes before bed.'],
		];
		const random = (min:number, max:number) => min + Math.random() * (max - min);
		const now = Date.now();
		const added:SleepData[] = [];
		const filledDays = new Set(SleepService.AllSleepData.map((r) => r.dayKey));

		// Bedtimes for each night, so a day's bedtime check-in lines up with the next night.
		const bedtimes = new Map<string, Date>();
		for (let offset = -14; offset <= 1; offset++) {
			const dayKey = addDays(todayKey(), offset);
			const bed = fromDayKey(addDays(dayKey, -1));
			bed.setHours(22, 0, 0, 0);
			bed.setTime(bed.getTime() + random(0, 180) * 60 * 1000); // 10 PM to 1 AM
			bedtimes.set(dayKey, bed);
		}

		for (let offset = -13; offset <= 0; offset++) {
			const dayKey = addDays(todayKey(), offset);
			if (filledDays.has(dayKey)) {
				continue; // never mix sample data into a day the user logged
			}
			const bed = bedtimes.get(dayKey)!;
			const hours = random(5, 9);
			const wake = new Date(bed.getTime() + hours * HOUR_MS);
			if (wake.getTime() < now) {
				added.push(new OvernightSleepData(bed, wake));
			}
			// Less sleep means sleepier and a lower mood, so the charts tell a story.
			const tiredness = Math.max(0, 8 - hours);
			const checkInTimes = [
				new Date(wake.getTime() + 10 * 60 * 1000),
				this.atTime(dayKey, 13, random(-20, 20)),
				this.atTime(dayKey, 17, random(-20, 20)),
				new Date(bedtimes.get(addDays(dayKey, 1))!.getTime() - 5 * 60 * 1000),
			];
			const baseSleepiness = [3, 4, 3, 5];
			checkInTimes.forEach((time, index) => {
				if (time.getTime() >= now) {
					return;
				}
				const sleepiness = Math.round(Math.min(7, Math.max(1, baseSleepiness[index] + tiredness * 0.8 + random(-1, 1))));
				const checkIn = new StanfordSleepinessData(sleepiness, time);
				checkIn.feeling = Math.round(Math.min(5, Math.max(1, 4 - tiredness * 0.6 + random(-1, 1))));
				if (Math.random() < 0.45) {
					checkIn.diary = notes[index][Math.floor(Math.random() * notes[index].length)];
				}
				checkIn.dayKey = dayKey; // keep it with its sample day even if it is after midnight
				added.push(checkIn);
			});
		}

		for (const record of added) {
			this.addToActive(record);
		}
		await this.save(added);
		return added.length;
	}

	/** Permanently deletes every log, including Recently deleted. Settings are kept. */
	async eraseAll():Promise<void> {
		SleepService.AllSleepData = [];
		SleepService.AllOvernightData = [];
		SleepService.AllSleepinessData = [];
		SleepService.DeletedSleepData = [];
		await this.database.replaceAllLogs([]);
		await this.cancelActiveSleep();
		this.bump();
	}

	/** Every log as plain rows, for the export file. */
	exportRows():LogRow[] {
		return [...SleepService.AllSleepData, ...SleepService.DeletedSleepData].map((r) => this.toRow(r));
	}

	/** Replaces all logs with rows from an import file (already validated by BackupService). */
	async importRows(rows:LogRow[], activeSleepStart:number | null):Promise<void> {
		SleepService.AllSleepData = [];
		SleepService.AllOvernightData = [];
		SleepService.AllSleepinessData = [];
		SleepService.DeletedSleepData = [];
		for (const row of rows) {
			const record = this.fromRow(row);
			if (record.deletedAt) {
				SleepService.DeletedSleepData.push(record);
			} else {
				this.addToActive(record);
			}
		}
		await this.database.replaceAllLogs(rows);
		if (activeSleepStart) {
			await this.startSleep(new Date(activeSleepStart));
		} else {
			await this.cancelActiveSleep();
		}
		this.bump();
	}

	/* Helpers */

	/** Writes logs to SQLite, then tells the pages to refresh. */
	private async save(records:SleepData[]):Promise<void> {
		this.bump();
		await this.database.saveLogs(records.map((r) => this.toRow(r)));
	}

	private bump():void {
		this.changes.set(this.changes() + 1);
	}

	private addToActive(record:SleepData):void {
		SleepService.AllSleepData.push(record);
		if (record instanceof OvernightSleepData) {
			SleepService.AllOvernightData.push(record);
		} else if (record instanceof StanfordSleepinessData) {
			SleepService.AllSleepinessData.push(record);
		}
	}

	private removeFromActive(record:SleepData):void {
		SleepService.AllSleepData = SleepService.AllSleepData.filter((r) => r.id !== record.id);
		SleepService.AllOvernightData = SleepService.AllOvernightData.filter((r) => r.id !== record.id);
		SleepService.AllSleepinessData = SleepService.AllSleepinessData.filter((r) => r.id !== record.id);
	}

	/** A Date on a given day at a given hour, shifted by some minutes. */
	private atTime(dayKey:string, hour:number, minuteOffset:number):Date {
		const date = fromDayKey(dayKey);
		date.setHours(hour, 0, 0, 0);
		return new Date(date.getTime() + minuteOffset * 60 * 1000);
	}

	/** Groups logs by day key and sorts the days newest first. */
	private groupIntoDays(records:SleepData[]):DayEntry[] {
		const byDay = new Map<string, SleepData[]>();
		for (const record of records) {
			const list = byDay.get(record.dayKey) ?? [];
			list.push(record);
			byDay.set(record.dayKey, list);
		}
		return [...byDay.entries()]
			.map(([dayKey, list]) => this.buildDay(dayKey, list))
			.sort((a, b) => b.dayKey.localeCompare(a.dayKey));
	}

	/** Builds the summary for one day: its night, its check-ins, and their averages. */
	private buildDay(dayKey:string, records:SleepData[]):DayEntry {
		const timeline = [...records].sort((a, b) => a.sortTime() - b.sortTime());
		const sleep = (timeline.find((r) => r instanceof OvernightSleepData) as OvernightSleepData) ?? null;
		const checkIns = timeline.filter((r) => r instanceof StanfordSleepinessData) as StanfordSleepinessData[];
		const feelings = checkIns.map((c) => c.feeling).filter((f): f is number => f !== null);
		return {
			dayKey,
			sleep,
			checkIns,
			timeline,
			avgSleepiness: checkIns.length ? this.average(checkIns.map((c) => c.sleepiness)) : null,
			avgFeeling: feelings.length ? this.average(feelings) : null,
		};
	}

	private average(values:number[]):number {
		return values.reduce((sum, v) => sum + v, 0) / values.length;
	}

	/** Converts a log object into a database row. */
	toRow(record:SleepData):LogRow {
		const isSleep = record instanceof OvernightSleepData;
		const checkIn = record instanceof StanfordSleepinessData ? record : null;
		return {
			id: record.id,
			type: isSleep ? 'overnight' : 'sleepiness',
			logged_at: record.loggedAt.getTime(),
			day_key: record.dayKey,
			sleep_start: isSleep ? (record as OvernightSleepData).sleepStart.getTime() : null,
			sleep_end: isSleep ? (record as OvernightSleepData).sleepEnd.getTime() : null,
			sleepiness: checkIn ? checkIn.sleepiness : null,
			feeling: checkIn ? checkIn.feeling : null,
			diary: checkIn ? checkIn.diary : null,
			deleted_at: record.deletedAt ? record.deletedAt.getTime() : null,
		};
	}

	/** Converts a database row back into an OvernightSleepData or StanfordSleepinessData object. */
	fromRow(row:LogRow):SleepData {
		let record:SleepData;
		if (row.type === 'overnight') {
			record = new OvernightSleepData(new Date(Number(row.sleep_start)), new Date(Number(row.sleep_end)));
		} else {
			const checkIn = new StanfordSleepinessData(Number(row.sleepiness), new Date(Number(row.logged_at)));
			checkIn.feeling = row.feeling === null || row.feeling === undefined ? null : Number(row.feeling);
			checkIn.diary = row.diary ?? '';
			record = checkIn;
		}
		record.id = row.id; // keep the saved id instead of the new random one
		record.loggedAt = new Date(Number(row.logged_at));
		record.dayKey = row.day_key;
		record.deletedAt = row.deleted_at ? new Date(Number(row.deleted_at)) : null;
		return record;
	}
}
