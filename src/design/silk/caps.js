// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.
// What Silk's round parts are drawn from: numbers and SVG paths, all pointing
// up, round `c`.


/** The point `r` from the centre, `turn` degrees from the top. */
export const at = (c        , turn        , r        )    => {
  const a = ((turn - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
const n = (x        ) => x.toFixed(2);

/** An amplifier's skirt: `lobes` round fingers, their tips at `r`. */
export function skirt(c        , r        , lobes = 12, depth = 0.09)         {
  const N = lobes * 8;
  const pts = Array.from({ length: N }, (_, i) => at(c, (360 * i) / N, r * (1 - (depth * (1 - Math.cos((2 * Math.PI * i) / 8))) / 2)));
  return "M" + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L") + "Z";
}

/** A chicken head: a body `r` round and a beak that reaches `tip`. */
export function beak(c        , r        , tip        )         {
  // the beak leaves the body along its tangents, so its two sides are straight
  const open = (Math.acos(r / tip) * 180) / Math.PI;
  const [ax, ay] = at(c, open, r), [bx, by] = at(c, -open, r), w = tip * 0.05;
  return `M${n(ax)} ${n(ay)}A${n(r)} ${n(r)} 0 1 1 ${n(bx)} ${n(by)}L${n(c - w)} ${n(c - tip)}H${n(c + w)}Z`;
}

/** Where the k-th of `count` positions stands, in degrees from the top, over `sweep`. */
export const place = (k        , count        , sweep = 270) => (count < 2 ? 0 : -sweep / 2 + (sweep * k) / (count - 1));

/**
 * A detent under the hand: `x` in positions, anywhere. The part is at the
 * nearest one and leans a little towards the hand, less the nearer it is to
 * letting go, so a click is felt before it comes.
 */
export function lean(x        , count        , give = 0.3)                                {
  const held = Math.min(count - 1, Math.max(0, Math.round(x)));
  const off = Math.max(-0.5, Math.min(0.5, x - held));
  return { at: held, drawn: held + give * Math.sin(off * Math.PI) * 0.5 };
}

/** A share of the travel as degrees from the top. */
export const deg = (share        ) => -135 + 270 * share;

export function arc(c        , r        , a        , b        )         {
  if (Math.abs(b - a) < 0.05) return "";
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const [x0, y0] = at(c, lo, r), [x1, y1] = at(c, hi, r);
  return `M${n(x0)} ${n(y0)}A${r} ${r} 0 ${hi - lo > 180 ? 1 : 0} 1 ${n(x1)} ${n(y1)}`;
}
const ray = (c        , turn        , from        , to        )       => [...at(c, turn, from), ...at(c, turn, to)];


/** A knob `S` px across. Only the needle and the teeth turn: the light stays where it is. */
export function dial(S        , finish         = "teeth") {
  const big = S > 90, c = S / 2, r = c * 0.62, rest = big ? 6 : 4, marks = S < 50 ? 10 : 30;
  const tooth = finish === "teeth" ? (big ? 6 : S > 50 ? 3.5 : 2) : 1, count = big ? 60 : S > 50 ? 32 : 20, inner = r - tooth - 2;
  const hatch         = [], lathe           = [];
  if (finish === "teeth" || finish === "rubber")
    for (let d = inner * 0.28; d < inner; d += big ? 5 : 3.5) {
      const half = Math.sqrt(inner * inner - d * d), k = Math.SQRT1_2;
      hatch.push([c + (d - half) * k, c + (d + half) * k, c + (d + half) * k, c + (d - half) * k]);
    }
  if (finish === "satin") for (let q = inner; q > inner * 0.2; q -= big ? 4.5 : 3) for (const a of [20, 200]) lathe.push(arc(c, q, a, a + 62));
  return {
    S, c, r, rest, hatch, lathe,
    /** How thick the needle is. */
    width: big ? 5 : 3,
    ticks: Array.from({ length: marks + 1 }, (_, i) => ({ long: i % 5 === 0, line: ray(c, deg(i / marks), c * (i % 5 === 0 ? 0.91 : 0.95), c) })),
    teeth: finish === "teeth" ? Array.from({ length: count }, (_, i) => ray(c, (360 / count) * i, r - 1, r - tooth)) : [],
    needle: [c, c - r + tooth + 2, c, c - r * (finish === "rubber" ? 0.5 : S > 50 ? 0.12 : 0)]        ,
    dot: { cx: c, cy: c - r * 0.6, r: Math.max(2, S * 0.035) },
    groove: arc(c, c * 0.82, -135, 135),
    travel: (from        , to        ) => arc(c, c * 0.82, deg(from), deg(to)),
    /** The side that shows under the cap when it stands `z` px high. */
    foot: (z        ) => `M${c - r} ${c + rest - z}V${c + rest}A${r} ${r} 0 0 0 ${c + r} ${c + rest}V${c + rest - z}A${r} ${r} 0 0 1 ${c - r} ${c + rest - z}Z`,
  };
}


/** A selector `S` px across, with a place for each of its names. */
export function head(S        , kind      , count        , sweep        ) {
  const c = S / 2, r = c * 0.46, out = c - 13;
  const tip = kind === "beak" ? r * 1.2 : r - (kind === "studio" ? 8 : 3), tail = kind === "beak" ? r * 0.35 : r * (kind === "amp" ? 0.66 : 0.3);
  return {
    S, c, r, rest: 5,
    /** The cap's outline; a studio's is a circle. */
    shape: kind === "amp" ? skirt(c, r) : kind === "beak" ? beak(c, r * 0.72, r * 1.28) : null,
    hub: kind === "amp" ? r * 0.6 : 0,
    teeth: kind === "studio" ? Array.from({ length: 44 }, (_, k) => ray(c, (360 / 44) * k, r - 1, r - 5)) : [],
    needle: [c, c - tip, c, c - tail]        ,
    places: Array.from({ length: count }, (_, k) => ({ at: at(c, place(k, count, sweep), out), line: ray(c, place(k, count, sweep), out - 11, out - 17) })),
  };
}
