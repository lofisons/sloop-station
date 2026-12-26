// End-to-end smoke test in Chromium (demo mode): HOME and its scope, knobs both ways, notes both ways, the step grid
// and the piano roll, the learning mode in English and Spanish, the tour, the song order and its export to WAV and
// MP3. Run: npm run e2e  (needs Playwright and Chromium).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, statSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = process.env.E2E_OUT || fileURLToPath(new URL('./out', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PORT = 5199;
const URL_ = (q) => `http://127.0.0.1:${PORT}/?nosw&notour&${q}`;

const server = spawn(process.execPath, ['tools/serve.mjs', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const screen = (page, name) => page.locator('.screens [role=tab]', { hasText: new RegExp(`^${name}$`) }).click();

async function main() {
  await sleep(400);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_('lang=en'));
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_('lang=en&demo'));
  await page.waitForSelector('.home-scope');
  assert.match(await page.locator('.status').innerText(), /DEMO/);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
  assert.equal(await page.locator('.home-knobs .knob').count(), 4);

  // HOME's scope draws the demo's sound once it plays
  await page.locator('header .play').click();
  await page.waitForFunction(() => window.sloop.dev.liveState?.playing);
  await page.waitForFunction(() => window.sloop.audio.read()?.peak > 0.01, null, { timeout: 5000 });
  await page.waitForFunction(() => /section A/i.test(document.querySelector('.home-scope').innerText));   // the scope prints its readings in capitals
  await page.screenshot({ path: `${OUT}/home.png` });

  // notes both ways: a key in the app goes to the FM-1 on the track's channel; a key on the FM-1 lights up here
  const key = page.locator('.keyboard-wrap [data-note="60"]');
  await key.dispatchEvent('pointerdown', { pointerId: 1, button: 0 });
  await page.waitForFunction(() => window.sloop.mock.received.some((m) => m[0] === 0x90 && m[1] === 60));
  await key.dispatchEvent('pointerup', { pointerId: 1, button: 0 });
  await page.evaluate(() => window.sloop.mock.devKey(64, true));
  await page.waitForSelector('.keyboard-wrap [data-note="64"][data-held][data-by="device"]');
  await page.evaluate(() => window.sloop.mock.devKey(64, false));
  await page.waitForSelector('.keyboard-wrap [data-note="64"]:not([data-held])');

  // TRACKS: a knob turned on the (simulated) FM-1 moves here, and the app's moves the FM-1
  await screen(page, 'TRACKS');
  await page.waitForSelector('.trk');
  // each row draws its pattern's squares as the FM-1 does: the demo's drums and first track have notes
  await page.waitForFunction(() => document.querySelectorAll('.trk')[3]?.querySelectorAll('.trk-cells i.note').length > 0);
  await page.waitForFunction(() => document.querySelectorAll('.trk')[0]?.querySelectorAll('.trk-cells i.note').length > 0);
  await page.evaluate(() => window.sloop.mock.devTurn(1, 0, 123));
  await page.waitForFunction(() => document.querySelector('.bpm-knob .knob-value')?.textContent === '123');
  await page.locator('.bpm-knob .knob').focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.waitForFunction(() => window.sloop.mock.g[0] === 122);
  await page.locator('header .play').click();
  await page.waitForFunction(() => !window.sloop.dev.liveState?.playing);

  // NOTES: the drum grid
  await screen(page, 'NOTES');
  await page.locator('.track-btn').nth(3).click();
  await page.waitForSelector('.step-grid .cell[data-lane]');
  const before = await page.evaluate(() => window.sloop.mock.tracks[3].dsteps[1][2].on);
  await page.locator('.step-grid .cell[data-step="1"]').nth(2).click();
  await page.waitForFunction((b) => window.sloop.mock.tracks[3].dsteps[1][2].on !== b, before);
  // a drag paints a row and each hit is heard; ×2 copies the pattern after itself
  const hat = page.locator('.step-grid .cell[data-lane="4"]');
  const hatWas = await page.evaluate(() => window.sloop.mock.tracks[3].dsteps[0][4].on);
  const b0 = await hat.nth(0).boundingBox(), b7 = await hat.nth(7).boundingBox();
  await page.mouse.move(b0.x + 5, b0.y + 5);
  await page.mouse.down();
  await page.mouse.move(b7.x + 5, b7.y + 5, { steps: 12 });
  await page.mouse.up();
  await page.waitForFunction((w) => [0, 1, 2, 3, 4, 5, 6, 7].every((i) => window.sloop.mock.tracks[3].dsteps[i][4].on === !w), hatWas);
  if (!hatWas) assert.ok(await page.evaluate(() => window.sloop.mock.received.some((m) => (m[0] & 0xf0) === 0x90 && m[1] === 42)), 'hat preview note');
  await page.getByRole('button', { name: '×2' }).click();
  await page.waitForFunction(() => {
    const t = window.sloop.mock.tracks[3];
    return t.p[29] === 32 && document.querySelectorAll('.step-grid .cell[data-lane="0"]').length === 32
      && t.dsteps.slice(0, 16).every((st, i) => JSON.stringify(st) === JSON.stringify(t.dsteps[16 + i]));
  }, null, { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/steps.png` });

  // the piano roll: a tie that holds a note, then a note
  await page.locator('.track-btn').nth(0).click();
  await page.waitForSelector('.step-grid.roll .cell');
  const rest = await page.evaluate(() => {
    const st = window.sloop.mock.tracks[0].steps;
    for (let i = 1; i < 16; i++) if (st[i].time === 2 && st[i - 1].time === 0) return i;
    return -1;
  });
  assert.ok(rest > 0, 'the demo bass has a rest after a note');
  await page.getByRole('button', { name: 'Tie' }).click();
  await page.locator(`.step-grid .cell[data-step="${rest}"]`).first().click();
  await page.waitForFunction((i) => window.sloop.mock.tracks[0].steps[i].time === 1, rest);
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  const cell = page.locator(`.step-grid .cell[data-step="${rest}"]`).nth(3);
  const note = Number(await cell.getAttribute('data-note'));
  await cell.click();
  await page.waitForFunction(([i, n]) => window.sloop.mock.tracks[0].steps[i].notes.includes(n), [rest, note]);
  // a key held on the FM-1 lights its row
  const rows = page.locator('.step-grid.roll .lane-name');
  const third = await page.evaluate(() => {
    const notes = [...new Set([...document.querySelectorAll('.step-grid.roll .cell')].map((c) => Number(c.dataset.note)))];
    return notes[2];
  });
  await page.evaluate((n) => window.sloop.mock.devKey(n, true), third);
  await page.waitForFunction(() => document.querySelectorAll('.step-grid.roll .lane-name[data-held]').length === 1);
  assert.equal(await rows.nth(2).getAttribute('data-held'), '');
  await page.evaluate((n) => window.sloop.mock.devKey(n, false), third);
  await page.waitForFunction(() => !document.querySelector('.step-grid.roll .lane-name[data-held]'));
  // the roll holds C1 to C7 and scrolls: 8va moves it an octave
  const top = await page.evaluate(() => document.querySelector('.step-scroll').scrollTop);
  await page.locator('button[title="Octave down"]').click();
  await page.waitForFunction((t0) => Math.abs(document.querySelector('.step-scroll').scrollTop - t0) > 100, top);
  await page.screenshot({ path: `${OUT}/roll.png` });

  // the sound pages by family; the learning mode explains a knob
  await screen(page, 'ENV');
  await page.locator('.knob[data-help="p:ATK"]').first().hover();
  await page.waitForSelector('.help-tip:not([hidden])');
  assert.match(await page.locator('.help-tip').innerText(), /Attack/);
  await page.mouse.move(5, 5);
  for (const s of ['LFO', 'FX', 'SCALE', 'EDIT', 'ARP', 'GLO', 'SAVE']) {
    await screen(page, s);
    await page.waitForSelector('.device-body .page, .device-body .knob');
  }

  // a knob turned on the FM-1 is marked; the chip opens its screen and shows it
  await page.evaluate(() => window.sloop.mock.devTurn(0, 1, 90));          // track scope, ATK
  const chip = page.locator('.last-touched');
  await chip.waitFor();
  assert.match(await chip.innerText(), /ATK/);
  await chip.click();
  assert.equal(await page.locator('.screens [aria-selected="true"]').innerText(), 'ENV');
  const marked = page.locator('.knob.touched');
  assert.equal(await marked.count(), 1);
  assert.equal(await marked.getAttribute('data-help'), 'p:ATK');

  // settings take effect at once. The colours: one line in Settings, the palettes and the accent in a sub-menu, one's
  // own in a sub-menu of its own; Plata with the orange accent by default
  const css = (name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('lofisons-silk')));
  assert.deepEqual([await css('--ground'), await css('--tone')], ['#0e0e0e', '#ff6d1f']);
  await page.locator('.settings-btn').click();
  const dlg = page.locator('dialog.modal[open]');
  const line = dlg.locator('.pal-line');
  assert.match(await line.innerText(), /Plata/);
  await line.click();
  assert.match(await dlg.locator('[data-slot="dialog-title"]').innerText(), /colours/i);
  const card = (id) => dlg.locator(`.pal[data-id="${id}"]`);
  assert.equal(await dlg.locator('.pal').count(), 36);
  assert.equal(await card('plata').getAttribute('aria-checked'), 'true');
  await dlg.locator('.accent[data-id="menta"]').click();
  assert.equal(await css('--tone'), '#97dbab');
  await card('gruvbox-dark').click();
  assert.equal(await css('--ground'), '#282828');
  assert.equal(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), '#282828');
  assert.deepEqual(await kept().then((k) => [k.palette, k.accent, k.dark]), ['gruvbox-dark', 'menta', true]);
  // the arrow keys walk the cards
  await page.keyboard.press('ArrowRight');
  assert.notEqual((await kept()).palette, 'gruvbox-dark');
  // your own: three colours, what each is for, whether the ink reads
  await dlg.locator('.pal-picker .btn').click();
  assert.match(await dlg.locator('[data-slot="dialog-title"]').innerText(), /your own/i);
  const colour = (part, v) => dlg.locator(`[data-part="${part}"] input`).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change')); }, v);
  await colour('paper', '#101820');
  await colour('ink', '#f2aa4c');
  assert.deepEqual([await css('--ground'), await css('--ink')], ['#101820', '#f2aa4c']);
  assert.match(await dlg.locator('.own-reads').innerText(), /reads well/);
  await colour('ink', '#141c24');
  assert.match(await dlg.locator('.own-reads').innerText(), /too faint to read/);
  await colour('ink', '#f2aa4c');
  // Escape goes back one level: the picker, with your own a card now; it stays while another is worn
  await page.keyboard.press('Escape');
  assert.equal(await card('propia').getAttribute('aria-checked'), 'true');
  await card('plata').click();
  await dlg.locator('.accent[data-id="naranja"]').click();
  assert.equal((await kept()).tint.paper, '#101820');
  await page.keyboard.press('Escape');
  assert.match(await line.innerText(), /Plata/);
  // the paper: over everything, and nothing under it is out of reach
  await page.getByRole('switch', { name: 'Paper' }).click();
  await page.waitForFunction(() => /^url/.test(document.querySelector('.paper-sheet')?.style.backgroundImage));
  await page.getByRole('switch', { name: 'Paper' }).click();
  assert.equal(await page.locator('.paper-sheet').count(), 0);
  // a switch and the MP3 quality are kept as they are turned
  await page.getByRole('switch', { name: 'Monitor' }).click();
  assert.equal(await page.evaluate(() => window.sloop.settings.monitor), true);
  await page.getByRole('switch', { name: 'Monitor' }).click();
  await page.locator('dialog.modal[open] [aria-label="MP3 quality"] button', { hasText: '320' }).click();
  assert.equal(await page.evaluate(() => window.sloop.settings.mp3kbps), 320);
  await page.locator('dialog.modal[open] [aria-label="MP3 quality"] button', { hasText: '192' }).click();
  await page.getByRole('button', { name: 'Done' }).click();

  // the tour runs from settings
  await page.locator('.settings-btn').click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.waitForSelector('.tour-card');
  for (let k = 0; k < 12 && await page.locator('.tour-card').count(); k++) await page.locator('.tour-card .primary').click();
  assert.equal(await page.locator('.tour-card').count(), 0);

  // SONG: the order as the FM-1 has it; an added block is saved on the FM-1
  await screen(page, 'SONG');
  await page.waitForSelector('.song-block');
  assert.equal(await page.locator('.song-block').count(), 4);
  await page.locator('.song-add button[title="Add section A at the end"]').click();
  await page.waitForFunction(async () => (await window.sloop.dev.readSong()).entries.length === 5, null, { timeout: 5000 });
  await page.screenshot({ path: `${OUT}/song.png` });
  // a short song, fast, to export: A then B, one bar each
  await page.evaluate(async () => {
    const dev = window.sloop.dev;
    await dev.setGlobal(0, 240);
    await dev.writeSong({ loop: false, entries: [{ section: 0, bars: 1 }, { section: 1, bars: 1 }] });
  });
  await page.getByRole('button', { name: 'Reload' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.song-block').length === 2);
  for (const fmt of ['wav', 'mp3']) {
    await page.locator('.song-export select').selectOption(fmt);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name: 'Record the song' }).click()]);
    const path = `${OUT}/song.${fmt}`;
    await dl.saveAs(path);
    const size = statSync(path).size;
    assert.ok(size > 10000, `${fmt} too small: ${size}`);
    const head = readFileSync(path).subarray(0, 4);
    if (fmt === 'wav') assert.equal(head.toString('latin1'), 'RIFF');
    else assert.ok(head[0] === 0xff || head.toString('latin1', 0, 3) === 'ID3', 'mp3 header');
    console.log(`export ${fmt}: ${size} bytes`);
    await page.waitForFunction(() => !document.querySelector('dialog.modal[open]'));
  }
  assert.equal(await page.evaluate(() => window.sloop.dev.liveState.songMode), true);

  // phone layout
  await page.setViewportSize({ width: 412, height: 860 });
  await screen(page, 'HOME');
  await page.screenshot({ path: `${OUT}/phone-home.png` });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `the page is wider than a phone by ${overflow} px`);

  // in Spanish: the device's language
  const es = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'es-MX' });
  es.on('pageerror', (e) => errors.push(e.message));
  await es.goto(URL_('demo'));
  await es.waitForSelector('.home-scope');
  assert.equal(await es.evaluate(() => document.documentElement.lang), 'es');
  assert.match(await es.locator('.keyboard-wrap').innerText(), /canal/i);
  await es.locator('.screens [role=tab]', { hasText: /^ENV$/ }).click();
  await es.locator('.knob[data-help="p:ATK"]').first().hover();
  await es.waitForSelector('.help-tip:not([hidden])');
  assert.match(await es.locator('.help-tip').innerText(), /Ataque/);
  await es.screenshot({ path: `${OUT}/es.png` });

  // what is kept paints the first frame, before any module loads; the scheme picked before Silk moves to its palette
  const first = await browser.newPage({ viewport: { width: 800, height: 600 }, colorScheme: 'light' });
  first.on('pageerror', (e) => errors.push(e.message));
  await first.goto(URL_('lang=en'));
  await first.evaluate(() => { localStorage.clear(); localStorage.setItem('lofisons-scheme', JSON.stringify({ scheme: 'nord', mode: 'dark' })); });
  await first.reload();
  await first.waitForFunction(() => document.documentElement.style.getPropertyValue('--ground') === '#2e3440');
  await first.route('**/src/app.js', (r) => r.abort());
  await first.reload();
  assert.deepEqual(await first.evaluate(() => [document.documentElement.style.getPropertyValue('--ground'), document.querySelector('meta[name="theme-color"]').content]), ['#2e3440', '#2e3440']);
  await first.close();

  await browser.close();
  const real = errors.filter((e) => !/favicon/.test(e));
  assert.deepEqual(real, [], `console errors:\n${real.join('\n')}`);
  console.log('e2e: ok');
}

main().then(() => { server.kill(); }, (e) => { console.error(e); server.kill(); process.exit(1); });
