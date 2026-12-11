// SPDX-License-Identifier: GPL-3.0-only
// The interface's colour scheme, as lofisounds' SchemePicker draws it (its markup, so ui.css draws it): the mode as
// keys of one choice (auto, light, dark; amoled where a scheme has one), then every scheme as a card printed in its
// own paper, ink, register and bands, lofisons first. The cards are the scheme's colours, not the interface's: the
// one place they are raw. The choice is kept and painted by src/theme.js (keep(keepChoice(choice))).
import { h, segmented } from './dom.js';
import { SCHEMES, choiceModes, readChoice, resolveScheme } from '../design/core/schemes.js';

/**
 * value: { scheme, mode }; onChange(choice) with the whole choice, made sound, when a scheme or a mode is picked.
 * modeLabel(mode) and schemeLabel(name) say them in the app's language; modesLabel and schemesLabel name the two
 * groups to a screen reader.
 */
export function schemePicker({ value, onChange, modeLabel = (m) => m, schemeLabel = (n) => SCHEMES[n].label, modesLabel = 'Theme', schemesLabel = 'Colour scheme' }) {
  let choice = readChoice(value);
  const names = Object.keys(SCHEMES);
  const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

  const set = (next) => {
    choice = readChoice(next);
    draw();
    onChange?.(choice);
  };
  const pick = (scheme) => {
    const has = choiceModes(scheme);
    // keep the mode where the new scheme has it; amoled falls back to the dark
    const mode = has.includes(choice.mode) ? choice.mode : choice.mode === 'amoled' && has.includes('dark') ? 'dark' : has[0];
    set({ scheme, mode });
  };

  const modesOf = () => segmented({
    label: modesLabel, value: choice.mode,
    options: choiceModes(choice.scheme).map((m) => ({ value: m, label: modeLabel(m) })),
    onChange: (m) => set({ scheme: choice.scheme, mode: m }),
  });
  let modes = modesOf();
  let offered = choiceModes(choice.scheme).join();

  const cards = names.map((name) => {
    const card = h('button', {
      type: 'button', role: 'radio', 'data-slot': 'scheme', 'data-scheme': name,
      onclick: () => pick(name),
      onkeydown: (e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = names[(names.indexOf(name) + step + names.length) % names.length];
        pick(next);
        cards[names.indexOf(next)].focus();
      },
    }, h('b', {}, schemeLabel(name)), h('span', { 'data-slot': 'scheme-bands', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map(() => h('i'))));
    return card;
  });
  const group = h('div', { role: 'radiogroup', 'aria-label': schemesLabel, 'data-slot': 'scheme-cards' }, cards);
  const el = h('div', { 'data-slot': 'scheme-picker' }, modes, group);

  // a card is shown in the light the choice paints in, or the nearest its scheme has
  function draw() {
    // the keys are drawn again only when the scheme offers other modes (so a key keeps the focus)
    const now = choiceModes(choice.scheme).join();
    if (now !== offered) {
      const fresh = modesOf();
      modes.replaceWith(fresh);
      modes = fresh;
      offered = now;
    } else {
      for (const k of modes.children) k.setAttribute('aria-pressed', String(k.dataset.value === choice.mode));
    }
    const shown = choice.mode === 'system' ? (systemDark() ? 'dark' : 'light') : choice.mode;
    names.forEach((name, i) => {
      const r = resolveScheme(name, shown);
      const card = cards[i];
      const on = name === choice.scheme;
      card.setAttribute('aria-checked', String(on));
      card.tabIndex = on ? 0 : -1;
      for (const [k, v] of Object.entries({ '--p': r.paper, '--k': r.ink, '--r': r.reg, '--g': r.grain ?? 'none' })) card.style.setProperty(k, v);
      card.querySelectorAll('[data-slot="scheme-bands"] i').forEach((b, j) => b.style.setProperty('--c', r.bands[j]));
    });
  }
  draw();
  // under "system" the cards follow the system's light or dark while the picker is shown
  const follow = () => { if (!el.isConnected) document.removeEventListener('themechange', follow); else if (choice.mode === 'system') draw(); };
  document.addEventListener('themechange', follow);
  return el;
}
