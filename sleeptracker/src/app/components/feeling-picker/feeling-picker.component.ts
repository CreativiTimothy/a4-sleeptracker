import { Component, Input } from '@angular/core';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, ModalController,
} from '@ionic/angular/standalone';
import { FEELINGS } from '../../data/app-types';
import { LeaveGuard } from '../../services/modal.service';

/*
 * Step 2 of a check-in: "How do you feel?" with five tappable emoji faces (1 = very sad, 5 = very happy).
 * Tapping a face saves it right away (one tap, no extra confirm button).
 */
@Component({
  selector: 'app-feeling-picker',
  templateUrl: './feeling-picker.component.html',
  styleUrls: ['./feeling-picker.component.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent],
})
export class FeelingPickerComponent {
  @Input() step = '';
  @Input() value: number | null = null; // highlighted face when editing an existing log
  @Input() allowClear = false; // editing mode shows "Remove" to clear the feeling
  @Input() skipText = 'Skip';
  @Input() guard?: LeaveGuard; // provided by ModalService (not needed here, but every modal accepts it)

  readonly feelings = FEELINGS;

  constructor(private modalController: ModalController) {}

  pick(value: number): void {
    this.modalController.dismiss(value, 'confirm');
  }

  clear(): void {
    this.modalController.dismiss(null, 'clear');
  }

  skip(): void {
    this.modalController.dismiss(null, 'cancel');
  }
}
