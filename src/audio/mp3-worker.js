// SPDX-License-Identifier: GPL-3.0-only
// MP3 encoding off the main thread, with LAME (lamejs, LGPL-3.0, vendor/lame.min.js). A classic worker:
// message {left: Float32Array, right: Float32Array, sampleRate, kbps} → progress messages, then {done, parts}.
/* global importScripts, lamejs */
importScripts('../../vendor/lame.min.js');

function toInt16(f) {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function encodeMp3(left, right, sampleRate, kbps, onProgress) {
  const enc = new lamejs.Mp3Encoder(2, sampleRate, kbps);
  const L = toInt16(left), R = toInt16(right);
  const parts = [];
  const BLOCK = 1152 * 16;
  for (let i = 0; i < L.length; i += BLOCK) {
    const out = enc.encodeBuffer(L.subarray(i, i + BLOCK), R.subarray(i, i + BLOCK));
    if (out.length) parts.push(new Uint8Array(out));
    if (onProgress && (i / BLOCK) % 8 === 0) onProgress(i / L.length);
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return parts;
}

self.encodeMp3 = encodeMp3;

self.onmessage = (e) => {
  const { left, right, sampleRate, kbps = 192 } = e.data;
  try {
    const parts = encodeMp3(left, right, sampleRate, kbps, (x) => self.postMessage({ progress: x }));
    self.postMessage({ done: true, parts }, parts.map((p) => p.buffer));
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err) });
  }
};
