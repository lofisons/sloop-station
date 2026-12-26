// The colours: the first paint (src/theme.js, a classic script) and what is kept (src/model/colours.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { OWN, PALETTES, PLAIN, fromScheme, paintOf, paletteOf, readColours } from '../src/model/colours.js';
import { CHANNELS, toneStyle } from '../src/model/bands.js';

const SOURCE = readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8');

/** A page with the script run in it: its root's properties, its store, the browser's bar, the paints it said. */
function page(kept = {}) {
  const props = new Map(), store = new Map(Object.entries(kept)), meta = { content: '' }, events = [];
  const document = {
    documentElement: { style: { setProperty: (n, v) => props.set(n, v) } },
    querySelectorAll: () => [meta],
    dispatchEvent: (e) => events.push({ ...e.detail }),
  };
  const window = {};
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  class CustomEvent { constructor(type, o) { this.type = type; this.detail = o.detail; } }
  vm.runInNewContext(SOURCE, { window, document, localStorage, CustomEvent, addEventListener: () => {} });
  return { theme: window.sloopTheme, props, store, meta, events };
}

test('with nothing kept the sheet paints Plata, and the browser’s bar takes its ground', () => {
  const p = page();
  assert.equal(p.theme.kept(), null);
  assert.deepEqual([p.theme.isDark(), p.theme.paper(), p.meta.content], [true, '#0e0e0e', '#0e0e0e']);
  assert.deepEqual([...p.props.keys()], ['color-scheme']);
  assert.equal(PALETTES[0].tokens.ground, '#0e0e0e');
});

test('the sheet holds Plata as its palette says it', () => {
  const sheet = readFileSync(new URL('../src/design/silk.css', import.meta.url), 'utf8');
  const plata = paintOf(PLAIN);
  for (const [k, v] of Object.entries(plata.tokens)) assert.ok(sheet.includes(`--${k}: ${v};`), k);
  plata.channels.forEach((c, i) => assert.ok(sheet.includes(`--ch${i}: ${c};`), `ch${i}`));
});

test('what is kept paints the first frame, in every palette', () => {
  assert.equal(PALETTES.length, 36);
  for (const pal of PALETTES) {
    const paint = paintOf({ palette: pal.id, accent: 'menta', tint: null });
    const p = page({ 'lofisons-silk': JSON.stringify(paint) });
    assert.equal(p.props.get('--ground'), pal.tokens.ground);
    assert.equal(p.props.get('--tone'), pal.accents.find((a) => a.id === 'menta').tone);
    assert.equal(p.props.get('--ch7'), pal.channels[7]);
    assert.equal(p.props.get('color-scheme'), pal.dark ? 'dark' : 'light');
    assert.deepEqual(p.events.at(-1), { dark: pal.dark, paper: pal.tokens.ground });
  }
});

test('a choice is kept under the key every lofisons page reads, and read back the same', () => {
  const p = page();
  p.theme.keep(paintOf({ palette: 'gruvbox-dark', accent: 'cielo', tint: null }));
  assert.equal(p.meta.content, '#282828');
  assert.deepEqual(readColours(JSON.parse(p.store.get('lofisons-silk'))), { palette: 'gruvbox-dark', accent: 'cielo', tint: null });
});

test('something else under the key is Plata, and never a paint', () => {
  for (const bad of ['{', '[]', '{"palette":"x"}', '{"palette":"x","tokens":{"ground":"red"}}']) assert.equal(page({ 'lofisons-silk': bad }).theme.kept(), null);
  const odd = { ...paintOf(PLAIN), channels: ['url(x)'] };
  odd.tokens = { ...odd.tokens, ink: 'expression(1)' };
  const p = page({ 'lofisons-silk': JSON.stringify(odd) });
  assert.ok(!p.props.has('--ink') && !p.props.has('--ch0'));
  assert.deepEqual(readColours({ palette: 'none', accent: 'none' }), { palette: 'plata', accent: 'naranja', tint: null });
});

test('one’s own palette: three colours, kept with the choice while another is worn', () => {
  const tint = { paper: '#101820', ink: '#f2aa4c', tone: '#fb542e' };
  const own = paintOf({ palette: OWN, accent: 'propio', tint });
  assert.deepEqual([own.palette, own.tokens.ground, own.tokens.ink, own.tokens.tone, own.dark], [OWN, tint.paper, tint.ink, tint.tone, true]);
  const nord = readColours(paintOf({ palette: 'nord-dark', accent: 'naranja', tint }));
  assert.deepEqual(nord.tint, tint);
  assert.equal(paletteOf({ palette: OWN, tint }).id, OWN);
});

test('the scheme picked before Silk becomes the palette with its colours; the old look becomes Plata', () => {
  assert.equal(fromScheme({ scheme: 'gruvbox', mode: 'system' }, false).palette, 'gruvbox-light');
  assert.equal(fromScheme({ scheme: 'monochrome', mode: 'amoled' }, false).palette, 'monochrome-amoled');
  assert.equal(fromScheme({ scheme: 'softcarbon', mode: 'dark' }, true).palette, 'softcarbon');
  assert.deepEqual(fromScheme({ scheme: 'custom', mode: 'dark', custom: { paper: '#101820', ink: '#f2aa4c', accent: '#fb542e' } }, true).tint, { paper: '#101820', ink: '#f2aa4c', tone: '#fb542e' });
  for (const none of [null, {}, { scheme: 'lofisons', mode: 'dark' }, { scheme: 'gone', mode: 'dark' }]) assert.equal(fromScheme(none, true), null);
});

test('the n-th thing takes the n-th channel, round and round', () => {
  assert.deepEqual(toneStyle(0), { '--tone': 'var(--ch0)' });
  assert.deepEqual(toneStyle(CHANNELS + 1), toneStyle(1));
  assert.deepEqual(toneStyle(-1), toneStyle(CHANNELS - 1));
});
