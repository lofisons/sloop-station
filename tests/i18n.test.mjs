// Every string the interface shows through t('…') has a Spanish entry, and Spanish has no entry left over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ES } from '../src/i18n/es.js';
import { t, setLang, pickLang } from '../src/i18n.js';

function strings(dir, out = new Set()) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'lofisounds') strings(p, out); continue; }
    if (!p.endsWith('.js')) continue;
    for (const m of readFileSync(p, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) out.add(m[1].replace(/\\(.)/g, '$1'));
  }
  return out;
}

const used = strings(new URL('../src', import.meta.url).pathname);

test('every t() string has its Spanish', () => {
  const missing = [...used].filter((s) => !(s in ES));
  assert.deepEqual(missing, []);
});

test('Spanish has no string the app no longer shows', () => {
  assert.deepEqual(Object.keys(ES).filter((s) => !used.has(s)), []);
});

test('placeholders survive the translation', () => {
  const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [en, es] of Object.entries(ES)) assert.equal(vars(es), vars(en), en);
});

test('t() fills placeholders and falls back to English', () => {
  setLang('es');
  assert.equal(t('{n} steps', { n: 16 }), '16 pasos');
  assert.equal(t('Not a string the table has'), 'Not a string the table has');
  setLang('en');
  assert.equal(t('{n} steps', { n: 16 }), '16 steps');
});

test('the device language picks the interface’s', () => {
  assert.equal(pickLang(['es-MX', 'en']), 'es');
  assert.equal(pickLang(['de-DE', 'es']), 'es');
  assert.equal(pickLang(['fr']), 'en');
  assert.equal(pickLang([]), 'en');
});
