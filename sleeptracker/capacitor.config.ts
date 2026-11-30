import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'edu.uci.inf133.sleeptracker', // unique app id used by Android and iOS
  appName: 'Sleep Tracker', // name shown under the app icon
  webDir: 'www',
  plugins: {
    // Settings for the reminder notifications (Option 1).
    LocalNotifications: {
      iconColor: '#5b5fc7',
    },
    // Where the SQLite database file is kept on each platform (Option 2).
    CapacitorSQLite: {
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      iosIsEncryption: false,
      androidIsEncryption: false,
    },
  },
};

export default config;
