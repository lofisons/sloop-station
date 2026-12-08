import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const { resolveAppPath, isProjectPath, isAppUrl, ALLOWED_PERMISSIONS } = createRequire(import.meta.url)('../desktop/paths.cjs');
const ROOT = path.resolve('/opt/m-jolnir/resources/app');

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

test('project files and permissions', () => {
  assert.ok(isProjectPath('/home/a/Beat.mr'));
  assert.ok(isProjectPath('C:\\Users\\a\\Beat.MR'));
  assert.ok(isProjectPath('beat.mr.json'));
  assert.ok(!isProjectPath('beat.mp3'));
  assert.ok(!isProjectPath(null));
  assert.deepEqual([...ALLOWED_PERMISSIONS].sort(), ['media', 'midi', 'midiSysex']);
});

test('only the app itself counts as the app', () => {
  assert.equal(isAppUrl('app://m-jolnir/index.html'), true);
  for (const u of ['app://m-jolnir.evil/index.html', 'app://other/', 'https://m-jolnir/', 'file:///index.html', '', 'nonsense']) {
    assert.equal(isAppUrl(u), false, u);
  }
});
