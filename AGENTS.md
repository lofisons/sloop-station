# m-jolnir: para un agente

🔨 m-jolnir es el compañero del M-VAVE FM-1 con SLOOP: JavaScript en módulos ES, sin compilar y sin framework
(`index.html` → `src/app.js`), empaquetado para escritorio (Electron, `desktop/`) y Android (Capacitor, `android/`).
Lee el [README](README.md) y la especificación (`docs/specs/apps-y-flujo-sloop.md`) antes de cambiar algo.

- Pruebas: `npm test` (unitarias), `npm run e2e` (Chromium, modo demo), `xvfb-run -a npm run e2e:desktop`,
  `npm run e2e:android`. Todo cambio deja las cuatro en verde.
- Compilar: [`docs/COMPILAR.md`](docs/COMPILAR.md). Nunca GitHub Actions.
- La interfaz habla español.
- Para pulir la interfaz: las skills de Emil Kowalski (`/plugin marketplace add emilkowalski/skills`,
  `emil@emilkowalski`: `emil-design-eng`, `review-animations`, `break-ui`, `fix-layout-shift`), siempre dentro de
  las reglas de lofisounds de abajo, que mandan en el aspecto (por ejemplo, una tecla pulsada cambia de fondo, no de
  escala).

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
- Before a change to the look is done, look at it at 360, 412 and 1280 wide and in a 915×412 landscape
  phone, light and dark. On Android the app is landscape (`sensorLandscape`).
