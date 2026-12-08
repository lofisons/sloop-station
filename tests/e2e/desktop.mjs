// SPDX-License-Identifier: GPL-3.0-only
// The desktop app, end to end: starts Electron (run it under a display, e.g. xvfb-run), checks the page loads
// from app://, MIDI with SysEx is granted and the camera is not, a .mr given on the command line is opened, and
// the demo device captures a loop. Usage: xvfb-run -a node tests/e2e/desktop.mjs [--exe dist/linux-unpacked/m-jolnir]
// (with --exe it runs a packaged build instead of the sources)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { _electron } = require('playwright');
const electronPath = require('electron');
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

async function main() {
  // a project file, as one exported from m-jolnir would be
  const { createProject } = await import('../../src/model/project.js');
  const p = createProject({ name: 'Abierto desde fuera', bpm: 100 });
  const dir = mkdtempSync(path.join(tmpdir(), 'mj-'));
  const mr = path.join(dir, 'beat.mr');
  writeFileSync(mr, JSON.stringify(p));

  const i = process.argv.indexOf('--exe');
  const exe = i > 0 ? path.resolve(process.argv[i + 1]) : null;
  const app = await _electron.launch({
    executablePath: exe || electronPath, args: exe ? ['--no-sandbox', mr] : ['--no-sandbox', ROOT, mr], cwd: ROOT, env: { ...process.env, NODE_OPTIONS: '' },
  });
  const errors = [];
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.waitForFunction(() => window.mjolnir?.project, null, { timeout: 20000 });
  assert.match(page.url(), /^app:\/\/m-jolnir\//);
  assert.equal(await page.evaluate(() => window.mjolnirHost?.kind), 'desktop');

  // the .mr from the command line was opened
  await page.waitForFunction(() => window.mjolnir.project.name === 'Abierto desde fuera', null, { timeout: 10000 });

  // permissions: MIDI with SysEx yes, the camera no; no service worker
  // (a machine without a MIDI system, like a CI container, fails with InvalidStateError: not a refusal)
  const perm = await page.evaluate(() => navigator.permissions.query({ name: 'midi', sysex: true }).then((r) => r.state));
  assert.equal(perm, 'granted');
  const midi = await page.evaluate(() => navigator.requestMIDIAccess({ sysex: true }).then((a) => a.sysexEnabled, (e) => e.name));
  assert.ok(midi === true || midi === 'InvalidStateError', `MIDI refused: ${midi}`);
  const cam = await page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 'granted', (e) => e.name));
  assert.notEqual(cam, 'granted');
  assert.equal(await page.evaluate(() => navigator.serviceWorker?.controller ?? null), null);

  // the app works: demo device, play, capture one bar
  await page.getByRole('button', { name: 'Probar en modo demo' }).click();
  await page.waitForFunction(() => window.mjolnir.dev, null, { timeout: 10000 });
  await page.locator('header select[title="Compases a capturar"]').selectOption('1');
  await page.getByRole('button', { name: 'Capturar', exact: true }).click();
  await page.waitForFunction(() => Object.keys(window.mjolnir.project.sources).length === 1, null, { timeout: 20000 });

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
