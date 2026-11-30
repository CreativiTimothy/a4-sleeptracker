import { Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular/standalone';
import { OvernightSleepData } from '../data/overnight-sleep-data';
import { StanfordSleepinessData } from '../data/stanford-sleepiness-data';
import { SleepService } from './sleep.service';
import { SettingsService } from './settings.service';
import { FeedbackService } from './feedback.service';
import { ModalService } from './modal.service';
import { SleepinessPickerComponent } from '../components/sleepiness-picker/sleepiness-picker.component';
import { FeelingPickerComponent } from '../components/feeling-picker/feeling-picker.component';
import { DiaryEditorComponent } from '../components/diary-editor/diary-editor.component';
import { SleepEditorComponent } from '../components/sleep-editor/sleep-editor.component';
import { DateTimeModalComponent } from '../components/date-time-modal/date-time-modal.component';
import {
  addDays, formatDayTitle, formatDuration, formatShortDate, formatTime, fromDayKey, HOUR_MS,
  logicalDayRange, todayKey, toDayKey,
} from '../utils/date-utils';

export type CheckInContext = 'now' | 'bedtime' | 'wake' | 'reminder' | 'manual';

/*
 * The multi-step logging flows, shared by the Log tab, the day detail page, and notifications:
 * - Start sleep  -> sleepiness -> feeling -> diary
 * - Stop (awake) -> sleepiness -> feeling -> diary
 * - Check in now / reminder tap -> sleepiness -> feeling -> diary
 * Feeling and diary steps are skipped when they are turned off in Settings.
 */
@Injectable({
  providedIn: 'root'
})
export class FlowService {
  constructor(
    private sleepService: SleepService,
    private settingsService: SettingsService,
    private feedback: FeedbackService,
    private modalService: ModalService,
    private alertController: AlertController,
  ) {}

  /* Check-ins */

  /**
   * Walks through the check-in steps and saves the result.
   * Returns the saved check-in, or null if the user skipped the sleepiness step.
   */
  async checkIn(context: CheckInContext, at: Date = new Date(), dayKey?: string): Promise<StanfordSleepinessData | null> {
    const { logFeelings, logDiary } = this.settingsService.settings();
    const totalSteps = 1 + (logFeelings ? 1 : 0) + (logDiary ? 1 : 0);
    const stepLabel = (n: number) => (totalSteps > 1 ? 'Step ' + n + ' of ' + totalSteps : 'Check-in');
    const titles: Record<CheckInContext, string> = {
      now: 'How sleepy do you feel right now?',
      reminder: 'Time to check in. How sleepy do you feel?',
      bedtime: 'Before bed: how sleepy do you feel?',
      wake: 'Good morning! How sleepy do you feel?',
      manual: 'How sleepy did you feel at ' + formatTime(at) + '?',
    };

    // Step 1: Stanford Sleepiness Scale (required for a check-in, Skip cancels the check-in).
    const sleepiness = await this.modalService.open<number>(SleepinessPickerComponent, {
      title: titles[context],
      step: stepLabel(1),
      value: this.sleepService.lastSleepiness(),
      skipText: context === 'bedtime' || context === 'wake' ? 'Skip' : 'Cancel',
      confirmText: totalSteps > 1 ? 'Next' : 'Save',
    });
    if (sleepiness.role !== 'confirm' || sleepiness.data === null) {
      return null;
    }
    this.feedback.tap();

    const checkIn = new StanfordSleepinessData(sleepiness.data, at);
    let step = 2;

    // Step 2: feeling emoji (optional).
    if (logFeelings) {
      const feeling = await this.modalService.openSheet<number>(FeelingPickerComponent, { step: stepLabel(step) }, 0.5);
      if (feeling.role === 'confirm' && feeling.data !== null) {
        checkIn.feeling = feeling.data;
        this.feedback.tap();
      }
      step++;
    }

    // Step 3: diary (optional). Close skips it.
    if (logDiary) {
      const diary = await this.modalService.open<string>(DiaryEditorComponent, { step: stepLabel(step) });
      if (diary.role === 'confirm' && diary.data) {
        checkIn.diary = diary.data;
      }
    }

    if (dayKey) {
      checkIn.dayKey = dayKey; // e.g. a bedtime check-in after midnight stays with the day being ended
    }
    await this.sleepService.logSleepinessData(checkIn);
    this.feedback.success();
    await this.feedback.toast('Check-in saved');
    return checkIn;
  }

  /** "+ Add check-in" inside a past day: pick the time first, then the usual steps. */
  async addCheckInForDay(dayKey: string): Promise<void> {
    const { start, end } = logicalDayRange(dayKey);
    const max = new Date(Math.min(end.getTime(), Date.now()));
    const suggested = fromDayKey(dayKey);
    suggested.setHours(12, 0, 0, 0);
    const value = suggested > max ? max : suggested;
    const time = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Check-in time', presentation: 'date-time', value, min: start, max, confirmText: 'Next',
    });
    if (time.data) {
      await this.checkIn('manual', time.data, dayKey);
    }
  }

  /* Start / Stop */

  /** The "Start sleep" button: remember the bedtime, then do the bedtime check-in. */
  async startSleep(): Promise<void> {
    if (this.sleepService.activeSleepStart()) {
      return;
    }
    const now = new Date();
    await this.sleepService.startSleep(now);
    this.feedback.success();
    await this.feedback.toast('Sleep started at ' + formatTime(now) + '. Good night!');
    // The bedtime check-in belongs to the day being ended (the 4 AM rule in date-utils).
    await this.checkIn('bedtime', now);
  }

  /** The "Stop" button: save the night (after error checks), then do the wake-up check-in. */
  async stopSleep(): Promise<void> {
    const startedAt = this.sleepService.activeSleepStart();
    if (!startedAt) {
      return;
    }
    let start = startedAt;
    let end = new Date();

    // Tapped Stop right after Start? Probably an accident (the "uh-oh" principle).
    if (end.getTime() - start.getTime() < 5 * 60 * 1000) {
      const choice = await this.choose('Tapped by accident?',
        'You tapped Start only ' + Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000)) + ' minute(s) ago.',
        [{ text: 'Keep sleeping', role: 'cancel' },
          { text: 'Cancel this sleep', role: 'discard', cssClass: 'alert-button-danger' },
          { text: 'Save anyway', role: 'save' }]);
      if (choice === 'discard') {
        await this.sleepService.cancelActiveSleep();
        await this.feedback.toast('Sleep cancelled');
        return;
      }
      if (choice !== 'save') {
        return;
      }
    }

    // Only one night per day: offer to replace the one already logged.
    const existing = this.sleepService.sleepForDay(toDayKey(end));
    if (existing) {
      const choice = await this.choose('Replace this morning\'s sleep?',
        formatDayTitle(existing.dayKey) + ' already has a night logged (' + existing.rangeString() + '). '
        + 'Replace it with this one? The old one goes to Recently deleted.',
        [{ text: 'Keep the old one', role: 'cancel' }, { text: 'Replace', role: 'replace' }]);
      if (choice !== 'replace') {
        await this.sleepService.cancelActiveSleep();
        return;
      }
      await this.sleepService.deleteLogs([existing]);
    }

    // Any other problem (overlap, more than 14 hours, ...) opens the editor so the times can be fixed.
    const check = this.sleepService.validateSleep(start, end);
    if (check.errors.length > 0 || check.warnings.length > 0) {
      const fixed = await this.openSleepEditor({ start, end, heading: 'Check your night' });
      if (!fixed) {
        return; // the night stays in progress, nothing is lost
      }
      start = fixed.start;
      end = fixed.end;
    }

    const night = new OvernightSleepData(start, end);
    await this.sleepService.logOvernightData(night);
    await this.sleepService.cancelActiveSleep();
    this.feedback.success();
    await this.feedback.toast('You slept ' + night.durationString() + '. Good morning!');
    await this.checkIn('wake', end, night.dayKey);
  }

  /**
   * If Start was tapped more than 16 hours ago, the user probably forgot to tap Stop.
   * Called when the app opens and when it comes back to the foreground.
   */
  async checkForgottenStop(): Promise<void> {
    const startedAt = this.sleepService.activeSleepStart();
    if (!startedAt || Date.now() - startedAt.getTime() < 16 * HOUR_MS) {
      return;
    }
    const choice = await this.choose('Did you forget to tap Stop?',
      'You tapped Start on ' + formatShortDate(toDayKey(startedAt)) + ' at ' + formatTime(startedAt)
      + ', more than 16 hours ago. When did you wake up?',
      [{ text: 'Keep it running', role: 'cancel' },
        { text: 'Cancel this sleep', role: 'discard', cssClass: 'alert-button-danger' },
        { text: 'Enter wake-up time', role: 'edit' }]);

    if (choice === 'discard') {
      await this.sleepService.cancelActiveSleep();
    } else if (choice === 'edit') {
      const end = new Date(Math.min(startedAt.getTime() + 8 * HOUR_MS, Date.now()));
      const fixed = await this.openSleepEditor({ start: startedAt, end, heading: 'When did you wake up?' });
      if (fixed) {
        await this.sleepService.logOvernightData(new OvernightSleepData(fixed.start, fixed.end));
        await this.sleepService.cancelActiveSleep();
        await this.feedback.toast('Night saved');
      }
    }
  }

  /* Adding and editing nights */

  /** "Forgot to tap Start?" on the Log tab, or "+ Add sleep" inside a day. */
  async addPastNight(dayKey: string = todayKey()): Promise<void> {
    const start = fromDayKey(addDays(dayKey, -1));
    start.setHours(23, 0, 0, 0);
    const end = fromDayKey(dayKey);
    end.setHours(7, 0, 0, 0);
    const now = new Date();
    if (end > now) {
      // Today before 7 AM: suggest a night that ends now instead of in the future.
      end.setTime(now.getTime());
      start.setTime(Math.min(start.getTime(), now.getTime() - 8 * HOUR_MS));
    }
    const result = await this.openSleepEditor({ start, end, heading: 'Add a night' });
    if (result) {
      const night = new OvernightSleepData(result.start, result.end);
      await this.sleepService.logOvernightData(night);
      this.feedback.success();
      await this.feedback.toast('Night saved to ' + formatDayTitle(night.dayKey));
    }
  }

  /** Tapping the sleep row inside a day. */
  async editNight(night: OvernightSleepData): Promise<void> {
    const result = await this.openSleepEditor({ sleep: night, heading: 'Edit night' });
    if (result) {
      const oldDay = night.dayKey;
      night.sleepStart = result.start;
      night.sleepEnd = result.end;
      await this.sleepService.updateLog(night);
      if (night.dayKey !== oldDay) {
        await this.feedback.toast('Moved to ' + formatDayTitle(night.dayKey));
      }
    }
  }

  /** Opens the sleep editor modal and returns the saved times, or null if the user backed out. */
  private async openSleepEditor(props: { start?: Date; end?: Date; sleep?: OvernightSleepData; heading: string })
    : Promise<{ start: Date; end: Date } | null> {
    const result = await this.modalService.open<{ start: Date; end: Date }>(SleepEditorComponent, props);
    return result.role === 'confirm' ? result.data : null;
  }

  /* Editing parts of a check-in (tap on what you want to change) */

  async editSleepiness(checkIn: StanfordSleepinessData): Promise<void> {
    const result = await this.modalService.open<number>(SleepinessPickerComponent, {
      title: 'How sleepy did you feel?', value: checkIn.sleepiness, skipText: 'Cancel', confirmText: 'Save',
    });
    if (result.role === 'confirm' && result.data !== null) {
      checkIn.sleepiness = result.data;
      await this.sleepService.updateLog(checkIn);
    }
  }

  async editFeeling(checkIn: StanfordSleepinessData): Promise<void> {
    const result = await this.modalService.openSheet<number>(FeelingPickerComponent, {
      value: checkIn.feeling, allowClear: true, skipText: 'Cancel',
    }, 0.5);
    if (result.role === 'confirm' || result.role === 'clear') {
      checkIn.feeling = result.role === 'clear' ? null : result.data;
      await this.sleepService.updateLog(checkIn);
    }
  }

  async editDiary(checkIn: StanfordSleepinessData): Promise<void> {
    const result = await this.modalService.open<string>(DiaryEditorComponent, { text: checkIn.diary, editing: true });
    if (result.role === 'confirm') {
      checkIn.diary = result.data ?? '';
      await this.sleepService.updateLog(checkIn);
    }
  }

  async editCheckInTime(checkIn: StanfordSleepinessData): Promise<void> {
    // Keep the check-in inside its own day (4 AM to 3:59 AM) and not in the future.
    const { start, end } = logicalDayRange(checkIn.dayKey);
    const result = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Check-in time', presentation: 'date-time', value: checkIn.loggedAt,
      min: start, max: new Date(Math.min(end.getTime(), Date.now())),
    });
    if (result.data) {
      checkIn.loggedAt = result.data;
      await this.sleepService.updateLog(checkIn, true); // true = stay in the same day entry
    }
  }

  /** Shows an alert with custom buttons and returns the role of the button that was tapped. */
  private async choose(header: string, message: string,
                       buttons: { text: string; role: string; cssClass?: string }[]): Promise<string | undefined> {
    const alert = await this.alertController.create({ header, message, buttons, backdropDismiss: false });
    await alert.present();
    return (await alert.onDidDismiss()).role;
  }

  /** Text for the "Last night" summary on the Log tab. */
  static nightSummary(night: OvernightSleepData | null): string {
    if (!night) {
      return 'No nights logged yet.';
    }
    return formatDuration(night.durationMs()) + ' (' + night.rangeString() + ')';
  }
}
