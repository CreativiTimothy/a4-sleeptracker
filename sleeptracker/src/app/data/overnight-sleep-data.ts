import { SleepData } from './sleep-data';
import { toDayKey, formatDuration, formatTime } from '../utils/date-utils';

export class OvernightSleepData extends SleepData {
	/* These were private in the starter code. They are public now so pages can show and edit them. */
	public sleepStart:Date;
	public sleepEnd:Date;

	constructor(sleepStart:Date, sleepEnd:Date) {
		super();
		this.sleepStart = sleepStart;
		this.sleepEnd = sleepEnd;
		this.dayKey = this.computeDayKey(); // a night is filed under the day you woke up
	}

	override summaryString():string {
		var sleepStart_ms = this.sleepStart.getTime();
		var sleepEnd_ms = this.sleepEnd.getTime();

		// Calculate the difference in milliseconds
		var difference_ms = sleepEnd_ms - sleepStart_ms;

		// Convert to hours and minutes
		return Math.floor(difference_ms / (1000*60*60)) + " hours, " + Math.floor(difference_ms / (1000*60) % 60) + " minutes.";
	}

	override dateString():string {
		return "Night of " + this.sleepStart.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
	}

	/* Sunday night's sleep (ending Monday morning) is shown in Monday's entry. */
	override computeDayKey():string {
		return toDayKey(this.sleepEnd);
	}

	/* Sorted by bedtime, so the night always appears first in its day. */
	override sortTime():number {
		return this.sleepStart.getTime();
	}

	/** Length of the night in milliseconds. */
	durationMs():number {
		return this.sleepEnd.getTime() - this.sleepStart.getTime();
	}

	/** Length of the night in hours, e.g. 7.75. */
	durationHours():number {
		return this.durationMs() / (1000 * 60 * 60);
	}

	/** "8h 12m" */
	durationString():string {
		return formatDuration(this.durationMs());
	}

	/** "11:02 PM to 7:14 AM" */
	rangeString():string {
		return formatTime(this.sleepStart) + ' to ' + formatTime(this.sleepEnd);
	}
}
