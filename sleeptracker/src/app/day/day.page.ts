import { Component, computed, Input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonBackButton, IonIcon, IonList,
  IonItem, IonItemSliding, IonItemOptions, IonItemOption, IonLabel, IonNote, ActionSheetController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { add, trashOutline, trash, moon, refresh, chatbubbleEllipsesOutline, happyOutline } from 'ionicons/icons';
import { SleepService } from '../services/sleep.service';
import { SettingsService } from '../services/settings.service';
import { FlowService } from '../services/flow.service';
import { FeedbackService } from '../services/feedback.service';
import { SleepData } from '../data/sleep-data';
import { OvernightSleepData } from '../data/overnight-sleep-data';
import { StanfordSleepinessData } from '../data/stanford-sleepiness-data';
import { DayEntry, feelingEmoji } from '../data/app-types';
import { LongPressDirective } from '../directives/long-press.directive';
import { formatDayTitle, formatTime, todayKey } from '../utils/date-utils';

/*
 * One day entry, opened from the Log tab (or from Recently deleted, where it is read-only).
 * Every log of the day is listed in time order: the night of sleep first, then each check-in.
 * Tap the part of a log you want to change (time, sleepiness, emoji, or diary text).
 * Swipe left or press and hold a log to delete it. The trash icon deletes the whole day.
 */
@Component({
  selector: 'app-day',
  templateUrl: './day.page.html',
  styleUrls: ['./day.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonBackButton, IonIcon, IonList,
    IonItem, IonItemSliding, IonItemOptions, IonItemOption, IonLabel, IonNote, LongPressDirective],
})
export class DayPage {
  // Route parameters arrive as @Input()s because main.ts uses withComponentInputBinding().
  @Input() set dayKey(value: string) {
    this.key.set(value);
  }
  @Input() trash = false; // true when opened from Settings > Recently deleted (set in app.routes.ts)

  key = signal<string>(todayKey());

  day = computed<DayEntry>(() => {
    this.sleepService.changes(); // re-run after every change
    return this.trash ? this.sleepService.getDeletedDay(this.key()) : this.sleepService.getDay(this.key());
  });
  title = computed(() => formatDayTitle(this.key()));

  constructor(
    private sleepService: SleepService,
    public settingsService: SettingsService,
    private flow: FlowService,
    private feedback: FeedbackService,
    private actionSheetController: ActionSheetController,
    private router: Router,
  ) {
    addIcons({ add, trashOutline, trash, moon, refresh, chatbubbleEllipsesOutline, happyOutline });
  }

  get backHref(): string {
    return this.trash ? '/tabs/settings/deleted' : '/tabs/log';
  }

  /* Helpers for the template (it can't use instanceof) */

  asNight(log: SleepData): OvernightSleepData | null {
    return log instanceof OvernightSleepData ? log : null;
  }

  asCheckIn(log: SleepData): StanfordSleepinessData | null {
    return log instanceof StanfordSleepinessData ? log : null;
  }

  time(date: Date): string {
    return formatTime(date);
  }

  emoji(value: number | null): string {
    return feelingEmoji(value);
  }

  scaleText(value: number): string {
    return StanfordSleepinessData.ScaleValues[value] ?? '';
  }

  /** "Morning check-in", "Afternoon check-in", ... based on the time it was logged. */
  checkInLabel(checkIn: StanfordSleepinessData): string {
    const hour = checkIn.loggedAt.getHours();
    if (hour >= 4 && hour < 12) {
      return 'Morning check-in';
    }
    if (hour >= 12 && hour < 17) {
      return 'Afternoon check-in';
    }
    return hour >= 17 && hour < 21 ? 'Evening check-in' : 'Bedtime check-in';
  }

  /* Editing (tap on what you want to change) */

  editNight(night: OvernightSleepData): void {
    if (!this.trash) {
      this.flow.editNight(night);
    }
  }

  editTime(checkIn: StanfordSleepinessData): void {
    if (!this.trash) {
      this.flow.editCheckInTime(checkIn);
    }
  }

  editSleepiness(checkIn: StanfordSleepinessData): void {
    if (!this.trash) {
      this.flow.editSleepiness(checkIn);
    }
  }

  editFeeling(checkIn: StanfordSleepinessData): void {
    if (!this.trash) {
      this.flow.editFeeling(checkIn);
    }
  }

  editDiary(checkIn: StanfordSleepinessData): void {
    if (!this.trash) {
      this.flow.editDiary(checkIn);
    }
  }

  /** "+" button: choose what to add. Night of sleep is hidden when the day already has one. */
  async add(): Promise<void> {
    const buttons = [];
    if (!this.day().sleep) {
      buttons.push({ text: 'Night of sleep', icon: 'moon', handler: () => { this.flow.addPastNight(this.key()); } });
    }
    buttons.push({ text: 'Check-in (sleepiness, feeling, diary)', icon: 'happy-outline',
      handler: () => { this.flow.addCheckInForDay(this.key()); } });
    buttons.push({ text: 'Cancel', role: 'cancel' } as never);
    const sheet = await this.actionSheetController.create({ header: 'Add to ' + this.title(), buttons });
    await sheet.present();
  }

  /* Deleting one log */

  async deleteLog(log: SleepData, sliding?: IonItemSliding): Promise<void> {
    await sliding?.close();
    const removed = await this.sleepService.deleteLogs([log]);
    this.feedback.tap();
    await this.feedback.undoToast('Log deleted', async () => {
      await this.sleepService.restoreLogs(removed);
    });
  }

  async confirmDeleteLog(log: SleepData): Promise<void> {
    this.feedback.tap();
    const what = log instanceof OvernightSleepData ? 'this night of sleep' : 'this check-in';
    const ok = await this.feedback.confirm('Delete ' + what + '?', 'It moves to Recently deleted for 30 days.', 'Delete', true);
    if (ok) {
      await this.deleteLog(log);
    }
  }

  /** Trash icon in the header: delete the whole day, then go back to the list. */
  async deleteDay(): Promise<void> {
    const ok = await this.feedback.confirm('Delete ' + this.title() + '?',
      'All ' + this.day().timeline.length + ' logs in this day move to Recently deleted for 30 days.', 'Delete', true);
    if (!ok) {
      return;
    }
    const removed = await this.sleepService.deleteDay(this.key());
    await this.router.navigateByUrl('/tabs/log');
    await this.feedback.undoToast(this.title() + ' deleted', async () => {
      await this.sleepService.restoreLogs(removed);
    });
  }

  /* Restoring (Recently deleted mode) */

  async restoreLog(log: SleepData, sliding?: IonItemSliding): Promise<void> {
    await sliding?.close();
    const skipped = await this.sleepService.restoreLogs([log]);
    await this.afterRestore(skipped);
  }

  async confirmRestoreLog(log: SleepData): Promise<void> {
    this.feedback.tap();
    if (await this.feedback.confirm('Restore this log?', 'It goes back to ' + this.title() + ' in the Log tab.', 'Restore')) {
      await this.restoreLog(log);
    }
  }

  async restoreAll(): Promise<void> {
    const skipped = await this.sleepService.restoreDay(this.key());
    await this.afterRestore(skipped);
    if (this.day().timeline.length === 0) {
      await this.router.navigateByUrl('/tabs/settings/deleted');
    }
  }

  private async afterRestore(skipped: number): Promise<void> {
    if (skipped > 0) {
      await this.feedback.info('Could not restore everything',
        'A night of sleep was not restored because that day already has a night logged (or it would overlap one). '
        + 'Delete the current night first, then try again.');
    } else {
      this.feedback.success();
      await this.feedback.toast('Restored');
    }
  }
}
