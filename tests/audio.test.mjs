import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { FrameRing } from '../src/audio/ring.js';
import { BarClock } from '../src/sync/barclock.js';
import { encodeWav, floatToInt16 } from '../src/audio/wav.js';

test('ring: writes, wraps, reads exact ranges', () => {
  const r = new FrameRing(1000);
  const ramp = (from, n) => Float32Array.from({ length: n }, (_, i) => (from + i) / 10000);
  for (let f = 0; f < 3000; f += 256) r.write(f, ramp(f, 256), ramp(f, 256));
  assert.equal(r.end, 3072);
  assert.equal(r.begin, 2072);
  assert.equal(r.read(100, 10), null);                     // gone
  const [l] = r.read(2300, 700);
  assert.ok(Math.abs(l[0] - 0.23) < 1e-6);
  assert.ok(Math.abs(l[699] - 0.2999) < 1e-6);
  assert.equal(r.read(3000, 100), null);                   // not yet
});

test('ring: a dropped chunk reads as silence', () => {
  const r = new FrameRing(100);
  r.write(0, new Float32Array(10).fill(1), new Float32Array(10).fill(1));
  r.write(20, new Float32Array(10).fill(1), new Float32Array(10).fill(1));
  const [l] = r.read(5, 20);
  assert.deepEqual(Array.from(l.slice(0, 5)), [1, 1, 1, 1, 1]);
  assert.deepEqual(Array.from(l.slice(5, 15)), new Array(10).fill(0));
});

test('bar clock: MIDI clock gives exact bars and tempo', () => {
  const c = new BarClock();
  c.setTempo(90);
  const tick = 60 / 120 / 24;                              // the device plays 120 BPM
  c.clockStart();
  for (let i = 0; i < 24 * 9; i++) c.clockTick(10 + i * tick);
  assert.equal(c.source, 'clock');
  assert.ok(Math.abs(c.barDur - 2) < 1e-6);
  assert.ok(Math.abs(c.lastBar(10 + 4.5) - 14) < 1e-6);
  assert.ok(Math.abs(c.nextBar(10 + 4.5) - 16) < 1e-6);
  c.setTempo(90);                                           // the clock wins
  assert.ok(Math.abs(c.barDur - 2) < 1e-6);
});

test('bar clock: LIVE estimates converge on the bar', () => {
  const c = new BarClock();
  c.setTempo(120);                                          // bar 2 s, 16th 0.125 s; bars start at t = 0.3 + 2k
  const divs = [2, 2, 2, 2];
  for (let k = 0; k < 40; k++) {
    const t = 1 + k * 0.137;
    const step = Math.floor(((t - 0.3) % 2) / 0.125);
    c.live(t + (Math.random() - 0.5) * 0.02, true, [{ step, len: 16 }, { step, len: 16 }, { step: 0, len: 3 }, { step, len: 16 }], divs);
  }
  const err = ((c.anchor - 0.3) % 2 + 2) % 2;
  assert.ok(Math.min(err, 2 - err) < 0.04, `anchor off by ${err}`);
});

test('wav: header and samples', () => {
  const l = Float32Array.from([0, 0.5, -1, 1]);
  const buf = encodeWav([l, l], 44100);
  const v = new DataView(buf);
  assert.equal(String.fromCharCode(...new Uint8Array(buf, 0, 4)), 'RIFF');
  assert.equal(v.getUint32(24, true), 44100);
  assert.equal(v.getUint16(22, true), 2);
  assert.equal(v.getUint32(40, true), 16);
  assert.equal(v.getInt16(44 + 4 * 2, true), -32768);
  assert.deepEqual(Array.from(floatToInt16(Float32Array.from([2, -2]))), [32767, -32768]);
});

test('mp3 worker encodes with the vendored LAME', () => {
  const ctx = { self: {}, console };
  ctx.self = ctx;
  ctx.importScripts = (p) => vm.runInContext(readFileSync(new URL(`../src/audio/${p}`, import.meta.url), 'utf8'), ctx);
  ctx.postMessage = () => {};
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../src/audio/mp3-worker.js', import.meta.url), 'utf8'), ctx);
  const n = 44100;
  const tone = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 44100) * 0.5);
  let progressed = 0;
  const parts = ctx.encodeMp3(tone, tone, 44100, 128, () => { progressed++; });
  const bytes = parts.reduce((m, p) => m + p.length, 0);
  assert.ok(bytes > 12000 && bytes < 24000, `1 s at 128 kbps = ${bytes} bytes`);
  assert.equal(parts[0][0], 0xff);                          // an MPEG frame sync
  assert.ok(progressed > 0);
});
