// SPDX-License-Identifier: GPL-3.0-only
// The interface's colour scheme, as lofisounds' SchemePicker draws it (its markup, so ui.css draws it): the lights as
// keys of one choice (auto, light, dark, amoled), then, under the light chosen, every scheme printed in it as a card
// in its own paper, ink, register and bands, lofisons first, the picture's and your own last (lofisounds 2.0.6 and
// 2.0.7: soft paper only under light, soft carbon only under dark). The cards are the scheme's colours, not the
// interface's: the one place they are raw. The picture's card, while there is no picture, is an outline that asks
// for one (pickPicture: a file, read small by paletteOf). Your own three colours are set with ownColours, lofisounds'
// Swatch drawn with the system's colour picker. The choice is kept and painted by src/theme.js.
import { h } from './dom.js';
import { CUSTOM, PICKER_MODES, SCHEMES, SCHEME_ORDER, paletteOf, readChoice, resolveScheme, schemesIn, withMode } from '../design/core/schemes.js';

const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/**
 * value: the choice ({ scheme, mode, custom?, picture? }); onChange(choice) with the whole choice, made sound, when a
 * scheme or a light is picked. modeLabel(mode) and nameLabel(name) say them in the app's language; modesLabel and
 * schemesLabel name the two groups to a screen reader. onPickPicture() is called from the picture's card while the
 * choice holds no picture. The element's update(choice) draws another choice.
 */
export function schemePicker({ value, onChange, onPickPicture, modeLabel = (m) => m, nameLabel = (n) => SCHEMES[n]?.label ?? n, modesLabel = 'Theme', schemesLabel = 'Colour scheme' }) {
  let choice = readChoice(value);
  const set = (next) => { choice = readChoice(next); draw(); onChange?.(choice); };
  const custom = () => choice.custom ?? CUSTOM;
  const pick = (scheme) => {
    if (scheme === 'picture' && !choice.picture) return onPickPicture?.();
    set({ ...choice, scheme, custom: custom() });
  };

  const keys = PICKER_MODES.map((m) => h('button', {
    type: 'button', 'data-slot': 'toggle-group-item', 'data-value': m, onclick: () => set(withMode({ ...choice, custom: custom() }, m)),
  }, modeLabel(m)));
  const modes = h('div', { 'data-slot': 'toggle-group', role: 'group', 'aria-label': modesLabel }, keys);
  const group = h('div', { role: 'radiogroup', 'aria-label': schemesLabel, 'data-slot': 'scheme-cards' });
  const el = h('div', { 'data-slot': 'scheme-picker' }, modes, group);

  function card(name, offered, shown) {
    const blank = name === 'picture' && !choice.picture;
    const r = resolveScheme(name, shown, { custom: custom(), picture: choice.picture });
    const on = name === choice.scheme;
    const b = h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(on), tabindex: on ? '0' : '-1',
      'data-slot': 'scheme', 'data-scheme': name, 'data-blank': blank ? '' : null,
      onclick: () => pick(name),
      onkeydown: (e) => {
        const list = offered.filter((n) => n !== 'picture' || choice.picture);
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step || !list.length) return;
        e.preventDefault();
        const next = list[(list.indexOf(name) + step + list.length) % list.length];
        pick(next);
        group.querySelector(`[data-scheme="${next}"]`)?.focus();
      },
    }, h('b', {}, nameLabel(name)), h('span', { 'data-slot': 'scheme-bands', 'aria-hidden': 'true' }, blank ? [] : r.bands.map((c) => h('i', { style: { '--c': c } }))));
    if (!blank) for (const [k, v] of Object.entries({ '--p': r.paper, '--k': r.ink, '--r': r.reg, '--g': r.grain ?? 'none' })) b.style.setProperty(k, v);
    return b;
  }

  // under each light only the schemes printed in it; a card is shown in the light the choice paints in
  function draw() {
    for (const k of keys) k.setAttribute('aria-pressed', String(k.dataset.value === choice.mode));
    const shown = choice.mode === 'system' ? (systemDark() ? 'dark' : 'light') : choice.mode;
    const listed = schemesIn(choice.mode, { custom: custom(), picture: choice.picture });
    // the picture's card waits for a picture under the lights a picture has, when the app can ask for one
    const waiting = !choice.picture && onPickPicture && choice.mode !== 'amoled';
    const offered = SCHEME_ORDER.filter((n) => listed.includes(n) || (n === 'picture' && waiting));
    const focused = group.contains(document.activeElement) ? document.activeElement.dataset.scheme : null;
    group.replaceChildren(...offered.map((n) => card(n, offered, shown)));
    if (focused) (group.querySelector(`[data-scheme="${focused}"]`) || group.querySelector('[aria-checked="true"]'))?.focus();
  }
  draw();
  el.update = (next) => { choice = readChoice(next); draw(); };
  // under "system" the cards follow the system's light or dark while the picker is shown
  const follow = () => { if (!el.isConnected) document.removeEventListener('themechange', follow); else if (choice.mode === 'system') draw(); };
  document.addEventListener('themechange', follow);
  return el;
}

