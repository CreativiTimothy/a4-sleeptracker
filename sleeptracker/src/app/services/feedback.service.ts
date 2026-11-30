import { Injectable } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular/standalone';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { SettingsService } from './settings.service';

/*
 * Small helpers for user feedback used across pages:
 * toasts (with an "Undo" button for the "uh-oh" principle), confirm dialogs, and haptics.
 */
@Injectable({
  providedIn: 'root'
})
export class FeedbackService {
  constructor(
    private toastController: ToastController,
    private alertController: AlertController,
    private settingsService: SettingsService,
  ) {}

  /** A short message at the bottom of the screen. */
  async toast(message: string, color: string = 'dark'): Promise<void> {
    const toast = await this.toastController.create({ message, duration: 2000, position: 'bottom', color });
    await toast.present();
  }

  /** A toast with an Undo button that stays for 5 seconds. */
  async undoToast(message: string, onUndo: () => void | Promise<void>): Promise<void> {
    await this.toastController.dismiss().catch(() => undefined); // only one undo toast at a time
    const toast = await this.toastController.create({
      message,
      duration: 5000,
      position: 'bottom',
      buttons: [{ text: 'Undo', role: 'cancel', handler: () => { onUndo(); } }],
    });
    await toast.present();
  }

  /**
   * Shows a yes/no dialog and resolves to true if the user picked the confirm button.
   * destructive = true colors the confirm button red (iOS and Android convention for deleting).
   */
  async confirm(header: string, message: string, confirmText: string, destructive = false,
                cancelText = 'Cancel'): Promise<boolean> {
    const alert = await this.alertController.create({
      header,
      message,
      buttons: [
        { text: cancelText, role: 'cancel' },
        { text: confirmText, role: 'confirm', cssClass: destructive ? 'alert-button-danger' : '' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'confirm';
  }

  /** A dialog with a single OK button. */
  async info(header: string, message: string): Promise<void> {
    const alert = await this.alertController.create({ header, message, buttons: ['OK'] });
    await alert.present();
    await alert.onDidDismiss();
  }

  /** A light tap of the vibration motor (Capacitor Haptics). Skipped when vibration is off. */
  tap(): void {
    if (this.settingsService.settings().vibrationEnabled) {
      Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    }
  }

  /** A stronger "success" buzz used after saving a log. */
  success(): void {
    if (this.settingsService.settings().vibrationEnabled) {
      Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
    }
  }
}
