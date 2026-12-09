// SPDX-License-Identifier: GPL-3.0-only
// A scope's arithmetic: where the picture starts (a rising zero crossing, so it holds still) and where a sample lands.

export const SCOPE = {

  exposure: 0.22,

  dots: 8,

  gain: 1.6,

  reach: 0.42,

  gap: 0.17,

  light: 0.35,

  line: 2,

  register: 2.5,
};

export function trace(s, w, h, gain = SCOPE.gain) {
  const n = s.length;
  if (n < 2) return [];
  const from = trigger(s);
  const span = Math.floor(n / 2);
  const out = [];
  for (let i = 0; i <= span; i++) out.push([(i / span) * w, sampleY(s[Math.min(n - 1, from + i)], h, gain)]);
  return out;
}

export function trigger(s) {
  const half = s.length / 2;
  for (let i = 1; i < half; i++) if (s[i - 1] <= 0 && s[i] > 0) return i;
  return 0;
}

export function sampleY(v, h, gain = SCOPE.gain) {
  const x = Number.isFinite(v) ? v * gain : 0;
  return h / 2 - Math.max(-1, Math.min(1, x)) * h * SCOPE.reach;
}

export const grainsPer = (w, span) => Math.max(1, Math.round(w / Math.max(1, span)) + 1);

export const grain = (r) => (r < SCOPE.gap ? null : SCOPE.light + (1 - SCOPE.light) * r);

export function sand(seed = 1) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
