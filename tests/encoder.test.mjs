import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encoder, knob, DETENTS } from '../src/design/core/geometry.js';

const angleOf = (c, [x, y]) => ((Math.atan2(y - c, x - c) * 180) / Math.PI + 90 + 360) % 360;

test('an encoder has a tick for every click, all the way round, its quarters long', () => {
  const e = encoder(48, 0);
  assert.equal(DETENTS, 24);
  assert.equal(e.ticks.length, 24);
  assert.deepEqual(e.ticks.map((t) => Math.round(angleOf(24, t.to))).slice(0, 3), [0, 15, 30]);
  assert.equal(e.ticks.filter((t) => t.long).length, 4);
  assert.equal(encoder(32, 0).ticks.length, 4, 'a small one keeps its quarters');
});

test("an encoder's cap is a knob's, and it has no travel", () => {
  const e = encoder(56, 0), k = knob(56, 0);
  assert.deepEqual(e.ring, k.ring);
  assert.equal(e.shade, k.shade);
  assert.equal('travel' in e, false);
});

test('the needle turns 15° a click and wraps past a whole turn', () => {
  assert.equal(Math.round(angleOf(24, encoder(48, 0).needle.to)), 0);
  assert.equal(Math.round(angleOf(24, encoder(48, 6).needle.to)), 90);
  assert.equal(Math.round(angleOf(24, encoder(48, -6).needle.to)), 270);
  assert.deepEqual(encoder(48, 25).needle, encoder(48, 1).needle);
});
