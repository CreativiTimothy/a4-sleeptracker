import { AfterViewInit, Component, Input, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonTextarea, IonNote,
  ModalController, AlertController,
} from '@ionic/angular/standalone';
import { DIARY_MAX_LENGTH } from '../../data/app-types';
import { LeaveGuard } from '../../services/modal.service';

/*
 * Step 3 of a check-in: "Anything on your mind?" free-text diary.
 * Close skips it. When editing an old note, closing with unsaved changes asks first.
 */
@Component({
  selector: 'app-diary-editor',
  templateUrl: './diary-editor.component.html',
  styleUrls: ['./diary-editor.component.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonTextarea, IonNote, FormsModule],
})
export class DiaryEditorComponent implements OnInit, AfterViewInit {
  @Input() step = '';
  @Input() text = '';
  @Input() editing = false; // true when changing a note that was already saved
  @Input() guard?: LeaveGuard; // provided by ModalService
  @ViewChild(IonTextarea) textarea?: IonTextarea; // lets us focus the text box when it opens

  readonly maxLength = DIARY_MAX_LENGTH;
  private original = '';

  constructor(private modalController: ModalController, private alertController: AlertController) {}

  ngOnInit(): void {
    this.original = this.text;

    // The guard runs before the modal closes, including the Android back button and swipe-down,
    // so unsaved changes are never lost by accident (error prevention).
    if (this.guard) {
      this.guard.check = (role?: string) => this.canLeave(role);
    }
  }

  /** Puts the cursor in the text box once the modal has finished sliding up. */
  ngAfterViewInit(): void {
    setTimeout(() => this.textarea?.setFocus(), 450);
  }

  close(): void {
    this.modalController.dismiss(null, 'cancel');
  }

  save(): void {
    this.modalController.dismiss(this.text.trim(), 'confirm');
  }

  private async canLeave(role?: string): Promise<boolean> {
    if (role === 'confirm' || !this.editing || this.text === this.original) {
      return true;
    }
    const alert = await this.alertController.create({
      header: 'Discard changes?',
      message: 'Your edits to this diary note have not been saved.',
      buttons: [
        { text: 'Keep editing', role: 'cancel' },
        { text: 'Discard changes', role: 'destructive', cssClass: 'alert-button-danger' },
      ],
    });
    await alert.present();
    const { role: choice } = await alert.onDidDismiss();
    return choice === 'destructive';
  }
}
