import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AppSettings, DEFAULT_SETTINGS } from '../data/app-types';
import { DatabaseService } from './database.service';

const SETTINGS_KEY = 'app-settings';

/*
 * Holds the Settings tab values and applies the theme.
 * The settings are a signal (from the Device Resources lecture), so any page that reads
 * settings() refreshes automatically when a value changes.
 */
@Injectable({
  providedIn: 'root'
})
export class SettingsService {
  readonly settings = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  readonly isDark = signal<boolean>(false); // the theme actually showing right now

  private systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  constructor(private database: DatabaseService) {
    // When appearance is "System", follow the phone's light/dark setting as it changes.
    this.systemDark.addEventListener('change', () => this.applyTheme());
  }

  /** Loads saved settings (missing values fall back to the defaults). */
  async init(): Promise<void> {
    const saved = await this.database.getSetting<Partial<AppSettings>>(SETTINGS_KEY);
    this.settings.set({ ...DEFAULT_SETTINGS, ...(saved ?? {}) });
    this.applyTheme();
  }

  /** Changes some settings, saves them, and re-applies the theme. */
  async update(changes: Partial<AppSettings>): Promise<void> {
    this.settings.set({ ...this.settings(), ...changes });
    this.applyTheme();
    await this.database.setSetting(SETTINGS_KEY, this.settings());
  }

  /** Replaces every setting (used by Import). */
  async replaceAll(settings: Partial<AppSettings>): Promise<void> {
    this.settings.set({ ...DEFAULT_SETTINGS, ...settings });
    this.applyTheme();
    await this.database.setSetting(SETTINGS_KEY, this.settings());
  }

  /**
   * Ionic's dark palette is turned on by adding the "ion-palette-dark" class to the <html> element
   * (dark.class.css is imported in global.scss). The accent color is another class whose
   * CSS variables are defined in theme/variables.scss.
   */
  applyTheme(): void {
    const { appearance, accent } = this.settings();
    const dark = appearance === 'dark' || (appearance === 'system' && this.systemDark.matches);
    const html = document.documentElement;

    html.classList.toggle('ion-palette-dark', dark);
    html.classList.remove('accent-indigo', 'accent-lavender', 'accent-teal', 'accent-rose');
    html.classList.add('accent-' + accent);
    this.isDark.set(dark);

    // Match the phone's status bar text color to the theme (native only, the browser has no status bar).
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
    }
  }
}
