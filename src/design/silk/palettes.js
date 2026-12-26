// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.
// Every palette of both systems, as the one set of tokens Silk is drawn with.
// Plata (Kinu's neutral) is where it starts. A palette gives a paper, an ink
// and its bands; the rest is worked out here, so that a line can be seen and
// a word can be read in all of them.
import { SCHEMES, contrast, mixHex } from "./schemes.js";














// The three accents, each with one job: what the hand sets, what is on or
// sounding, and what something else is moving.
/** The accent: strong, and nothing else is. */
export const ORANGE = "#ff6d1f";
export const MINT = "#97dbab";
export const OBSIDIAN = "#8e76ec";

/**
 * The colours of things: channels, clips, people. Mint and obsidian are the
 * two they start from; the others keep their softness and only turn the hue
 * (OKLCH, lightness 0.75 to 0.87, chroma 0.085 to 0.12). They name; they never
 * say how much.
 */
const SOFT = { orange: "#f6af7e", mint: MINT, obsidian: OBSIDIAN, honey: "#e9d487", sky: "#7bc5ef", rose: "#ee9abf", lilac: "#cc96e1", aqua: "#77cfd1" };
const FAMILY = Object.values(SOFT);


// lofisons/ui, tokens/kinu.tokens.json (0.3.1): base, face, ink, mute, screen and the signals
const KINU = {
  plata: { name: "Plata", base: "#0e0e0e", face: "#161616", ink: "#f6f6f6", mute: "#c1c1c1", screen: "#101012", tone: "", live: MINT, drift: OBSIDIAN, stop: "#e58c95", light: "#ffffff", bands: FAMILY },
  orchid: { name: "Orchid", base: "#161414", face: "#221f1f", ink: "#fbf3e9", mute: "#c7bcb5", screen: "#161211", tone: "#ffab8a", live: MINT, drift: OBSIDIAN, stop: "#e58c95", light: "#ffe3ca", bands: FAMILY },
  frosted: { name: "Frosted", base: "#13171c", face: "#1f242b", ink: "#edf5ff", mute: "#b6c2d1", screen: "#0e1318", tone: "#c4adf6", live: MINT, drift: OBSIDIAN, stop: "#e58c95", light: "#d7eaff", bands: FAMILY },
};

/** From `a` towards `b`, the first step that is seen against all of `over`. */
export function reach(a        , b        , over          , ratio        )         {
  for (let k = 0; k <= 1; k += 0.02) {
    const c = mixHex(a, b, k);
    if (over.every((o) => contrast(c, o) >= ratio)) return c;
  }
  return b;
}



const rgb = (c        ) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const apart = (a        , b        ) => Math.hypot(...rgb(a).map((x, i) => x - rgb(b)[i]));
function hue(c        )         {
  const [r, g, b] = rgb(c), top = Math.max(r, g, b), d = top - Math.min(r, g, b);
  if (!d) return 0;
  const h = top === r ? (g - b) / d : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
/** The band whose hue is nearest `want`, of those that cannot be taken for `taken`. */
export function nearest(bands          , want        , taken          )         {
  const far = (c        ) => { const d = Math.abs(hue(c) - want); return Math.min(d, 360 - d); };
  const clear = (c        ) => Math.min(...taken.map((t) => apart(c, t)));
  const free = bands.filter((c) => clear(c) >= 48);
  return free.length ? free.reduce((a, c) => (far(c) < far(a) ? c : a)) : bands.reduce((a, c) => (clear(c) > clear(a) ? c : a));
}

// ---- the channels' colours


const lab = (c        )      => {
  const [r, g, b] = rgb(c).map((x) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const unlab = ([L, A, B]     ) => {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return "#" + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((x) => Math.round(255 * Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))).toString(16).padStart(2, "0")).join("");
};
/** How different two colours look (OKLab). */
export const differ = (a        , b        ) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

const clear = (c        , of          ) => Math.min(...of.map((t) => differ(c, t)));
/** The same colour, as light or as dark as it takes to be seen on `plate` (3 : 1). */
export function seen(c        , plate        )         {
  const [L, a, b] = lab(c), way = lab(plate)[0] > 0.5 ? -0.01 : 0.01;
  let out = c;
  for (let l = L; l > 0 && l < 1 && contrast(out, plate) < 3; l += way) out = unlab([l, a, b]);
  return out;
}

/** The palette's own first, those that are free; then, each time, the one of the family, as it is or a shade away, that least resembles the ones there are. */
export function channels(own          , taken          , plate        , count = 8)           {
  const out           = [], shade = (c        , by        ) => { const [l, a, b] = lab(c); return unlab([l + by, a, b]); };
  const pool = [...FAMILY, ...FAMILY.map((c) => shade(c, -0.14)), ...FAMILY.map((c) => shade(c, 0.08))].map((c) => seen(c, plate));
  for (const c of own.map((c) => seen(c, plate))) if (clear(c, [...taken, ...out]) >= 0.055) out.push(c);
  while (out.length < count) out.push(pool.reduce((a, c) => (clear(c, [...taken, ...out]) > clear(a, [...taken, ...out]) ? c : a)));
  return out.slice(0, count);
}

// ---- the accent: one, and the person's

export const ACCENTS = [["naranja", "Naranja", ORANGE], ["plata", "Plata", ""], ["menta", "Menta", MINT], ["obsidiana", "Obsidiana", OBSIDIAN], ["miel", "Miel", SOFT.honey], ["cielo", "Cielo", SOFT.sky], ["rosa", "Rosa", SOFT.rose]]         ;


/** One could be taken for the other: they look alike, or are the same hue. */
function alike(a        , b        ) {
  const p = lab(a), q = lab(b), c = (l     ) => Math.hypot(l[1], l[2]), turn = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1]));
  return differ(a, b) < 0.075 || (c(p) > 0.05 && c(q) > 0.05 && Math.min(turn, 2 * Math.PI - turn) < 0.35);
}
/** What sounds and what moves by itself keep their colours, and step aside only for an accent that takes them. */
function accents(b      )           {
  const list                             = ACCENTS.map(([id, name, c]) => [id, name, c ? seen(c, b.plate) : mixHex(b.ink, b.plate, 0.22)]);
  if (b.tone) list.push(["propio", "El de la paleta", b.tone]);
  return list.map(([id, name, tone]) => {
    const free = (from          , but          ) => [from[0], ...from.slice(1).map((c) => seen(c, b.plate))].find((c) => !but.some((t) => alike(c, t))) ?? from[0];
    const live = free([b.live, MINT, SOFT.sky, SOFT.honey], [tone]);
    return { id, name, tone, live, drift: free([b.drift, OBSIDIAN, SOFT.rose, SOFT.sky, SOFT.orange], [tone, live]) };
  });
}

