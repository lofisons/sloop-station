// SPDX-License-Identifier: GPL-3.0-only
// The colours the person picks: one of Silk's palettes and the accent over it, or a palette of their own made from
// three colours. paintOf gives what is kept and painted (src/theme.js).
import { PALETTES, reads, tinted } from '../design/silk/palettes.js';

export { PALETTES, reads };
export const PLAIN = { palette: 'plata', accent: 'naranja', tint: null };
export const OWN = 'propia';
export const FIRST_TINT = { paper: '#101820', ink: '#f2ede4', tone: '#ff6d1f' };

const hex = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
const soundTint = (t) => (t && hex(t.paper) && hex(t.ink) && hex(t.tone) ? { paper: t.paper, ink: t.ink, tone: t.tone } : null);

/** The palette a choice names: Plata for one that is not there. */
export const paletteOf = (c) => (c.palette === OWN && c.tint ? tinted(c.tint) : PALETTES.find((p) => p.id === c.palette) ?? PALETTES[0]);

/** A choice read from what is kept, or Plata. */
export function readColours(kept) {
  if (!kept || typeof kept !== 'object') return { ...PLAIN };
  const tint = soundTint(kept.tint);
  const p = paletteOf({ palette: kept.palette, tint });
  return { palette: p.id, accent: (p.accents.find((a) => a.id === kept.accent) ?? p.accents[0]).id, tint };
}

/** The scheme picked before Silk, as the palette that has its colours. */
export function fromScheme(old, systemDark) {
  if (!old || typeof old.scheme !== 'string') return null;
  const mode = old.mode === 'system' ? (systemDark ? 'dark' : 'light') : old.mode;
  if (old.scheme === 'custom' && old.custom) {
    const tint = soundTint({ paper: old.custom.paper, ink: old.custom.ink, tone: old.custom.accent });
    return tint ? { palette: OWN, accent: 'propio', tint } : null;
  }
  if (old.scheme === 'lofisons') return null;           // it was the look itself: now that is Plata
  const p = PALETTES.find((x) => x.id === `${old.scheme}-${mode}`) ?? PALETTES.find((x) => x.id === old.scheme);
  return p ? { palette: p.id, accent: p.accents.some((a) => a.id === 'propio') ? 'propio' : p.accents[0].id, tint: null } : null;
}

/** What is kept: the choice and its paint. */
export function paintOf(c) {
  const p = paletteOf(c), a = p.accents.find((x) => x.id === c.accent) ?? p.accents[0];
  return {
    palette: p.id, accent: a.id, dark: p.dark, tokens: { ...p.tokens, tone: a.tone, live: a.live, drift: a.drift }, channels: p.channels,
    ...(c.tint ? { tint: c.tint } : {}),
  };
}