/** A picture's scheme: the user picks an image; it is drawn 48 × 48 and read by paletteOf. Null when none is picked. */
export function pickPicture() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*', 'data-slot': 'file' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try { resolve(await paletteFromFile(file)); } catch { resolve(null); }
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** An image file's palette (paletteOf on the picture drawn small). */
export async function paletteFromFile(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = h('canvas', { width: 48, height: 48 });
  const g = canvas.getContext('2d');
  g.drawImage(bitmap, 0, 0, 48, 48);
  return paletteOf(g.getImageData(0, 0, 48, 48).data);
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Your own three colours: paper, ink and accent, each lofisounds' Swatch (a key showing the colour, opening the
 * system's colour picker) with its hex typed beside it. value { paper, ink, accent }; onChange(colours) when one is
 * let go or typed; labels { paper, ink, accent }. The element's update(colours) shows others.
 */
export function ownColours({ value, onChange, labels }) {
  let colours = { ...CUSTOM, ...value };
  const parts = {};
  const row = (k) => {
    const label = labels[k];
    const native = h('input', { type: 'color', 'data-slot': 'color-picker-native', tabindex: '-1', 'aria-hidden': 'true' });
    const swatch = h('span', { 'data-slot': 'color-picker-swatch' });
    const key = h('button', { type: 'button', 'data-slot': 'popover-trigger', 'data-size': 'icon', 'aria-label': label, title: label,
      onclick: () => { try { native.showPicker(); } catch { native.click(); } } }, swatch);
    const hex = h('input', { type: 'text', 'data-slot': 'color-picker-input', 'aria-label': `${label} · hex`, spellcheck: 'false', autocomplete: 'off', maxlength: '7' });
    const commit = (v) => {
      const c = (v.startsWith('#') ? v : `#${v}`).toLowerCase();
      if (!HEX.test(c)) { hex.value = colours[k]; return; }
      colours = { ...colours, [k]: c };
      show();
      onChange?.(colours);
    };
    native.addEventListener('change', () => commit(native.value));
    hex.addEventListener('change', () => commit(hex.value.trim()));
    parts[k] = { native, swatch, hex };
    return h('div.own-colour', {}, h('span', { 'data-slot': 'field-label' }, label), h('div', { 'data-swatch': '' }, key, native), hex);
  };
  const el = h('div.own-colours', { role: 'group' }, row('paper'), row('ink'), row('accent'));
  const show = () => {
    for (const [k, p] of Object.entries(parts)) {
      p.native.value = colours[k];
      p.swatch.style.setProperty('--color-picker-color', colours[k]);
      if (document.activeElement !== p.hex) p.hex.value = colours[k];
    }
  };
  show();
  el.update = (next) => { colours = { ...CUSTOM, ...next }; show(); };
  return el;
}
