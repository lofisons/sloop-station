# The look

SLOOP Station is drawn in Silk, the lofisons design system (lofisons/lofisounds, folder `silk/`). Read this before
drawing or changing anything visible.

- **Where it lives.** `src/design/silk.css` draws the parts this app uses (keys, fields, switches, tabs, the knob, the
  keyboard, the pads, the scope, dialogs, messages); `src/styles.css` lays the views out. `src/design/silk/` holds what
  is copied from Silk as plain modules (the palettes, the signs, a knob's drawing, the springs): never edit it, run
  `node tools/silk.mjs ../lofisounds` again. After adding or removing a file, `sw.js` lists every file
  (`tests/sw.test.mjs` says which is missing).
- **How the app meets it.** `src/ui/dom.js` gives keys, fields, toasts and dialogs their `data-slot` markup and the
  icons; `src/ui/knob.js` draws the knob with Silk's own drawing and springs; `src/ui/scope.js` draws the signal.
- **Ink has body.** A key stands on its foot, goes down under a finger and comes back up with a hair of ringing; one that
  is on rests lower, in ink. Nothing else moves: data does not wait for an animation.
- **A line rests quiet and wakes** where a hand is. Things are outlines; there is no gradient, blur, glow or radius.
- **One accent,** the person's (orange unless they pick another), for what a hand sets. What sounds is `--live`; what
  something else moves is `--drift`; stopping and removing is `--stop`.
- **Colour belongs to things:** a track or a section is one of the palette's eight channels (`src/model/bands.js`), in a
  lamp, a step, a block. The shadow under a word is solid, a little below it and never round it.
- **Colours:** 36 palettes and one's own from three colours, with the accent over any of them. `src/theme.js` paints the
  first frame from what is kept in localStorage (`lofisons-silk`, the key every lofisons page reads); on Android the
  `SystemBars` plugin paints the system's bars with the palette's ground. In `src/styles.css` colours are tokens, never
  raw. This must find nothing:

  ```bash
  grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' src/styles.css
  ```

- **Paper** is a way of seeing the whole app (Settings): one faint sheet of grain, off unless asked for.
- **Four faces, all bundled:** Dela Gothic One for names that are loud and for the katakana, Geist Mono for every word of
  the interface, Geist for reading, Geist Pixel for numbers. No text under 10 px.
- **A phone holds each view whole:** the controls are always in view. TRACKS and NOTES leave the keyboard to the other
  views; the sound's pages go by sideways. Pads are square, always. Nothing a finger must hit is under 40 px.
- **Controls** change while they are turned; Escape lets a drag go back. With reduced motion everything is in its place at
  once.
- **Look before it is done:** at 360, 412 and 1280 wide and in a 915×412 landscape phone, in Plata and in a light palette,
  in English and in Spanish. On Android the app turns with the phone (`fullUser`).
