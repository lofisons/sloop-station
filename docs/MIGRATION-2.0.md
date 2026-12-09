# m-jolnir: migration to lofisounds 2.0 (ultramar print)

This file is the handover of the redesign: what the app must look like, what done means, how far it is,
and how to continue. It is written so that somebody (or a model) with no other context can finish the job.
The change is aesthetic only: no feature, action, shortcut, file format or test id changes.

## Status

Done on 2026-12-09, and on `main`. The four suites are green (`npm test`, `npm run e2e`,
`xvfb-run -a npm run e2e:desktop`, `npm run e2e:android`).

Done:

- **The print.** lofisounds 2.0 copied in by `tools/lofisounds.mjs` (sheets, `core/`, Geist Pixel; Dela Gothic One
  into `vendor/fonts/`), the nine flat bands in `src/model/bands.js`, `data-app` on the root, `src/styles.css`
  rewritten with tokens and bands only (the raw-colour grep finds nothing), the page's and the windows' colours.
- **The composition.** The top bar (name, status, transport, the tempo in pixel numerals with the beat, the
  katakana), the tabs, the empty view with its loud word; TRACKS (section plates with their band, track rows with
  the numbered square and the steps, the track's knobs, the keyboard); HOME (the scope, the track's knobs, the
  keyboard); NOTES (knobs, the roll and the drum grid, the pads, the keyboard); SONG (blocks in their band, the
  entry's keys, the export); every page of knobs (ENV to GLO) as plates; SAVE; the settings dialog, toasts, the
  tour and the learning mode's tips.
- **The parts.** Keys, fields, lists, checkboxes, tabs, dialogs and toasts by `data-slot` (`src/ui/dom.js`); the 2.0
  knob (`src/ui/knob.js`); the scope with `trace()` (`src/ui/scope.js`). The lofisounds skill is 2.0's.
- **Looked at.** Every view, light and dark, at 360×800, 412×915, 1280×800, 1440×900 and 915×412.
- **The docs.** AGENTS.md (CLAUDE.md links to it), README, CONTRIBUTING, ROADMAP, the spec and the changelog.
- **The second pass (2026-12-09).** Every remaining view (SONG, ENV, LFO, FX, SCALE, EDIT, ARP, GLO, SAVE, the
  settings dialog, the tour, the learning mode's tip) put beside board 05 and boards 02 and 03 at 360×800,
  412×915, 1280×800 and 915×412, light and dark. A keyboard focus pass: every stop of HOME, TRACKS, NOTES, SONG,
  ENV, GLO and SAVE tabbed through and its ring checked (a vermilion ring on each; a block or a note in the red
  band, the focus's own colour, now keeps a line of paper inside its ring). Worst-case text: the whole app in
  Spanish and a song of 16 entries (a phone's section plate puts its letter over its state, so GUARDADA and
  SIGUIENTE fit; a block's length gives way before its grip, its number kept; the status says all of itself where
  the bar has room). Emil Kowalski's skills (`emil-design-eng`, `review-animations`, `break-ui`,
  `fix-layout-shift`) applied inside lofisounds' rules: the tour's spot moves by a transform, not top and left;
  its card floats with the 5 px hollow shadow of what floats; a checkbox takes a 40 px touch around its 18 px
  box; a dialog's help is read, so it is set in Geist (lofisounds' `--head`, which lofisounds' `scale.css` now
  defines: it was used but missing, so reading text fell back to the mono face). The rest held: entrances are
  ease-out under 300 ms (the dialog from 0.97 and centred, the toast up 6 px and out faster), hover is gated to
  fine pointers, reduced motion keeps the fades and drops the movement, pressed keys fill with ink and never
  scale, and numerals that change (the tempo, the readouts) are set in fixed-width faces, so nothing shifts.
  lofisounds copied in again from `main` afterwards.

Still different from the board, on purpose (nothing the app does was removed or added):

- The FILL, undo, redo and TAP keys sit beside the tempo knob in TRACKS, and the input's level is in the top bar:
  the app has them, the board does not draw them.
- A section's plate says playing, next, stored or empty; the board says "4 bars · loop", which TRACKS does not know.
- The roll and the drum grid are the app's own grid (its tests select its cells), drawn to the board's rules,
  not lofisounds' piano roll.
- The status is a key (2 px) and not a tag, since it is pressed to connect.
- The chosen song block is lifted by a hard shadow and not printed in negative: the negative is the block that
  plays, and the block keeps its band (the board lifts the chosen track's square the same way).
- A white key with the keyboard's focus keeps its ring inside itself, under the black keys (lofisounds' keyboard
  draws it so).

## What it must look like

This app's approved board (the specification: where the app differs from it, the board is right).
Live HTML: `lofisounds/showcase/reference/05-mjolnir.html` in the lofisounds repository.

![The approved board](migration-2.0/05-mjolnir.jpg)

Every interface part (keys, switches, fields, lists, tabs, tags, dialogs, the palette), exactly as drawn here
(board 02):

![Board 02: the interface's parts](migration-2.0/02-componentes.jpg)

Every audio part (knob, mixer, keys, disc, piano roll, timeline, tuner, scope, envelope), exactly as drawn
here (board 03):

![Board 03: the audio parts](migration-2.0/03-instrumentos.jpg)

## The specification, in short

The rules are lofisounds' (`https://github.com/lofisons/lofisounds`, branch `main`): `docs/08-design-system.md`
(the rules), `docs/10-migrate-2.0.md` (the steps: the print, then the composition), `docs/09-any-stack.md`
(apps that are not React), `skills/lofisounds/` (the skill), `lofisounds/showcase/index.html` (every part,
playable) and `lofisounds/showcase/reference/` (the approved boards, live HTML and JPG). This is the summary:

- **Two inks and a paper.** Light: ultramarine ink `oklch(0.3947 0.2408 269.33)` on printing paper
  `oklch(0.945 0.032 82)`. Dark: the same two changed over, cream `oklch(0.9619 0.0226 78.22)` on ultramarine.
  Peach is the ink that prints off register and the key held down; vermilion is stop, error, the playhead and
  the keyboard's focus ring. Nothing else is a colour of the interface: no grey, no tint, never a raw colour
  in an app's sheet (tokens only; their one source is lofisounds' `templates/shared/tokens.json`).
- **The paper.** The root carries `data-app`; its ground is `--paper` (one grain tile) with `--paper-edge`
  (a light-only vignette, `none` in dark), both from `templates/shared/scale.css`. Panels stay flat on it.
- **Colour belongs to things.** A track, a pad, a disc, a lane is one of nine flat bands (hues 262, 248, 322,
  299, 158, 135, 92, 50, 34: `bands.ts`, `colors.css`). A key, a field or a panel is never tinted.
- **Two weights of line, no third.** `--edge-w` 2 px of ink is a thing's outline; `--hair-w` 1 px is a
  division inside it. Plates that touch share one outline. Everything with an edge is square
  (`--radius: 0`); round only for a knob, an LED, a pivot, a disc, a radio.
- **No soft shadow, gradient or blur.** The only shadow is hollow and hard: the outline printed again down
  and to the right (`--lift` 4 px on a view's one primary key, 5 px on what floats: menu, dialog, toast,
  palette). The primary key travels its lift when pressed.
- **Four voices.** Dela Gothic One in capitals for a view's one loud word (with its name in katakana as an
  ornament where it fits, printed off register in peach); Geist Mono for every word of the interface, keys in
  capitals; Geist where a paragraph is read; Geist Pixel (`templates/shared/fonts/GeistPixel.woff2`) for the
  numerals of a screen (a clock, a tempo). Fonts are bundled, never a CDN. No text under 10 px.
