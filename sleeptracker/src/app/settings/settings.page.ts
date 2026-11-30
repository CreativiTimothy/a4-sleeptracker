import { Component, computed, ElementRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonListHeader, IonItem, IonLabel, IonToggle,
  IonSegment, IonSegmentButton, IonIcon, IonNote, IonBadge, IonButton,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  colorPaletteOutline, happyOutline, bookOutline, notificationsOutline, phonePortraitOutline, timeOutline,
  closeCircle, addCircleOutline, moonOutline, downloadOutline, cloudUploadOutline, trashBinOutline,
  sparklesOutline, warningOutline, checkmark, paperPlaneOutline, informationCircleOutline,
} from 'ionicons/icons';
import { SettingsService } from '../services/settings.service';
import { SleepService } from '../services/sleep.service';
import { NotificationService } from '../services/notification.service';
import { BackupService } from '../services/backup.service';
import { FeedbackService } from '../services/feedback.service';
import { ModalService } from '../services/modal.service';
import { DateTimeModalComponent } from '../components/date-time-modal/date-time-modal.component';
import { ACCENTS, AppSettings } from '../data/app-types';
import { formatClock, parseClock } from '../utils/date-utils';

/*
 * The Settings tab: theme, which check-in steps to ask, reminders, and data tools
 * (export, import, Recently deleted, sample data, erase).
 */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonListHeader, IonItem, IonLabel, IonToggle,
    IonSegment, IonSegmentButton, IonIcon, IonNote, IonBadge, IonButton, RouterLink],
})
export class SettingsPage {
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>; // hidden <input type="file"> for Import

  readonly accents = ACCENTS;
  readonly isIos = Capacitor.getPlatform() === 'ios';
  readonly isWeb = Capacitor.getPlatform() === 'web';

  settings = computed(() => this.settingsService.settings());
  deletedCount = computed(() => {
    this.sleepService.changes();
    return SleepService.DeletedSleepData.length;
  });

  constructor(
    private settingsService: SettingsService,
    private sleepService: SleepService,
    private notificationService: NotificationService,
    private backupService: BackupService,
    private feedback: FeedbackService,
    private modalService: ModalService,
  ) {
    addIcons({
      colorPaletteOutline, happyOutline, bookOutline, notificationsOutline, phonePortraitOutline, timeOutline,
      closeCircle, addCircleOutline, moonOutline, downloadOutline, cloudUploadOutline, trashBinOutline,
      sparklesOutline, warningOutline, checkmark, paperPlaneOutline, informationCircleOutline,
    });
  }

  clock(value: string): string {
    return formatClock(value);
  }

  /* Appearance */

  setAppearance(value: unknown): void {
    this.settingsService.update({ appearance: value as AppSettings['appearance'] });
  }

  setAccent(accent: AppSettings['accent']): void {
    this.feedback.tap();
    this.settingsService.update({ accent });
  }

  /* Check-in steps */

  async setToggle(key: 'logFeelings' | 'logDiary' | 'vibrationEnabled', event: CustomEvent): Promise<void> {
    await this.settingsService.update({ [key]: event.detail.checked });
    if (key === 'vibrationEnabled') {
      this.feedback.tap(); // a small buzz to show vibration is on
      await this.notificationService.reschedule(); // switch the Android notification channel
    }
  }

  /* Reminders */

  async setNotifications(event: CustomEvent): Promise<void> {
    const enabled = event.detail.checked as boolean;
    if (enabled) {
      const allowed = await this.notificationService.requestPermission();
      if (!allowed) {
        // Error check: permission denied, so turn the toggle back off and explain how to fix it.
        (event.target as HTMLIonToggleElement).checked = false;
        await this.settingsService.update({ notificationsEnabled: false });
        await this.feedback.info('Notifications are blocked',
          this.isWeb
            ? 'Your browser is blocking notifications for this site. Click the icon to the left of the address bar, allow notifications, then try again.'
            : 'Open your phone\'s Settings app, find Sleep Tracker, turn on Notifications, then try again.');
        return;
      }
    }
    await this.settingsService.update({ notificationsEnabled: enabled });
    await this.notificationService.reschedule();
    if (enabled) {
      await this.feedback.toast('Reminders on: ' + this.settings().reminderTimes.map(formatClock).join(', '));
    }
  }

