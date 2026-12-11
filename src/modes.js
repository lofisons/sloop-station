// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir's two modes, chosen on the welcome screen: DEMO, the FM-1 emulated (its real firmware in WebAssembly,
// src/emulator), with no device; and CREATION, the companion for an FM-1 over USB running SLOOP (src/app.js). They
// share nothing but the look: each loads on its own page, so neither can break the other.
export const MODES = ['demo', 'creation'];

/**
 * Which mode an address opens, or null for the welcome screen. `?mode=demo|creation` names one; the old `?demo` (the
 * simulated SLOOP, inside creation) and a Claude artifact (where only that simulation works) open creation.
 */
export function modeOf(search, { artifact = false } = {}) {
  const q = new URLSearchParams(search);
  const asked = q.get('mode');
  if (MODES.includes(asked)) return asked;
  if (q.has('demo') || artifact) return 'creation';
  return null;
}

/** The address of a mode (null: the welcome screen), keeping the rest of the query (lang, nosw, notour). */
export function modeHref(search, mode) {
  const q = new URLSearchParams(search);
  q.delete('mode');
  q.delete('demo');
  if (mode) q.set('mode', mode);
  const s = q.toString().replace(/=(?=&|$)/g, '');
  return s ? `?${s}` : '?';
}
