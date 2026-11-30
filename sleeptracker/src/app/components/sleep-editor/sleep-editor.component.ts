import { Component, Input, OnInit } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem, IonLabel,
  IonIcon, IonNote, ModalController, AlertController, Platform,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBack, bedOutline, chevronBack, sunnyOutline, alertCircle } from 'ionicons/icons';
import { OvernightSleepData } from '../../data/overnight-sleep-data';
import { SleepService, SleepValidation } from '../../services/sleep.service';
import { LeaveGuard, ModalService } from '../../services/modal.service';
import { DateTimeModalComponent } from '../date-time-modal/date-time-modal.component';
import { formatDuration } from '../../utils/date-utils';

/*
 * Add or edit one night of sleep: when the user went to bed and when they woke up.
 * Error prevention:
 * - If wake-up is not after bedtime, both fields turn red and Save is disabled.
 * - Tapping Back (or swiping the modal down / Android back) with that error explains that
 *   the changes can't be saved, with "Keep editing" and "Discard changes" choices.
 * - Future times, overlapping nights, and a second night on the same day are blocked.
 * - Very long or very short nights ask "Are you sure?" before saving.
 */
@Component({
  selector: 'app-sleep-editor',
  templateUrl: './sleep-editor.component.html',
  styleUrls: ['./sleep-editor.component.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonList, IonItem, IonLabel,
    IonIcon, IonNote],
})
export class SleepEditorComponent implements OnInit {
  @Input() sleep?: OvernightSleepData; // the night being edited (undefined when adding a new one)
  @Input() start: Date = new Date();
  @Input() end: Date = new Date();
  @Input() heading = 'Night of sleep';
  @Input() guard?: LeaveGuard;

  check: SleepValidation = { wakeBeforeBed: false, errors: [], warnings: [] };
  isIos: boolean;
  private originalStart = 0;
  private originalEnd = 0;

  constructor(
    private modalController: ModalController,
    private alertController: AlertController,
    private modalService: ModalService,
    private sleepService: SleepService,
    platform: Platform,
  ) {
    addIcons({ arrowBack, chevronBack, bedOutline, sunnyOutline, alertCircle });
    // iOS shows "< Back" with text, Android (Material Design) shows a plain arrow.
    this.isIos = platform.is('ios');
  }

  ngOnInit(): void {
    if (this.sleep) {
      this.start = new Date(this.sleep.sleepStart);
      this.end = new Date(this.sleep.sleepEnd);
    }
    this.originalStart = this.start.getTime();
    this.originalEnd = this.end.getTime();
    this.validate();
    if (this.guard) {
      this.guard.check = (role?: string) => this.canLeave(role);
    }
  }

  get durationText(): string {
    return this.check.wakeBeforeBed ? '--' : formatDuration(this.end.getTime() - this.start.getTime());
  }

  get isDirty(): boolean {
    return this.start.getTime() !== this.originalStart || this.end.getTime() !== this.originalEnd;
  }

  /** Re-checks the two times every time one of them changes. */
  private validate(): void {
    this.check = this.sleepService.validateSleep(this.start, this.end, this.sleep?.id);
  }

  async pickStart(): Promise<void> {
    const { data } = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Went to bed', value: this.start, max: new Date(), presentation: 'date-time',
    });
    if (data) {
      this.start = data;
      this.validate();
    }
  }

  async pickEnd(): Promise<void> {
    const { data } = await this.modalService.openSheet<Date>(DateTimeModalComponent, {
      title: 'Woke up', value: this.end, max: new Date(), presentation: 'date-time',
    });
    if (data) {
      this.end = data;
      this.validate();
    }
  }

  back(): void {
    this.modalController.dismiss(null, 'cancel');
  }

  async save(): Promise<void> {
    if (this.check.errors.length > 0) {
      return;
    }
    if (this.check.warnings.length > 0) {
      const alert = await this.alertController.create({
        header: 'Are you sure?',
        message: this.check.warnings.join(' ') + ' Save it anyway?',
        buttons: [{ text: 'Keep editing', role: 'cancel' }, { text: 'Save', role: 'confirm' }],
      });
      await alert.present();
      if ((await alert.onDidDismiss()).role !== 'confirm') {
        return;
      }
    }
    this.modalController.dismiss({ start: this.start, end: this.end }, 'confirm');
  }

  /** Runs before the modal closes for any reason. */
  private async canLeave(role?: string): Promise<boolean> {
    if (role === 'confirm' || !this.isDirty) {
      return true;
    }
    const hasTimeError = this.check.wakeBeforeBed;
    const alert = await this.alertController.create({
      header: hasTimeError ? 'Wake-up time is before bedtime' : 'Discard changes?',
      message: hasTimeError
        ? 'When you woke up can\'t be before when you went to bed. Going back will not save your changes because they have an error.'
        : 'Your changes to this night have not been saved.',
      buttons: [
        { text: 'Keep editing', role: 'cancel' },
        { text: 'Discard changes', role: 'destructive', cssClass: 'alert-button-danger' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'destructive';
  }
}
