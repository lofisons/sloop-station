# 🔨 m-jolnir

**The companion app for the M-VAVE FM-1 running [SLOOP](https://github.com/isod89/sloop-fm1).** Plug the FM-1 into
a phone (Android) or a computer (Linux, Windows) and its small screen becomes a big one: every SLOOP screen, its
oscilloscope, notes both ways, the song order, and the song's export to WAV or MP3.

## Migration to lofisounds 2.0 (ultramar print)

Done (2026-12-09): every view is printed in lofisounds 2.0 and was compared with its board, light and dark, at
360, 412, 1280 and a 915×412 landscape phone, in English and Spanish, with a keyboard focus pass. What was looked
at and what still differs from the board on purpose are in [`docs/MIGRATION-2.0.md`](docs/MIGRATION-2.0.md),
with the approved boards.

![The approved board](docs/migration-2.0/05-mjolnir.jpg)

## Features

- **Extended mode.** Every SLOOP screen on demand, from a row of keys as the FM-1's own buttons reach them. The app
  and the FM-1 each show the screen their player chose, and everything changes both ways: turn a knob in the app and
  it moves on the FM-1; turn it on the FM-1 and it moves (and flashes) in the app.
- **The screens:**
  - **HOME**: SLOOP's real HOME. An oscilloscope draws the FM-1's USB audio, with readings in its corners (track,
    engine and preset; BPM; section or song position; level), the four HOME knobs SLOOP shows for that engine, and a
    keyboard.
  - **TRACKS**: the mixer. A perform row (FILL, undo, redo, TAP, BPM), sections A–D, and a strip per track with
    level, pan, mute and solo.
  - **NOTES**: a track picker, the PATTERN page, and the pattern itself: the drum track as 16 lanes × LEN steps, a
    synth track as a piano roll. Click or drag to paint hits and notes (chords of up to 4), right-click or hold for
    the GHOST/SOFT/HARD level, ties for long notes, pattern length, ×2 (copy the pattern after itself), clear,
    octave up/down, and hear each hit as it goes in. Every edit is written to the FM-1 at once, and edits made on
    the FM-1 show up here.
  - **SONG**: SLOOP's song order. Up to 16 entries, each a section A–D played for 1–64 bars, drawn as blocks as wide
    as their bars; a loop flag; a switch between song and loop mode. Changes are saved to the FM-1; while it plays,
    they wait for a stop. **Export**: the FM-1 plays the song in song mode, the app records its USB audio, trims and
    normalizes it, and saves it as WAV or MP3 (on Android, where you choose).
  - The sound pages by family: **ENV**, **LFO**, **FX**, **SCALE**, **EDIT**, **ARP**; then **GLO** (global
    settings) and **SAVE** (store sections; tools: clear the sequence, init the sound, new project).
- **Notes both ways.** The app's keyboard (also the computer's keys: A W S E D F…) and the piano roll play the FM-1
  over MIDI on the track's channel. Keys pressed on the FM-1, and its sequencer's notes with GLO › MIDI 2 › OUT =
  SEQ, light up in the app's keyboard and in the piano roll's row names. A line under the keyboard says why the FM-1
  would not sound: MIDI IN set to CLOCK or to a single channel, the track's channel OFF, the track muted, its level
  at 0, another track soloed, or external sync.
- **Learning mode.** Point at (or tap) any control and it explains what it does in plain words, with a practical
  tip; plus a one-minute guided tour. Turned on and off in ⚙ Settings.
- **Demo mode** with a simulated FM-1, to try everything without the device.
- **Your language.** The interface follows the device's language: English or Spanish.
- **No projects of its own.** The FM-1 is the source of truth; the app only stores its own settings, locally.
- **Apps for Linux, Windows and Android** that work offline. It also runs in the browser (Chrome) as a PWA.

The FM-1 has no USB audio output, so no audio goes back to it: it plays through its own jack. The app can play the
FM-1's sound through the computer (monitor) if you want to hear it there.

## Requirements

| | |
| --- | --- |
| **FM-1** | **SLOOP 2.7 or newer** for everything (transport, sections, song export). The song order needs SLOOP with the backup protocol (2.5 or newer, protocol 6). The USB audio (oscilloscope, export) arrives from 2.3. M-VAVE's factory firmware does not speak this protocol. |
| **Linux** | x86-64. AppImage (any distribution) or `.deb` (Debian, Ubuntu, Mint…). |
| **Windows** | Windows 10 or 11, 64-bit. |
| **Android** | Android 6 or newer, with USB host (almost all) and a USB-C OTG cable to the FM-1. |
| **Web** | Chrome or Chromium, if you prefer the browser (the only ones with **Web MIDI with SysEx**). |

## Install

