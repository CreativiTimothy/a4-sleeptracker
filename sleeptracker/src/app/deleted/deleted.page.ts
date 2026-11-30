import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonBackButton, IonList, IonItem, IonItemSliding,
  IonItemOptions, IonItemOption, IonIcon, IonNote,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { refresh } from 'ionicons/icons';
import { SleepService } from '../services/sleep.service';
import { FeedbackService } from '../services/feedback.service';
import { DayEntry, TRASH_DAYS } from '../data/app-types';
import { DayRowComponent } from '../components/day-row/day-row.component';
import { LongPressDirective } from '../directives/long-press.directive';
import { formatDayTitle } from '../utils/date-utils';

/*
 * Settings > Recently deleted. Looks like the Log tab, but swiping shows a green Restore button.
 * Tapping a day opens its deleted logs so single logs can be restored.
 */
@Component({
  selector: 'app-deleted',
  templateUrl: './deleted.page.html',
  styleUrls: ['./deleted.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonBackButton, IonList, IonItem, IonItemSliding,
    IonItemOptions, IonItemOption, IonIcon, IonNote, RouterLink, DayRowComponent, LongPressDirective],
})
export class DeletedPage {
  readonly trashDays = TRASH_DAYS;

  days = computed<DayEntry[]>(() => {
    this.sleepService.changes();
    return this.sleepService.getDeletedDays();
  });

  constructor(private sleepService: SleepService, private feedback: FeedbackService) {
    addIcons({ refresh });
  }

  async restoreDay(day: DayEntry, sliding?: IonItemSliding): Promise<void> {
    await sliding?.close();
    const skipped = await this.sleepService.restoreDay(day.dayKey);
    if (skipped > 0) {
      await this.feedback.info('Could not restore everything',
        'The night of sleep was not restored because ' + formatDayTitle(day.dayKey)
        + ' already has a night logged. Delete that one first, then try again.');
    } else {
      this.feedback.success();
      await this.feedback.toast(formatDayTitle(day.dayKey) + ' restored');
    }
  }

  async confirmRestoreDay(day: DayEntry): Promise<void> {
    this.feedback.tap();
    const ok = await this.feedback.confirm('Restore ' + formatDayTitle(day.dayKey) + '?',
      'All ' + day.timeline.length + ' deleted logs of this day go back to the Log tab.', 'Restore');
    if (ok) {
      await this.restoreDay(day);
    }
  }
}
