import { Component, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonIcon,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chevronBack, chevronForward, shareOutline } from 'ionicons/icons';
import { Share } from '@capacitor/share';
import { VisualizationSpec } from 'vega-embed';
import { SleepService } from '../services/sleep.service';
import { SettingsService } from '../services/settings.service';
import { FeedbackService } from '../services/feedback.service';
import { VegaChartComponent } from '../components/vega-chart/vega-chart.component';
import { computeWeek, WeekStats, StatTile } from '../utils/stats-utils';
import { addDays, formatShortDate, todayKey } from '../utils/date-utils';
import { bedWakeSpec, ChartTheme, durationSpec, feelingSpec, sleepinessSpec } from './chart-specs';

interface ChartSlide {
  title: string;
  subtitle: string;
  spec: VisualizationSpec;
  hasData: boolean;
}

/*
 * The Statistics tab: a rolling 7-day window (today and the 6 days before it by default).
 * Top half: four charts you swipe between sideways, with dots showing which one you're on.
 * Bottom half: a 2 x 3 grid of summary tiles. Longest and shortest night can be tapped.
 */
@Component({
  selector: 'app-stats',
  templateUrl: './stats.page.html',
  styleUrls: ['./stats.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton, IonIcon, VegaChartComponent],
})
export class StatsPage {
  endDayKey = signal<string>(todayKey()); // last day of the window; the arrows move it a week at a time
  activeSlide = signal<number>(0); // which chart dot is highlighted

  week = computed<WeekStats>(() => {
    this.sleepService.changes();
    return computeWeek(this.endDayKey(), (dayKey) => this.sleepService.getDay(dayKey));
  });

  rangeLabel = computed(() => formatShortDate(addDays(this.endDayKey(), -6)) + ' to ' + formatShortDate(this.endDayKey()));
  isCurrentWeek = computed(() => this.endDayKey() >= todayKey());

  // Rebuilt when the data, the week, or the theme changes.
  slides = computed<ChartSlide[]>(() => {
    const settings = this.settingsService.settings(); // re-run when the accent color changes
    this.settingsService.isDark(); // re-run when light/dark changes
    const theme = this.readTheme(settings.accent);
    const points = this.week().points;
    return [
      { title: 'Sleep duration', subtitle: 'Hours slept each night (to the nearest half hour)',
        spec: durationSpec(points, theme), hasData: points.some((p) => p.hours !== null) },
      { title: 'Bedtime and wake time', subtitle: 'Each bar runs from bedtime down to wake-up',
        spec: bedWakeSpec(points, theme), hasData: points.some((p) => p.bed !== null) },
      { title: 'Sleepiness', subtitle: 'Average Stanford Sleepiness Scale rating per day',
        spec: sleepinessSpec(points, theme), hasData: points.some((p) => p.sleepiness !== null) },
      { title: 'Feeling', subtitle: 'Average feeling per day',
        spec: feelingSpec(points, theme), hasData: points.some((p) => p.feeling !== null) },
    ];
  });

  constructor(
    private sleepService: SleepService,
    private settingsService: SettingsService,
    private feedback: FeedbackService,
    private router: Router,
  ) {
    addIcons({ chevronBack, chevronForward, shareOutline });
  }

  /** Recomputes the window each time the tab is opened, so "today" is never stale. */
  ionViewWillEnter(): void {
    if (this.endDayKey() > todayKey()) {
      this.endDayKey.set(todayKey());
    }
  }

  previousWeek(): void {
    this.endDayKey.set(addDays(this.endDayKey(), -7));
  }

  nextWeek(): void {
    const next = addDays(this.endDayKey(), 7);
    this.endDayKey.set(next > todayKey() ? todayKey() : next);
  }

  /** Keeps the dots in sync while the user swipes the charts. */
  onChartScroll(event: Event): void {
    const scroller = event.target as HTMLElement;
    this.activeSlide.set(Math.round(scroller.scrollLeft / scroller.clientWidth));
  }

  /** Tapping a dot scrolls to that chart. */
  goToSlide(scroller: HTMLElement, index: number): void {
    scroller.scrollTo({ left: index * scroller.clientWidth, behavior: 'smooth' });
  }

  openTile(tile: StatTile): void {
    if (tile.dayKey) {
      this.router.navigate(['/tabs/log/day', tile.dayKey]);
    }
  }

  /** Native share sheet (Capacitor Share): send a short summary of the week to a friend. */
  async shareWeek(): Promise<void> {
    const [avgSleep, avgFeeling, avgBed, avgWake] = this.week().tiles;
    const text = 'My sleep from ' + this.rangeLabel() + ': ' + avgSleep.value + ' average, '
      + 'bedtime around ' + avgBed.value + ', waking around ' + avgWake.value
      + (avgFeeling.value !== '--' ? ', feeling ' + avgFeeling.value : '') + '.';
    try {
      if ((await Share.canShare()).value) {
        await Share.share({ title: 'My week of sleep', text, dialogTitle: 'Share your week' });
      } else {
        await navigator.clipboard.writeText(text); // desktop browsers without a share sheet
        await this.feedback.toast('Summary copied to the clipboard');
      }
    } catch {
      // The user closed the share sheet without picking anything. Nothing to do.
    }
  }

  /** Reads the theme's CSS variables so chart colors match the app. */
  private readTheme(_accent: string): ChartTheme {
    const styles = getComputedStyle(document.documentElement);
    const primary = styles.getPropertyValue('--ion-color-primary').trim() || '#5b5fc7';
    const text = getComputedStyle(document.body).color || '#000';
    const dark = this.settingsService.isDark();
    return { primary, text, grid: dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)' };
  }
}