function finish(id        , name        , from                 , dark         , b      , bands          )          {
  const over = [b.ground, b.plate, b.cap];
  // what an accent is unless somebody chooses
  const list = accents(b), first = list[0];
  const tokens                         = {
    ...b,
    tone: first.tone,
    live: first.live,
    drift: first.drift,
    soft: reach(b.soft, b.ink, over, 4.5),
    // the outline at rest: as quiet as it can be and still be a line (3 : 1)
    edge: reach(mixHex(b.cap, b.ink, 0.2), b.ink, over, 3),
    hair: mixHex(b.plate, b.ink, 0.16),
    // the line where a finger or a pointer is
    awake: b.ink,
  };
  return { id, name, from, dark, tokens, bands, channels: channels(bands, [b.stop, ...(from === "Kinu" ? [] : [first.live, first.drift])], b.plate), accents: list };
}

export const PALETTES            = [
  ...Object.entries(KINU).map(([id, k]) =>
    finish(
      id,
      k.name,
      "Kinu",
      true,
      { ground: k.base, plate: k.face, well: k.screen, cap: mixHex(k.face, k.light, 0.09), ink: k.ink, soft: k.mute, side: mixHex(k.base, "#000000", 0.45), tone: k.tone, live: k.live, drift: k.drift, stop: k.stop },
      k.bands,
    ),
  ),
  ...Object.entries(SCHEMES).flatMap(([id, s]) =>
    (["light", "dark", "amoled"]         ).flatMap((mode) => {
      const c = s[mode];
      if (!c) return [];
      const dark = mode !== "light";
      const live = nearest(c.bands, 140, [c.reg]), drift = nearest(c.bands, 265, [c.reg, live]);
      const many = [s.light, s.dark, s.amoled].filter(Boolean).length > 1;
      const word = { light: "claro", dark: "oscuro", amoled: "AMOLED" }[mode];
      return [
        finish(
          many ? `${id}-${mode}` : id,
          many ? `${s.label} ${word}` : s.label,
          "lofisounds",
          dark,
          {
            ground: c.paper,
            plate: dark ? mixHex(c.paper, c.ink, 0.035) : c.paper,
            well: dark ? mixHex(c.paper, "#000000", 0.22) : mixHex(c.paper, c.ink, 0.07),
            cap: dark ? mixHex(c.paper, c.ink, 0.1) : mixHex(c.paper, "#ffffff", 0.4),
            ink: c.ink,
            soft: mixHex(c.ink, c.paper, 0.28),
            side: dark ? mixHex(c.paper, "#000000", 0.5) : mixHex(c.ink, c.paper, 0.12),
            tone: c.reg,
            live,
            drift,
            stop: c.bands[4],
          },
          c.bands,
        ),
      ];
    }),
  ),
];

// ---- one made by a person: three colours, and the rest is worked out


/** The whole palette three colours make. They are used as they were chosen; `reads` says whether they can be told apart. */
export function tinted({ paper, ink, tone }      , name = "La tuya")          {
  const dark = lab(paper)[0] < lab(ink)[0], plate = dark ? mixHex(paper, ink, 0.035) : paper, of = (c        ) => seen(c, plate);
  const p = finish("propia", name, "Kinu", dark, {
    ground: paper, plate, well: dark ? mixHex(paper, "#000000", 0.22) : mixHex(paper, ink, 0.07), cap: dark ? mixHex(paper, ink, 0.1) : mixHex(paper, "#ffffff", 0.4),
    ink, soft: mixHex(ink, paper, 0.24), side: dark ? mixHex(paper, "#000000", 0.5) : mixHex(ink, paper, 0.12), tone, live: of(MINT), drift: of(OBSIDIAN), stop: of("#e58c95"),
  }, FAMILY.map(of));
  const own = p.accents.find((a) => a.id === "propio") ;
  return { ...p, tokens: { ...p.tokens, tone: own.tone, live: own.live, drift: own.drift }, accents: [own, ...p.accents.filter((a) => a !== own)] };
}
/** How well the ink and the accent are seen on the paper, as WCAG counts it: words need 4.5, a mark needs 3. */
export const reads = ({ paper, ink, tone }      ) => { const i = contrast(ink, paper), t = contrast(tone, paper); return { ink: i, tone: t, words: i >= 4.5, marks: t >= 3 }; };
/** The same three, with what could not be seen taken as far as it needs and no further. */
export function mended(t      )       {
  const far = contrast("#ffffff", t.paper) > contrast("#000000", t.paper) ? "#ffffff" : "#000000", go = (c        , ratio        ) => (contrast(c, t.paper) >= ratio ? c : reach(c, far, [t.paper], ratio));
  return { paper: t.paper, ink: go(t.ink, 4.5), tone: go(t.tone, 3) };
}
