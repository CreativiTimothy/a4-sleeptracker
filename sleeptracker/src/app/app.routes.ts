import { Routes } from '@angular/router';

/*
 * Pages are lazy-loaded (loadComponent) so each one is downloaded only when first opened.
 * Pages opened from inside a tab (a day, Recently deleted) are children of that tab's path,
 * so the bottom tab bar stays visible and the right tab stays highlighted.
 */
export const routes: Routes = [
  {
    path: 'tabs',
    loadComponent: () => import('./tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'log',
        loadComponent: () => import('./home/home.page').then((m) => m.HomePage),
      },
      {
        path: 'log/day/:dayKey',
        loadComponent: () => import('./day/day.page').then((m) => m.DayPage),
      },
      {
        path: 'stats',
        loadComponent: () => import('./stats/stats.page').then((m) => m.StatsPage),
      },
      {
        path: 'diary',
        loadComponent: () => import('./diary/diary.page').then((m) => m.DiaryPage),
      },
      {
        path: 'settings',
        loadComponent: () => import('./settings/settings.page').then((m) => m.SettingsPage),
      },
      {
        path: 'settings/deleted',
        loadComponent: () => import('./deleted/deleted.page').then((m) => m.DeletedPage),
      },
      {
        path: 'settings/deleted/:dayKey',
        loadComponent: () => import('./day/day.page').then((m) => m.DayPage),
        data: { trash: true }, // the same day page, in read-only "restore" mode
      },
      {
        path: '',
        redirectTo: '/tabs/log',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'home',
    redirectTo: 'tabs/log', // the starter's home page is now the Log tab
    pathMatch: 'full',
  },
  {
    path: '',
    redirectTo: 'tabs/log',
    pathMatch: 'full',
  },
];
