# The look

SLOOP Station's interface follows a few strict rules. Read them before drawing or changing anything visible.

- **Where it lives.** `src/design/` holds the theme (`theme.css`), the scale (`scale.css`), the bands
  (`colors.css`), the interface's parts (`ui.css`: keys, fields, lists, checkboxes, tabs, dialogs, toasts) and the
  audio parts (`parts.css`: the knob, the keyboard and pads, the scope, the piano roll), plus their geometry and icons
  (`core/`, ported from lofisounds' TypeScript to plain JavaScript; `ui.css` is lofisounds' without its
  comments). `src/styles.css` lays the views out. After adding or removing a file, `sw.js` lists every file again
  (`tests/sw.test.mjs` says which is missing).
- **How the app meets it.** `src/ui/dom.js` gives keys, fields, toasts and dialogs their `data-slot` markup (so
  `ui.css` draws them) and the icons; `src/ui/knob.js` draws the knob (ticks, cap, its shade, the travel in the
  thing's band) from `core/geometry.js`; `src/ui/scope.js` draws the signal with `core/scope.js`'s `trace()`.
- **Two inks and a paper:** ultramarine on paper in the light, cream on ultramarine in the dark, as the system says
  or as the user chooses in Settings; or another of lofisounds' colour schemes, chosen there too (only the colours
  change, never the print). `src/theme.js` paints the first frame from the choice kept in localStorage
  (`lofisons-scheme`, with its paint in either light, from `src/design/core/schemes.js`'s `keepChoice`), follows
  the system and gives the browser's bar its paper; on Android the `SystemBars` plugin paints the system's bars
  with it. Settings show it as one line (`src/ui/scheme.js`, lofisounds' SchemeSummary) that opens a sub-menu
  with the picker (the lights, then the schemes printed in the one chosen; AMOLED among the darks) and from there
  the sub-menu where your own is made (`dialog()`'s `nav.push`, a back key in its head). Their words are lofisounds',
  never translated; a scheme from a picture is lowkey's alone. The root carries `data-app` (the paper's grain). No grey, gradient, blur, radius or soft
  shadow: the only shadow is the hollow hard one (`--lift` on a view's one primary key, and on what floats).
- **Two weights of line:** `--edge-w` (2 px) is a thing's outline, `--hair-w` (1 px) a division inside it; plates
  that touch share one outline. Everything with an edge is square (round only for a knob, an LED or a pivot).
- **Four faces, all bundled:** Dela Gothic One for a view's one loud word (`data-slot="display"`, its katakana
  `data-slot="kana"`), Geist Mono for every word of the interface (keys in capitals), Geist for reading, Geist Pixel
  for a screen's numerals (the tempo).
- **Sizes:** nothing a finger must hit is under 40 px; no text under 10 px.
- **States:** pressed, chosen and playing are the ink negative, never a tint (a pressed key fills with ink, it does
  not scale); focus is the vermilion ring; vermilion is also stop and the playhead, nothing else.
- **Colour belongs to things:** a track, a section or a block of the song is one of the nine flat bands
  (`src/model/bands.js`); the interface has none. In `src/styles.css` colours are tokens or bands, never a raw
  colour. This must find nothing:

  ```bash
  grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' src/styles.css
  ```

- **Controls** change while they are turned and commit when let go; Escape lets a drag go back.
- **Motion:** entrances ease out in under 300 ms; hover only on fine pointers; reduced motion keeps the fades and
  drops the movement.
- **The name:** the app's name in lowercase in its corner, no logo; 🔨 stands for it in writing.
- **Look before it is done:** at 360, 412 and 1280 wide (phones upright) and in a 915×412 landscape phone, light and
  dark, in English and in Spanish. On Android the app turns with the phone, upright or lying down (`fullUser`).
