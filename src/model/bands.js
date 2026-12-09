// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir's bands: the colours a thing of its own can have (a track, a section). lofisounds' convention
// (templates/shared/bands.ts there, docs/08-design-system.md): the interface is two inks and a paper, and colour
// means "this thing". Since 2.0 every lofisons app prints from the same nine flat inks, measured in OKLCH
// (l, c, h); m-jolnir takes them in the order its board gives the FM-1's tracks: T1 red, T2 green, T3 lilac,
// DRUMS yellow (the hammer's), then the rest. A thing keeps its colour as a hue; a band is a hue with how light
// and how strong it is printed. Set bandStyle(hue) on an element: what is inside reads --tone, --tone-ink and
// --tone-fill (src/lofisounds/colors.css).

export const BANDS = [
  { name: 'red', hue: 34, l: 0.67, c: 0.21 },
  { name: 'green', hue: 158, l: 0.66, c: 0.15 },
  { name: 'lilac', hue: 322, l: 0.8, c: 0.1 },
  { name: 'yellow', hue: 92, l: 0.87, c: 0.16 },      // the hammer's
  { name: 'sky', hue: 248, l: 0.71, c: 0.14 },
  { name: 'orange', hue: 50, l: 0.72, c: 0.18 },
  { name: 'cobalt', hue: 262, l: 0.53, c: 0.2 },
  { name: 'violet', hue: 299, l: 0.65, c: 0.17 },
  { name: 'lime', hue: 135, l: 0.76, c: 0.14 },
];

// The lightness and strength every band is measured against, and how much of a band's own lightness is kept
// over the theme's: all of it since 2.0 (a band is printed as its own flat ink, the same on paper and on
// ultramarine).
const MID_L = 0.68;
const MID_C = 0.15;
const KEEP_L = 1;

/** The hue of the band of that name. */
export const hueNamed = (name) => BANDS.find((b) => b.name === name).hue;

/** The band a hue is, if it is one. */
export const bandOf = (hue) => BANDS.find((b) => Math.abs(b.hue - hue) < 2);

/** The hue of the n-th band, round and round: the colour of the n-th thing made. */
export const bandHue = (n) => BANDS[((n % BANDS.length) + BANDS.length) % BANDS.length].hue;

const around = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const nearest = (hue) => BANDS.reduce((best, b) => (around(b.hue, hue) < around(best.hue, hue) ? b : best));

/** The next band's hue after this one: another colour for a thing, or for its copy. */
export const nextHue = (hue) => {
  const at = BANDS.findIndex((b) => b === bandOf(hue));
  return at >= 0 ? BANDS[(at + 1) % BANDS.length].hue : nearest(hue).hue;
};

/** How far a band moves from the theme's tone lightness, and how much stronger it is. */
export const bandShift = (hue) => {
  const band = bandOf(hue);
  return band ? { dl: +((band.l - MID_L) * KEEP_L).toFixed(3), k: +(band.c / MID_C).toFixed(3) } : { dl: 0, k: 1 };
};

/** The style that makes an element and what is in it drawn in its colour (for h()'s style). */
export const bandStyle = (hue) => {
  const { dl, k } = bandShift(hue);
  return { '--hue': hue, '--band-dl': dl, '--band-k': k };
};

/** The band nearest an sRGB colour: lanes saved before the bands kept a hex colour. */
export function hueOfColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const lin = (i) => { const c = parseInt(m[1].slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [0, 2, 4].map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s;
  return nearest(((Math.atan2(B, A) * 180) / Math.PI + 360) % 360).hue;
}
