# Changelog

## 1.1.0

### Changed

- **A new look, Silk:** a neutral ground, keys that stand on their foot and go down under a finger, finer lines and icons,
  one accent. Knobs have marks, teeth and a needle that comes to its value by a spring.
- **Colours:** 36 palettes and an accent over any of them, or your own from three colours. The scheme you had picked moves
  to the palette with its colours. The choice is shared with lofisons.com when the app is opened there.
- **Paper:** Settings can put a faint grain over everything, as on a print.
- **On a phone every view fits:** the keyboard stays at the foot, TRACKS and NOTES use the whole screen, and the sound's
  pages go by sideways. In NOTES the roll takes the room the window leaves.
- The pads are square, in one row on a wide window and two on a narrow one.
- A new icon, of the lofisons set.

### Added

- **A native app for Android** (`native/`): the same station written in Kotlin and Compose, with no web view and no internet
  permission. It records the song to WAV or M4A.

- The guide in Spanish, [`README.es.md`](README.es.md).

En español: aspecto nuevo con Silk, 36 paletas y la tuya, papel opcional, cada vista cabe en el teléfono, icono nuevo y una
app nativa para Android.

## 1.0.0

The first public release, as SLOOP Station.

### Added

- **Android's bars follow the theme:** the status bar and the navigation bar take its paper, with dark icons on a
  light one.
- **Colour schemes:** ⚙ Settings › Appearance › Theme is one line showing the scheme chosen; it opens the
  schemes of lofisounds 2.0.8, under system, light or dark: lofisons (the default, as the system says), soft paper
  (light), soft carbon (dark), monochrome and its AMOLED black, Catppuccin, Dracula, Tokyo Night, Gruvbox, Nord and
  more, each a card in its own colours. MAKE YOUR OWN takes a paper, an ink and an accent and says whether the ink
  reads. Only the colours change; the shape of the print stays. The scheme paints from the first frame and follows
  the system; the browser's bar and Android's bars take its paper. A theme chosen before is kept as lofisons in that
  mode. The picker speaks lofisounds' words in every language.

### Changed

- From lofisounds 2.0.1: a knob sweeps 270°, as the board draws it; work under way is 14 px high.
- **Settings, as an app has them:** groups (audio, export, appearance, help, the FM-1) of rows with a name and its
  control (switches, keys of one choice, lists) and no paragraphs. Every change takes effect at once; DONE closes.
- Softer text is darker, to read at 4.5:1 or more in both themes; under a finger, the keys of one choice are a full
  40 px and a checkbox's row is a finger tall.

- **m-jolnir is now SLOOP Station**, an extension of SLOOP and only that: open source and free, under the GPL-3.0.
  No plans for other firmwares or devices. A new name, a new icon (a sloop, in ultramarine) and new ids: the
  Android app is `com.lofisons.sloopstation`, the desktop app `sloop-station`; settings start afresh.
- **A new look**: ultramarine ink on paper in the light, cream on ultramarine in the dark; plates that share 2 px
  outlines; a view's loud word in Dela Gothic One, the tempo in Geist Pixel; each track, section and block of the
  song in its flat band; pressed, chosen and playing as the ink negative; the vermilion focus ring. Every view is
  rebuilt: the top bar with the tempo and the beat, the sections as plates with their band, the track rows, the
  pages as plates of knobs, the keyboard under TRACKS and NOTES. Nothing the app does has changed.

## 0.5.0

### Changed

- **TRACKS** is drawn as the FM-1 draws it: a row a track with its number (tap: select it), its sound, its
  pattern's sixteen squares (lit where a step holds a note, dimmer where a note is tied, the playing step outlined,
  the page shown past 16 steps), its level lying down with the meter along it, mute and solo; under the rows, the
  selected track's SWING, LEVEL, STEPS and PAN. Tap the squares to edit them in NOTES.
- **NOTES**: the piano roll holds C1 to C7 and scrolls (finger or wheel) inside its frame, with a ruler of step
  numbers that stays on top; it opens on the track's notes, keeps its place while you edit, and the 8va keys
  scroll it an octave, smoothly. On a touchscreen the hint says tap and drag.
- **Upright too**: on Android the app turns with the phone (it keeps the system's rotation lock), and every screen
  is laid out for a phone held upright as well as lying down.
- A phone's app, not a page: no pull-to-refresh or rubber band behind the screens, taps answer at once, a held
  key never selects its label, and the keyboard resizes the page on Android.

### Fixed

- The pattern squares follow edits made on the FM-1, a section change and the SAVE tools (clear the pattern, new
  project).

## 0.4.0

SLOOP Station is now the FM-1's bigger screen rather than a DAW next to it: the FM-1 is the source of truth.

### Removed

- Loop capture (*Capture*, *Last*, free take), the loop library, the session grid, the arrangement timeline and its
  extra layers, and the app's own `.mr` project files (the Windows installer takes away the old `.mr`
  association).
