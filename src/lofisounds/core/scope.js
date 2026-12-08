/* lofisounds 1.4.0 · lofisounds/core/scope.ts · copied by tools/lofisounds.mjs: ours to edit, anything not m-jolnir's alone goes back to lofisounds first */
// A scope's arithmetic, framework-free: where the picture starts (a rising
// zero crossing, so it holds still), where a sample lands, and the sand's
// grains. And a live signal's contract: an engine pushes, a scope paints.

/** A live signal, outside any framework's reactivity: the last samples heard, −1 … 1. */
                          
                                       
                                                  
  

/** Mjolnir's screen, in numbers. */
export const SCOPE = {
  /** how much of each frame stays: the long exposure */
  exposure: 0.22,
  /** the zero line's dots, every so many px */
  dots: 8,
  /** the signal is drawn this much louder, then held to the screen */
  gain: 1.6,
  /** the share of half the height a full-scale sample reaches */
  reach: 0.42,
  /** a grain falls out below this draw (about one in six) */
  gap: 0.17,
  /** the lightest grain */
  light: 0.35,
}         ;

/**
 * Where to start drawing: the first rising zero crossing in the first half
 * of the samples (the trigger), so each frame shows the same phase; 0 if
 * there is none. The picture is the half that follows it.
 */
export function trigger(s                   )         {
  const half = s.length / 2;
  for (let i = 1; i < half; i++) if (s[i - 1] <= 0 && s[i] > 0) return i;
  return 0;
}

/** Where a sample lands, from the top of a screen `h` high: louder by the gain, held to the screen. */
export function sampleY(v        , h        , gain         = SCOPE.gain)         {
  const x = Number.isFinite(v) ? v * gain : 0;
  return h / 2 - Math.max(-1, Math.min(1, x)) * h * SCOPE.reach;
}

/** How many grains between two samples, so the sand is unbroken across `w` px. */
export const grainsPer = (w        , span        ) => Math.max(1, Math.round(w / Math.max(1, span)) + 1);

/** A grain's weight from a draw in 0..1: null if it falls out, else its alpha (0.35 … 1). */
export const grain = (r        )                => (r < SCOPE.gap ? null : SCOPE.light + (1 - SCOPE.light) * r);

/** The sand's draws: a small seeded generator (Mjolnir's), the same grains every time from a seed. */
export function sand(seed = 1)               {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- the ring (1.4)
// The same screen bent round a closed shape (a squircle, a disc): the zero
// line runs a little outside the shape's edge, each grain is pushed along the
// edge's own normal by its sample, and the picture closes on itself.

/** The ring, in numbers. Its units are those of a shape whose edge is 1 from its centre. */
export const RING = {
  /** the zero line, from the centre: a little outside the shape */
  radius: 1.12,
  /** how far a full-scale sample pushes a grain off the zero line, outwards */
  push: 0.13,
  /** inwards it goes only this share as far: the ring never eats into the shape it runs round, so a circle stays a circle */
  inward: 0.3,
  /** the share of the way round over which the end turns into the start */
  fold: 0.2,
  /** the samples one picture shows: half of a scope of 512 */
  span: 256,
  /** the zero line's dots, a little fainter than the sand */
  ruler: 0.32,
  /** where the hand starts: from the right, a turn this far round (top left) */
  start: 0.62,
  /** how long it takes a hand to draw it in, ms */
  draw: 950,
}         ;

/** A closed edge: its points, the length along it up to each, and all round. */
                                                                                                

/** A closed edge from its points (not repeated at the end): its lengths, and which way it runs. */
export function rim(points                    )      {
  const n = points.length;
  const along = [0];
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[(i + 1) % n];
    along.push(along[i] + Math.hypot(bx - ax, by - ay));
    area += ax * by - bx * ay;
  }
  return { points, along, around: along[n] || 1, turn: area >= 0 ? 1 : -1 };
}

/** A squircle's edge (|x|^p + |y|^p = 1; 3.4 is a little rounder than an app icon's), from the start, every way round. */
export function squircleRim(n = 360, p = 3.4, start         = RING.start)      {
  const pts                     = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n + start) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pts.push([Math.sign(c) * Math.abs(c) ** (2 / p), Math.sign(s) * Math.abs(s) ** (2 / p)]);
  }
  return rim(pts);
}

/** A circle's edge, from the start. */
export const circleRim = (n = 360, start         = RING.start)      => squircleRim(n, 2, start);

/** Where on the edge, `u` of the way round (any number: it wraps), and its outward normal: [x, y, nx, ny]. */
export function rimAt(r     , u        )                                   {
  const n = r.points.length;
  const want = (((u % 1) + 1) % 1) * r.around;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (r.along[mid] <= want) lo = mid;
    else hi = mid;
  }
  const [ax, ay] = r.points[lo];
  const [bx, by] = r.points[(lo + 1) % n];
  const f = (want - r.along[lo]) / (r.along[lo + 1] - r.along[lo] || 1);
  const tx = bx - ax;
  const ty = by - ay;
  const d = Math.hypot(tx, ty) || 1;
  // perpendicular to the edge, turned outwards whichever way the edge runs
  return [ax + tx * f, ay + ty * f, (r.turn * ty) / d, (-r.turn * tx) / d];
}

/** A sample between samples, by a straight line. */
export function sampleAt(s                   , j        )         {
  const n = s.length;
  if (!n) return 0;
  const i = Math.max(0, Math.min(n - 1, Math.floor(j)));
  const a = s[i];
  const b = s[Math.min(n - 1, i + 1)];
  const v = a + (b - a) * (j - Math.floor(j));
  return Number.isFinite(v) ? v : 0;
}

/**
 * Where a ring's picture starts: the first rising zero crossing after the
 * stretch its end folds into (so there is signal there) and in the first half.
 */
export function ringTrigger(s                   , span         = RING.span, fold         = RING.fold)         {
  const tail = Math.ceil(fold * span) + 1;
  for (let i = tail + 1; i < s.length / 2; i++) if (s[i - 1] <= 0 && s[i] > 0) return i;
  return Math.min(tail, Math.max(0, s.length - span - 1));
}

/**
 * The sample at `u` of the way round (0 … 1) a ring that closes on itself:
 * over its last `fold` the picture turns, smoothly, into the samples just
 * before its start, so at 1 it is exactly what it was at 0.
 */
export function ringSample(s                   , from        , u        , span         = RING.span, fold         = RING.fold)         {
  const v = sampleAt(s, from + u * span);
  let m = fold > 0 ? (u - (1 - fold)) / fold : 0;
  if (m <= 0) return v;
  m = Math.min(1, m);
  m = m * m * (3 - 2 * m);
  return v * (1 - m) + sampleAt(s, from + (u - 1) * span) * m;
}

/**
 * How far out from the zero line a sample pushes its grain: louder by the
 * gain, held to the push; inwards only `inward` as far, so the lowest grain
 * stays outside the shape's edge (1.12 − 0.3 × 0.13 ≈ 1.08: the shape keeps
 * its outline).
 */
export const ringPush = (v        , gain         = SCOPE.gain, push         = RING.push, inward         = RING.inward)         => {
  const x = Math.max(-1, Math.min(1, (Number.isFinite(v) ? v : 0) * gain)) * push;
  return x < 0 ? x * inward : x;
};