Ready-to-install builds are in [Releases](https://github.com/lofisons/m-jolnir/releases).

### Linux

- **AppImage:** download `m-jolnir-…-linux-x86_64.AppImage`, make it executable and open it. Works on any
  distribution, with nothing to install.

  ```bash
  chmod +x m-jolnir-*-linux-x86_64.AppImage
  ```

- **.deb:** installs with its icon in the menu.

  ```bash
  sudo apt install ./m-jolnir-*-linux-amd64.deb
  ```

The FM-1 shows up as the MIDI device "Felucca" and as a USB audio input. If m-jolnir does not find it, check that your
user is in the `audio` group.

### Windows

- **Installer (recommended):** `m-jolnir-…-windows-x64-setup.exe`. Installs for your user only (no administrator
  needed), in English, or in Spanish on a Spanish Windows; puts m-jolnir in the Start menu (and on the desktop if you
  want), and uninstalls from *Settings → Apps*.
- **Portable:** `m-jolnir-…-windows-x64-portable.exe` opens without installing.
- **.zip:** unzip it anywhere and open `m-jolnir.exe`.

The builds are not signed, so Windows SmartScreen may warn the first time: *More info → Run anyway*. Close any other
program using the FM-1 over MIDI (on Windows a MIDI port can be used by only one app at a time).

### Android

Install `m-jolnir-…-android.apk`. You need to allow *install unknown apps* for your browser or file manager. Connect
the FM-1 with an OTG cable; the FM-1's USB audio is taken as the input by itself (Android asks for the "microphone"
permission the first time: that is the FM-1's USB audio). The app turns with the phone, upright or lying
down (unless rotation is locked). Exports are saved where you choose.

### From source, in the browser

```bash
git clone https://github.com/lofisons/m-jolnir.git
```

```bash
cd m-jolnir && npm start
```

and open <http://127.0.0.1:5173/> in Chrome or Chromium. `./bin/m-jolnir` does the same in a Chromium window in app
mode, and `tools/install-linux.sh` installs that as the `m-jolnir` command with a menu entry and its icon
(`~/.local`).

### Getting started

1. Connect the FM-1 over USB and press **Connect FM-1**. m-jolnir looks for the MIDI port "Felucca" (SLOOP keeps
   that name) and the audio input of the same name. Or press **Try the demo**.
2. Pick a screen from the row of keys. The FM-1 keeps showing its own; whatever you change on either side shows on
   the other.
3. On desktop, choose the FM-1's audio input, and an output to hear it through, in **⚙ Settings**. On Android the
   FM-1 is the input automatically.
4. Sections A–D: tap one in TRACKS to play it on the next bar; store to them in SAVE. On the FM-1, hold **SAVE** and
   press white keys **1–4** to play A–D, or **5–8** to store in them.
5. Arrange the sections in **SONG** and export the song.

### Languages

The interface speaks the device's language: English or Spanish (more later, see the [roadmap](ROADMAP.md)).
`?lang=es` (or `?lang=en`) in the address forces one.

### As a Claude artifact

m-jolnir also opens as a Claude artifact, but **only in demo mode** there: the artifact runs in a sandboxed frame
with no access to MIDI or USB audio, so it cannot see your FM-1. It exports MP3 (not WAV).

## How it works

```
FM-1 (SLOOP) ──USB──┬── MIDI "Felucca" ── SLOOP's editor SysEx (F0 7D 46 4C …) ⇄ src/protocol/device.js
                    │                     + notes on the tracks' channels       ⇄ src/ui/keyboard.js, steps.js
                    └── USB audio "Felucca" (44.1 kHz) → src/audio/input.js → HOME's oscilloscope, level, monitor
                                                                             → the song's export (WAV, MP3 with LAME)
```

- **Protocol:** the one SLOOP's official web editor uses
  ([`web/EDITOR_PROTOCOL.md`](https://github.com/isod89/sloop-fm1/blob/main/web/EDITOR_PROTOCOL.md)): `WATCH 3` +
  `PING` to get the device's changes (`CHANGED`, `TRACK_CHANGED`, `RELOAD`, `STEP_CHANGED`), `SET`/`TRACK_PARAM`/
  `TRACK_MIX` to move it, `TRACK_STEP`/`DRUM_STEP` for the steps, `LIVE` for transport, sections, meters and
  position, and the backup objects (`BK_LIST`/`BK_GET`/`BK_PUT`) for the song order, which lives in the settings
  object (bytes 48..83). One request at a time; knob turns are coalesced.
- **Song export:** the app puts the FM-1 in song mode, starts it, records its USB audio until the song ends, trims
  the silence, normalizes the peak and encodes WAV or MP3.
- **Nothing is compiled:** HTML + JS modules. The only third-party code at run time is LAME (lamejs, LGPL-3.0) in
  `vendor/`, and the Geist fonts.

## Development

```bash
npm test
```

```bash
npm run e2e
```

```bash
xvfb-run -a npm run e2e:desktop
```

```bash
npm run e2e:android
```

- `npm test`: unit tests: the protocol against the simulated FM-1 (`src/protocol/mock.js`), the MIDI framer, the
  bands, the audio encoders, the desktop and Android adapters, the service worker's file list, and that every
  interface string has its Spanish (`tests/i18n.test.mjs`).
- `npm run e2e`: opens Chromium (Playwright) in demo mode: HOME and its scope, knobs both ways, notes both ways, the
  step grid and the piano roll, the learning mode in English and Spanish, the tour, the song order and its export
  to WAV and MP3.
- `npm run e2e:desktop` (under a display; `xvfb-run -a` on a server): the desktop app loads from `app://`, gets MIDI
  with SysEx and not the camera, and the demo plays into HOME's scope.
- `npm run e2e:android`: the Android app's JS side in Chromium, through a stand-in for its MIDI and file plugins.

How to build the Linux, Windows and Android apps: [`docs/BUILDING.md`](docs/BUILDING.md). Builds are made locally;
there is no CI.

To test with the real firmware and no FM-1: the [fm1-emu](https://github.com/joakimeriksson/fm1-emu) emulator with
`fm1-live --fwsc sloop.fwsc --usb` creates a MIDI device "Felucca (emu)" on Linux that m-jolnir connects to as to a
real one (see [`docs/EMULATOR.md`](docs/EMULATOR.md)).

The spec: [`docs/specs/apps-and-sloop-flow.md`](docs/specs/apps-and-sloop-flow.md). How to contribute:
[`CONTRIBUTING.md`](CONTRIBUTING.md).

```
src/
  app.js      the shell: header, transport, connecting, settings, the song's export
  protocol/   sysex.js (frames, encodings), params.js + param-tables.js (pages, formats), device.js (the FM-1),
              mock.js (the demo device)
  midi/       access.js (Web MIDI, finds "Felucca"), framer.js (bytes → MIDI messages)
  platform/   install.js, android-midi.js, android-host.js (Web MIDI and saving files in the Android app)
  audio/      input.js (the FM-1's USB audio), capture-worklet.js, export.js, wav.js, mp3-worker.js, mock-synth.js
  ui/         device-panel.js (the screens), scope.js, keyboard.js, steps.js, song.js, tracks.js, knob.js,
              learn.js + help-texts.js, dom.js
  i18n.js     the language; i18n/es.js and i18n/help-es.js (Spanish)
  model/      bands.js (each track's colour)
  store/      db.js (the app's settings, IndexedDB)
  lofisounds/ lofisounds' theme, scale, colours, sheets, geometry and Geist Pixel (copied, see below)
desktop/      the desktop app (Electron): main.cjs, preload.cjs, paths.cjs
android/      the Android app (Capacitor): MidiBridge (USB MIDI) and HostFiles (saving) plugins
```

### Design: lofisounds

The look follows [lofisounds](https://github.com/lofisons/lofisounds), lofisons' library of audio and interface
parts, in its 2.0 look, *ultramar print*: two inks and a paper (ultramarine on paper in the light, cream on
ultramarine in the dark, as the system says), square plates that share 2 px outlines, Geist Mono for the interface
with Dela Gothic One for a view's loud word and Geist Pixel for the tempo, and colour only to say "this thing" (each
track and each section has its flat band; DRUMS takes the hammer's yellow). Knobs are drawn with its geometry and
change while turned; Escape sends a knob back to where it was. The board the app is built to is
`lofisounds/showcase/reference/05-mjolnir.html` there; [`docs/MIGRATION-2.0.md`](docs/MIGRATION-2.0.md) shows it.

lofisounds is React; m-jolnir is uncompiled JavaScript, so it takes its sheets (`ui.css` and `lofisounds.css` draw by
`data-slot`), its theme, its faces and its geometry, not its components. To bring in a new version:

```bash
node tools/lofisounds.mjs ../lofisounds
```

The rules for an agent changing the app are in [`AGENTS.md`](AGENTS.md).

## License

GPL-3.0-only, like SLOOP, from which it takes the parameter tables and the protocol. LAME/lamejs: LGPL-3.0
(`vendor/lame.LICENSE.txt`). Geist, Geist Mono, Geist Pixel and Dela Gothic One: SIL OFL 1.1
(`vendor/fonts`, `src/lofisounds/fonts`).

## Credits

- [SLOOP](https://github.com/isod89/sloop-fm1), the FM-1 firmware m-jolnir talks to, and its editor protocol.
- [lofisounds](https://github.com/lofisons/lofisounds), the parts and the look.
- [fm1-emu](https://github.com/joakimeriksson/fm1-emu), for testing against the real firmware.

m-jolnir is not a product of M-VAVE or of SLOOP's authors.

See also: [CHANGELOG](CHANGELOG.md), [ROADMAP](ROADMAP.md), [SECURITY](SECURITY.md).
