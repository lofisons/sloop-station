// SPDX-License-Identifier: GPL-3.0-only
// Parameter ids, the FM-1's pages (four knobs each, as on the device) and value formatting.
import { FMT } from './sysex.js';
import { TRACK_PARAMS, GLOBAL_PARAMS } from './param-tables.js';

export { TRACK_PARAMS, GLOBAL_PARAMS };

/** Common track parameter ids by key (P_LEVEL → P.LEVEL), as in SLOOP 2.6+ (P_COUNT 71, P_E0 63). */
export const P = Object.freeze(Object.fromEntries(TRACK_PARAMS.map((d, i) => [d.key, i])));
/** Global parameter ids by key (append-only in the firmware, so stable). */
export const G = Object.freeze(Object.fromEntries(GLOBAL_PARAMS.map((d, i) => [d.key, i])));

export const TABLE_P_COUNT = TRACK_PARAMS.length + 8;

// Pages as the firmware's page table (params.c PAGES): title, family (the FM-1 button that reaches it), four parameter
// keys (E0..E7 = the engine's). Global pages carry `g`. The order is the device's within each family.
const PAGES = [
  ['ENV', 'ENV', ['ATK', 'DEC', 'SUS', 'REL']],
  ['ENV DEST', 'ENV', ['ED_FLT', 'ED_PIT', 'ED_SHP', 'ESYNC']],
  ['LFO', 'LFO', ['LRATE', 'LWAVE', 'LPHASE', 'LFADE']],
  ['LFO 2', 'LFO', ['LSYNC', 'LTRIG', 'LPOL']],
  ['LFO DEST', 'LFO', ['LD_PIT', 'LD_FLT', 'LD_SHP', 'LD_AMP']],
  ['FX', 'FX', ['DIST', 'CHOR', 'DLY', 'REV']],
  ['FILTER', 'FX', ['TFLT']],
  ['SLICER', 'FX', ['SLCR', 'SLPAT', 'SLRATE', 'SLDEPTH']],
  ['INSERT', 'FX', ['ITYPE', 'IA', 'IB', 'IC']],
  ['INSERT 2', 'FX', ['IMIX']],
  ['DLY', 'FX', ['DTIME', 'DFDBK', 'DCOLOR', 'DMIX'], 'g'],
  ['REV/CHO', 'FX', ['RSIZE', 'RDAMP', 'CRATE', 'CDEPTH'], 'g'],
  ['SEL', 'SCALE', ['ROOT', 'SCALE', 'QUANT', 'CHORD']],
  ['SEL 2', 'SCALE', ['TRANS', 'STRUM', 'VLEAD']],
  ['EDIT 1', 'EDIT', ['E0', 'E1', 'E2', 'E3']],
  ['EDIT 2', 'EDIT', ['E4', 'E5', 'E6', 'E7']],
  ['VOICE', 'EDIT', ['VOICE', 'GLIDE', 'GLMODE', 'PRIO']],
  ['VOICE 2', 'EDIT', ['ALLOC', 'DETUNE', 'PAN', 'MUTE']],
  ['GLOBAL', 'GLO', ['BPM', 'SWING', 'CLOCK', 'TUNE'], 'g'],
  ['MASTER', 'GLO', ['DUST', 'DUCK', 'FILT', 'ROLL'], 'g'],
  ['SYSTEM', 'GLO', ['MIDI', 'SYNC', 'ROUTE'], 'g'],
  ['DRUMS', 'GLO', ['DRCH', 'DRLVL', 'DRREV', 'DRDLY'], 'g'],
  ['MIDI', 'GLO', ['CH1', 'CH2', 'CH3', 'DRCH'], 'g'],
  ['MIDI 2', 'GLO', ['ROUTE', 'CHOTH', 'MIDI', 'BEND'], 'g'],
  ['MIDI 3', 'GLO', ['FXCH', 'DRMAP', 'RMCH', 'CLKOUT'], 'g'],
  ['TEXTURE', 'GLO', ['TXSRC', 'TXLVL', 'TXTONE', 'TXMOVE'], 'g'],
  ['TEXTURE 2', 'GLO', ['TXRATE', 'TXWHEN', 'TXDUCK'], 'g'],
  ['ARP', 'ARP', ['AMODE', 'ARATE', 'AOCT', 'AGATE']],
  ['ARP 2', 'ARP', ['ASWING', 'APROB', 'AHOLD', 'AORDER']],
  ['PATTERN', 'SEQ', ['SLEN', 'SDIV', 'SSWING', 'SGATE']],
];
/** The families of sound pages, in the FM-1's order. */
export const FAMILIES = Object.freeze(['ENV', 'LFO', 'FX', 'SCALE', 'EDIT', 'ARP']);
/** Track pages that mean something on the drum track (params.c page_for_drum: it has no engine; E0 is the kit). */
const DRUM_PAGES = new Set(['FX', 'FILTER', 'SLICER', 'INSERT', 'INSERT 2', 'PATTERN', 'VOICE 2']);

/**
 * The pages for a device. When its parameter layout is the one in the tables (SLOOP 2.6+), the device's own page
 * layout; otherwise (older firmware) the track parameters by four in id order, in EDIT. Each page:
 * {title, fam, scope: 0 track | 1 global, ids: [id...], global}.
 */
