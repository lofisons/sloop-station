// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir's bands: the colours a thing of its own can have (a track, a layer). lofisounds' convention
// (templates/shared/bands.ts there, docs/03-theme.md): the interface is black and white, and colour means "this
// thing". The palette starts from the icon (the hammer's yellow, which DRUMS takes) and keeps the colours the
// mixer always gave the FM-1's other tracks, measured in OKLCH (l, c, h): T1 ember, T2 teal, T3 violet,
// DRUMS yellow, then the layers. A thing keeps its colour as a hue; a band is a hue with how light and how strong
// it is drawn. Set bandStyle(hue) on an element: what is inside reads --tone, --tone-ink and --tone-fill
// (src/lofisounds/colors.css).

export const BANDS = [
  { name: 'ember', hue: 41, l: 0.73, c: 0.18 },
  { name: 'teal', hue: 191, l: 0.78, c: 0.12 },
  { name: 'violet', hue: 305, l: 0.69, c: 0.16 },
  { name: 'yellow', hue: 91, l: 0.88, c: 0.16 },      // the hammer's
  { name: 'green', hue: 136, l: 0.77, c: 0.2 },
  { name: 'pink', hue: 351, l: 0.77, c: 0.16 },
  { name: 'sky', hue: 242, l: 0.78, c: 0.12 },
  { name: 'amber', hue: 67, l: 0.8, c: 0.15 },
];

// The lightness and strength every band is measured against, and how much of a band's own lightness is kept
// over the theme's (all of it would make the yellow white in the dark).
const MID_L = 0.78;
const MID_C = 0.15;
const KEEP_L = 0.7;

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