- **States.** Pressed, chosen and playing are ink negative (ink ground, paper word); hover is a wash of ink;
  disabled is the same thing at 40 %; focus is the vermilion ring 2 px off; nothing scales when pressed.
- **Sizes.** A key or a field is 32 high (11 px), 40 with `size="lg"` / `data-size="lg"` (12 px; the boards'
  main keys and fields) and 40 under a finger. Nothing a finger must hit is under 40 px.
- **A view's composition.** Plates sharing 2 px outlines; one loud display word; one lifted primary key;
  pixel numerals for the readings; the thing's band on the thing; the app's name in lowercase in its corner.
- **Parts.** Every audio and interface control is lofisounds' part, used as it is. A part the app lacks is
  drawn in lofisounds first, never in the app. If a lofisounds part looks wrong against boards 02 and 03, it
  is fixed in lofisounds, not restyled in the app. The scope ring (`ScopeRing`) was removed from lofisounds:
  no app uses it; a fresh copy of lofisounds must leave no file, export or CSS of it.

## What done means

1. **The print.** lofisounds 2.0 is copied in with the app's own script from lofisounds `main`; theme, scale
   and colours are replaced by 2.0's; the four faces are bundled; `data-app` is on the root; the app's own
   sheets hold no grey, gradient, blur, radius, soft shadow, raw colour or tint.
2. **The composition.** Every view is rebuilt to its board (or, with no board, by the same rules).
3. **The parts.** Every audio and interface control is lofisounds' part, looking as on boards 02 and 03.
4. **Behaviour is untouched.** Every check the repository documents is run and green. Tests change only where
   they assert the old look, never to hide a change of behaviour.
5. **Looked at.** Screenshots of every view, light and dark, at the sizes the repository names (at least 360,
   412 and 1280 wide), each put beside its board and corrected until it matches; worst-case text does not
   break it.
6. **The docs.** AGENTS.md / CLAUDE.md / DESIGN.md / README say 2.0 and no longer contradict it. No version
   release, no installers, no deploy.

Git: small commits; work in progress is pushed to `claude/jolly-pascal-4da9f9`; `main` receives the work only
when all of the above is true (the owner authorized pushing to `main`); never a force push, never GitHub
Actions, no pull request unless asked.

## This app's own prompt

From lofisounds' `docs/11-prompts.md` (lofisounds 2.0 is on its `main`; this app is migrated on its own
`main`):

In `lofisons/m-jolnir`:

````text
Redesign this app to lofisounds 2.0, "ultramar print". The design was approved by the owner on 2026-12-09; nothing in it is open to reinterpretation.