export function buildPages(info, { drum = false } = {}) {
  const pages = [];
  const known = info.pCount === TABLE_P_COUNT && info.pE0 === TRACK_PARAMS.length;
  for (const [title, fam, keys, g] of PAGES) {
    if (g) {
      const ids = keys.map((k) => G[k]).filter((id) => id !== undefined && id < info.gCount);
      if (ids.length) pages.push({ title, fam, scope: 1, ids, global: true });
      continue;
    }
    if (!known || (drum && !DRUM_PAGES.has(title))) continue;
    pages.push({ title, fam, scope: 0, ids: keys.map((k) => (/^E\d$/.test(k) ? info.pE0 + Number(k[1]) : P[k])) });
  }
  if (known && drum) pages.unshift({ title: 'KIT', fam: 'EDIT', scope: 0, ids: [info.pE0] });
  if (!known) {
    for (let i = 0; i < info.pCount; i += 4) {
      const ids = [];
      for (let k = i; k < Math.min(info.pCount, i + 4); k++) ids.push(k);
      pages.push({ title: i >= info.pE0 ? `EDIT ${1 + ((i - info.pE0) >> 2)}` : `P ${i + 1}-${i + ids.length}`, fam: 'EDIT', scope: 0, ids });
    }
  }
  return pages;
}

/** A fallback descriptor from the tables (scope 0 track, 1 global), or a generic one. */
export function tableDesc(scope, id, info) {
  if (scope === 1) return GLOBAL_PARAMS[id] ? { ...GLOBAL_PARAMS[id], scope, id } : generic(scope, id);
  if (info && id >= info.pE0) return { label: `E${id - info.pE0 + 1}`, fmt: FMT.INT, min: 0, max: 127, def: 64, scope, id };
  return TRACK_PARAMS[id] ? { ...TRACK_PARAMS[id], scope, id } : generic(scope, id);
}
function generic(scope, id) {
  return { label: `#${id}`, fmt: FMT.INT, min: 0, max: 127, def: 0, scope, id };
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteName(n) {
  return `${NOTE_NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

/** The value as text, close to how the FM-1 shows it (exactness is not required by the protocol). */
export function formatValue(d, v) {
  if (!d) return String(v);
  if (d.names && d.names.length) {
    const name = d.names[v - d.min];
    if (name !== undefined) return d.unit ? `${name} ${d.unit}` : name;
  }
  const span = Math.max(1, d.max);
  switch (d.fmt) {
    case FMT.PCT: return `${Math.round((v * 100) / span)}%`;
    case FMT.BIPCT: return `${v > 0 ? '+' : ''}${Math.round((v * 100) / 64)}%`;
    case FMT.SEMI: return `${v > 0 ? '+' : ''}${v} st`;
    case FMT.BPM: return `${v}`;
    case FMT.NOTE: return NOTE_NAMES[((v % 12) + 12) % 12];
    case FMT.ONOFF: return v ? 'ON' : 'OFF';
    case FMT.OCT: return `${v > 0 ? '+' : ''}${v} oct`;
    case FMT.STEPS: return `${v}`;
    case FMT.SWING: return `${Math.round(50 + v / 4)}%`;
    case FMT.FILT: return v === 0 ? 'OFF' : v < 0 ? `LP ${Math.round((-v * 100) / 64)}%` : `HP ${Math.round((v * 100) / 63)}%`;
    case FMT.DB: {
      if (v <= 0) return '-inf';
      const db = 40 * Math.log10(v / 104);   // SLOOP's level curve: 104 = 0 dB (approximate)
      return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
    }
    default: return d.unit ? `${v} ${d.unit}` : String(v);
  }
}

/** The length in 1/16 notes of one step of a pattern with DIV index `div` (core.h div_units). */
export function divSixteenths(div) {
  return [4, 2, 1, 0.5, 4 / 3, 2 / 3, 8, 16, 32][div] ?? 1;
}

/** Bars a track's pattern lasts: LEN steps of DIV (at least one bar). */
export function patternBars(len, div) {
  return Math.max(1, Math.ceil((len * divSixteenths(div)) / 16 - 1e-9));
}

/** The FM-1's tracks and its song sections, as the device names them. */
export const TRACK_NAMES = Object.freeze(['T1', 'T2', 'T3', 'DRUMS']);
export const SECTION_NAMES = Object.freeze(['A', 'B', 'C', 'D']);

/**
 * HOME's four knobs (ui.c home_param): an engine's four main parameters (its `macro`, engines.c order); on the drum
 * track LEVEL and REV (GLO › DRUMS), PAN and LEN. Each: {scope: 0 track | 1 global, id}. E0..E7 are relative to pE0.
 */
const HOME_MACROS = [
  ['E4', 'E5', 'ATK', 'REL'], ['E4', 'E5', 'E6', 'REL'], ['E2', 'E3', 'E4', 'REL'], ['E1', 'E2', 'E3', 'REL'],
  ['E0', 'E4', 'ATK', 'REL'], ['E0', 'E4', 'E5', 'E2'], ['E5', 'E6', 'E7', 'E1'], ['E0', 'E4', 'E6', 'E7'],
  ['E1', 'E2', 'E3', 'E5'], ['E2', 'E3', 'E4', 'E7'], ['E1', 'E2', 'E3', 'E4'], ['E2', 'E3', 'E1', 'REL'],
  ['E0', 'E1', 'E3', 'E6'],
];
export function homeParams(info, engine, drum) {
  if (drum) return [{ scope: 1, id: G.DRLVL }, { scope: 1, id: G.DRREV }, { scope: 0, id: P.PAN }, { scope: 0, id: P.SLEN }];
  const keys = HOME_MACROS[engine] || HOME_MACROS[0];
  return keys.map((k) => ({ scope: 0, id: /^E\d$/.test(k) ? info.pE0 + Number(k[1]) : P[k] }));
}
