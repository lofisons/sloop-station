// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.
// The paper under the ink, as a risograph leaves it: its tooth shows as fine
// specks of ink on the bare sheet, and as bare specks where ink lies thin.
// It holds still: what moves is the print, not the sheet.


export const TILE = 512;
/** A tile of paper that repeats without a seam. The same one every time: two colours, `[r, g, b]`. */
export function paperBytes(n        , ink                   , ground                   , dark = false)                                 {
  const out = new Uint8ClampedArray(n * n * 4);
  let seed = 0x9e3779b9; const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const field = (cells        ) => { const v = Float32Array.from({ length: cells * cells }, rand), at = (x        , y        ) => v[(y % cells) * cells + (x % cells)], ease = (k        ) => k * k * (3 - 2 * k); return (x        , y        ) => { const u = (x / n) * cells, w = (y / n) * cells, i = Math.floor(u), j = Math.floor(w), a = ease(u - i), b = ease(w - j); return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  // how thick the ink was laid (wide), and the fibres that take it (narrow)
  // (light ink on a dark sheet: a dark speck weighs more on it, so it is fainter)
  const most = dark ? 0.42 : 1, laid = field(9), fibre = field(n >> 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, f = 0.55 * fibre(x, y) + 0.45 * rand(), thin = 0.6 + 0.4 * laid(x, y), bare = f * thin > 0.51, c = bare ? ground : ink, a = bare ? (0.2 + 0.5 * rand()) * most : Math.max(0, 0.42 - f) * 0.62;
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = a * 255;
  }
  return out;
}

const tiles = new Map                                             ();
const blank = (n        ) => { if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(n, n); const c = document.createElement("canvas"); c.width = c.height = n; return c; };
/** Any colour a canvas takes, as its three numbers. */
function rgb(color        ) { const g = blank(1).getContext("2d")       ; g.fillStyle = color; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }

/** The tile in a palette's own ink and ground. */
export function paperTile(inks    ) {
  const key = inks.ink + "|" + inks.ground + "|" + inks.dark; let tile = tiles.get(key);
  if (!tile) { tile = blank(TILE); (tile.getContext("2d")       ).putImageData(new ImageData(paperBytes(TILE, rgb(inks.ink), rgb(inks.ground), inks.dark), TILE, TILE), 0, 0); if (tiles.size > 7) tiles.delete(tiles.keys().next().value ); tiles.set(key, tile); }
  return tile;
}
/** How strong the grain is in a film. */
const GRAIN = 0.5;
/** Lays the paper over what is drawn, in the sheet's own units: a preview and its export have the same grain. */
export function paper(g     , inks    , w        , h        ) { g.globalAlpha = GRAIN; g.fillStyle = g.createPattern(paperTile(inks), "repeat") ; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
