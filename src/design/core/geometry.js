// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir's drawing, as numbers: where a knob's ticks, ring, travel and needle go, how a keyboard lays out its keys.

export const SWEEP = 270;
export const START = -135;

const polar = (c, deg, r) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};

export function knob(size, fraction, anchor = 0) {
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  anchor = Number.isFinite(anchor) ? Math.min(1, Math.max(0, anchor)) : 0;
  const c = size / 2;

  const arc = c - 1.5;
  const fine = size >= 36;

  const t = Math.min(1, Math.max(0, (size - 36) / 20));
  const len = 2.5 + 1.5 * t;
  const r = arc - (fine ? 9.5 + 2 * t : 7);
  const at = (x) => START + SWEEP * x;

  const ticks = Array.from({ length: 11 }, (_, i) => {
    const long = i === 0 || i === 5 || i === 10;
    return { from: polar(c, at(i / 10), arc - (fine ? 3 + len : 4.5)), to: polar(c, at(i / 10), arc - (fine ? 3 : 2.5)), long };
  }).filter((t) => t.long || fine);
  const tick = fine ? Math.max(0.5, ((arc - 3 - len / 2) * 1.5 * Math.PI) / 180) : 1.5;
  const big = size >= 96;
  const [lo, hi] = f < anchor ? [f, anchor] : [anchor, f];
  let travel = "";
  if (hi - lo > 1e-4) {
    const [x0, y0] = polar(c, at(lo), arc);
    const [x1, y1] = polar(c, at(hi), arc);
    const large = (hi - lo) * SWEEP > 180 ? 1 : 0;
    travel = `M${x0.toFixed(2)} ${y0.toFixed(2)} A${arc} ${arc} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }

  const half = Math.acos(0.28) * (180 / Math.PI);
  const [sx0, sy0] = polar(c, 135 - half, r);
  const [sx1, sy1] = polar(c, 135 + half, r);
  const shade = `M${sx0.toFixed(2)} ${sy0.toFixed(2)} A${r} ${r} 0 0 1 ${sx1.toFixed(2)} ${sy1.toFixed(2)}Z`;
  return { size, ring: { c, r }, arc, shade, ticks, tick, needleW: big ? 3 : 2.5, shadow: big ? 3 : 2, travel, needle: { from: [c, c], to: polar(c, at(f), r - 2) }, needleUp: { from: [c, c], to: [c, c - r + 2] } };
}

export const knobSize = (asked, coarse) => (coarse ? Math.max(44, asked) : asked);

export function levelShare(db) {
  if (!Number.isFinite(db) || db <= -70) return 0;
  if (db > 0) return Math.min(1, 0.9 + (0.1 * db) / 6);
  const pct =
    db < -60 ? (db + 70) * 0.25 :
    db < -50 ? (db + 60) * 0.5 + 2.5 :
    db < -40 ? (db + 50) * 0.75 + 7.5 :
    db < -30 ? (db + 40) * 1.5 + 15 :
    db < -20 ? (db + 30) * 2 + 30 :
    (db + 20) * 2.5 + 50;
  return (0.9 * pct) / 100;
}

export const levelMarks = (dbs = [-40, -20, -12, -6, 0]) => dbs.map((db) => ({ db, share: levelShare(db) }));

export function dbTaper(k = 1, floor = -60) {
  const to = (db) => Math.sqrt(Math.pow(10, Math.max(floor, db) / 20) / k);
  const from = (p) => (p <= 0 ? floor : Math.max(floor, 20 * Math.log10(k * p * p)));
  const max = 20 * Math.log10(k);
  const lo = to(floor);
  return { scale: { to, from }, min: floor, max, unity: (to(0) - lo) / (to(max) - lo) };
}

export const dbText = (db, floor = -60) => (db <= floor ? "−∞" : `${db > 0.05 ? "+" : db < -0.05 ? "−" : ""}${Math.abs(db).toFixed(1)}`);

export const faderMarks = (taper, dbs = [0, -6, -12, -24, -48]) => {
  const lo = taper.scale.to(taper.min);
  const span = taper.scale.to(taper.max) - lo;
  return dbs.map((db) => ({ db, share: (taper.scale.to(db) - lo) / span, text: db <= taper.min ? "−∞" : db === 0 ? "0" : `${db > 0 ? "+" : "−"}${Math.abs(db)}` }));
};

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const isWhite = (p) => WHITE.includes(((p % 12) + 12) % 12);

export function keys(lo, hi) {
  const whites = [];
  for (let p = Math.round(lo); p <= Math.round(hi); p++) if (isWhite(p)) whites.push(p);
  const blacks = [];
  whites.forEach((p, i) => {
    if (i < whites.length - 1 && whites[i + 1] - p === 2) blacks.push({ pitch: p + 1, at: i + 1 });
  });
  return { whites, blacks };
}

export const keyboard = (low, octaves) => keys(low, low + octaves * 12);

export const tuning = (cents) => ({ share: 0.5 + Math.max(-50, Math.min(50, cents)) / 100, inTune: Math.abs(cents) <= 5 });

export const STAGE_SHARE = { attack: 0.22, hold: 0.14, decay: 0.22, plateau: 0.16, release: 0.26 };

export function envelopePoints(s, share = STAGE_SHARE) {
  const c = (n) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  const x1 = c(s.attack) * share.attack;
  const x2 = x1 + (s.hold === undefined ? 0 : c(s.hold) * share.hold);
  const x3 = x2 + c(s.decay) * share.decay;
  const x4 = x3 + share.plateau + (s.hold === undefined ? share.hold : 0);
  const x5 = x4 + c(s.release) * share.release;
  const pts = [
    { x: 0, y: 0 },
    { x: x1, y: 1 },
    ...(s.hold === undefined ? [] : [{ x: x2, y: 1 }]),
    { x: x3, y: c(s.sustain) },
    { x: x4, y: c(s.sustain) },
    { x: x5, y: 0 },
  ];
  return pts;
}

export function envelopeStages(pts, was, share = STAGE_SHARE) {
  const c = (n) => Math.min(1, Math.max(0, n));
  const held = was.hold !== undefined;
  const [, a, h, d, p, r] = held ? pts : [pts[0], pts[1], pts[1], pts[2], pts[3], pts[4]];
  const sustain = Math.abs(d.y - was.sustain) > 1e-9 ? d.y : p.y;

  const before = envelopePoints(was, share);
  const plateau = Math.abs(p.x - before[before.length - 2].x) > 1e-9;
  return {
    attack: c(a.x / share.attack),
    ...(held ? { hold: c((h.x - a.x) / share.hold) } : {}),
    decay: c((d.x - h.x) / share.decay),
    sustain: c(sustain),
    release: plateau ? c(was.release) : c((r.x - p.x) / share.release),
  };
}

export const plotX = (hz, lo = 20, hi = 20000) => Math.log(Math.max(lo, Math.min(hi, hz)) / lo) / Math.log(hi / lo);

export const plotY = (db, min = -24, max = 24) => (Math.max(min, Math.min(max, db)) - min) / (max - min);

export const plotHz = (share, lo = 20, hi = 20000) => lo * (hi / lo) ** Math.max(0, Math.min(1, share));

export const plotDb = (share, min = -24, max = 24) => min + Math.max(0, Math.min(1, share)) * (max - min);

export const PLOT_STEP = { octaves: 1 / 12, db: 0.5, q: 1.12, fine: { octaves: 1 / 48, db: 0.1, q: 1.03 } };

export function plot(db, w, h, { lo = 20, hi = 20000, min = -24, max = 24, n = 120, step = 12 } = {}) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const hz = lo * (hi / lo) ** (i / n);
    const y = h - plotY(db(hz), min, max) * h;
    d += `${i ? "L" : "M"}${((i / n) * w).toFixed(1)} ${y.toFixed(1)}`;
  }
  const decades = [];
  for (let hz = 100; hz < hi; hz *= 10) decades.push({ hz, x: plotX(hz, lo, hi) * w });
  const levels = [];
  for (let l = Math.ceil(min / step) * step; l <= max; l += step) levels.push({ db: l, y: h - plotY(l, min, max) * h, zero: l === 0 });
  return { path: d, decades, levels };
}

export function wavetable(frames, at, w, h, most = 12) {
  const n = frames.length;
  const pad = 10;
  const deepX = w * 0.08;
  const deepY = h * 0.2;
  const width = w - pad * 2 - deepX;
  const peak = frames.reduce((m, f) => f.reduce((mm, v) => Math.max(mm, Math.abs(v)), m), 0) || 1;
  const amp = (h - pad * 2 - deepY) / 2.1 / peak;
  const now = n ? Math.max(0, Math.min(n - 1, Math.round(at))) : 0;
  const place = (i) => {
    const d = n > 1 ? i / (n - 1) : 0;
    return { x: pad + d * deepX, y: pad + deepY * (1 - d) + amp * peak * 1.05, k: 1 - d * 0.12 };
  };
  const line = (i) => {
    const f = frames[i];
    const p = place(i);
    return f.map((v, k) => `${k ? "L" : "M"}${(p.x + (k / Math.max(1, f.length - 1)) * width * p.k).toFixed(1)} ${(p.y - v * amp * p.k).toFixed(1)}`).join("");
  };
  const every = Math.max(1, Math.ceil(n / most));
  const back = frames
    .map((_, i) => i)
    .filter((i) => i !== now && (i % every === 0 || i === n - 1))
    .reverse()
    .map((i) => {
      const far = n > 1 ? Math.abs(i - now) / (n - 1) : 0;

      return { path: line(i), opacity: +(i > now ? 0.4 - far * 0.25 : 0.12).toFixed(3) };
    });
  if (!n) return { back, front: "", area: "", zero: { x1: 0, x2: 0, y: h / 2 }, at: 0, count: 0 };
  const p = place(now);
  const end = p.x + width * p.k;
  const front = line(now);
  return { back, front, area: `${front}L${end.toFixed(1)} ${p.y.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}Z`, zero: { x1: p.x, x2: end, y: p.y }, at: now, count: n };
}

export function clock(seconds) {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export const positionShare = (seconds, length) =>
  length > 0 && Number.isFinite(seconds) ? Math.min(1, Math.max(0, seconds / length)) : 0;

export function clockText(seconds, tenths = true) {
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;

  const units = tenths ? Math.floor(t * 10 + 1e-6) : Math.floor(t + 1e-6);
  const whole = tenths ? Math.floor(units / 10) : units;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = `${String(s).padStart(2, "0")}${tenths ? `.${units % 10}` : ""}`;
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function barBeat(seconds, bpm, beatsPerBar = 4, downbeat = 0) {
  if (!(bpm > 0) || !Number.isFinite(seconds)) return "1.1";
  const beat = Math.max(0, Math.floor(((seconds - downbeat) * bpm) / 60 + 1e-6));
  return `${Math.floor(beat / beatsPerBar) + 1}.${(beat % beatsPerBar) + 1}`;
}

export const positionMarks = (times, duration) =>
  duration > 0 ? times.map((t) => t / duration).filter((s) => s > 0 && s < 1) : [];

export function transportLeds(s) {
  const recording = s.playing && s.armed && !s.countingIn;
  return {
    play: s.playing && !s.countingIn ? "go" : s.countingIn ? "armed" : "off",
    rec: !s.armed ? "off" : recording ? "rec" : "armed",
  };
}

export function position(bar, beat, seconds) {
  return { at: `${Math.max(0, bar) + 1}.${Math.max(0, beat) + 1}`, time: clock(seconds) };
}

export const reductionHeld = (taken, held, seconds = 1 / 60) => {
  const frames = Math.max(0, seconds) * 60;
  const next = Math.max(Math.max(0, taken), held * 0.94 ** frames - 0.02 * frames);
  return next < 0.05 ? 0 : next;
};

export const reductionShare = (db, range = 12) => Math.max(0, Math.min(1, db / range));

export const reductionMarks = (range = 12) => {
  const marks = [];
  for (let db = 0; db <= range; db += 6) marks.push({ db, share: db / range });
  return marks;
};

export function waveShape(peaks, h = 100, reach = 0.92) {
  const mid = h / 2;
  const amp = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * mid * reach;
  if (!peaks.length) return `M0 ${mid}Z`;
  let d = `M0 ${mid}`;
  peaks.forEach((v, i) => (d += `L${i + 0.5} ${(mid - amp(v)).toFixed(2)}`));
  d += `L${peaks.length} ${mid}`;
  for (let i = peaks.length - 1; i >= 0; i--) d += `L${i + 0.5} ${(mid + amp(peaks[i])).toFixed(2)}`;
  return `${d}Z`;
}

export const waveX = (at, seconds) => (seconds > 0 ? Math.max(0, Math.min(1, at / seconds)) : 0);
export const waveAt = (share, seconds) => Math.max(0, Math.min(1, share)) * seconds;

export function xyPad(x, y) {
  const share = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  return { x: share(x), y: share(y), cross: { across: share(x) * 100, down: (1 - share(y)) * 100 }, fill: { width: share(x) * 100, height: share(y) * 100 }, centre: 50 };
}
export const xyAt = (px, py, w, h) => ({
  x: w > 0 ? Math.max(0, Math.min(1, px / w)) : 0,
  y: h > 0 ? Math.max(0, Math.min(1, 1 - py / h)) : 0,
});

// An encoder (lofisounds 2.0.9): an endless knob, a knob's cap with a tick for each of its 24 clicks all the way
// round (the quarters long; a small one keeps only those) and no travel, its needle turned 15° a click.
export const DETENTS = 24;

export function encoder(size, clicks) {
  const k = knob(size, 0);
  const c = size / 2;
  const fine = size >= 36;
  const [inner, outer] = k.ticks.length
    ? [Math.hypot(k.ticks[0].from[0] - c, k.ticks[0].from[1] - c), Math.hypot(k.ticks[0].to[0] - c, k.ticks[0].to[1] - c)]
    : [c - 6, c - 3];
  const ticks = Array.from({ length: DETENTS }, (_, i) => {
    const deg = (360 / DETENTS) * i;
    return { from: polar(c, deg, inner), to: polar(c, deg, outer + 1.5), long: i % (DETENTS / 4) === 0 };
  }).filter((t) => t.long || fine);
  const turned = Number.isFinite(clicks) ? ((Math.round(clicks) % DETENTS) + DETENTS) % DETENTS : 0;
  return { size, ring: k.ring, shade: k.shade, ticks, tick: k.tick, needleW: k.needleW, shadow: k.shadow,
    needle: { from: [c, c], to: polar(c, (360 / DETENTS) * turned, k.ring.r - 2) } };
}
