import { Component, Input } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonPicker, IonPickerColumn,
  IonPickerColumnOption, IonFooter, ModalController,
} from '@ionic/angular/standalone';
import { StanfordSleepinessData } from '../../data/stanford-sleepiness-data';
import { LeaveGuard } from '../../services/modal.service';

/*
 * Step 1 of a check-in: the Stanford Sleepiness Scale on a scroll wheel (ion-picker).
 * Each wheel row shows "number · short label" because a phone is too narrow for the full sentence,
 * and the full official description of the selected row is shown under the wheel.
 */
@Component({
  selector: 'app-sleepiness-picker',
  templateUrl: './sleepiness-picker.component.html',
  styleUrls: ['./sleepiness-picker.component.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonPicker, IonPickerColumn,
    IonPickerColumnOption, IonFooter],
})
export class SleepinessPickerComponent {
  @Input() title = 'How sleepy are you?';
  @Input() step = ''; // e.g. "Step 1 of 3", empty when editing an existing log
  @Input() value = 1; // starts on the last value the user logged (1 the first time)
  @Input() skipText = 'Skip';
  @Input() confirmText = 'Next';
  @Input() guard?: LeaveGuard; // provided by ModalService (not needed here, but every modal accepts it)

  // Ratings 1 to 7 with their short and full text, built from the data class.
  readonly options = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    value: n,
    short: StanfordSleepinessData.ShortLabels[n],
    full: StanfordSleepinessData.ScaleValues[n],
  }));

  constructor(private modalController: ModalController) {}

  /** Called when the wheel stops on a new row. */
  onWheelChange(event: CustomEvent): void {
    this.value = Number(event.detail.value);
  }

  get fullText(): string {
    return StanfordSleepinessData.ScaleValues[this.value] ?? '';
  }

  skip(): void {
    this.modalController.dismiss(null, 'cancel');
  }

  confirm(): void {
    this.modalController.dismiss(this.value, 'confirm');
  }
}
