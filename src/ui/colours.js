// SPDX-License-Identifier: GPL-3.0-only
// Choosing the interface's colours: the line Settings shows (coloursSummary), its sub-menu with every palette and the
// accent (coloursPicker), and one's own palette from three colours (ownEditor). A card shows its palette's colours,
// not the interface's: the one place a colour is raw.
import { h, icon } from './dom.js';
import { t } from '../i18n.js';
import { FIRST_TINT, OWN, PALETTES, paletteOf, reads } from '../model/colours.js';

const chips = (p) => h('span.pal-chips', { 'aria-hidden': 'true' }, p.channels.slice(0, 6).map((c) => h('i', { style: { background: c } })));
const accentOf = (p, id) => p.accents.find((a) => a.id === id) ?? p.accents[0];
/** An accent is named in the app's language; the palettes' names are names. */
const accentName = (a) => ({
  naranja: t('Orange'), plata: t('Silver'), menta: t('Mint'), obsidiana: t('Obsidian'), miel: t('Honey'), cielo: t('Sky'), rosa: t('Rose'),
  propio: t('The palette’s own'),
})[a.id] ?? a.name;
const nameOf = (p) => (p.id === OWN ? t('Your own') : p.name);

function wear(el, p, accent) {
  for (const [k, v] of Object.entries({ '--p': p.tokens.ground, '--c': p.tokens.cap, '--k': p.tokens.ink, '--l': p.tokens.edge, '--a': accentOf(p, accent).tone })) el.style.setProperty(k, v);
  return el;
}

export function coloursSummary({ value, onOpen }) {
  const el = h('button.pal-line', { type: 'button', onclick: () => onOpen?.() });
  el.update = (c) => {
    const p = paletteOf(c);
    el.setAttribute('aria-label', `${t('Colours')}: ${nameOf(p)}, ${accentName(accentOf(p, c.accent))}`);
    el.replaceChildren(wear(h('span.pal-mini', {}, h('i')), p, c.accent), h('b', {}, nameOf(p)), icon('right'));
  };
  el.update(value);
  return el;
}

/** Arrow keys walk a group of radios, as the system's do. */
function radios(group, pick) {
  group.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...group.querySelectorAll('[role="radio"]')];
    pick(all[(all.indexOf(document.activeElement) + step + all.length) % all.length].dataset.id);
  });
  return group;
}

export function coloursPicker({ value, onChange, onOwn }) {
  let c = value;
  const set = (change, group) => {
    c = { ...c, ...change };
    draw(group);
    onChange(c);
  };
  const accents = radios(h('div.accents', { role: 'radiogroup', 'aria-label': t('Accent') }), (id) => set({ accent: id }, accents));
  const cards = radios(h('div.pals', { role: 'radiogroup', 'aria-label': t('Palette') }), (id) => set({ palette: id }, cards));
  const own = h('button.btn', { type: 'button', onclick: () => onOwn() });
  const el = h('div.pal-picker', {}, h('span.legend', {}, t('Accent')), accents, h('span.legend', {}, t('Palette')), cards, h('div.row', {}, own));
  // drawn again, the hand is still on the one it chose
  function draw(held = [accents, cards].find((g) => g.contains(document.activeElement))) {
    const p = paletteOf(c), a = accentOf(p, c.accent);
    accents.replaceChildren(...p.accents.map((x) => h('button.accent', {
      type: 'button', role: 'radio', 'aria-checked': String(x === a), tabindex: x === a ? '0' : '-1', 'aria-label': accentName(x), title: accentName(x),
      dataset: { id: x.id }, style: { '--a': x.tone }, onclick: () => set({ accent: x.id }, accents),
    })));
    cards.replaceChildren(...[...(c.tint ? [paletteOf({ palette: OWN, tint: c.tint })] : []), ...PALETTES].map((x) => wear(h('button.pal', {
      type: 'button', role: 'radio', 'aria-checked': String(x.id === p.id), tabindex: x.id === p.id ? '0' : '-1', dataset: { id: x.id },
      onclick: () => set({ palette: x.id }, cards),
    }, h('b', {}, nameOf(x)), chips(x)), x, c.accent)));
    held?.querySelector('[aria-checked="true"]')?.focus();
    own.textContent = c.tint ? t('Edit your own') : t('Make your own');
  }
  draw();
  el.update = (next) => { c = next; draw(); };
  return el;
}

/** Three colours, what each is for, and whether the words can be read. */
export function ownEditor({ value, onChange }) {
  let tint = value.tint ?? FIRST_TINT;
  const parts = [['paper', t('Ground'), t('what everything stands on')], ['ink', t('Ink'), t('every word and line')], ['tone', t('Accent'), t('what your hand sets')]];
  const said = h('p.own-reads', { role: 'status' });
  const say = () => {
    const r = reads(tint);
    said.textContent = `${r.ink.toFixed(1)} : 1 · ${r.words ? t('reads well') : t('too faint to read: set the ink further from the ground')}`;
    said.toggleAttribute('data-faint', !r.words);
  };
  const el = h('div.own', {}, h('p', {}, t('Pick three colours and the rest is worked out from them.')), parts.map(([key, name, what]) => {
    const input = h('input', { type: 'color', value: tint[key], 'aria-label': name });
    input.addEventListener('change', () => { tint = { ...tint, [key]: input.value.toLowerCase() }; say(); onChange({ palette: OWN, accent: 'propio', tint }); });
    return h('label.own-part', { dataset: { part: key } }, input, h('span', {}, h('b', {}, name), h('span', {}, what)));
  }), said);
  say();
  return el;
}
