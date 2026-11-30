import { nanoid } from 'nanoid';
import { logicalDayKey } from '../utils/date-utils';

export class SleepData {
	id:string;
	loggedAt:Date;
	dayKey:string; // which day entry this log is filed under, e.g. "2026-11-29"
	deletedAt:Date | null = null; // set when the log is moved to "Recently deleted"

	constructor() {
		//Assign a random (unique) ID. This may be useful for comparison (e.g., are two logged entries the same).
		this.id = nanoid();
		this.loggedAt = new Date();
		this.dayKey = logicalDayKey(this.loggedAt);
	}

	summaryString():string {
		return 'Unknown sleep data';
	}

	dateString():string {
		return this.loggedAt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
	}

	/* Works out which day this log belongs to. Subclasses override this with their own rule. */
	computeDayKey():string {
		return logicalDayKey(this.loggedAt);
	}

	/* The time used to sort logs from top to bottom inside a day entry. */
	sortTime():number {
		return this.loggedAt.getTime();
	}
}