Where the design is:
- Repository lofisons/lofisounds (2.0 is on `main`; check it out beside this repository, and copy the library in again whenever lofisounds has moved).
- The rules: `docs/08-design-system.md`. The steps: `docs/10-migrate-2.0.md`. Other stacks than React: `docs/09-any-stack.md`.
- The specification: the approved boards in `lofisounds/showcase/reference/` (live `.html` and a `.jpg` of each). Boards 01, 02 and 03 are the foundations and every part; this app's board is `05-mjolnir`. Where this app differs from its board, the board is right.
- Every part, playable: `lofisounds/showcase/index.html`.

What "done" means: both halves of the migration. The print (tokens, sheets, fonts) repaints what exists; the composition rebuilds each view to its board. An app that only changed colours is not done.

How to work:
1. Read this repository's AGENTS.md / CLAUDE.md first and keep every convention in it (its doors, its tests, its `data-*` names, its language).
2. Read `docs/08-design-system.md` and `docs/10-migrate-2.0.md` in lofisounds, and open this app's board. Before changing anything, write down each difference between the app's views and the board, view by view, and work from that list.
3. Engineering with Matt Pocock's skills (`tdd`, `codebase-design`, `code-review`): behaviour does not change, tests stay green, and anything with logic is changed test-first. Interface and motion with Emil Kowalski's skills (`emil@emilkowalski`: `emil-design-eng`, `review-animations`, `break-ui`, `fix-layout-shift`), always inside lofisounds' rules, which win (a pressed key fills with ink, it does not scale).
4. A part this app needs and lofisounds lacks is drawn in lofisounds first (its skill's `new-parts` rule), never in the app. A part of lofisounds that differs from board 02 or 03 is corrected in lofisounds, then copied in.
5. Never GitHub Actions. No pull request unless the owner asks. Commit in small steps on this repository's `main`.

The rules that are most often broken (all are in the design system):
- Two inks and a paper: ultramarine on paper in the light, cream on ultramarine in the dark. No grey, no gradient, no blur, no radius, no soft shadow. The only shadow is the hollow hard one: `--float` on what floats, `--lift` on the one primary key of a view.
- Lines: 2 px (`--edge-w`) for a thing's outline, 1 px (`--hair-w`) inside it. Plates share outlines edge to edge; air goes inside a plate.
- Colour belongs to things (a track, a pattern, a disc, a band of an EQ), from the nine bands, flat. The interface itself has no colour. Vermilion is stop, focus and the playhead only.
- Type: one loud word a view in the display face (`Display`), with its katakana (`Kana`) where the board has one; Geist Mono for the interface, keys in capitals; a thing's own name keeps its case (`data-keep-case`); Geist for reading; Geist Pixel for a screen's numerals (clock, tempo, position).
- Pressed, chosen and playing are the ink negative, never a tint.
- Fonts are bundled (Dela Gothic One, Geist, Geist Mono, Geist Pixel), never a CDN. The root element carries `data-app` (the paper's grain).
- The app's name in lowercase mono in its corner; no logo.

Before saying it is done:
- Run every check this repository documents, all green.
- Screenshot every view light and dark at 360, 412 and 1280 wide and a 915×412 landscape phone, put each beside its board and fix what differs; then go through the checklist at the end of `docs/08-design-system.md`.
- Report what was done, what was verified and how, and what is still different from the board and why.

This app, specifically:
- It is plain ES modules, no React and no bundler: take lofisounds as its showcase does. Run `tools/lofisounds.mjs` against the checkout to copy the theme, scale, colours, `ui.css`, `lofisounds.css` and `core/` into `src/lofisounds/`, and read the difference. `src/ui/dom.js` gives the parts their `data-slot` markup and `src/ui/knob.js` draws the knob from lofisounds' geometry: `knob()` now also returns `arc` and `shade` (a cap inside its ticks), so update the drawing to the 2.0 knob of board 03.
- The board: the pattern plates A to D, each with its band across the top; the track rows with their numbered square in the track's band and the grid of steps (a step that sounds in negative); the row of the track's knobs; the big keyboard (cream keys, ink sharps, a held key in peach). Bands come from `src/model/bands.js`.
- Light and dark as the system says (`src/theme.js`). `grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' src/styles.css` must still find nothing.
- Every string goes through `t()` with its Spanish in `src/i18n/es.js`; the learning mode's texts too.
- Nothing a finger must hit under 40 px, no text under 10 px. On Android the app is landscape.
- Checks: `npm test`, `npm run e2e`, `xvfb-run -a npm run e2e:desktop`, `npm run e2e:android`: all four green.
````

## To continue

Give an agent this file and say: "Finish the migration this file describes. Read the Status section, compare
the app as it runs with the boards, complete what is missing view by view, run every check, and update the
Status section as you go." Use Emil Kowalski's skills for polish (`emil-design-eng`, `break-ui`,
`fix-layout-shift`, `review-animations`), inside lofisounds' rules, which win; and Matt Pocock's (`tdd`,
`codebase-design`, `code-review`) for the engineering. Never GitHub Actions.
