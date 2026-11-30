import { bootstrapApplication } from '@angular/platform-browser';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules, withComponentInputBinding } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import { inject, provideAppInitializer } from '@angular/core';
import { defineCustomElements as jeepSqlite } from 'jeep-sqlite/loader';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';
import { SleepService } from './app/services/sleep.service';

// Registers the <jeep-sqlite> web component, which lets the SQLite plugin run in the browser.
jeepSqlite(window);

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    // withComponentInputBinding passes route parameters (like :dayKey) to pages as @Input()s.
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),
    // Opens the SQLite database and loads saved logs before the first page is shown.
    provideAppInitializer(() => inject(SleepService).init()),
  ],
});
