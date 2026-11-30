import { Component, computed, OnDestroy, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonIcon, IonList, IonListHeader,
  IonItem, IonItemSliding, IonItemOptions, IonItemOption, IonLabel, IonInfiniteScroll,
  IonInfiniteScrollContent, IonCard, IonCardContent, IonNote,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { add, moon, sunny, trash, createOutline, timeOutline } from 'ionicons/icons';
import { SleepService } from '../services/sleep.service';
import { SleepData } from '../data/sleep-data';
import { OvernightSleepData } from '../data/overnight-sleep-data';
import { StanfordSleepinessData } from '../data/stanford-sleepiness-data';
import { DayEntry } from '../data/app-types';
import { FlowService } from '../services/flow.service';
import { FeedbackService } from '../services/feedback.service';
import { ModalService } from '../services/modal.service';
import { DayRowComponent } from '../components/day-row/day-row.component';
import { DateTimeModalComponent } from '../components/date-time-modal/date-time-modal.component';
import { LongPressDirective } from '../directives/long-press.directive';
import { formatDayTitle, formatDuration, formatTime, toDayKey } from '../utils/date-utils';

/*
 * The Log tab (the app's first screen, the "useful initial view").
 * Top: a card with the big Start / Stop sleep button and "Check in now".
 * Below: every logged day, newest first. Swipe left or press and hold a day to delete it,
 * tap it to open the day, or tap + to add a day you forgot to log.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonIcon, IonList, IonListHeader,
    IonItem, IonItemSliding, IonItemOptions, IonItemOption, IonLabel, IonInfiniteScroll, IonInfiniteScrollContent,
    IonCard, IonCardContent, IonNote, RouterLink, DayRowComponent, LongPressDirective],
})
export class HomePage implements OnDestroy {
  private static readonly PAGE_SIZE = 7; // load 7 days at a time

  // How many days the list is showing. Infinite scroll raises this as the user scrolls down.
  visibleCount = signal<number>(HomePage.PAGE_SIZE);

  // computed() re-runs whenever sleepService.changes() changes, so the list updates after every edit.
  days = computed<DayEntry[]>(() => {
    this.sleepService.changes();
    return this.sleepService.getDays();
  });
  visibleDays = computed(() => this.days().slice(0, this.visibleCount()));
  lastNight = computed(() => {
    this.sleepService.changes();
    return this.sleepService.latestSleep();
  });

  // Ticks every 30 seconds so "asleep for 6h 12m" stays current.
  now = signal<Date>(new Date());
  private ticker = setInterval(() => this.now.set(new Date()), 30 * 1000);

  constructor(
    public sleepService:SleepService,
    private flow: FlowService,
    private feedback: FeedbackService,
    private modalService: ModalService,
    private router: Router,
  ) {
    addIcons({ add, moon, sunny, trash, createOutline, timeOutline });
  }

  ngOnInit() {
    console.log(this.allSleepData);
  }

  ngOnDestroy() {
    clearInterval(this.ticker);
  }

	/* Ionic doesn't allow bindings to static variables, so this getter can be used instead. */
  get allSleepData() {
    return SleepService.AllSleepData;
  }

  /* Text for the top card */

  get greeting(): string {
    const hour = this.now().getHours();
    if (hour < 5 || hour >= 21) {
      return 'Good night';
    }
    if (hour < 12) {
      return 'Good morning';
    }
    return hour < 17 ? 'Good afternoon' : 'Good evening';
  }

  get activeSince(): string {
    const start = this.sleepService.activeSleepStart();
    return start ? formatTime(start) : '';
  }

  get activeElapsed(): string {
    const start = this.sleepService.activeSleepStart();
    return start ? formatDuration(this.now().getTime() - start.getTime()) : '';
  }

  get lastNightText(): string {
    return FlowService.nightSummary(this.lastNight());
  }

  /* Buttons */

  startSleep(): void {
    this.flow.startSleep();
  }

  stopSleep(): void {
    this.flow.stopSleep();
  }

  checkInNow(): void {
    this.flow.checkIn('now');
  }

  logPastNight(): void {
    this.flow.addPastNight();
  }

  /** "+" in the top right: pick a date (sliding month/day/year wheels) and open that day. */
  async addDay(): Promise<void> {
    const { data } = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Add a day',
      presentation: 'date',
      value: new Date(),
      max: new Date(), // future days can't be logged yet (error prevention)
      confirmText: 'Open',
    });
    if (data) {
      // If the day already has logs this simply opens it, so no duplicate day is created.
      this.router.navigate(['/tabs/log/day', toDayKey(data)]);
    }
  }

  /** Swipe left, then tap the red Delete button. */
  async deleteDay(day: DayEntry, sliding?: IonItemSliding): Promise<void> {
    await sliding?.close();
    const removed = await this.sleepService.deleteDay(day.dayKey);
    this.feedback.tap();
    // The "uh-oh" button: an Undo toast, and the day also stays in Settings > Recently deleted.
    await this.feedback.undoToast(formatDayTitle(day.dayKey) + ' deleted', async () => {
      await this.sleepService.restoreLogs(removed);
    });
  }

  /** Press and hold a day, then confirm in the dialog. */
  async confirmDeleteDay(day: DayEntry): Promise<void> {
    this.feedback.tap();
    const ok = await this.feedback.confirm('Delete ' + formatDayTitle(day.dayKey) + '?',
      'All ' + day.timeline.length + ' logs in this day move to Recently deleted for 30 days.', 'Delete', true);
    if (ok) {
      await this.deleteDay(day);
    }
  }

  /** Infinite scroll: show 7 more days when the user reaches the bottom. */
  loadMore(event: CustomEvent): void {
    this.visibleCount.set(this.visibleCount() + HomePage.PAGE_SIZE);
    (event.target as HTMLIonInfiniteScrollElement).complete();
  }

  trackDay(day: DayEntry): string {
    return day.dayKey;
  }
}
