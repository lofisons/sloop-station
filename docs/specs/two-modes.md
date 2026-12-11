# Spec: two modes, DEMO (the FM-1 emulated) and CREATION

## Goal

m-jolnir opens on a welcome screen that asks for a mode, so the FM-1's emulator can live in the app without touching
what works: **DEMO** is the emulator alone; **CREATION** is the companion for an FM-1 running SLOOP, as it was.

## Requirements

1. **The welcome screen** (`src/start.js`): the view's loud word ("Choose a mode") and two plates, DEMO and CREATION,
   each saying what it is. It shows at every start, for now.
2. **Each mode on its own page** (`src/modes.js`): `?mode=demo` or `?mode=creation`, keeping the rest of the query.
   The old `?demo` (CREATION's simulated SLOOP) and a Claude artifact open CREATION, as before. A MODES key in each
   mode's bar goes back to the welcome screen.
3. **DEMO** (`src/emulator/`): the FM-1's panel (its screen, MASTER, SELECT, PRESETS, ALGORITHM, KNOB1–4, the
   fourteen buttons with their LEDs, the 27 keys F3–G5 and the computer's keys), a firmware picked from the catalog
   (`vendor/fm1/firmwares.json`) and downloaded from its publisher on Start, or a `.fwsc` opened; a package the
   emulator cannot use is refused with its reason. WebMCP gets the FM-1's tools (`fm1_status`, `fm1_screen`,
   `fm1_press`, `fm1_turn`, `fm1_master`, `fm1_play`, `fm1_record`).
4. **CREATION** is untouched but for the MODES key.
5. Both languages, light and dark, 360/412/1280 and a phone lying down; offline (the service worker caches the
   emulator, never a firmware).

## Not yet

- SLOOP running in the emulator with CREATION's screens on it (the two connected).

## Checks

- `npm test` (`tests/modes.test.mjs`, `tests/encoder.test.mjs`, the i18n and service worker lists).
- `npm run e2e` (the welcome screen, DEMO's catalog and a refused package, the way back, CREATION), `npm run
  e2e:android`, `xvfb-run -a npm run e2e:desktop`.
