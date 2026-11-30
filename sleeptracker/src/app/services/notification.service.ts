import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, LocalNotificationSchema } from '@capacitor/local-notifications';
import { SettingsService } from './settings.service';
import { FlowService } from './flow.service';
import { parseClock } from '../utils/date-utils';

/*
 * Option 1 (native device resource): local notifications that remind the user to check in
 * (experience sampling). Based on the LocalNotifications example in the Device Resources lecture.
 *
 * - Check-in reminders repeat every day at the times chosen in Settings (default 1 PM and 5 PM).
 * - An optional bedtime reminder nudges the user to tap Start.
 * - Tapping a check-in notification opens the app straight into the check-in steps.
 * - Vibration: Android notification "channels" decide whether a notification vibrates, so there is
 *   one channel with vibration and one without. iOS doesn't let apps control this (it follows the
 *   phone's Sounds & Haptics settings), so there the toggle only affects in-app haptics.
 */

const CHANNEL_VIBRATE = 'checkins-vibrate';
const CHANNEL_QUIET = 'checkins-quiet';
const CHECKIN_ID_BASE = 100; // ids 100, 101, ... for each reminder time
const BEDTIME_ID = 200;

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private isNative = Capacitor.isNativePlatform();
  private webTimers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private settingsService: SettingsService,
    private flow: FlowService,
    private router: Router,
    private zone: NgZone,
  ) {}

  /** Sets up channels and the tap listener, then schedules reminders if they are turned on. */
  async init(): Promise<void> {
    try {
      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.createChannel({
          id: CHANNEL_VIBRATE, name: 'Check-in reminders', description: 'Reminders to log sleepiness',
          importance: 4, vibration: true,
        });
        await LocalNotifications.createChannel({
          id: CHANNEL_QUIET, name: 'Check-in reminders (no vibration)', description: 'Reminders without vibration',
          importance: 4, vibration: false,
        });
      }

      // Runs when the user taps a notification. NgZone.run makes Angular update the screen afterwards.
      if (this.isNative) {
        await LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
          this.zone.run(() => this.onNotificationTapped(action.notification.extra?.type));
        });
      }

      await this.reschedule();
    } catch (error) {
      console.warn('Notifications could not be set up', error);
    }
  }

  /**
   * Asks the operating system for permission to show notifications.
   * Returns false if the user (or the browser) blocked them.
   */
  async requestPermission(): Promise<boolean> {
    try {
      let status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') {
        status = await LocalNotifications.requestPermissions(); // shows the system prompt
      }
      return status.display === 'granted';
    } catch {
      return false;
    }
  }

  /** Cancels every scheduled reminder and schedules the ones currently turned on in Settings. */
  async reschedule(): Promise<void> {
    await this.cancelAll();
    const settings = this.settingsService.settings();
    if (!settings.notificationsEnabled) {
      return;
    }
    const channelId = settings.vibrationEnabled ? CHANNEL_VIBRATE : CHANNEL_QUIET;

    const notifications: LocalNotificationSchema[] = settings.reminderTimes.map((clock, index) => ({
      id: CHECKIN_ID_BASE + index,
      title: 'Time to check in',
      body: 'How sleepy do you feel right now? It only takes a few seconds.',
      channelId,
      extra: { type: 'checkin', clock },
      // "on" repeats every day at this hour and minute. allowWhileIdle lets it fire in battery saver.
      schedule: { on: parseClock(clock), allowWhileIdle: true },
    }));
    if (settings.bedtimeReminderEnabled) {
      notifications.push({
        id: BEDTIME_ID,
        title: 'Time to wind down',
        body: 'Heading to bed? Tap Start sleep so your night is logged.',
        channelId,
        extra: { type: 'bedtime', clock: settings.bedtimeReminderTime },
        schedule: { on: parseClock(settings.bedtimeReminderTime), allowWhileIdle: true },
      });
    }

    if (this.isNative) {
      await LocalNotifications.schedule({ notifications });
    } else {
      this.scheduleInBrowser(notifications);
    }
  }

  /** Sends one notification a few seconds from now so the user can see what reminders look like. */
  async sendTest(): Promise<void> {
    const at = new Date(Date.now() + 5 * 1000);
    await LocalNotifications.schedule({
      notifications: [{
        id: 999,
        title: 'Time to check in',
        body: 'This is a test reminder. Tap it to start a check-in.',
        channelId: this.settingsService.settings().vibrationEnabled ? CHANNEL_VIBRATE : CHANNEL_QUIET,
        extra: { type: 'checkin' },
        schedule: { at, allowWhileIdle: true },
      }],
    });
  }

  private async cancelAll(): Promise<void> {
    this.webTimers.forEach((timer) => clearTimeout(timer));
    this.webTimers = [];
    if (!this.isNative) {
      return;
    }
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    }
  }

  /**
   * The browser version of the plugin can't repeat daily, and it only works while the tab is open.
   * So in the browser each reminder is scheduled once, at its next upcoming time.
   */
  private scheduleInBrowser(notifications: LocalNotificationSchema[]): void {
    for (const notification of notifications) {
      const clock = parseClock(String(notification.extra?.clock ?? '13:00'));
      const next = new Date();
      next.setHours(clock.hour, clock.minute, 0, 0);
      if (next.getTime() <= Date.now()) {
        next.setDate(next.getDate() + 1);
      }
      // setTimeout can't wait more than about 24 days, and a reminder is at most 1 day away.
      const timer = setTimeout(() => {
        LocalNotifications.schedule({ notifications: [{ ...notification, schedule: undefined }] }).catch(() => undefined);
        this.reschedule(); // set up tomorrow's reminder
      }, next.getTime() - Date.now());
      this.webTimers.push(timer);
    }
  }

  private async onNotificationTapped(type?: string): Promise<void> {
    await this.router.navigateByUrl('/tabs/log');
    if (type === 'checkin') {
      await this.flow.checkIn('reminder');
    }
  }
}
