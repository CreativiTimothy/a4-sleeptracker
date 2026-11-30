/* from the Stanford Sleepiness Scale */
/* https://web.stanford.edu/~dement/sss.html */

import { SleepData } from './sleep-data';
import { logicalDayKey } from '../utils/date-utils';

/*
 * One "check-in": a Stanford Sleepiness Scale rating plus the optional mood
 * (feeling emoji, 1-5) and diary note logged at the same moment.
 * The scale wording below follows the UPenn copy of the scale linked in the assignment.
 */
export class StanfordSleepinessData extends SleepData {
	public static ScaleValues = [undefined,//Sleepiness scale starts at 1
	'Feeling active and vital; alert; wide awake', //1
	'Functioning at a high level, but not at peak; able to concentrate', //2
	'Relaxed; awake; not at full alertness; responsive', //3
	'A little foggy; not at peak; let down', //4
	'Fogginess; beginning to lose interest in remaining awake; slowed down', //5
	'Sleepiness; prefer to be lying down; fighting sleep; woozy', //6
	'Almost in reverie; sleep onset soon; lost struggle to remain awake']; //7

	/* Short labels that fit on one row of the scroll wheel picker (the full text is shown below the wheel). */
	public static ShortLabels = [undefined,
	'Wide awake',
	'Alert, not at peak',
	'Relaxed, responsive',
	'A little foggy',
	'Foggy, slowing down',
	'Sleepy, fighting sleep',
	'Sleep onset soon'];

	private loggedValue:number;
	public feeling:number | null = null; // 1 (very sad) to 5 (very happy), or null if not logged
	public diary:string = ''; // answer to "Anything on your mind?"

	constructor(loggedValue:number, loggedAt:Date = new Date()) {
		super();
		this.loggedValue = loggedValue;
		this.loggedAt = loggedAt;
		this.dayKey = this.computeDayKey(); // recompute now that loggedAt is known
	}

	override summaryString():string {
		return this.loggedValue + ": " + StanfordSleepinessData.ScaleValues[this.loggedValue];
	}

	/** The 1-7 rating. A getter/setter keeps the starter's private field while letting pages edit it. */
	get sleepiness():number {
		return this.loggedValue;
	}

	set sleepiness(value:number) {
		this.loggedValue = value;
	}

	/* Check-ins use the 4 AM rule, so a 12:30 AM bedtime check-in stays with the day being ended. */
	override computeDayKey():string {
		return logicalDayKey(this.loggedAt);
	}
}
