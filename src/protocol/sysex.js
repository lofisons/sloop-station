// SPDX-License-Identifier: GPL-3.0-only
// SLOOP editor protocol: framing, encodings and the parsers SLOOP Station needs.
// Reference: sloop-fm1 web/EDITOR_PROTOCOL.md (SysEx "F0 7D 46 4C <cmd> ... F7").

export const HEADER = [0xf0, 0x7d, 0x46, 0x4c];

export const CMD = Object.freeze({
  INFO: 1, GET: 2, SET: 3, DUMP: 4, DESC: 5, STEP_GET: 6, STEP_SET: 7, PRESET: 8, PROJECT: 9, NAMES: 10,
  WATCH: 22, CHANGED: 23, RELOAD: 24, PING: 25, STEP_CHANGED: 26,
  TRACK: 27, TRACK_MIX: 28, TRACK_DUMP: 29, TRACK_STEP: 30, TRACK_PARAM: 31, TRACK_CHANGED: 32,
  DRUM_STEP: 33, BK_LIST: 34, BK_GET: 35, BK_PUT: 36, LIVE: 77,
});

/** Commands the device sends on its own (never replies). */
export const PUSH_CMDS = new Set([CMD.CHANGED, CMD.RELOAD, CMD.STEP_CHANGED, CMD.TRACK_CHANGED]);

export const SCOPE = Object.freeze({ TRACK: 0, GLOBAL: 1 });

export const FMT = Object.freeze({
  INT: 0, PCT: 1, BIPCT: 2, TIME: 3, LFOHZ: 4, CUTOFF: 5, DB: 6, SEMI: 7, ENUM: 8, BPM: 9, NOTE: 10,
  ONOFF: 11, OCT: 12, STEPS: 13, SWING: 14, FILT: 15,
});

export const STEP_TIME = Object.freeze({ NOTE: 0, TIE: 1, REST: 2 });

export const LIVE_OP = Object.freeze({
  STATE: 0, PLAY: 1, LAYER_KEY: 2, FX: 3, REC: 4, UNDO: 5, ROLL: 6, ERASE: 7, PATTERN: 8, CHAIN: 9,
  THROW: 10, MASTER: 11, DRUM_TW: 12,
});

export const LAYER = Object.freeze({ SEL: 5, GLO: 6, SAVE: 7 });

/** Drum lanes (drums.c LANE_NOTE): name and GM note, one per white key from F3. */
export const DRUM_LANES = Object.freeze([
  ['KICK', 36], ['KICK 2', 35], ['SNARE', 38], ['CLAP', 39], ['HAT', 42], ['OPEN HAT', 46], ['PEDAL', 44],
  ['RIM', 37], ['SNARE 2', 40], ['LOW TOM', 43], ['HI TOM', 48], ['CRASH', 49], ['RIDE', 51], ['SHAKER', 70],
  ['CONGA', 63], ['COWBELL', 56],
].map(([name, gm]) => Object.freeze({ name, gm })));

export const LEVEL_NAMES = Object.freeze(['NORM', 'GHOST', 'SOFT', 'HARD']);

// ---- encodings ------------------------------------------------------------------------------------------

/** v14: value + 8192 as two 7-bit bytes, LSB first (-8192..8191). */
export function encV14(value) {
  const x = Math.max(-8192, Math.min(8191, Math.round(value))) + 8192;
  return [x & 0x7f, (x >> 7) & 0x7f];
}
export function decV14(lo, hi) {
  return ((lo & 0x7f) | ((hi & 0x7f) << 7)) - 8192;
}

/** n × 7 bits, LSB first (unsigned). */
export function encU7n(value, n) {
  const out = [];
  let v = Math.max(0, Math.floor(value));
  for (let i = 0; i < n; i++) {
    out.push(v % 128);
    v = Math.floor(v / 128);
  }
  return out;
}
export function decU7n(bytes) {
  let v = 0;
  for (let i = bytes.length - 1; i >= 0; i--) v = v * 128 + (bytes[i] & 0x7f);
  return v;
}

/** pack7: groups of up to 7 bytes, each preceded by a byte with their top bits. */
export function pack7(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 7) {
    const group = Array.from(data.slice(i, i + 7));
    let top = 0;
    group.forEach((b, j) => { if (b & 0x80) top |= 1 << j; });
    out.push(top, ...group.map((b) => b & 0x7f));
  }
  return out;
}
export function unpack7(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 8) {
    const top = data[i];
    for (let j = 0; j < 7 && i + 1 + j < data.length; j++) out.push((data[i + 1 + j] & 0x7f) | (((top >> j) & 1) << 7));
  }
  return out;
}

