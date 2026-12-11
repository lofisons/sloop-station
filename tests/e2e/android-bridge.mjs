// SPDX-License-Identifier: GPL-3.0-only
// The Android app's JS side, end to end, in Chromium: Web MIDI is taken away (as in Android's WebView) and a
// stand-in for Capacitor's bridge runs the MidiBridge and HostFiles plugins over the simulated FM-1, handing
// its bytes over in random chunks (as Android's USB MIDI does). The app must connect through the adapter,
// move knobs both ways, take the USB audio, and save a song's export through the host.
// Run: node tests/e2e/android-bridge.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PORT = 5197;
const server = spawn(process.execPath, ['tools/serve.mjs', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// runs in the page before the app: no Web MIDI, a fake Capacitor with the two plugins
function fakeCapacitor() {
  delete Navigator.prototype.requestMIDIAccess;
  const listeners = {};
  const emit = (plugin, event, data) => listeners[`${plugin}:${event}`]?.(data);
  let mock = null;
  const device = async () => {
    if (mock) return mock;
    const { MockSloop } = await import('/src/protocol/mock.js');
    mock = new MockSloop({ now: () => performance.now() / 1000 });
    window.__mock = mock;
    mock.port.listen((bytes) => {
      // Android hands bytes over in whatever chunks USB carried
      const all = [...bytes];
      while (all.length) {
        const n = 1 + Math.floor(Math.random() * 7);
        emit('MidiBridge', 'midi', { id: '3:0:in', data: all.splice(0, n), age: 1 });
      }
    });
    return mock;
  };
  window.__saved = [];
  window.__bars = [];
  window.__papers = [];
  const saves = {};
  const plugins = {
    MidiBridge: {
      list: async () => { await device(); return { ports: [{ id: '3:0:in', name: 'Felucca', type: 'input' }, { id: '3:0:out', name: 'Felucca', type: 'output' }] }; },
      send: async ({ id, data }) => { if (id !== '3:0:out') throw new Error('bad port'); (await device()).port.send(data); return {}; },
    },
    HostFiles: {
      saveBegin: async ({ name, mime }) => { saves.t = { name, mime, parts: [] }; return { token: 't' }; },
      saveAppend: async ({ data }) => { saves.t.parts.push(data); return {}; },
      saveFinish: async () => { window.__saved.push(saves.t); return {}; },
      saveAbort: async () => ({}),
    },
    SystemBars: { set: async ({ dark, paper }) => { window.__bars.push(dark); window.__papers.push(paper); return {}; } },
  };
  window.Capacitor = {
    isNativePlatform: () => true,
    nativePromise: (plugin, method, opts) => plugins[plugin][method](opts),
    addListener: (plugin, event, cb) => { listeners[`${plugin}:${event}`] = cb; return `${plugin}:${event}`; },
  };
}

async function main() {
  await sleep(400);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(fakeCapacitor);
  await page.goto(`http://127.0.0.1:${PORT}/?nosw&notour&lang=en&mode=creation`);
  await page.waitForFunction(() => window.mjolnir?.panel);
  assert.equal(await page.evaluate(() => window.mjolnirHost?.kind), 'android');
  assert.equal(await page.evaluate(() => typeof navigator.requestMIDIAccess), 'function');

  // connect to the "FM-1" through the adapter
  await page.getByRole('button', { name: 'Connect FM-1' }).first().click();
  // no input called "Felucca" or USB (Chromium's fake one): the app asks which; take it, it is what the scope draws
  await page.waitForSelector('dialog.modal[open] select[aria-label="Audio input"]', { timeout: 15000 });
  const fake = await page.locator('dialog.modal[open] select[aria-label="Audio input"] option').nth(1).getAttribute('value');
  await page.locator('dialog.modal[open] select[aria-label="Audio input"]').selectOption(fake);
  await page.waitForFunction(() => window.mjolnir.audio.attached, null, { timeout: 5000 });   // at once, as an app's settings
  await page.getByRole('button', { name: 'Done' }).click();
  assert.match(await page.locator('.status').innerText(), /SLOOP/);
  // (the simulated FM-1 calls itself "DEMO" in its version string; what counts is that this is not demo mode)
  assert.ok(await page.evaluate(() => !!window.mjolnir.dev && !window.mjolnir.mock), 'connected over MIDI, not in demo mode');

  // device → app (framed from random chunks) and app → device
  await page.locator('.screens [role=tab]', { hasText: /^TRACKS$/ }).click();
  await page.evaluate(() => window.__mock.devTurn(1, 0, 131));
  await page.waitForFunction(() => document.querySelector('.bpm-knob .knob-value')?.textContent === '131', null, { timeout: 5000 });
  await page.locator('.bpm-knob .knob').focus();
  await page.keyboard.press('Shift+ArrowUp');                 // a fine step: +1 BPM
  await page.waitForFunction(() => window.__mock.g[0] === 132, null, { timeout: 5000 });

  // a song's export is saved through the host, whole: a short, fast song
  await page.evaluate(async () => {
    const dev = window.mjolnir.dev;
    await dev.setGlobal(0, 240);
    await dev.writeSong({ loop: false, entries: [{ section: 0, bars: 1 }] });
  });
  await page.locator('.screens [role=tab]', { hasText: /^SONG$/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('.song-block').length === 1);
  await page.getByRole('button', { name: 'Record the song' }).click();
  await page.waitForFunction(() => window.__saved.length === 1, null, { timeout: 30000 });
  const saved = await page.evaluate(() => window.__saved[0]);
  assert.match(saved.name, /^m-jolnir-song-.*\.wav$/);
  const bytes = Buffer.concat(saved.parts.map((b) => Buffer.from(b, 'base64')));
  assert.equal(bytes.subarray(0, 4).toString('latin1'), 'RIFF');
  assert.ok(bytes.length > 10000, `the export is ${bytes.length} bytes`);

  // the system bars follow the theme: the system's at start (light here), then the one chosen in Settings
  await page.waitForFunction(() => window.__bars.length >= 1);
  assert.equal(await page.evaluate(() => window.__bars[0]), false);
  await page.locator('.settings-btn').click();
  await page.locator('dialog.modal[open] [data-slot="scheme-summary"]').click();
  await page.locator('dialog.modal[open] [aria-label="light"] button', { hasText: /^dark$/ }).click();
  await page.waitForFunction(() => window.__bars.at(-1) === true && document.documentElement.classList.contains('dark'));
  assert.equal(await page.evaluate(() => window.__papers.at(-1)), '#2119c4');
  // a scheme: the bars take its paper
  await page.locator('dialog.modal[open] [data-slot="scheme"][data-scheme="gruvbox"]').click();
  await page.waitForFunction(() => window.__papers.at(-1) === '#282828' && window.__bars.at(-1) === true);
  await page.locator('dialog.modal[open] [data-slot="scheme"][data-scheme="lofisons"]').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForFunction(() => window.__papers.at(-1) === '#2119c4');

  await browser.close();
  const real = errors.filter((e) => !/favicon/.test(e));
  assert.deepEqual(real, [], `console errors:\n${real.join('\n')}`);
  console.log('e2e android bridge: ok');
}

main().then(() => server.kill(), (e) => { console.error(e); server.kill(); process.exit(1); });
