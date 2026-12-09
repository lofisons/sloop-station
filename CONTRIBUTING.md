# Contributing to m-jolnir

Thanks for helping. m-jolnir is free and open source; issues and pull requests are welcome at
[lofisons/m-jolnir](https://github.com/lofisons/m-jolnir).

m-jolnir is the FM-1's companion, not one firmware's. SLOOP is the first firmware it supports; support for another
FM-1 firmware is a welcome contribution (open an issue first, to agree on how the app tells firmwares apart).

## Setup

You need Node.js 22 (18 or newer runs the app) and, for the end-to-end tests, Playwright's Chromium.

```bash
git clone https://github.com/lofisons/m-jolnir.git
```

```bash
cd m-jolnir && npm ci && npm start
```

Open <http://127.0.0.1:5173/> in Chrome or Chromium and connect an FM-1 running SLOOP, or press **Try the demo**
(`?demo` in the address starts it). There is no build step: edit `src/` and reload. To test against the real
firmware without a device, see [`docs/EMULATOR.md`](docs/EMULATOR.md).

## Tests

Every change leaves all four suites green:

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

Building the desktop and Android apps: [`docs/BUILDING.md`](docs/BUILDING.md).

## Rules

- **No GitHub Actions** and no other CI: tests and builds run locally. Please do not add workflows.
- **English** for code, comments, commits and docs. The interface speaks the device's language (English, Spanish):
  every string goes through `t()` and has its Spanish in `src/i18n/es.js`; the learning mode's texts
  (`src/ui/help-texts.js`) have theirs in `src/i18n/help-es.js`. `tests/i18n.test.mjs` fails on a missing one.
- **The look has rules.** Read [`docs/DESIGN.md`](docs/DESIGN.md) before changing anything visible: two inks and
  a paper, 2 px outlines and 1 px divisions, no grey, gradient, blur or soft shadow),
  tokens and bands only (no raw colours in `src/styles.css`), square edges, the four bundled faces, nothing a finger
  must hit under 40 px, no text under 10 px; check 360, 412 and 1280 wide and a 915×412 landscape phone, light and
  dark.
- **The FM-1 is the source of truth.** The app keeps no projects of its own; it shows and changes what is on the
  device.
- Keep it plain ES modules: no framework, no bundler, no new runtime dependencies without a good reason.
- Add a line to [`CHANGELOG.md`](CHANGELOG.md) for anything a user would notice.

## License

m-jolnir is GPL-3.0-only. By contributing you agree that your contribution is licensed under the same terms. Each
source file starts with `// SPDX-License-Identifier: GPL-3.0-only`.
