import { Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonDatetime, ModalController,
} from '@ionic/angular/standalone';
import { fromLocalIso, toLocalIso } from '../../utils/date-utils';
import { LeaveGuard } from '../../services/modal.service';

/*
 * A reusable bottom sheet with Ionic's wheel-style date/time picker (ion-datetime with preferWheel).
 * Used to pick the date of a new day entry, the time of a check-in, bed/wake times, and reminder times.
 * Opened with ModalController and returns the picked Date through dismiss().
 */
@Component({
  selector: 'app-date-time-modal',
  templateUrl: './date-time-modal.component.html',
  styleUrls: ['./date-time-modal.component.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonDatetime, FormsModule],
})
export class DateTimeModalComponent implements OnInit {
  // @Input values are passed in through componentProps when the modal is created.
  @Input() title = 'Pick a time';
  @Input() presentation: 'date' | 'time' | 'date-time' = 'date-time';
  @Input() value: Date = new Date();
  @Input() min?: Date;
  @Input() max?: Date;
  @Input() confirmText = 'Done';
  @Input() guard?: LeaveGuard; // provided by ModalService (not needed here, but every modal accepts it)

  isoValue = '';
  minIso?: string;
  maxIso?: string;

  constructor(private modalController: ModalController) {}

  ngOnInit(): void {
    // ion-datetime works with ISO strings, so convert the Dates once up front.
    this.isoValue = toLocalIso(this.value);
    this.minIso = this.min ? toLocalIso(this.min) : undefined;
    this.maxIso = this.max ? toLocalIso(this.max) : undefined;
  }

  cancel(): void {
    this.modalController.dismiss(null, 'cancel');
  }

  confirm(): void {
    this.modalController.dismiss(fromLocalIso(this.isoValue), 'confirm');
  }
}