export function encString(s) {
  const out = [];
  for (const ch of String(s)) {
    const c = ch.charCodeAt(0);
    out.push(c >= 32 && c < 127 ? c : 0x3f);
  }
  out.push(0);
  return out;
}

// ---- frames ---------------------------------------------------------------------------------------------

export function frame(cmd, args = []) {
  for (const b of args) {
    if (!Number.isInteger(b) || b < 0 || b > 127) throw new RangeError(`SysEx data byte out of range: ${b}`);
  }
  return Uint8Array.from([...HEADER, cmd & 0x7f, ...args, 0xf7]);
}

/** Returns {cmd, args} for a SLOOP frame, or null for anything else. */
export function parseFrame(data) {
  if (!data || data.length < 6) return null;
  for (let i = 0; i < 4; i++) if (data[i] !== HEADER[i]) return null;
  if (data[data.length - 1] !== 0xf7) return null;
  return { cmd: data[4], args: Array.from(data.subarray ? data.subarray(5, data.length - 1) : data.slice(5, -1)) };
}

/** Sequential reader over the reply's argument bytes. Reading past the end throws. */
export class Reader {
  constructor(bytes) { this.a = bytes; this.i = 0; }
  get left() { return this.a.length - this.i; }
  b() {
    if (this.i >= this.a.length) throw new RangeError('short frame');
    return this.a[this.i++];
  }
  v() { const lo = this.b(); return decV14(lo, this.b()); }
  s() {
    let s = '';
    for (;;) {
      const c = this.b();
      if (c === 0) return s;
      s += String.fromCharCode(c);
    }
  }
  u(n) { const bytes = []; for (let k = 0; k < n; k++) bytes.push(this.b()); return decU7n(bytes); }
  rest() { const r = this.a.slice(this.i); this.i = this.a.length; return r; }
}

// ---- parsers --------------------------------------------------------------------------------------------

export function parseInfo(args) {
  const r = new Reader(args);
  const info = {
    version: r.s(), nEngines: r.b(), pCount: r.b(), gCount: r.b(), nStep: r.b(), pE0: r.b(), engines: [],
    nTrk: 1, proto: 2,
  };
  for (let k = 0; k < info.nEngines; k++) info.engines.push(r.s());
  if (r.left) { info.nTrk = r.b(); info.proto = 3; }
  if (r.left) info.proto = r.b();
  return info;
}

export function parseDesc(args) {
  const r = new Reader(args);
  const d = { scope: r.b(), id: r.b(), fmt: r.b(), min: r.v(), max: r.v(), def: r.v(), label: r.s(), unit: r.s(), names: null };
  if (d.fmt === FMT.ENUM) {
    d.names = [];
    while (r.left) d.names.push(r.s());
  }
  return d;
}

export function parseDump(args, pCount, gCount) {
  const r = new Reader(args);
  const out = { engine: r.b(), preset: r.b(), p: [], g: [] };
  for (let i = 0; i < pCount; i++) out.p.push(r.v());
  for (let i = 0; i < gCount && r.left >= 2; i++) out.g.push(r.v());
  return out;
}

export function parseTrackDump(args, pCount) {
  const r = new Reader(args);
  const out = { track: r.b(), engine: r.b(), preset: r.b(), p: [] };
  for (let i = 0; i < pCount; i++) out.p.push(r.v());
  return out;
}

export function parseTrack(args) {
  const r = new Reader(args);
  const out = { sel: r.b(), nTrk: r.b(), tracks: [], solo: 0 };
  for (let k = 0; k < out.nTrk; k++) out.tracks.push({ engine: r.b(), preset: r.b(), level: r.v(), mute: !!r.b(), armed: !!r.b() });
  if (r.left) out.solo = r.b();
  return out;
}

/** A synth step: n notes (0..4), time, flags, vel and (v5) per-note level/ratchet (2 bits each). */
export function readStep(r) {
  const n = r.b();
  const notes = [r.b(), r.b(), r.b(), r.b()];
  const s = { n, notes: notes.slice(0, n), time: r.b(), flags: r.b(), vel: r.b(), lvl: 0, rat: 0 };
  if (r.left >= 3) {
    const lvl = r.b(), rat = r.b(), hi = r.b();
    s.lvl = lvl | ((hi & 1) << 7);
    s.rat = rat | ((hi & 2) << 6);
  }
  return s;
}