  /** Change one reminder time with the wheel picker. index = -1 adds a new time. */
  async editReminder(index: number): Promise<void> {
    const times = [...this.settings().reminderTimes];
    const current = index >= 0 ? times[index] : '10:00';
    const { hour, minute } = parseClock(current);
    const value = new Date();
    value.setHours(hour, minute, 0, 0);

    const { data } = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: index >= 0 ? 'Change reminder' : 'New reminder', presentation: 'time', value, confirmText: 'Save',
    });
    if (!data) {
      return;
    }
    const clock = data.getHours().toString().padStart(2, '0') + ':' + data.getMinutes().toString().padStart(2, '0');
    // Error check: no two reminders at the same time.
    if (times.some((t, i) => t === clock && i !== index)) {
      await this.feedback.toast('You already have a reminder at ' + formatClock(clock));
      return;
    }
    if (index >= 0) {
      times[index] = clock;
    } else {
      times.push(clock);
    }
    times.sort();
    await this.settingsService.update({ reminderTimes: times });
    await this.notificationService.reschedule();
  }

  async removeReminder(index: number, event: Event): Promise<void> {
    event.stopPropagation(); // don't also open the time picker for this row
    const times = this.settings().reminderTimes.filter((_, i) => i !== index);
    const removed = this.settings().reminderTimes[index];
    await this.settingsService.update({ reminderTimes: times });
    await this.notificationService.reschedule();
    await this.feedback.undoToast('Reminder at ' + formatClock(removed) + ' removed', async () => {
      await this.settingsService.update({ reminderTimes: [...this.settings().reminderTimes, removed].sort() });
      await this.notificationService.reschedule();
    });
  }

  async setBedtimeReminder(event: CustomEvent): Promise<void> {
    await this.settingsService.update({ bedtimeReminderEnabled: event.detail.checked });
    await this.notificationService.reschedule();
  }

  async editBedtime(): Promise<void> {
    const { hour, minute } = parseClock(this.settings().bedtimeReminderTime);
    const value = new Date();
    value.setHours(hour, minute, 0, 0);
    const { data } = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Bedtime reminder', presentation: 'time', value, confirmText: 'Save',
    });
    if (data) {
      const clock = data.getHours().toString().padStart(2, '0') + ':' + data.getMinutes().toString().padStart(2, '0');
      await this.settingsService.update({ bedtimeReminderTime: clock });
      await this.notificationService.reschedule();
    }
  }

  async sendTest(): Promise<void> {
    await this.notificationService.sendTest();
    await this.feedback.toast('A test reminder will appear in 5 seconds');
  }

  /* Data */

  async exportData(): Promise<void> {
    try {
      await this.backupService.exportData();
    } catch (error) {
      // Closing the share sheet without choosing an app also lands here, which is fine.
      console.warn('Export cancelled or failed', error);
    }
  }

  /** Opens the system file picker (works in the browser and in the iOS/Android web view). */
  chooseImportFile(): void {
    this.fileInput.nativeElement.value = ''; // allow picking the same file twice
    this.fileInput.nativeElement.click();
  }

  async onImportFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) {
      return;
    }
    try {
      const backup = this.backupService.parse(await file.text());
      const ok = await this.feedback.confirm('Replace all data?',
        'This replaces your ' + this.sleepService.exportRows().length + ' current logs and your settings with the '
        + backup.logs.length + ' logs in "' + file.name + '". Tip: export first if you want a copy of what you have now.',
        'Replace', true);
      if (!ok) {
        return;
      }
      await this.backupService.applyImport(backup);
      await this.notificationService.reschedule();
      this.feedback.success();
      await this.feedback.toast('Imported ' + backup.logs.length + ' logs');
    } catch (error) {
      // Error check: a wrong or damaged file shows why, and nothing was changed.
      await this.feedback.info('Could not import', (error as Error).message + ' Your current data was not changed.');
    }
  }

  async loadSampleData(): Promise<void> {
    const ok = await this.feedback.confirm('Load sample data?',
      'Adds two weeks of example nights and check-ins to days that have nothing logged. You can delete them later.', 'Load');
    if (ok) {
      const count = await this.sleepService.loadSampleData();
      await this.feedback.toast(count > 0 ? 'Added ' + count + ' sample logs' : 'Every recent day already has logs');
    }
  }

  async eraseAll(): Promise<void> {
    const ok = await this.feedback.confirm('Erase all data?',
      'This permanently deletes every log, including Recently deleted. It can\'t be undone. Your settings are kept.',
      'Erase everything', true);
    if (ok) {
      await this.sleepService.eraseAll();
      await this.feedback.toast('All logs erased');
    }
  }
}
