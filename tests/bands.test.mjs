import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, bandHue, bandOf, bandShift, bandStyle, nextHue, hueOfColor } from '../src/model/bands.js';
import { trackHue, trackName } from '../src/ui/tracks.js';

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
  assert.deepEqual([0, 1, 2, 3].map(trackHue), BANDS.slice(0, 4).map((b) => b.hue));
  assert.equal(trackHue(3), BANDS.find((b) => b.name === 'yellow').hue);
  assert.deepEqual([0, 1, 2, 3].map(trackName), ['T1', 'T2', 'T3', 'DRUMS']);
});
