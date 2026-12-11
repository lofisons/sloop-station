# Testing with the emulator (no FM-1)

[fm1-emu](https://github.com/joakimeriksson/fm1-emu) runs the FM-1's real firmware (here, SLOOP) on a computer.
m-jolnir uses it in two ways.

## 1. Build the emulator

```bash
git clone https://github.com/joakimeriksson/fm1-emu.git
```

```bash
sudo apt install libasound2-dev libx11-dev libxkbcommon-dev pkg-config
```

```bash
cd fm1-emu && cargo build --release -p fm1-live
```

The firmware: `sloop-X.Y.Z.fwsc` from [sloop-fm1](https://github.com/isod89/sloop-fm1) (its releases/firmware
folder).

## 2. Use m-jolnir with the emulator as if it were an FM-1

```bash
./target/release/fm1-live --fwsc sloop.fwsc --usb
```

With `--usb` the emulator creates a MIDI port "Felucca (emu)" on Linux. Open m-jolnir (`./bin/m-jolnir`), press
**Connect FM-1** and pick it. Screens, knobs, steps, notes, sections and transport work as with the device. The
emulator's USB audio does not show up as a sound card, so HOME's oscilloscope and the song's export are tried in demo
mode or with the FM-1.

## 3. Automatic protocol check

```bash
node tools/emu-check.mjs --emu path/to/fm1-live --fwsc path/to/sloop.fwsc
```

It starts the emulator without a window, sends it about 150 requests over USB built with `src/protocol/sysex.js`
(INFO, WATCH, TRACK, TRACK_DUMP, DUMP, DESC of every parameter, SET, TRACK_PARAM, TRACK_MIX, TRACK_STEP, DRUM_STEP,
LIVE play/mute, CLOCK OUT, notes) and reads the replies with the same parsers the app uses. It also checks:

- that the firmware's own descriptors match the tables m-jolnir ships (`param-tables.js`);
- that with CLOCK OUT, START and 24 ticks per quarter note arrive at the requested tempo;
- that the recorded USB audio (`FM1_USB_WAV`) is not silent.

With SLOOP 2.8.5: `147/147 checks passed against FELUCCA SLOOP 2.8.5`. Add `-v` to see each check.

## 4. DEMO mode: the emulator inside m-jolnir

The welcome screen's DEMO runs the emulator in the app itself: its WebAssembly build (`fm1-web`) in an
AudioWorklet, with the framework-free core of the FM-1's fork, `rmandevs/fm1-vuisdk` (`ui/fm1/core`: the device,
the panel's names, the catalog, the tools an agent uses), copied as plain ES modules into `vendor/fm1/`:

```bash
cd fm1-vuisdk/ui && node tools/vanilla.mjs ../../m-jolnir
```

m-jolnir owns that copy: a change is made in the fork and copied again, never in `vendor/fm1`. The panel is
m-jolnir's own (`src/emulator/panel.js`, drawn with `src/design`). It is not yet connected to CREATION: running SLOOP
in the emulator and using CREATION's screens on it is the next step.
