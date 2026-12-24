# Air Clock for Android

One app for phones, tablets, Google TV, Android TV and Fire TV, from one package
(`net.airclock.app`), for Google Play, the Amazon Appstore and Samsung's Galaxy
Store. It shows airclock.net itself, so every face and fix reaches the app the
moment it reaches the site; the site's offline cache keeps the clock running
without a connection after the first visit.

## What the app does

The page does almost everything. The app around it:

- **Fills the screen.** No system bars (a swipe brings them back), clear of a
  camera cutout, and the page moves up above the on-screen keyboard.
- **Says which screen it is.** It opens the site with `?app=android`,
  `?app=androidtv` or `?app=firetv` (`Platform.kt`), and the page hides what an
  app doesn't need and gives TVs the TV interface (`src/lib/app.ts`).
- **Keeps the design.** The design lives in the clock's address, so the app
  keeps the last one and opens it next time (`Address.kt`). Auto Backup carries
  it to a new device; nothing else is backed up.
- **Keeps the screen on** when the page's Keep this screen on asks it to
  (`{ t: 'awake', on }` through `AirClockApp.post`). On Google TV and Fire TV
  that also holds off the TV's own screensaver while the clock is open.
- **Back** asks the page first (`AirClock.back()`): it closes what is open, then
  the app goes back a page, then leaves. Android doesn't give the page the Back
  key itself.
- **Plays sound without a tap**, so alarms and sleep sounds start on their own.
- **Weather where you are**, if allowed: the page asks, and the app asks Android
  for a rough location (`ACCESS_COARSE_LOCATION`), only then.
- **Links to other sites** open in the browser, or say there's none (most TVs).
- **A first visit with no connection** shows a short note and tries again by
  itself, every 5 seconds at first, then up to every minute.
- **A crash in the page** (a TV out of memory, say) starts the clock again
  instead of closing the app.
- **The screensaver.** `ClockDream` shows the last design while a phone or
  tablet charges (Settings, Display, Screen saver), and on Android TVs without
  Google TV. Google TV and Fire TV don't let apps be their screensaver. Its
  settings open the app. Before the app has been opened it shows Nightstand
  (Desk on a TV).

The icons, the TV banner and the store pictures all come from the mark
(`scripts/brand.mjs`): `npm run icons` draws the launcher icons, `npm run store`
the banner.

## Building

JDK 17 or later, and the Android SDK (platform 36). Point `local.properties`
at the SDK (`sdk.dir=…`) or set `ANDROID_HOME`.

```bash
cd android
./gradlew testDebugUnitTest lintDebug assembleDebug
```

The debug build is `app/build/outputs/apk/debug/app-debug.apk`. The workflow
keeps one from every push, as the `air-clock-android-debug` artifact.

To point a build at another copy of the site, pass `-Pairclock.url=https://…/`.

## Tests

- `AddressTest` (on the computer): which address the app opens, keeps and
  leaves for the browser.
- `ClockTest` (on a device or emulator) runs the app around the real page: the
  page knowing it's in the app, Keep this screen on, Back closing help and then
  leaving, and the design coming back next time. The page comes from this
  checkout:

```bash
npm run build && node scripts/serve.mjs 4321 &
adb reverse tcp:4321 tcp:4321
cd android && ./gradlew connectedDebugAndroidTest -Pandroid.testInstrumentationRunnerArguments.base=http://localhost:4321/
```

Debug builds also take the site from an intent extra (`base`) and can forget the
kept design (`fresh`); release builds ignore both, and only reach the site over
HTTPS.

## Trying it on a TV or phone

Turn on developer options and USB or network debugging on the device, then:

```bash
adb connect <the TV's address>:5555
adb install -r app-debug.apk
```

On a Fire TV: Settings, My Fire TV, Developer options, ADB debugging; the
address is under About, Network. On Google TV: Settings, System, About, press
Android TV OS build seven times, then Developer options, USB debugging.

The app needs the site with app mode on it (the `v2` branch); until that is on
airclock.net, build with `-Pairclock.url=` pointing at a copy that has it.

## Releasing

- Bump `versionCode` and `versionName` in `app/build.gradle.kts`.
- `./gradlew bundleRelease` makes the bundle for Google Play;
  `./gradlew assembleRelease` the APK for Amazon and Samsung. Both need signing
  with the upload key, which never goes in the repository: keep it with its
  passwords outside the checkout and sign with `apksigner`/`jarsigner`, or add a
  signing config that reads them from the environment. Google Play re-signs
  with its own key (Play App Signing); Amazon and Samsung take the APK as
  signed.
- Store listing text, pictures and the privacy answers: `docs/store.md`.
- targetSdk is 36, what Google Play asks of new apps now; raise it when Play
  asks for 37, after a look at Android 17's behavior changes.