- Mirror mode (the app following the device's screen). 

### Added

- **Extended mode** (the default): every SLOOP screen on demand, from a row of keys. The app and the FM-1 each show
  the screen their player chose; everything changes both ways.
- **HOME**, the real one: an oscilloscope drawing the FM-1's USB audio, with readings in its corners (track, engine
  and preset; BPM; section or song position; level), the four HOME knobs SLOOP shows for that engine, and a keyboard.
- **TRACKS**: the mixer, with a perform row (FILL, undo, redo, TAP, BPM), sections A–D, and strips with level, pan,
  mute and solo.
- **NOTES**: track picker, the PATTERN page, the drum step grid and the piano roll.
- **SONG**: SLOOP's song order (up to 16 entries, each a section A–D × 1–64 bars), edited as blocks as wide as their
  bars, with the loop flag. Saved to the FM-1 over the backup protocol (`BK_LIST`/`BK_GET`/`BK_PUT`, the settings
  object, bytes 48..83); a change made while the FM-1 plays waits for a stop. A song/loop mode switch.
- **Song export:** the FM-1 plays the song in song mode, the app records its USB audio, trims and normalizes it, and
  saves WAV or MP3.
- The sound pages by family (ENV, LFO, FX, SCALE, EDIT, ARP), GLO, and SAVE (store sections; tools: clear the
  sequence, init the sound, new project).
- **Notes both ways:** the app's keyboard and piano roll play the FM-1 over MIDI on the track's channel; keys pressed
  on the FM-1 (and its sequencer's notes with GLO › MIDI 2 › OUT = SEQ) light up in the app's keyboard and in the
  piano roll's row names. A line under the keyboard says why the FM-1 would not sound (MIDI IN = CLOCK or a single
  channel, the track's channel OFF, muted, level 0, another track soloed, external sync).
- **Languages:** the interface follows the device's language, English or Spanish (`?lang=es` forces one). A test
  checks that every string has its Spanish.
- The Windows installer speaks English, or Spanish on a Spanish Windows.

### Changed

- Audio: the FM-1 has no USB audio output, so nothing goes back to it. On desktop the input and the monitor output
  are chosen in Settings; on Android the FM-1 (USB) is the input automatically.
- No app projects: only the app's settings are stored locally.
- The code, the repository and its documentation are in English. `docs/COMPILAR.md` is now `docs/BUILDING.md`,
  `docs/EMULADOR.md` is `docs/EMULATOR.md`, and the spec is `docs/specs/apps-and-sloop-flow.md`.
- New: `CONTRIBUTING.md`, `SECURITY.md`, `ROADMAP.md`.

## 0.3.2

- **New icon:** the painted hammer. On desktop (Linux, Windows, the web app) it is a white squircle with the hammer
  at 80 % and room around it; on Android it is a circle (an adaptive icon with the hammer inside the safe zone, a
  round icon, a monochrome one for themed icons), and the splash screen shows it on white.
- `tools/icons.py` makes every icon from `packaging/icon/source.png`.

## 0.3.1

- **Windows installer** (`…-windows-x64-setup.exe`): per user, no administrator, in Spanish; Start menu, optional
  shortcut, `.mr` on double click, uninstaller. Built on Linux with no Wine.
- **New waveforms**: the outline of the peaks in the track's colour over its tint, and
  inside it the body of the sound (RMS), so a hit and a pad look different; each take at its own full volume; sharp on
  high-density screens.
- **Interface polish:**
  - on touch screens nothing you touch is under 40 px (M/S, −/+, Notes, the drum grid);
  - dialogs and toasts come and go with a short fade; with *reduced motion*, without movement;
  - keyboard focus shows on every key of the app's own; on touch, hover no longer sticks;
  - the loop library folds, and on a landscape phone it starts folded;
  - long names (project, layers, loops, session) end in an ellipsis and show in full on hover;
  - the session no longer widens all its columns for one long name;
  - icons instead of symbols in Steps and in the session;
  - in Steps, in landscape, more rows in view.
- The desktop apps are ~60 MB smaller (they no longer carry the Android code).

## 0.3.0

- **A new look.** Black and white, light or dark as the system says; square corners, hairlines, Geist Mono
  (shipped with the app, works offline). Keys, toasts and dialogs with one sheet (`ui.css`); icons instead of
  symbols; the status light is an LED.
- **Colour bands.** Each track and layer has its band (T1 ember, T2 teal, T3 violet, DRUMS the hammer's yellow);
  projects saved with old colours take the nearest band.
- **New knobs.** Ticks, travel and needle; Escape restores the value while dragging.
- **Android in landscape.** The app turns with the phone but stays landscape: a bar on the left to switch between
  the FM-1 and the timeline, a compact header with the capture keys as icons.
- Offline: the service worker caches every file of the app (a test checks none is missing).

## 0.2.0

- Apps for Linux (AppImage, deb), Windows (portable, zip) and Android (signed APK).
- SLOOP's four tracks as fixed lanes, capture per track, sections A–D as the session's rows.
- A mark on the last control moved on the FM-1.

## 0.1.0

- First version: mirrored controls, steps, loop capture, timeline, session, and WAV/MP3 export.
