import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MidiFramer } from '../src/midi/framer.js';

// Android hands MIDI over as a byte stream in arbitrary chunks; Web MIDI (what the app expects) hands over
// whole messages. The framer turns one into the other.
function collect() {
  const out = [];
  const f = new MidiFramer((data, t) => out.push([[...data], t]));
  return { f, out };
}

test('a whole message in one chunk', () => {
  const { f, out } = collect();
  f.push([0x90, 60, 100], 5);
  assert.deepEqual(out, [[[0x90, 60, 100], 5]]);
});

test('several messages in one chunk, and one message over several chunks', () => {
  const { f, out } = collect();
  f.push([0xb0, 7, 100, 0xc0, 3, 0x80], 1);
  f.push([60], 2);
  f.push([0], 3);
  assert.deepEqual(out.map((m) => m[0]), [[0xb0, 7, 100], [0xc0, 3], [0x80, 60, 0]]);
  assert.equal(out[2][1], 3);                  // a message is stamped when it is complete
});

test('a SysEx split over chunks comes out whole', () => {
  const { f, out } = collect();
  f.push([0xf0, 0x7d, 0x46], 1);
  f.push([0x4c, 1, 2, 3], 2);
  f.push([4, 0xf7, 0x90, 1, 2], 3);
  assert.deepEqual(out.map((m) => m[0]), [[0xf0, 0x7d, 0x46, 0x4c, 1, 2, 3, 4, 0xf7], [0x90, 1, 2]]);
});

test('real-time bytes (the clock) pass at once, even inside a SysEx', () => {
  const { f, out } = collect();
  f.push([0xf0, 1, 0xf8, 2], 1);
  f.push([0xf8, 0xf7], 2);
  assert.deepEqual(out.map((m) => m[0]), [[0xf8], [0xf8], [0xf0, 1, 2, 0xf7]]);
});

test('running status', () => {
  const { f, out } = collect();
  f.push([0x90, 60, 100, 62, 100, 64], 1);
  f.push([0], 2);
  assert.deepEqual(out.map((m) => m[0]), [[0x90, 60, 100], [0x90, 62, 100], [0x90, 64, 0]]);
});

test('junk is dropped: data with no status, a SysEx cut by another status', () => {
  const { f, out } = collect();
  f.push([1, 2, 0xf0, 5, 6, 0x90, 1, 2], 1);
  assert.deepEqual(out.map((m) => m[0]), [[0x90, 1, 2]]);
});

test('system common messages, and running status ends after them', () => {
  const { f, out } = collect();
  f.push([0xf2, 1, 2, 0xf6, 0xfa, 0xfc], 1);
  f.push([0x90, 1, 2, 0xf3, 4, 5], 2);    // the 5 has no running status left after F3
  assert.deepEqual(out.map((m) => m[0]), [[0xf2, 1, 2], [0xf6], [0xfa], [0xfc], [0x90, 1, 2], [0xf3, 4]]);
});

test('a runaway SysEx is cut off instead of growing forever', () => {
  const { f, out } = collect();
  f.push([0xf0, ...new Array(70000).fill(1)], 1);
  f.push([0xf7, 0x90, 1, 2], 2);
  assert.deepEqual(out.map((m) => m[0]), [[0x90, 1, 2]]);
});
