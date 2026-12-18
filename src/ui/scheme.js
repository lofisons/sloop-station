// SPDX-License-Identifier: GPL-3.0-only
// The interface's colour scheme, as lofisounds 2.0.8 draws it (react/ui/scheme.tsx's markup, so ui.css draws it).
// Three parts, never translated (a scheme's name is a name; lofisounds' words are the same in every app):
// - schemeSummary: the one line Settings shows, the scheme chosen as a small card with its name and light; pressing
//   it opens the sub-menu with the picker.
// - schemePicker: that sub-menu. The lights as keys of one choice (system, light, dark), then under the light chosen
//   every scheme printed in it, a card in its own paper, ink, register and bands; AMOLED is a dark, a card after
//   Monochrome. Your own is a card once made, and "make your own" opens its own sub-menu (onEditCustom).
// - customSchemeEditor: that sub-menu: three colours, what each one is, and whether the ink reads on the paper.
// The cards are the schemes' colours, not the interface's: the one place they are raw. A picture's scheme is lowkey's
// alone: SLOOP Station offers none (a choice kept with one still loads and paints). Kept and painted by src/theme.js.
import { h } from './dom.js';
import {
  CUSTOM, PICKER_MODES, cardOn, choiceLabel, customReads, pickerCards, pickerMode, readChoice, resolveScheme, withCustom, withMode,
} from '../design/core/schemes.js';

const systemDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
/** The light a choice paints in now. */
const lightOf = (c) => (c.mode === 'system' ? (systemDark() ? 'dark' : 'light') : c.mode);
const resolved = (c) => resolveScheme(c.scheme, lightOf(c), { custom: c.custom, picture: c.picture });

/** A card's own colours, as custom properties (the grain set apart: it holds quotes of its own). */
function paintCard(el, c) {
  const r = resolved(c);
  for (const [k, v] of Object.entries({ '--p': r.paper, '--k': r.ink, '--r': r.reg, '--g': r.grain ?? 'none' })) el.style.setProperty(k, v);
  return el;
}
const bands = (c) => h('span', { 'data-slot': 'scheme-bands', 'aria-hidden': 'true' }, resolved(c).bands.map((b) => h('i', { style: { '--c': b } })));

/**
 * Redraw an element whenever the paint changes, while it is shown (under "system" its cards follow the system). It
 * may be away in a sub-menu and come back, so the listener holds it weakly and goes once the element is gone.
 */
function follow(el, draw) {
  // the drawing is the element's own: the listener holds nothing but the weak reference
  el.redraw = draw;
  const ref = new WeakRef(el);
  const on = () => {
    const now = ref.deref();
    if (!now) document.removeEventListener('themechange', on);
    else if (now.isConnected) now.redraw();
  };
  document.addEventListener('themechange', on);
}

/** The settings' one line: the scheme chosen, a small card with its name and light; onOpen opens the picker. */
export function schemeSummary({ value, onOpen }) {
  let choice = readChoice(value);
  const el = h('button', { type: 'button', 'data-slot': 'scheme-summary', onclick: () => onOpen?.() });
  const draw = () => {
    el.setAttribute('aria-label', `Colour scheme: ${choiceLabel(choice)}, ${choice.mode}`);
    el.replaceChildren(
      paintCard(h('span', { 'data-slot': 'scheme', 'data-scheme': choice.scheme }, bands(choice)), choice),
      h('b', {}, choiceLabel(choice)),
      h('span', { 'data-slot': 'scheme-light' }, pickerMode(choice) === 'system' ? 'system' : choice.mode),
      h('span', { 'aria-hidden': 'true', 'data-slot': 'scheme-open' }, '›'));
  };
  draw();
  follow(el, draw);
  el.update = (next) => { choice = readChoice(next); draw(); };
  return el;
}

/**
 * The sub-menu: the lights, then the cards printed in the light chosen. onChange(choice) with the whole choice (your
 * colours and a kept picture stay in it); onEditCustom opens the sub-menu where your own is made.
 */