export function stepBytes(s) {
  const notes = (s.notes || []).slice(0, 4);
  const n = s.time === STEP_TIME.NOTE ? notes.length : 0;
  const lvl = s.lvl & 0xff, rat = s.rat & 0xff;
  return [
    n, notes[0] | 0, notes[1] | 0, notes[2] | 0, notes[3] | 0,
    n ? s.time : (s.time === STEP_TIME.TIE ? STEP_TIME.TIE : STEP_TIME.REST),
    (s.flags | 0) & 0x7f, Math.max(1, Math.min(127, s.vel || 100)),
    lvl & 0x7f, rat & 0x7f, ((lvl >> 7) & 1) | (((rat >> 7) & 1) << 1),
  ];
}

export function parseTrackStep(args) {
  const r = new Reader(args);
  const track = r.b(), index = r.b();
  return { track, index, step: readStep(r) };
}

/** DRUM_STEP: on (16 bits as 3×7), lvl and rat (32 bits as 5×7, 2 bits per lane). */
export function parseDrumStep(args) {
  const r = new Reader(args);
  const index = r.b(), on = r.u(3), lvl = r.u(5), rat = r.u(5);
  const lanes = [];
  for (let l = 0; l < 16; l++) {
    lanes.push({ on: !!((on >> l) & 1), level: Math.floor(lvl / 4 ** l) % 4, ratchet: Math.floor(rat / 4 ** l) % 4 });
  }
  return { index, lanes };
}

export function drumStepArgs(index, lanes) {
  let on = 0, lvl = 0, rat = 0;
  lanes.forEach((ln, l) => {
    if (!ln || !ln.on) return;
    on += 2 ** l;
    lvl += (ln.level & 3) * 4 ** l;
    rat += (ln.ratchet & 3) * 4 ** l;
  });
  return [index, ...encU7n(on, 3), ...encU7n(lvl, 5), ...encU7n(rat, 5)];
}

/** LIVE (v12) reply: op, then the live state (see editor_live.c). Unknown tail bytes are ignored. */
export function parseLive(args, nTrk = 4) {
  const r = new Reader(args);
  const op = r.b();
  const f = r.b(), f2 = r.b();
  const st = {
    op,
    playing: !!(f & 1), playAsked: !!(f & 2), songMode: !!(f & 4), songPlays: !!(f & 8), fillNow: !!(f & 16),
    fillNextBar: !!(f & 32), songRec: !!(f & 64),
    recWait: !!(f2 & 1), canUndo: !!(f2 & 2), canRedo: !!(f2 & 4), freeTake: !!(f2 & 8),
    bpm: r.v(), section: r.b() - 1, sectionNext: r.b() - 1, chainCount: r.b(), chainIndex: r.b(),
    mutes: r.b(), solos: r.b(), recTracks: r.b(), sel: r.b(), fx: r.b() - 1, cpu: r.b(),
    songEntry: r.b(), songEntries: r.b(), songBar: r.b(), songEntryBars: r.b(), sectionsStored: r.b(),
    tracks: [], master: null, throws: 0, drumTw: [],
  };
  for (let k = 0; k < nTrk && r.left >= 3; k++) {
    const step = r.b(), len = r.b(), meter = r.b();
    st.tracks.push({ step, len, meter, db: meter ? (meter - 128) * 6.0206 / 8 : -Infinity });
  }
  if (r.left >= 2) { st.master = r.b(); st.throws = r.b(); }
  while (r.left) { const x = r.b(); st.drumTw.push({ tune: (x & 15) - 8, decay: ((x >> 4) & 7) - 4 }); }
  return st;
}

