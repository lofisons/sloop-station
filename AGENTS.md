# m-jolnir: for an agent

🔨 m-jolnir is the companion app for the M-VAVE FM-1 running SLOOP: JavaScript as plain ES modules, with no build step
and no framework (`index.html` → `src/app.js`), packaged for the desktop (Electron, `desktop/`) and Android
(Capacitor, `android/`). Read the [README](README.md) and the spec (`docs/specs/apps-and-sloop-flow.md`) before
changing anything.

- Tests: `npm test` (unit), `npm run e2e` (Chromium, demo mode), `xvfb-run -a npm run e2e:desktop`,
  `npm run e2e:android`. Every change leaves all four green.
- Building: [`docs/BUILDING.md`](docs/BUILDING.md). Never GitHub Actions.
- The code and the repo are in English; the interface speaks the device's language (English, Spanish): every
  string goes through t() and has its Spanish in src/i18n/es.js. The learning mode's texts are in
  `src/ui/help-texts.js`, their Spanish in `src/i18n/help-es.js`; `tests/i18n.test.mjs` checks that none is missing.
- To polish the interface: Emil Kowalski's skills (`/plugin marketplace add emilkowalski/skills`,
  `emil@emilkowalski`: `emil-design-eng`, `review-animations`, `break-ui`, `fix-layout-shift`), always within the
  lofisounds rules below, which rule the look (for example, a pressed key changes its background, not its scale).

## lofisounds

The interface follows lofisounds (https://github.com/lofisons/lofisounds). Before drawing or changing an audio
control, follow the lofisounds skill (`.agents/skills/lofisounds`); every part is drawn and playable in
`lofisounds/showcase/index.html` there, which is the visual reference.

m-jolnir departs from the block in lofisounds' `docs/02-agents.md` in one way: it is plain ES modules with no
React and no bundler, so it takes lofisounds as lofisounds' own showcase does, without its React parts:

- lofisounds is copied into `src/lofisounds/` by `tools/lofisounds.mjs` (theme, scale, colours, `ui.css`,
  `lofisounds.css`, and `core/*.ts` with its types stripped) and is ours to edit; a change that is not
  m-jolnir's alone goes back to lofisounds first.
- The app's parts meet lofisounds in `src/ui/`: `dom.js` gives keys, toasts and dialogs their `data-slot`
  markup (so `ui.css` draws them) and the icons; `knob.js` draws a knob from lofisounds' geometry. A part the
  app lacks is drawn in lofisounds first, never in the app.
- Everything with an edge is square (round only for a knob, an LED or a pivot). Geist Mono everywhere.
  Nothing a finger must hit is under 40 px; no text under 10 px.
- The theme is the lofisons theme, light or dark as the system says (`src/theme.js`), in `src/styles.css`.
  Colours are tokens or the app's bands (`src/model/bands.js`): never a raw colour. Check with
  `grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' src/styles.css`, which must find nothing.
- A control changes while it is turned and commits when let go; Escape lets a drag go back.
- The app's name in lowercase in its corner, no logo; 🔨 stands for it in writing.
- Before a change to the look is done, look at it at 360, 412 and 1280 wide (phones upright) and in a 915×412 landscape
  phone, light and dark. On Android the app turns with the phone, upright or lying down (`fullUser`).