export function schemePicker({ value, onChange, onEditCustom }) {
  let choice = readChoice(value);
  const set = (next) => { choice = readChoice(next); draw(); onChange?.(choice); };
  const keys = PICKER_MODES.map((m) => h('button', {
    type: 'button', 'data-slot': 'toggle-group-item', 'data-size': 'sm', 'data-value': m, onclick: () => set(withMode(choice, m)),
  }, m));
  const modes = h('div', { 'data-slot': 'toggle-group', role: 'group', 'aria-label': 'light' }, keys);
  const group = h('div', { role: 'radiogroup', 'aria-label': 'colour scheme', 'data-slot': 'scheme-cards' });
  const edit = onEditCustom ? h('button', { type: 'button', 'data-slot': 'button', 'data-variant': 'default', 'data-size': 'sm', 'data-scheme-action': 'custom', onclick: () => onEditCustom() }) : null;
  const el = h('div', { 'data-slot': 'scheme-picker' }, modes, group, edit ? h('div', { 'data-slot': 'scheme-more' }, edit) : null);

  function draw() {
    const mode = pickerMode(choice);
    for (const k of keys) k.setAttribute('aria-pressed', String(k.dataset.value === mode));
    const cards = pickerCards(choice, mode);
    const any = cards.some((c) => cardOn(c, choice));
    const focused = group.contains(document.activeElement) ? document.activeElement.dataset.scheme : null;
    group.replaceChildren(...cards.map((card, i) => {
      const on = cardOn(card, choice);
      return paintCard(h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(on), tabindex: on || (!any && i === 0) ? '0' : '-1',
        'data-slot': 'scheme', 'data-scheme': card.id,
        onclick: () => set(card.choice),
        onkeydown: (e) => {
          const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const next = cards[(i + step + cards.length) % cards.length];
          set(next.choice);
          group.querySelector(`[data-scheme="${next.id}"]`)?.focus();
        },
      }, h('b', {}, card.label), bands(card.choice)), card.choice);
    }));
    if (focused) group.querySelector(`[data-scheme="${focused}"]`)?.focus();
    if (edit) edit.textContent = `${choice.custom ? 'edit your own' : 'make your own'} ›`;
  }
  draw();
  follow(el, draw);
  el.update = (next) => { choice = readChoice(next); draw(); };
  return el;
}

const ROLES = [
  { key: 'paper', name: 'paper', says: 'the ground everything is printed on' },
  { key: 'ink', name: 'ink', says: 'text, lines and edges; what is pressed is printed in it' },
  { key: 'accent', name: 'accent', says: 'what plays, what is on, the misprint' },
];

/**
 * lofisounds' Swatch, drawn with the system's colour picker: a key showing the colour; the picker opens from it and
 * onCommit(#rrggbb) when a colour is taken.
 */
function swatch({ label, value, onCommit }) {
  const native = h('input', { type: 'color', value, 'data-slot': 'color-picker-native', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': label });
  native.addEventListener('change', () => onCommit(native.value.toLowerCase()));
  const key = h('button', { type: 'button', 'data-slot': 'popover-trigger', 'data-size': 'icon', 'aria-label': label, title: label,
    onclick: () => { try { native.showPicker(); } catch { native.click(); } } },
  h('span', { 'data-slot': 'color-picker-swatch', style: { '--color-picker-color': value } }));
  return h('div', { 'data-swatch': '' }, key, native);
}

/** The sub-menu where your own scheme is made: three colours, what each is for, and whether the ink reads. */
export function customSchemeEditor({ value, onChange }) {
  let choice = readChoice(value);
  const el = h('div', { 'data-slot': 'scheme-editor' });
  const draw = () => {
    const custom = choice.custom ?? CUSTOM;
    const own = withCustom(choice, {});
    const { ratio, reads } = customReads(custom);
    el.replaceChildren(
      h('p', { 'data-slot': 'scheme-how' },
        'Pick three colours. The whole interface is printed in them: the paper is the ground, the ink is every word and line, the accent marks what is on. Light paper gives a light interface, dark paper a dark one.'),
      h('div', { 'data-slot': 'scheme-roles' }, ROLES.map((r) => h('div', { 'data-slot': 'scheme-role', 'data-role': r.key },
        swatch({ label: r.name, value: custom[r.key], onCommit: (hex) => { choice = withCustom(choice, { [r.key]: hex }); draw(); onChange?.(choice); } }),
        h('span', {}, h('b', {}, r.name), ` ${custom[r.key]}`, h('br'), r.says)))),
      h('div', { 'data-slot': 'scheme-preview' },
        paintCard(h('span', { 'data-slot': 'scheme', 'data-scheme': 'custom' }, h('b', {}, 'Your own'), bands(own)), own),
        h('span', { 'data-slot': 'scheme-reads', 'data-reads': reads ? '' : null, role: 'status' },
          `ink on paper ${ratio.toFixed(1)} : 1 · ${reads ? 'reads well' : 'too faint to read: make the ink darker or lighter than the paper'}`)));
  };
  draw();
  follow(el, draw);
  el.update = (next) => { choice = readChoice(next); draw(); };
  return el;
}

