import { Component, Input } from '@angular/core';
import { IonLabel } from '@ionic/angular/standalone';
import { DayEntry, feelingEmoji } from '../../data/app-types';
import { formatDayTitle } from '../../utils/date-utils';

/*
 * The summary text for one day in a list (used by the Log tab and Recently deleted):
 * "11-29 Sunday", then small text with the night (duration, bedtime, wake time) and the day's feeling.
 */
@Component({
  selector: 'app-day-row',
  templateUrl: './day-row.component.html',
  styleUrls: ['./day-row.component.scss'],
  imports: [IonLabel],
})
export class DayRowComponent {
  @Input({ required: true }) day!: DayEntry;
  @Input() deletedMode = false; // Recently deleted shows how many logs were removed

  get title(): string {
    return formatDayTitle(this.day.dayKey);
  }

  get feeling(): string {
    return feelingEmoji(this.day.avgFeeling);
  }

  get sleepinessText(): string {
    if (this.day.avgSleepiness === null) {
      return '';
    }
    const count = this.day.checkIns.length;
    return 'Sleepiness ' + this.day.avgSleepiness.toFixed(1) + ' avg · ' + count + ' check-in' + (count === 1 ? '' : 's');
  }
}
