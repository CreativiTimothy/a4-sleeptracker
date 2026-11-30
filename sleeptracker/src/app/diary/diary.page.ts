import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonSearchbar, IonList, IonItem, IonItemSliding,
  IonItemOptions, IonItemOption, IonLabel, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { trash } from 'ionicons/icons';
import { SleepService } from '../services/sleep.service';
import { FlowService } from '../services/flow.service';
import { FeedbackService } from '../services/feedback.service';
import { StanfordSleepinessData } from '../data/stanford-sleepiness-data';
import { feelingEmoji } from '../data/app-types';
import { formatShortDate, formatTime, formatWeekday, toDayKey } from '../utils/date-utils';

/*
 * The Diary tab: every diary note from every check-in, newest first, shown in full,
 * so the user can read how their thoughts and habits changed over the days.
 * Tap a note to edit it. Swipe left to delete the note (the sleepiness and feeling stay).
 */
@Component({
  selector: 'app-diary',
  templateUrl: './diary.page.html',
  styleUrls: ['./diary.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonSearchbar, IonList, IonItem, IonItemSliding,
    IonItemOptions, IonItemOption, IonLabel, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, FormsModule],
})
export class DiaryPage {
  private static readonly PAGE_SIZE = 15;

  search = signal<string>(''); // text typed in the search bar
  visibleCount = signal<number>(DiaryPage.PAGE_SIZE);

  // All check-ins that have a diary note, newest first, filtered by the search text.
  entries = computed<StanfordSleepinessData[]>(() => {
    this.sleepService.changes();
    const query = this.search().trim().toLowerCase();
    return SleepService.AllSleepinessData
      .filter((c) => c.diary.trim().length > 0)
      .filter((c) => !query || c.diary.toLowerCase().includes(query))
      .sort((a, b) => b.loggedAt.getTime() - a.loggedAt.getTime());
  });
  visibleEntries = computed(() => this.entries().slice(0, this.visibleCount()));

  constructor(
    private sleepService: SleepService,
    private flow: FlowService,
    private feedback: FeedbackService,
    private router: Router,
  ) {
    addIcons({ trash });
  }

  /** "11-29 Sun · 5:02 PM" (year left out for brevity). */
  stamp(entry: StanfordSleepinessData): string {
    const dayKey = toDayKey(entry.loggedAt);
    return formatShortDate(dayKey) + ' ' + formatWeekday(dayKey) + ' · ' + formatTime(entry.loggedAt);
  }

  emoji(entry: StanfordSleepinessData): string {
    return feelingEmoji(entry.feeling);
  }

  onSearch(value: string | null | undefined): void {
    this.search.set(value ?? '');
    this.visibleCount.set(DiaryPage.PAGE_SIZE);
  }

  edit(entry: StanfordSleepinessData): void {
    this.flow.editDiary(entry);
  }

  openDay(entry: StanfordSleepinessData): void {
    this.router.navigate(['/tabs/log/day', entry.dayKey]);
  }

  /** Swipe left, then tap the red Delete button. Undo puts the text back. */
  async deleteNote(entry: StanfordSleepinessData, sliding: IonItemSliding): Promise<void> {
    await sliding.close();
    const oldText = entry.diary;
    entry.diary = '';
    await this.sleepService.updateLog(entry, true);
    this.feedback.tap();
    await this.feedback.undoToast('Diary note deleted', async () => {
      entry.diary = oldText;
      await this.sleepService.updateLog(entry, true);
    });
  }

  loadMore(event: CustomEvent): void {
    this.visibleCount.set(this.visibleCount() + DiaryPage.PAGE_SIZE);
    (event.target as HTMLIonInfiniteScrollElement).complete();
  }
}
