# SLOOP Station for Android, native

SLOOP Station written for the phone: Kotlin and Jetpack Compose, printed in Silk (シルク). No web view and no internet permission. It does what the web app does: SLOOP's screens, the tracks, the notes, the song and its recording, the learning mode, and a demo FM-1 for when there is none at hand.

It is the same app as the one in [`../android`](../android) (`com.lofisons.sloopstation`), so on a phone that has it, it takes its place if it is signed with the same key.

## How it is made

- `silk/`: Silk's parts for Compose. It is a copy: change it in `lofisounds/silk/compose` and bring it with `node <lofisounds>/silk/compose/copy.mjs silk`.
- `Wire.kt`, `Params.kt`, `Device.kt`: SLOOP's protocol and the FM-1's state, as in `../src/protocol`.
- `Usb.kt`: the FM-1's MIDI port. `Audio.kt`: its USB audio, for the scope, the phone's speaker and the recording (WAV or M4A; Android has no MP3 encoder).
- `Demo.kt`: the FM-1 that is not there. The tests talk to it.
- `Station.kt`: what is open and what the hand asks. `Sloop.kt`, `Knobs.kt`, `Written.kt`: the screens.
- `assets/help.json`: the learning mode's words, from the web app's: `node scripts/help.mjs`.

## Building it

It needs the Android SDK 37 and Java 17 or newer.

```sh
./gradlew :app:testDebugUnitTest
./gradlew :app:assembleRelease
```

Release signing takes the same variables as the other build (`SLOOP_STATION_KEYSTORE` and its passwords); without them the debug key is used.
