# Building the apps

SLOOP Station is a single web app (ES modules, no bundler) inside two wrappers:

- **Desktop** (`desktop/`, Electron). It serves the files over `app://` (a secure context, no local server) and grants
  only MIDI with SysEx, audio input and the choice of an audio output.
- **Android** (`android/`, Capacitor 7). Android's WebView has no Web MIDI, so two native plugins make up for it:
  - `MidiBridge` does USB MIDI with `android.media.midi`, and `src/platform/android-midi.js` gives the page the shape
    of Web MIDI;
  - `HostFiles` saves a song's export through the system's "save as" picker;
  - `SystemBars` paints the status and navigation bars in the theme's paper, with icons in its ink.

Everything is built on your own machine, with the commands below. No GitHub Actions or any other CI.

## Requirements

| For | You need |
| --- | --- |
| Everything | Node.js 22 and `npm ci` |
| Linux (AppImage, .deb) | Linux x86-64 |
| Windows (portable, .zip) | Linux or Windows. No Wine needed: the `.exe`'s icon and version are written in JS (`packaging/after-pack.cjs`). |
| Windows (NSIS installer) | Linux or Windows. No Wine: `tools/build-win-installer.mjs` compiles `packaging/installer.nsi` with NSIS' `makensis` |
| Android (APK) | JDK 21 and the Android SDK (platform 35, build-tools 35); `ANDROID_HOME` pointing at the SDK |

## Desktop

```bash
npm ci
```

```bash
npm run dist:linux
```

```bash
npm run dist:win
```

The packages land in `dist/`:

- `sloop-station-<version>-linux-x86_64.AppImage`
- `sloop-station-<version>-linux-amd64.deb`
- `sloop-station-<version>-windows-x64-portable.exe`
- `sloop-station-<version>-windows-x64.zip`

`npm run dist:win-installer` also makes the installer, `sloop-station-<version>-windows-x64-setup.exe` (English, or
Spanish on a Spanish Windows): it packages the app (`dist/win-unpacked`) and compiles it with NSIS
(`packaging/installer.nsi`), which writes the uninstaller itself. electron-builder's NSIS installer needs Wine for
that; this one does not. It uses the `makensis` electron-builder keeps in its cache (downloaded the first time).
With `--no-pack` it reuses an existing `dist/win-unpacked`.

To try it without packaging: `npm run desktop`.

The end-to-end test starts Electron and checks:
- that the page loads from `app://`;
- that MIDI with SysEx is granted and the camera is not;
- that the demo device plays into HOME's oscilloscope.

With `--exe` it runs against the packaged binary:

```bash
xvfb-run -a npm run e2e:desktop
```

```bash
xvfb-run -a node tests/e2e/desktop.mjs --exe dist/linux-unpacked/sloop-station
```

## Android

```bash
npm run dist:android-debug
```

leaves `android/app/build/outputs/apk/debug/app-debug.apk`, signed with the debug key.

For a signed release, keep the key outside the repository. The same key serves every update: Android does not
install over an app signed with a different one.

```bash
keytool -genkeypair -v -keystore ~/sloop-station-release.jks -alias sloopstation -keyalg RSA -keysize 4096 -validity 10000
```

```bash
SLOOP_STATION_KEYSTORE=~/sloop-station-release.jks SLOOP_STATION_KEYSTORE_PASSWORD='…' npm run dist:android
```

leaves `android/app/build/outputs/apk/release/app-release.apk`. Without those variables the release APK is unsigned.

`npm run android:sync` copies the web app into `build/www` and from there into the Android project. Run it after
every change in `src/`, before opening `android/` in Android Studio.

`npm run e2e:android` tests the Android app's JS side in Chromium, with a stand-in for the two plugins.

## Versions

The version is changed in three places:
- `package.json` → `version`;
- `android/app/build.gradle` → `versionName`;
- `android/app/build.gradle` → `versionCode`, which goes up by 1 with every published APK.

## Icons

They all come from one square, `packaging/icon/source.png`: a sloop, a one-masted sailboat, in ultramarine on
white, drawn by `python3 tools/sloop-icon.py`. Then:

```bash
python3 tools/icons.py
```

It needs Pillow (`pip install pillow`). It writes the desktop squircle (`packaging/icon/icon-1024.png`,
`packaging/icon.ico`, `assets/icon-*.png`, `assets/icon.svg`), the web app's maskable icon and Android's (a circle:
adaptive with the boat inside the safe zone and room to spare, round, monochrome for themed icons, and the splash
screen). How it leaves the room around it is explained at the top of the script.