/** Bytes of a LIVE state reply after op (used by the mock device). */
export function liveStateBytes(s) {
  const out = [];
  const b = (x) => out.push(Math.max(0, Math.min(127, x | 0)));
  b((s.playing ? 1 : 0) | (s.playAsked ? 2 : 0) | (s.songMode ? 4 : 0) | (s.songPlays ? 8 : 0) | (s.fillNow ? 16 : 0)
    | (s.fillNextBar ? 32 : 0) | (s.songRec ? 64 : 0));
  b((s.recWait ? 1 : 0) | (s.canUndo ? 2 : 0) | (s.canRedo ? 4 : 0));
  out.push(...encV14(s.bpm));
  b(s.section + 1); b(s.sectionNext + 1); b(s.chainCount || 0); b(s.chainIndex || 0);
  b(s.mutes); b(s.solos); b(s.recTracks); b(s.sel); b((s.fx ?? -1) + 1); b(s.cpu || 0);
  b(s.songEntry || 0); b(s.songEntries || 0); b(s.songBar || 0); b(s.songEntryBars || 0); b(s.sectionsStored || 0);
  for (const t of s.tracks) { b(t.step); b(t.len); b(t.meter); }
  b(s.master || 0); b(s.throws || 0);
  for (let k = 0; k < 16; k++) b(8 | (4 << 4));
  return out;
}

// ---- v6 backup objects and the song order (SLOOP 2.5) -----------------------------------------------------

/** Backup object ids: the working project, the settings (which hold the song order), the sections A..D. */
export const BK = Object.freeze({ PROJECT: 0, SETTINGS: 1, SECTIONS: [2, 3, 4, 5] });

export function parseBkList(args) {
  const r = new Reader(args);
  const rc = r.b(), n = r.b(), items = [];
  for (let i = 0; i < n && r.left >= 11; i++) items.push({ id: r.b(), len: r.u(5), crc: r.u(5) >>> 0 });
  return { rc, items };
}
export const bkGetArgs = (id, off, n) => [id & 0x7f, ...encU7n(off, 5), n & 0x7f, (n >> 7) & 0x7f];
export function parseBkGet(args) {
  const r = new Reader(args);
  const id = r.b(), rc = r.b(), off = r.u(5), count = r.b() | (r.b() << 7);
  return { id, rc, off, count, data: Uint8Array.from(unpack7(r.rest())) };
}
export const bkBeginArgs = (id, len, crc) => [0, id & 0x7f, ...encU7n(len, 5), ...encU7n(crc >>> 0, 5)];
export const bkDataArgs = (id, off, bytes) => [1, id & 0x7f, ...encU7n(off, 5), ...pack7(bytes)];
export const bkCommitArgs = (id) => [2, id & 0x7f];
export const bkAbortArgs = (id) => [3, id & 0x7f];
export function parseBkPut(args) { const r = new Reader(args); return { op: r.b(), id: r.b(), rc: r.b() }; }

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
/** CRC-32 (zlib), as the device checks a backup object. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * The song order: bytes 48..83 of the settings object (arranger.h arr_config_t): count 1..16, loop, 2 reserved, then
 * 16 × {section 0..3 = A..D, bars 1..64}. Bytes 0..3 are the magic "PER3".
 */
export const SONG = Object.freeze({ OFF: 48, SIZE: 36, STEPS: 16, MAX_BARS: 64, MAGIC: 0x50455233 });

export const isSettings = (b) => !!b && b.length >= SONG.OFF + SONG.SIZE
  && ((b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0) === SONG.MAGIC;

/** {loop, entries: [{section, bars}]} from the settings bytes. */
export function decodeSong(b) {
  const count = Math.min(b[SONG.OFF], SONG.STEPS), entries = [];
  for (let i = 0; i < count; i++) entries.push({ section: b[SONG.OFF + 4 + 2 * i], bars: b[SONG.OFF + 5 + 2 * i] });
  return { loop: b[SONG.OFF + 1] === 1, entries };
}

/** The settings bytes with this song order, everything else as it was. */
export function encodeSong(b, song) {
  const o = Uint8Array.from(b), e = song.entries;
  o[SONG.OFF] = e.length;
  o[SONG.OFF + 1] = song.loop ? 1 : 0;
  o[SONG.OFF + 2] = o[SONG.OFF + 3] = 0;
  for (let i = 0; i < SONG.STEPS; i++) {
    o[SONG.OFF + 4 + 2 * i] = i < e.length ? e[i].section : i % 4;     // unused entries as arr_defaults leaves them
    o[SONG.OFF + 5 + 2 * i] = i < e.length ? e[i].bars : 4;
  }
  return o;
}

/** arranger.h arr_valid without the "section stored" part: 1..16 entries, sections A..D, 1..64 bars. */
export const validSong = (song) => song.entries.length >= 1 && song.entries.length <= SONG.STEPS
  && song.entries.every((e) => Number.isInteger(e.section) && e.section >= 0 && e.section < 4
    && Number.isInteger(e.bars) && e.bars >= 1 && e.bars <= SONG.MAX_BARS);
