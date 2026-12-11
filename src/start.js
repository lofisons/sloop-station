// SPDX-License-Identifier: GPL-3.0-only
// What m-jolnir opens: the mode the address names (src/modes.js), else the welcome screen, which asks for one. A mode
// is loaded on a page of its own: DEMO (src/emulator/app.js) or CREATION (src/app.js, untouched by the other).
import { h, clear } from './ui/dom.js';
import { t } from './i18n.js';
import { modeOf, modeHref } from './modes.js';
import { inArtifact } from './util/host.js';

const mode = modeOf(location.search, { artifact: inArtifact() });
if (mode === 'demo') import('./emulator/app.js');
else if (mode === 'creation') import('./app.js');
else welcome();

function welcome() {
  document.documentElement.dataset.mode = 'welcome';
  clear(document.getElementById('header'), h('header.top', {},
    h('span.brand', {}, 'm-jolnir'),
    h('div.spacer'),
    h('span.kana', { 'data-slot': 'kana', lang: 'ja', 'aria-hidden': 'true' }, 'ミョルニル')));
  const card = (to, name, about, more) => h('a.mode-card', { href: modeHref(location.search, to), 'data-mode': to },
    h('span.mode-name', {}, name), h('span.mode-about', {}, about), h('span.mode-more', {}, more));
  clear(document.getElementById('device'), h('div.welcome', {},
    h('div.fm1-sketch', { 'aria-hidden': 'true' }, h('div.fm1-screen', {}, 'FM-1'), h('div.fm1-knobs', {}, h('i'), h('i'), h('i'), h('i'))),
    h('h2', { 'data-slot': 'display', 'data-misprint': '' }, t('Choose a mode')),
    h('nav.modes', { 'aria-label': t('Modes') },
      card('demo', t('Demo'),
        t('The FM-1, emulated: its real firmware runs here, with no device. Pick a firmware and play it.'),
        t('Firmwares are downloaded from their publishers when started, or opened from a .fwsc file.')),
      card('creation', t('Creation'),
        t('Your FM-1 over USB, running SLOOP: every screen bigger, notes both ways, the song order and its export.'),
        t('Supports SLOOP for now; more firmwares will follow.')))));
}
