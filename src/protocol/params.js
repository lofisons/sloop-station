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

// Pages as the firmware's page table (params.c): label, scope, four parameter keys (E0..E7 = engine).
const TRACK_PAGES = [
  ['ENV', ['ATK', 'DEC', 'SUS', 'REL']],
  ['ENV DEST', ['ED_FLT', 'ED_PIT', 'ED_SHP', 'ESYNC']],
  ['EDIT 1', ['E0', 'E1', 'E2', 'E3']],
  ['EDIT 2', ['E4', 'E5', 'E6', 'E7']],
  ['LFO', ['LRATE', 'LWAVE', 'LPHASE', 'LFADE']],
  ['LFO 2', ['LSYNC', 'LTRIG', 'LPOL']],
  ['LFO DEST', ['LD_PIT', 'LD_FLT', 'LD_SHP', 'LD_AMP']],
  ['FX', ['DIST', 'CHOR', 'DLY', 'REV']],
  ['FILTER', ['TFLT']],
  ['SLICER', ['SLCR', 'SLPAT', 'SLRATE', 'SLDEPTH']],
  ['INSERT', ['ITYPE', 'IA', 'IB', 'IC']],
  ['INSERT 2', ['IMIX']],
  ['SEL', ['ROOT', 'SCALE', 'QUANT', 'CHORD']],
  ['SEL 2', ['TRANS', 'STRUM', 'VLEAD']],
  ['VOICE', ['VOICE', 'GLIDE', 'GLMODE', 'PRIO']],
  ['VOICE 2', ['ALLOC', 'DETUNE', 'PAN', 'MUTE']],
  ['ARP', ['AMODE', 'ARATE', 'AOCT', 'AGATE']],
  ['ARP 2', ['ASWING', 'APROB', 'AHOLD', 'AORDER']],
  ['PATTERN', ['SLEN', 'SDIV', 'SSWING', 'SGATE']],
];
/** Pages that mean something on the drum track (it has no engine: E0 is the kit). */
const DRUM_PAGES = new Set(['FX', 'FILTER', 'SLICER', 'INSERT', 'INSERT 2', 'PATTERN', 'VOICE 2']);

const GLOBAL_PAGES = [
  ['GLOBAL', ['BPM', 'SWING', 'CLOCK', 'TUNE']],
  ['MASTER', ['DUST', 'DUCK', 'FILT', 'ROLL']],
  ['DELAY', ['DTIME', 'DFDBK', 'DCOLOR', 'DMIX']],
  ['REVERB · CHORUS', ['RSIZE', 'RDAMP', 'CRATE', 'CDEPTH']],
  ['DRUMS', ['DRCH', 'DRLVL', 'DRREV', 'DRDLY']],
  ['TEXTURE', ['TXSRC', 'TXLVL', 'TXTONE', 'TXMOVE']],
  ['TEXTURE 2', ['TXRATE', 'TXWHEN', 'TXDUCK']],
  ['MIDI', ['CH1', 'CH2', 'CH3', 'DRCH']],
  ['MIDI 3', ['FXCH', 'DRMAP', 'RMCH', 'CLKOUT']],
];

/**
 * The pages for a device. When its parameter layout is the one in the tables (SLOOP 2.6+), the device's own
 * page layout is used; otherwise (older firmware) the track parameters are grouped by four in id order.
 * Each page: {title, scope: 0 track | 1 global, ids: [id...]}.
 */
export function buildPages(info, { drum = false } = {}) {
  const pages = [];
  const known = info.pCount === TABLE_P_COUNT && info.pE0 === TRACK_PARAMS.length;
  if (known) {
    for (const [title, keys] of TRACK_PAGES) {
      if (drum && !DRUM_PAGES.has(title)) continue;
      const ids = keys.map((k) => (/^E\d$/.test(k) ? info.pE0 + Number(k[1]) : P[k]));
      pages.push({ title, scope: 0, ids });
    }
    if (drum) pages.unshift({ title: 'KIT', scope: 0, ids: [info.pE0] });
  } else {
    for (let i = 0; i < info.pCount; i += 4) {
      const ids = [];
      for (let k = i; k < Math.min(info.pCount, i + 4); k++) ids.push(k);
      pages.push({ title: i >= info.pE0 ? `EDIT ${1 + ((i - info.pE0) >> 2)}` : `P ${i + 1}-${i + ids.length}`, scope: 0, ids });
    }
  }
  for (const [title, keys] of GLOBAL_PAGES) {
    const ids = keys.map((k) => G[k]).filter((id) => id !== undefined && id < info.gCount);
    if (ids.length) pages.push({ title, scope: 1, ids, global: true });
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
