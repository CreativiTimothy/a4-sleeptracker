import { Component } from '@angular/core';
import { IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { moon, statsChart, book, settings } from 'ionicons/icons';

/*
 * The bottom tab bar with the app's four sections. Each tab keeps its own navigation stack,
 * so opening a day in the Log tab and switching to Statistics and back keeps your place.
 */
@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
})
export class TabsPage {
  constructor() {
    addIcons({ moon, statsChart, book, settings });
  }
}
