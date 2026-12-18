// The theme's first paint (src/theme.js, a classic script): the scheme kept with its paints, the theme before schemes
// read as lofisons, the system followed, the browser's bar given the paper.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cardOn, keepChoice, paletteOf, pickerCards, pickerMode } from '../src/design/core/schemes.js';

const SOURCE = readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8');

/** A page with the script run in it: its root, its store, the system's light or dark (set dark to change it). */
function page(kept = {}, systemDark = false) {
  const props = new Map();
  const classes = new Set();
  const store = new Map(Object.entries(kept));
  const listeners = [];
  const meta = { content: '' };
  const events = [];
  const media = { matches: systemDark, addEventListener: (_, f) => listeners.push(f) };
  const document = {
    documentElement: {
      style: { setProperty: (n, v) => props.set(n, v), removeProperty: (n) => props.delete(n) },
      classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    },
    querySelectorAll: () => [meta],
    dispatchEvent: (e) => events.push(e.detail),
  };
  const window = {};
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  class CustomEvent { constructor(type, o) { this.type = type; this.detail = o.detail; } }
  vm.runInNewContext(SOURCE, { window, document, localStorage, matchMedia: () => media, CustomEvent });
  return {
    theme: window.sloopTheme, props, classes, store, meta, events,
    set dark(d) { media.matches = d; for (const f of listeners) f(); },
  };
}

test('with nothing kept: lofisons, as the system says', () => {
  const p = page({}, true);
  assert.deepEqual({ ...p.theme.choice() }, { scheme: 'lofisons', mode: 'system' });
  assert.ok(p.classes.has('dark'));
  assert.equal(p.props.get('--background'), undefined);
  assert.equal(p.meta.content, '#2119c4');
  p.dark = false;
  assert.ok(p.classes.has('light') && !p.classes.has('dark'));
  assert.equal(p.meta.content, '#f7ead7');
});

test('the theme before schemes is read as lofisons in its mode', () => {
  const p = page({ 'sloop-station-theme': 'dark' }, false);
  assert.deepEqual({ ...p.theme.choice() }, { scheme: 'lofisons', mode: 'dark' });
  assert.equal(p.theme.get(), 'dark');
  assert.ok(p.classes.has('dark'));
});

test('a scheme kept paints the first frame with its tokens, and follows the system', () => {
  const p = page({ 'lofisons-scheme': JSON.stringify(keepChoice({ scheme: 'gruvbox', mode: 'system' })) }, false);
  assert.equal(p.props.get('--background'), '#fbf1c7');
  assert.equal(p.props.get('color-scheme'), 'light');
  assert.equal(p.meta.content, '#fbf1c7');
  p.dark = true;
  assert.equal(p.props.get('--background'), '#282828');
  assert.ok(p.classes.has('dark'));
  assert.deepEqual({ ...p.events.at(-1) }, { dark: true, choice: 'system', scheme: 'gruvbox', paper: '#282828' });
});

test('keep: a new choice is painted and kept; lofisons takes every token off and writes the old key too', () => {
  const p = page({ 'sloop-station-theme': 'light' }, false);
  p.theme.keep(keepChoice({ scheme: 'monochrome', mode: 'amoled' }));
  assert.equal(p.props.get('--background'), '#000000');
  assert.ok(p.classes.has('dark'));
  assert.equal(JSON.parse(p.store.get('lofisons-scheme')).scheme, 'monochrome');
  assert.equal(p.store.has('sloop-station-theme'), false);
  p.theme.keep(keepChoice({ scheme: 'lofisons', mode: 'light' }));
  assert.equal([...p.props.keys()].filter((n) => n.startsWith('--')).length, 0);
  assert.equal(p.store.get('sloop-station-theme'), 'light');
  assert.ok(p.classes.has('light'));
  // something not sound is not kept
  p.theme.keep({ scheme: 'nord' });
  assert.equal(p.theme.choice().scheme, 'lofisons');
});

test('a kept scheme that is not sound falls back to the old key', () => {
  const p = page({ 'lofisons-scheme': '{"scheme":', 'sloop-station-theme': 'dark' }, false);
  assert.deepEqual({ ...p.theme.choice() }, { scheme: 'lofisons', mode: 'dark' });
});

// what the page's script gives, as plain objects of this realm
const plain = (o) => JSON.parse(JSON.stringify(o));

test('your own colours, and a picture’s palette kept before (SLOOP Station offers none now), travel with the choice and paint the first frame', () => {
  const custom = { paper: '#101820', ink: '#f2aa4c', accent: '#e94b3c' };
  const p = page({}, false);
  p.theme.keep(keepChoice({ scheme: 'custom', mode: 'dark', custom }));
  assert.deepEqual(plain(p.theme.choice()), { scheme: 'custom', mode: 'dark', custom });
  assert.equal(p.props.get('--background'), '#101820');
  assert.ok(p.classes.has('dark'));
  // another scheme chosen keeps your colours in the choice, to go back to
  p.theme.keep(keepChoice({ ...p.theme.choice(), scheme: 'nord' }));
  assert.deepEqual(plain(p.theme.choice().custom), custom);

  const picture = paletteOf(new Uint8ClampedArray([250, 240, 220, 255, 20, 30, 60, 255, 200, 60, 40, 255, 40, 160, 90, 255]));
  const q = page({ 'lofisons-scheme': JSON.stringify(keepChoice({ scheme: 'picture', mode: 'system', picture })) }, true);
  assert.equal(q.theme.choice().scheme, 'picture');
  assert.deepEqual(plain(q.theme.choice().picture), picture);
  assert.equal(q.props.get('--background'), picture.dark.paper);
  q.dark = false;
  assert.equal(q.props.get('--background'), picture.light.paper);
});

test('a choice kept with mode amoled still loads: black, and the AMOLED card under dark', () => {
  const p = page({ 'lofisons-scheme': JSON.stringify(keepChoice({ scheme: 'monochrome', mode: 'amoled' })) }, false);
  assert.deepEqual(plain(p.theme.choice()), { scheme: 'monochrome', mode: 'amoled' });
  assert.equal(p.props.get('--background'), '#000000');
  const choice = plain(p.theme.choice());
  assert.equal(pickerMode(choice), 'dark');
  const amoled = pickerCards(choice, 'dark').find((c) => c.id === 'amoled');
  assert.ok(cardOn(amoled, choice));
});
