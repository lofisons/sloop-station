import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const walk = (dir) => readdirSync(join(ROOT, dir)).flatMap((f) => {
  const p = `${dir}/${f}`;
  return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p];
});

test('the service worker caches every file the app loads, so it opens offline', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const list = sw.slice(sw.indexOf('const FILES = ['), sw.indexOf('];'));
  const listed = new Set([...list.matchAll(/'([^'\s,]+)'/g)].map((m) => m[1]));
  const needed = [...walk('src'), ...walk('vendor')].filter((f) => /\.(js|css|woff2)$/.test(f));
  assert.deepEqual(needed.filter((f) => !listed.has(f)), []);
  // and nothing it lists is gone (a missing file fails the whole install)
  assert.deepEqual([...listed].filter((f) => f !== './' && !existsSync(join(ROOT, f))), []);
  for (const m of readFileSync(join(ROOT, 'index.html'), 'utf8').matchAll(/(?:href|src)="([^"#:]+)"/g)) {
    assert.ok(listed.has(m[1]) || m[1] === './', `index.html loads ${m[1]}, which sw.js does not cache`);
  }
});
