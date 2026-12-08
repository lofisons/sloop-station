// End-to-end smoke test in Chromium (demo mode): connect, mirror a knob both ways, play, capture a loop,
// arrange it, export WAV and MP3. Run: npm run e2e  (needs Playwright + Chromium installed).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT = process.env.E2E_OUT || fileURLToPath(new URL('./out', import.meta.url));
mkdirSync(OUT, { recursive: true });
const PORT = 5199;

const server = spawn(process.execPath, ['tools/serve.mjs', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await sleep(400);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/?nosw&notour`);
  await page.evaluate(() => indexedDB.deleteDatabase('m-jolnir'));
  await page.reload();
  await page.getByRole('button', { name: 'Probar en modo demo' }).click();
  await page.waitForSelector('.strip');
  assert.match(await page.locator('.status').innerText(), /DEMO/);

  // device → app: a knob turned on the (simulated) FM-1 moves here
  await page.evaluate(() => window.mjolnir.mock.devTurn(1, 0, 123));
  await page.waitForFunction(() => document.querySelector('.bpm-knob .knob-value')?.textContent === '123');

  // app → device: the BPM knob by keyboard
  const knob = page.locator('.bpm-knob .knob');
  await knob.focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.waitForFunction(() => window.mjolnir.mock.g[0] === 122);

  // play, capture 1 bar
  await page.locator('header select[title="Compases a capturar"]').selectOption('1');
  await page.getByRole('button', { name: 'Capturar', exact: true }).click();
  await page.waitForFunction(() => Object.keys(window.mjolnir.project.sources).length === 1, null, { timeout: 15000 });
  await page.waitForSelector('.clip');
  const src = await page.evaluate(() => Object.values(window.mjolnir.project.sources)[0]);
  assert.equal(src.bars, 1);
  assert.ok(Math.abs(src.duration - 240 / 122) < 0.01, `duration ${src.duration}`);
  const energy = await page.evaluate(() => {
    const b = window.mjolnir.buffers.values().next().value.getChannelData(0);
    let s = 0; for (let i = 0; i < b.length; i++) s += b[i] * b[i];
    return Math.sqrt(s / b.length);
  });
  assert.ok(energy > 0.01, `captured loop is silent (rms ${energy})`);
  // the capture isolated T1 on the FM-1, then gave the mutes back; the loop sits on T1's lane
  assert.equal(src.meta.track, 0);
  await page.waitForFunction(() => window.mjolnir.mock.tracks.every((t) => !t.p[40]), null, { timeout: 3000 });   // P.MUTE
  const lanes = await page.evaluate(() => window.mjolnir.project.lanes.map((l) => l.name));
  assert.deepEqual(lanes, ['T1', 'T2', 'T3', 'DRUMS']);
  const clipLane = await page.evaluate(() => { const p = window.mjolnir.project; return p.lanes.find((l) => l.id === p.clips[0].laneId).track; });
  assert.equal(clipLane, 0);

  // retroactive capture of 2 bars
  await page.locator('header select[title="Compases a capturar"]').selectOption('2');
  await sleep(240 / 122 * 2 * 1000 + 300);
  await page.getByRole('button', { name: 'Lo último', exact: true }).click();
  await page.waitForFunction(() => Object.keys(window.mjolnir.project.sources).length === 2, null, { timeout: 10000 });
  assert.equal(await page.locator('.clip').count(), 2);
  // the whole mix does not go on a track: it gets its own layer
  const mixLane = await page.evaluate(() => { const p = window.mjolnir.project; const c = p.clips.find((x) => x.laneId !== p.lanes[0].id); return c && p.lanes.find((l) => l.id === c.laneId); });
  assert.equal(mixLane?.name, 'Mezcla');
  assert.equal(mixLane?.track, null);

  // stop the device, look at the sound and steps tabs
  await page.locator('.transport-fm1 .play').click();
  await page.getByRole('tab', { name: 'Sonido' }).click();
  await page.waitForSelector('.page');
  await page.screenshot({ path: `${OUT}/sound.png` });
  await page.getByRole('tab', { name: 'Pasos' }).click();
  await page.locator('.track-btn').nth(3).click();
  await page.waitForSelector('.step-grid .cell');
  const before = await page.evaluate(() => window.mjolnir.mock.tracks[3].dsteps[1][2].on);
  await page.locator('.step-grid .cell[data-step="1"]').nth(2).click();
  await page.waitForFunction((b) => window.mjolnir.mock.tracks[3].dsteps[1][2].on !== b, before);
  await page.screenshot({ path: `${OUT}/steps.png` });

  // writing a beat by hand: drag paints a row, each hit is heard, ×2 copies the pattern after itself
  const hat = page.locator('.step-grid .cell[data-lane="4"]');
  const hatWas = await page.evaluate(() => window.mjolnir.mock.tracks[3].dsteps[0][4].on);
  const b0 = await hat.nth(0).boundingBox(), b7 = await hat.nth(7).boundingBox();
  await page.mouse.move(b0.x + 5, b0.y + 5);
  await page.mouse.down();
  await page.mouse.move(b7.x + 5, b7.y + 5, { steps: 12 });
  await page.mouse.up();
  await page.waitForFunction((w) => [0, 1, 2, 3, 4, 5, 6, 7].every((i) => window.mjolnir.mock.tracks[3].dsteps[i][4].on === !w), hatWas);
  if (!hatWas) assert.ok(await page.evaluate(() => window.mjolnir.mock.received.some((m) => (m[0] & 0xf0) === 0x90 && m[1] === 42)), 'hat preview note');
  await page.getByRole('button', { name: '×2' }).click();
  await page.waitForFunction(() => {
    const t = window.mjolnir.mock.tracks[3];
    return t.p[29] === 32 && document.querySelectorAll('.step-grid .cell[data-lane="0"]').length === 32
      && t.dsteps.slice(0, 16).every((st, i) => JSON.stringify(st) === JSON.stringify(t.dsteps[16 + i]));
  }, null, { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/steps-x2.png` });

  // a melody: a note, then a tie that holds it
  await page.locator('.track-btn').nth(0).click();
  await page.waitForSelector('.step-grid.roll .cell');
  const rest = await page.evaluate(() => {
    const st = window.mjolnir.mock.tracks[0].steps;
    for (let i = 1; i < 16; i++) if (st[i].time === 2 && st[i - 1].time === 0) return i;
    return -1;
  });
  assert.ok(rest > 0, 'the demo bass has a rest after a note');
  await page.getByRole('button', { name: '⁀ Ligar' }).click();
  await page.locator(`.step-grid .cell[data-step="${rest}"]`).first().click();
  await page.waitForFunction((i) => window.mjolnir.mock.tracks[0].steps[i].time === 1, rest);
  await page.getByRole('button', { name: '✏ Notas' }).click();
  const cell = page.locator(`.step-grid .cell[data-step="${rest}"]`).nth(3);
  const note = Number(await cell.getAttribute('data-note'));
  await cell.click();
  await page.waitForFunction(([i, n]) => window.mjolnir.mock.tracks[0].steps[i].notes.includes(n), [rest, note]);
  await page.screenshot({ path: `${OUT}/roll.png` });

  // learning mode: pointing at a knob explains it
  await page.getByRole('tab', { name: 'Sonido' }).click();
  await page.locator('.knob[data-help="p:ATK"]').first().hover();
  await page.waitForSelector('.help-tip:not([hidden])');
  assert.match(await page.locator('.help-tip').innerText(), /Ataque/);
  await page.screenshot({ path: `${OUT}/learn.png` });
  await page.mouse.move(5, 5);

  // the session: two loops in a row, launch the scene, record into the arrangement
  await page.getByRole('tab', { name: 'Sesión' }).click();
  await page.waitForSelector('.sess-grid');
  const cards = page.locator('.loop-card');
  for (let k = 0; k < 2; k++) {
    await page.locator('.track-btn').first().click().catch(() => {});
    await cards.nth(k).locator('button[title^="Añadir"]').click();
  }
  await page.waitForFunction(() => document.querySelectorAll('.sess-cell.full').length === 2);
  const clipsBefore = await page.evaluate(() => window.mjolnir.project.clips.length);
  await page.getByRole('button', { name: 'Grabar al arreglo' }).click();
  await page.locator('.sess-scene').first().click();
  await page.waitForSelector('.sess-cell.playing', { timeout: 5000 });
  await page.screenshot({ path: `${OUT}/session.png` });
  await sleep(240 / 122 * 1000 * 2 + 400);
  await page.getByRole('button', { name: 'Terminar grabación' }).click();
  await page.waitForFunction((n) => window.mjolnir.project.clips.length >= n + 2, clipsBefore);
  await page.getByRole('button', { name: 'Parar todo' }).click();
  assert.equal(await page.evaluate(() => window.mjolnir.session.running), false);
  await page.getByRole('tab', { name: 'Arreglo' }).click();

  // the tour runs from settings
  await page.locator('.settings-btn').click();
  await page.getByRole('button', { name: 'Ver el recorrido' }).click();
  await page.waitForSelector('.tour-card');
  await page.screenshot({ path: `${OUT}/tour.png` });
  for (let k = 0; k < 12 && await page.locator('.tour-card').count(); k++) await page.locator('.tour-card .primary').click();
  assert.equal(await page.locator('.tour-card').count(), 0);

  // a knob turned on the FM-1 is marked; "ir" opens its page and shows it
  await page.getByRole('tab', { name: 'Mezcla' }).click();
  await page.evaluate(() => window.mjolnir.mock.devTurn(0, 1, 90));          // track scope, ATK
  const chip = page.locator('.last-touched');
  await chip.waitFor();
  assert.match(await chip.innerText(), /ATK/);
  await chip.click();
  assert.equal(await page.locator('.tab.on').innerText(), 'Sonido');
  const marked = page.locator('.knob.touched');
  assert.equal(await marked.count(), 1);
  assert.equal(await marked.getAttribute('data-help'), 'p:ATK');
  assert.ok(await marked.isVisible());
  await page.evaluate(() => window.mjolnir.mock.devTurn(1, 1, 30));          // global scope, SWING
  await page.waitForFunction(() => document.querySelector('.knob.touched')?.dataset.help !== 'p:ATK');
  assert.match(await chip.innerText(), /SWING/);

  // the timeline plays
  await page.locator('.arr-toolbar .btn.big').click();
  await sleep(500);
  assert.ok(await page.evaluate(() => window.mjolnir.player.playing && window.mjolnir.player.time > 0.2));
  await page.keyboard.press('Space');
  await page.getByRole('tab', { name: 'Mezcla' }).click();
  await page.screenshot({ path: `${OUT}/main.png` });

  // export WAV then MP3
  for (const fmt of ['wav', 'mp3']) {
    await page.getByRole('button', { name: 'Exportar MP3' }).click();
    await page.locator('dialog select').first().selectOption(fmt);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: 'Exportar', exact: true }).click()]);
    const path = `${OUT}/export.${fmt}`;
    await dl.saveAs(path);
    const { statSync, readFileSync } = await import('node:fs');
    const size = statSync(path).size;
    assert.ok(size > 10000, `${fmt} too small: ${size}`);
    const head = readFileSync(path).subarray(0, 4);
    if (fmt === 'wav') assert.equal(head.toString('latin1'), 'RIFF');
    else assert.ok(head[0] === 0xff || head.toString('latin1', 0, 3) === 'ID3', 'mp3 header');
    console.log(`export ${fmt}: ${size} bytes`);
  }

  // persisted: reload, the project and its audio come back
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector('.clip');
  assert.equal(await page.locator('.loop-card').count(), 2);

  // phone layout
  await page.setViewportSize({ width: 412, height: 860 });
  await page.screenshot({ path: `${OUT}/phone-device.png` });
  await page.locator('.mobile-nav button', { hasText: 'Timeline' }).click();
  await page.screenshot({ path: `${OUT}/phone-timeline.png` });

  await browser.close();
  const real = errors.filter((e) => !/favicon/.test(e));
  assert.deepEqual(real, [], `console errors:\n${real.join('\n')}`);
  console.log('e2e: ok');
}

main().then(() => { server.kill(); }, (e) => { console.error(e); server.kill(); process.exit(1); });
