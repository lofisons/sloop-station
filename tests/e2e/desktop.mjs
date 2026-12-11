// SPDX-License-Identifier: GPL-3.0-only
// The desktop app, end to end: starts Electron (run it under a display, e.g. xvfb-run), checks the page loads
// from app://, MIDI with SysEx is granted and the camera is not, and the demo device plays into HOME's scope. Usage: xvfb-run -a node tests/e2e/desktop.mjs [--exe dist/linux-unpacked/m-jolnir]
// (with --exe it runs a packaged build instead of the sources)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const electronPath = require('electron');
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

async function main() {
  const i = process.argv.indexOf('--exe');
  const exe = i > 0 ? path.resolve(process.argv[i + 1]) : null;
  const app = await _electron.launch({
    executablePath: exe || electronPath, args: exe ? ['--no-sandbox'] : ['--no-sandbox', ROOT], cwd: ROOT, env: { ...process.env, NODE_OPTIONS: '' },
  });
  const errors = [];
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // the welcome screen asks for a mode; DEMO's emulator loads its catalog and its worklet over app:// too
  await page.waitForSelector('.mode-card', { timeout: 20000 });
  await page.locator('.mode-card[data-mode="demo"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.fm1-actions option').length > 5, null, { timeout: 20000 });
  const refused = await page.evaluate(() => window.mjolnirDemo.device.boot(new Uint8Array(64), 'nothing').then(() => 'booted', (e) => e.message));
  assert.match(refused, /not an FM-1 update package/);
  await page.locator('.modes-key').click();
  await page.locator('.mode-card[data-mode="creation"]').click();
  await page.waitForFunction(() => window.mjolnir?.panel, null, { timeout: 20000 });
  assert.match(page.url(), /^app:\/\/m-jolnir\//);
  assert.equal(await page.evaluate(() => window.mjolnirHost?.kind), 'desktop');

  // permissions: MIDI with SysEx yes, the camera no; no service worker
  // (a machine without a MIDI system, like a CI container, fails with InvalidStateError: not a refusal)
  const perm = await page.evaluate(() => navigator.permissions.query({ name: 'midi', sysex: true }).then((r) => r.state));
  assert.equal(perm, 'granted');
  const midi = await page.evaluate(() => navigator.requestMIDIAccess({ sysex: true }).then((a) => a.sysexEnabled, (e) => e.name));
  assert.ok(midi === true || midi === 'InvalidStateError', `MIDI refused: ${midi}`);
  const cam = await page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 'granted', (e) => e.name));
  assert.notEqual(cam, 'granted');
  assert.equal(await page.evaluate(() => navigator.serviceWorker?.controller ?? null), null);

  // the app works: the demo device plays and HOME's scope reads its sound
  await page.evaluate(() => window.mjolnir.startDemo());
  await page.waitForSelector('.home-scope', { timeout: 10000 });
  await page.locator('header .play').click();
  await page.waitForFunction(() => window.mjolnir.audio.read()?.peak > 0.01, null, { timeout: 10000 });

  // outside links do not navigate the window
  await page.evaluate(() => { location.href = 'https://example.com/'; });
  await page.waitForTimeout(500);
  assert.match(page.url(), /^app:\/\/m-jolnir\//);

  await app.close();
  const real = errors.filter((e) => !/favicon|dbus|Autofill/i.test(e));
  assert.deepEqual(real, [], `console errors:\n${real.join('\n')}`);
  console.log('e2e desktop: ok');
}

main().catch((e) => { console.error(e); process.exit(1); });
