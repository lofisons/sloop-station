import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const { resolveAppPath, isAppUrl, ALLOWED_PERMISSIONS } = createRequire(import.meta.url)('../desktop/paths.cjs');
const ROOT = path.resolve('/opt/sloop-station/resources/app');

test('app:// serves the web app files', () => {
  assert.equal(resolveAppPath(ROOT, '/index.html'), path.join(ROOT, 'index.html'));
  assert.equal(resolveAppPath(ROOT, '/'), path.join(ROOT, 'index.html'));
  assert.equal(resolveAppPath(ROOT, '/src/ui/knob.js'), path.join(ROOT, 'src', 'ui', 'knob.js'));
  assert.equal(resolveAppPath(ROOT, '/assets/icon%20x.png'), path.join(ROOT, 'assets', 'icon x.png'));
});

test('app:// refuses anything outside the web app', () => {
  for (const p of ['/../package.json', '/src/../../etc/passwd', '/%2e%2e/secret', '/desktop/main.cjs', '/node_modules/x.js',
    '/package.json', '/src%5c..%5c..%5cx', '/%E0%A4%A', '/sw.js', '/src/\0x']) {
    assert.equal(resolveAppPath(ROOT, p), null, p);
  }
});

test('the page may use MIDI, audio input and the choice of an output, nothing else', () => {
  assert.deepEqual([...ALLOWED_PERMISSIONS].sort(), ['media', 'midi', 'midiSysex', 'speaker-selection']);
});

test('only the app itself counts as the app', () => {
  assert.equal(isAppUrl('app://sloop-station/index.html'), true);
  for (const u of ['app://sloop-station.evil/index.html', 'app://other/', 'https://sloop-station/', 'file:///index.html', '', 'nonsense']) {
    assert.equal(isAppUrl(u), false, u);
  }
});
