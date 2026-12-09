import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { trimSilence } from '../src/audio/input.js';
import { normalizePeak } from '../src/audio/export.js';
import { encodeWav, floatToInt16 } from '../src/audio/wav.js';

test('a song\'s recording loses the silence before and after, with a little air', () => {
  const sr = 1000;
  const l = new Float32Array(3000), r = new Float32Array(3000);
  for (let i = 1000; i < 2000; i++) l[i] = 0.5;
  const out = trimSilence({ channels: [l, r], sampleRate: sr }, { pad: 0.05 });
  assert.equal(out.channels[0].length, 1000 + 2 * 50);
  assert.equal(out.channels[0][50], 0.5);
  assert.equal(out.channels[1].length, out.channels[0].length);
  assert.equal(trimSilence({ channels: [new Float32Array(10), new Float32Array(10)], sampleRate: sr }).channels[0].length, 0);
});

test('a recording that clipped is turned down under the ceiling; a quiet one is left alone', () => {
  const loud = normalizePeak({ channels: [Float32Array.from([0, 2, -1]), Float32Array.from([1, 0, 0])], sampleRate: 48000 }, 0.98);
  assert.equal(loud.peak, 2);
  assert.ok(Math.abs(loud.channels[0][1] - 0.98) < 1e-6);
  assert.ok(Math.abs(loud.channels[0][2] + 0.49) < 1e-6);
  const quiet = normalizePeak({ channels: [Float32Array.from([0.5]), Float32Array.from([0.25])], sampleRate: 48000 });
  assert.equal(quiet.channels[0][0], 0.5);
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
