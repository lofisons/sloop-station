# Spec: m-jolnir follows SLOOP, and apps for Linux, Windows and Android

## Goal

m-jolnir is the FM-1's bigger screen: a companion for the M-VAVE FM-1, free and open source. It is the FM-1's
companion, not one firmware's: SLOOP is the first firmware it supports, and more will follow. With SLOOP it follows
SLOOP's conventions and screens and makes them easier to use:
- bigger screens and free navigation;
- touch editing on Android, mouse and keyboard on the desktop;
- notes both ways, the song order, and the song's export to WAV or MP3.

The FM-1 is still used as always, and it is the source of truth: what is done on the device shows in m-jolnir, and
the other way round. m-jolnir keeps no projects of its own.

## Requirements

### Following SLOOP

1. **Extended mode** (the default). Every SLOOP screen on demand, from a row of keys as the FM-1's own buttons reach
   them. The app and the FM-1 each show the screen their player chose; every control moves the device and follows
   it (pushes, LIVE state).
2. **The screens**, in the order of the row:
   - **HOME**: an oscilloscope of the FM-1's USB audio, with readings in its corners (track, engine and preset; BPM;
     section or song position; level), the four HOME knobs SLOOP shows for the track's engine, and a keyboard.
   - **TRACKS**: the mixer. A perform row (FILL, undo, redo, TAP, BPM), sections A–D, and a strip per track with
     level, pan, mute and solo.
   - **NOTES**: a track picker, the PATTERN page, and the pattern: the drum track as 16 lanes × LEN steps, a synth
     track as a piano roll. Edits go to the FM-1 step by step; edits made on the FM-1 come back (`STEP_CHANGED`).
   - **SONG**: see 4.
   - The sound pages by family: **ENV**, **LFO**, **FX**, **SCALE**, **EDIT**, **ARP**.
   - **GLO** (global settings) and **SAVE** (store sections A–D; tools: clear the sequence, init the sound, new
     project).
3. The FM-1's four tracks are always there: T1, T2 and T3 (synths, showing the engine the device reports) and DRUMS,
   each in its band (`src/model/bands.js`).
4. **The song order.** SLOOP's song order: up to 16 entries, each a section A–D played for 1–64 bars, and a loop
   flag.
   - It is drawn as blocks as wide as their bars: tap a block to change its section or bars, drag its edge to
     stretch it, move it, copy it, remove it.
   - It lives in the FM-1's settings backup object (bytes 48..83) and is read and written over the backup protocol
     (`BK_LIST`, `BK_GET`, `BK_PUT`; protocol 6, SLOOP 2.5 or newer). The FM-1 takes it only while stopped: a change
     made while it plays waits for the stop.
   - A switch between song mode and loop mode.
   - **Export:** the FM-1 plays the song in song mode from its start (stopping first, if it plays, after asking),
     the app records its USB audio until the song ends (a looping song: once round, plus a tail for echoes), trims
     the silence, normalizes the peak and saves WAV or MP3. Every section in the song must hold a loop. Needs SLOOP
     2.7 or newer (LIVE).
5. **Notes both ways.**
   - The app's keyboard (and the computer's keys) and the piano roll play the FM-1 over MIDI on the track's channel.
   - Keys pressed on the FM-1, and its sequencer's notes with GLO › MIDI 2 › OUT = SEQ, light up in the app's
     keyboard and the piano roll's row names.
   - A line under the keyboard says why the FM-1 would not sound: MIDI IN = CLOCK or a single channel, the track's
     channel OFF, muted, level 0, another track soloed, external sync.
6. **Audio.** The FM-1 has no USB audio output: nothing goes back to it. Its USB audio ("Felucca") feeds HOME's
   oscilloscope and level, the monitor (heard through an output the user picks) and the export.
   - Desktop: the input and the monitor output are chosen in Settings.
   - Android: the FM-1 (USB) is the input automatically.
7. **Language.** The interface follows the device's language: English or Spanish (`src/i18n.js`; tables in
   `src/i18n/es.js` and `src/i18n/help-es.js`). `?lang=es` forces one. Every string has its Spanish
   (`tests/i18n.test.mjs`).
8. **Storage.** Only the app's own settings, locally (IndexedDB). Versions before 0.4 also kept projects and loop
   audio there, in stores 0.4 leaves alone.
9. The look follows its rules (see `docs/DESIGN.md`):
   - light or dark as the system says, or as chosen in Settings (two inks and a paper; on Android the system's
     bars take the paper, their icons the ink), colours only from tokens or bands, square plates
     with 2 px outlines, Geist Mono with the display and pixel faces;
   - nothing a finger must hit under 40 px; no text under 10 px;
   - on Android the app turns with the phone, upright or lying down (`fullUser`, which keeps a rotation lock).

### Apps

10. **Linux:** an installable app that works offline: AppImage, and `.deb` with an icon and a menu entry.
11. **Windows:** a 64-bit app: portable `.exe` and `.zip`, with its icon; an NSIS installer (per user, English or
    Spanish), built on Linux with no Wine.
12. **Android:** a signed APK.
    - USB MIDI with SysEx to the FM-1, through a native plugin, because the WebView has no Web MIDI.
    - The FM-1's USB audio as the input (the microphone permission).
    - Saving exports where the user chooses.
    - The screen does not turn off while the app is open (an export is not cut).
    - The `INTERNET` permission is declared because the WebView needs it to load the app; the app does not use the
      network.
13. In every app:
    - the app may use only MIDI (with SysEx), audio input and the choice of an audio output;
    - external links open outside;
    - no service worker (the browser version has one, for offline use).
14. No GitHub Actions. The apps are built on your own machine with `npm run dist:*` (see `docs/BUILDING.md`).

## Out of scope (for now)

- Mirror mode (the app following the device's screen). See `ROADMAP.md`.
- Firmwares other than SLOOP (planned; see `ROADMAP.md`).
- macOS and iOS.
- Code signing on Windows (no certificate) and publishing on the Play Store.
