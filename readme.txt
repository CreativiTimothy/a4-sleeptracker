--Readme document for Timothy Nguyen, timotn14@uci.edu, 32158000--

1. How many assignment points do you believe you completed (replace the *'s with your numbers)?

11.5/10
- 1/1 The ability to log overnight sleep
- 1/1 The ability to log sleepiness during the day
- 1/1 The ability to view these two categories of logged data
- 3/2 Either using a native device resource or backing up logged data
- 2/2 Following good principles of mobile design
- 2.5/2 Creating a compelling app
- 1/1 A readme and demo video which explains how these features were implemented and their design rationale

2. How long, in hours, did it take you to complete this assignment?

Total: ~28 hours
Sketch Design: 1 hour
Setup/Learning: 6 hours
Implementation: 14 hours
Android emulator test: 3 hours
Testing: 2 hours
Readme: 1 hour
Demo video: 1 hour

3. What online resources did you consult when completing this assignment? (list specific URLs)

Stanford Sleepiness Scale: https://www.med.upenn.edu/cbti/assets/user-content/documents/Stanford%20Sleepiness%20Scale.pdf
Experience Sampling: https://en.wikipedia.org/wiki/Experience_sampling_method

Ionic documentation: https://ionicframework.com/docs
Angular documentation:  https://angular.dev/guide
Capacitor documentation: https://capacitorjs.com/docs
Vega-Lite documentation: https://vega.github.io/vega-lite/docs/
SQLite plugin repository and documentation: https://github.com/capacitor-community/sqlite , https://github.com/jepiqueau/jeep-sqlite 

Sleep Cycle App (iOS app store, inspiration, I've used this app before)

Android native app conventions: https://m3.material.io/get-started (Android platform conventions)
iOS native app conventions: https://developer.apple.com/design/human-interface-guidelines/designing-for-ios

Generative AI: I asked conceptual queries such as "How do I do [this]", "Explain [this]", "Why is [this] not working?", "Why do I get this error, [error]?", and "Is this [output] reasonable?".

Troubleshooting, StackOverflow: https://stackoverflow.com/

4. What classmates or other individuals did you consult as part of this assignment? What did you discuss?

I did not consult any other classmates or individuals.

5. Is there anything special we need to know in order to run your code?

Settings > "Load sample data" fills two weeks of example logs to try the charts.

Native (Android): run "ionic build", "npx cap add android" (first time only), "npx cap sync", then "npx cap open android" and press Run in Android Studio on an emulator or phone. Notifications repeat daily only on a device or emulator (browsers only show them while the tab is open).
Version notes: @angular-devkit/build-angular is pinned to 19.2.24 because newer 19.2.x builds fail on the starter's browser targets, and sql.js is pinned to 1.11.0 so its WebAssembly file matches jeep-sqlite.

--Aim for no more than two sentences for each of the following questions.--


6. Did you design your app with a particular type of user in mind? If so, whom?

The app is for people with insomnia or other sleep problems, and people whose mental health is affected by sleep, of any age but most likely 13 and older since teens and adults are more likely to have sleep problems and to understand their mental health. Because of this, it pairs each sleepiness rating with a simple feeling emoji and an optional diary note, keeps logging to a few taps, and keeps all data private on the device.

7. Did you design your app specifically for iOS or Android, or both?

Both: Ionic automatically switches between iOS and Android (Material) styling, and I added platform details such as the "< Back" button on iOS, the back arrow and hardware back button on Android, and an Android-only notification vibration setting. I developed on Windows, so it was tested mainly on an Android emulator/phone and in the browser.

8. How can a person log overnight sleep in your app? Why did you choose to support logging overnight sleep in this way?

On the Log tab, the person taps "Start sleep" when going to bed and "Stop, I'm awake" in the morning; each tap also starts a short check-in (sleepiness, then feeling, then diary). I chose one-tap Start/Stop because someone with insomnia often can't remember when they went to bed by the morning, and the start time is saved so it survives the app being closed; a "Forgot to tap Start?" link and the "+" buttons let them add or fix a night later with date/time wheels.

9. How can a person log sleepiness during the day in your app? Why did you choose to support logging sleepiness in this way?

A check-in shows the Stanford Sleepiness Scale on a scroll wheel (number plus short label, with the full official sentence underneath), then five feeling emojis, then "Anything on your mind?"; it can be started with "Check in now", by tapping a reminder notification (1 PM and 5 PM by default, changeable), or automatically at Start/Stop. This follows experience sampling: reminders reduce the burden of remembering, the wheel starts at the last value so a quick confirm isn't an accidental "1", and the feeling and diary steps can be skipped or turned off in Settings.

10. How can a person view the data they logged in your app? Why did you choose to support viewing logged data in this way?

The Log tab lists one entry per day (newest first, 7 at a time with infinite scroll), where each day shows the night that ended that morning plus that day's check-ins, and tapping a day shows every log in time order to edit or delete; the Statistics tab shows a rolling 7-day window with four swipeable Vega-Lite charts (duration, bedtime-to-wake bars, sleepiness, feeling) and six summary tiles, and the Diary tab shows every diary note in full. I grouped a night with the following day because last night's sleep is what affects today's sleepiness and mood, and the charts and diary make those patterns easy to see over time.

11. Which feature choose--using a native device resource, backing up logged data, or both?

Both.

12. If you used a native device resource, what feature did you add? How does this feature change the app's experience for a user?

Local notifications (Capacitor LocalNotifications) remind the user to check in at their chosen times and optionally at bedtime, and tapping one opens the check-in directly; vibration is controlled through Android notification channels and Capacitor Haptics gives tactile feedback when logging. I also used Capacitor Share and Filesystem so "Export data" opens the phone's share sheet (save to Files/Drive or email) and "Share my week" texts a weekly summary, and StatusBar/App to match the theme and handle the Android back button.

13. If you backed up logged data, where does it back up to?

All logs, Recently deleted items, the in-progress night, and settings are stored in a SQLite database using the Capacitor community SQLite plugin: a real SQLite file on the phone, and SQLite in WebAssembly saved to IndexedDB in the browser. Settings > Export/Import also lets the user save a JSON backup file and restore it later or on another device.

14. How does your app implement or follow principles of good mobile design?

Useful initial view: the Log tab opens with the big Start/Stop button, "Check in now", and last night's summary; uh-oh button: every delete shows an Undo toast, deleted logs stay in Recently deleted for 30 days, and tapping Stop within 5 minutes asks "Tapped by accident?". Error prevention: wake-up before bedtime turns both fields red and blocks saving (with a Keep editing / Discard changes dialog on Back), future times, overlapping nights, duplicate nights, and duplicate reminder times are blocked, and platform conventions are followed with bottom tabs, swipe-left delete, press-and-hold menus, red destructive buttons, sheet modals, and iOS/Android-specific back buttons.


Additional notes (bonus features and anything else we should know)

Demo video: demo.mp4 [FILL IN timestamps after recording, for example:]
- 0:00 [FILL IN] Logging a night with Start/Stop and the wake-up check-in
- 0:00 [FILL IN] Logging sleepiness with "Check in now" and from a reminder notification
- 0:00 [FILL IN] Viewing data: Log tab, a day entry (edit/delete/undo), Statistics, Diary
- 0:00 [FILL IN] Native resource: notification on the Android emulator/phone
- 0:00 [FILL IN] Data backup: refresh/restart and the data is still there

Extra features:
- Four tabs: Log, Statistics, Diary, Settings.
- Day entries: tap any part of a log (time, sleepiness, feeling emoji, diary text) to edit just that part; "+" adds a missing night or check-in; trash icon deletes the whole day.
- Swipe left or press and hold to delete (days, logs) or restore (Recently deleted), always with an Undo toast.
- Statistics: week arrows to look at earlier weeks, tappable longest/shortest night tiles, "Share my week".
- Diary: full text of every note, search bar, tap to edit, swipe to delete a note (sleepiness and feeling are kept).
- Settings: System/Light/Dark appearance, four accent colors, feeling/diary toggles, reminder times (add/change/remove), bedtime reminder, test reminder, vibration toggle, export/import, Recently deleted, load sample data, erase all data.
- A day runs from 4 AM to 4 AM, so a bedtime check-in after midnight stays with the day being ended.
- Chart choices: the duration chart starts at 0 hours so the filled area isn't misleading (gridlines every half hour), averages are plotted to one decimal so small changes still show, and "up" means better on every chart (alert at the top of sleepiness, happiest emoji at the top of feeling).

Extra error checks:
- Wake-up time must be after bedtime (both fields turn red; Back explains the changes can't be saved).
- No future bedtimes, wake times, check-ins, or days.
- No overlapping nights and only one night per day (Stop offers to replace the existing night).
- "Are you sure?" for nights longer than 14 hours or shorter than 1 hour.
- "Tapped by accident?" if Stop is tapped within 5 minutes of Start.
- "Did you forget to tap Stop?" if a night has been running for more than 16 hours.
- "Discard changes?" when leaving an edited night or diary note without saving (also covers swipe-down and Android back).
- Import checks every field and shows what is wrong without changing any data.
- If notification permission is denied, the toggle turns back off and explains how to allow it.
- Diary notes are limited to 2,000 characters with a counter; duplicate reminder times are blocked.
