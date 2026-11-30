import { Component, NgZone, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular/standalone';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { NotificationService } from './services/notification.service';
import { FlowService } from './services/flow.service';
import { DatabaseService } from './services/database.service';
import { FeedbackService } from './services/feedback.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit {
  constructor(
    private platform: Platform,
    private router: Router,
    private zone: NgZone,
    private notificationService: NotificationService,
    private flow: FlowService,
    private database: DatabaseService,
    private feedback: FeedbackService,
  ) {}

  async ngOnInit() {
    // Let the user know if saving isn't possible (the app still works for this session).
    if (!this.database.available) {
      this.feedback.info('Storage unavailable', 'Your logs could not be saved to the device database, so they will be lost when the app closes.');
    }

    // Reminder notifications (Option 1: native device resource).
    await this.notificationService.init();

    // Android hardware back button: Ionic already closes dialogs and goes back a page.
    // On a tab's main page there is nowhere to go back to, so exit the app like other Android apps.
    this.platform.backButton.subscribeWithPriority(-1, () => {
      if (/^\/tabs\/(log|stats|diary|settings)$/.test(this.router.url) && Capacitor.isNativePlatform()) {
        App.exitApp();
      }
    });

    // Error prevention: did the user forget to tap Stop? Checked at launch and when the app returns.
    this.flow.checkForgottenStop();
    if (Capacitor.isNativePlatform()) {
      App.addListener('resume', () => this.zone.run(() => this.flow.checkForgottenStop()));
    }
  }
}
