import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, bandHue, bandOf, bandShift, bandStyle, nextHue, hueOfColor } from '../src/model/bands.js';
import { createProject, normalizeProject, addLane, trackLane } from '../src/model/project.js';

test('the n-th thing made takes the n-th band, round and round', () => {
  assert.equal(bandHue(0), BANDS[0].hue);
  assert.equal(bandHue(BANDS.length), BANDS[0].hue);
  assert.equal(bandHue(-1), BANDS.at(-1).hue);
});

test('every band has a hue of its own, so a thing\'s hue says which band it is', () => {
  assert.equal(new Set(BANDS.map((b) => Math.round(b.hue))).size, BANDS.length);
  for (const b of BANDS) assert.equal(bandOf(b.hue), b);
});

test('another colour is the next band, and a hue from before the bands goes to the nearest', () => {
  assert.equal(nextHue(BANDS[0].hue), BANDS[1].hue);
  assert.equal(nextHue(BANDS.at(-1).hue), BANDS[0].hue);
  assert.equal(nextHue(95), BANDS.find((b) => b.name === 'yellow').hue);
});

test('the hammer\'s yellow is drawn lighter than the violet; a hue that is no band moves nothing', () => {
  const yellow = bandShift(BANDS.find((b) => b.name === 'yellow').hue);
  const violet = bandShift(BANDS.find((b) => b.name === 'violet').hue);
  assert.ok(yellow.dl > 0 && violet.dl < 0);
  assert.deepEqual(bandShift(200), { dl: 0, k: 1 });
  assert.equal(bandStyle(200)['--hue'], 200);
});

test('the FM-1 tracks are the first four bands; DRUMS is the icon\'s yellow', () => {
  const p = createProject();
  assert.deepEqual([0, 1, 2, 3].map((t) => trackLane(p, t).hue), BANDS.slice(0, 4).map((b) => b.hue));
  assert.equal(trackLane(p, 3).hue, BANDS.find((b) => b.name === 'yellow').hue);
  const layer = addLane(p, 'Mezcla');
  assert.equal(layer.hue, BANDS[4].hue);
});

test('a lane from before the bands keeps its colour as the nearest band', () => {
  assert.equal(hueOfColor('#73d13d'), BANDS.find((b) => b.name === 'green').hue);
  const old = createProject();
  for (const l of old.lanes) { delete l.hue; l.color = '#ff85c0'; }
  const p = normalizeProject(JSON.parse(JSON.stringify(old)));
  // the FM-1's tracks take their own bands; a layer keeps the colour it had
  assert.equal(trackLane(p, 0).hue, BANDS[0].hue);
  const q = createProject();
  const layer = addLane(q, 'Capa');
  delete layer.hue; layer.color = '#ff85c0';
  assert.equal(normalizeProject(JSON.parse(JSON.stringify(q))).lanes.at(-1).hue, BANDS.find((b) => b.name === 'pink').hue);
});
