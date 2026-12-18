// SPDX-License-Identifier: GPL-3.0-only
// A simulated FM-1 running SLOOP 2.7: the protocol subset SLOOP Station uses, with a small sequencer. It is the
// demo mode (no hardware) and the device the tests talk to. Sound is not made here: onStep() hands each step
// to whoever plays it (src/audio/mock-synth.js in the browser).
import {
  CMD, SCOPE, LIVE_OP, LAYER, STEP_TIME, FMT, frame, parseFrame, encV14, decV14, encString, encU7n, Reader,
  readStep, stepBytes, liveStateBytes, BK, SONG, crc32, pack7, unpack7, encodeSong, decodeSong, validSong,
} from './sysex.js';
import { TRACK_PARAMS, GLOBAL_PARAMS, ENGINE_NAMES, MOCK_KIT_NAMES } from './param-tables.js';
import { P, G, divSixteenths } from './params.js';

const NSTEP = 64;
const NTRK = 4;
const DRUM = 3;
const DRUM_GM = [36, 35, 38, 39, 42, 46, 44, 37, 40, 43, 48, 49, 51, 70, 63, 56];   // sysex.js DRUM_LANES
const P_E0 = TRACK_PARAMS.length;
const P_COUNT = P_E0 + 8;
const ENGINE_PARAM_LABELS = ['SHAPE', 'TONE', 'CUT', 'RES', 'ENV', 'DRIVE', 'SUB', 'NOISE'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function engineDesc(drum, k) {
  if (drum && k === 0) return { label: 'KIT', fmt: FMT.ENUM, min: 0, max: MOCK_KIT_NAMES.length - 1, def: 0, names: MOCK_KIT_NAMES, unit: '' };
  return { label: ENGINE_PARAM_LABELS[k], fmt: FMT.PCT, min: 0, max: 127, def: 64, unit: '' };
}

/** The settings object: "PER3", the rest opaque here, the song order A B C D, 4 bars each (arr_defaults). */
function mockSettings() {
  const b = Uint8Array.from({ length: 88 }, (_, i) => (i * 37 + 5) & 0xff);
  b.set([0x33, 0x52, 0x45, 0x50]);
  return encodeSong(b, { loop: false, entries: [0, 1, 2, 3].map((section) => ({ section, bars: 4 })) });
}

function emptyStep() { return { n: 0, notes: [], time: STEP_TIME.REST, flags: 0, vel: 100, lvl: 0, rat: 0 }; }
function emptyDrum() { return Array.from({ length: 16 }, () => ({ on: false, level: 0, ratchet: 0 })); }

function newTrack(i) {
  const drum = i === DRUM;
  const p = TRACK_PARAMS.map((d) => d.def);
  for (let k = 0; k < 8; k++) p.push(engineDesc(drum, k).def);
  return {
    drum, engine: drum ? ENGINE_NAMES.length : [0, 1, 3][i], preset: 0, p,
    steps: Array.from({ length: NSTEP }, emptyStep), dsteps: Array.from({ length: NSTEP }, emptyDrum),
  };
}

/** A boom-bap groove so the demo sounds like something from the start. */
function demoPattern(tracks) {
  const dr = tracks[DRUM];
  const hit = (s, lane, level = 0) => { dr.dsteps[s][lane] = { on: true, level, ratchet: 0 }; };
  [0, 7, 10].forEach((s) => hit(s, 0, s ? 0 : 3));
  [4, 12].forEach((s) => hit(s, 2, 3));
  for (let s = 0; s < 16; s += 2) hit(s, 4, s % 4 ? 1 : 0);
  hit(14, 5);
  hit(15, 3, 1);
  const bass = tracks[0];
  [[0, 36], [3, 36], [7, 43], [10, 39], [14, 41]].forEach(([s, n]) => {
    bass.steps[s] = { n: 1, notes: [n], time: STEP_TIME.NOTE, flags: 0, vel: 110, lvl: 0, rat: 0 };
  });
  bass.p[P.SLEN] = 16;
  const keys = tracks[1];
  [[2, [60, 63, 67]], [9, [58, 62, 65]]].forEach(([s, ns]) => {
    keys.steps[s] = { n: ns.length, notes: ns, time: STEP_TIME.NOTE, flags: 0, vel: 90, lvl: 0, rat: 0 };
  });
  keys.p[P.SLEN] = 16;
  keys.p[P.REV] = 50;
  tracks[2].p[P.SLEN] = 32;
  tracks[2].p[P.LEVEL] = 90;
  dr.p[P.SLEN] = 16;
}

export class MockSloop {
  /**
   * opts.now(): the clock in seconds (the AudioContext's time in the browser).
   * opts.replyDelayMs: how long a reply takes (0: next microtask).
   */
  constructor(opts = {}) {
    this.opts = { replyDelayMs: 2, now: () => performance.now() / 1000, demo: true, ...opts };
    this.listeners = new Set();
    this.watch = 0;
    this.sel = 0;
    this.solo = 0;
    this.rec = 0;
    this.g = GLOBAL_PARAMS.map((d) => d.def);
    this.g[G.CLKOUT] = 1;
    this.tracks = Array.from({ length: NTRK }, (_, i) => newTrack(i));
    if (this.opts.demo) demoPattern(this.tracks);
    this.sections = [null, null, null, null];
    this.section = -1;
    if (this.opts.demo) {
      // two sections stored: A as it is, B with the keys out and the bass an octave up
      this._storeSection(0);
      const b = JSON.parse(JSON.stringify(this.sections[0]));
      b[1].p[P.MUTE] = 1;
      b[0].steps.forEach((st) => { st.notes = st.notes.map((n) => n + 12); });
      this.sections[1] = b;
      this.section = 0;
    }
    this.sectionNext = -1;
    this.master = 0;
    this.playing = false;
    this.pos = Array(NTRK).fill(0);
    this.nextStepAt = Array(NTRK).fill(0);
    this.nextBarAt = 0;
    this.onStep = null;   // (track, stepIndex, time, {step | lanes}, trackState)
    this.onBar = null;    // (time, barIndex)
    this.onTransport = null;
    this.bar = 0;
    this.received = [];
    this.onNoteIn = null;  // (track, note, velocity): notes played into the device
    this.settings = mockSettings();
    this.songMode = false;
    this.song = null;      // the song playing: {entry, bar}
    this.bkPut = null;
  }

  // ---- the host side of the "cable" (what SloopDevice uses as its port) --------------------------------
  get port() {
    return {
      send: (data) => this._receive(Uint8Array.from(data)),
      listen: (fn) => { this.listeners.add(fn); return () => this.listeners.delete(fn); },
    };
  }

  _send(bytes) {
    const data = Uint8Array.from(bytes);
    const ts = this.opts.now() * 1000;
    for (const fn of [...this.listeners]) fn(data, ts);
  }

  _receive(data) {
    if (data[0] !== 0xf0) {
      this.received.push(Array.from(data));
      if (this.received.length > 64) this.received.shift();
      const st = data[0] & 0xf0;
      if ((st === 0x90 || st === 0x80) && data.length >= 3) {
        const track = this.trackOfChannel((data[0] & 0x0f) + 1);
        if (track >= 0) this.onNoteIn?.(track, data[1], st === 0x90 ? data[2] : 0);
      }
      return;
    }
    const f = parseFrame(data);
    if (!f) return;
    let reply;
    try { reply = this._handle(f.cmd, f.args); } catch { reply = null; }
    if (!reply) return;
    const out = frame(f.cmd, reply);
    if (this.opts.replyDelayMs > 0) setTimeout(() => this._send(out), this.opts.replyDelayMs);
    else queueMicrotask(() => this._send(out));
  }

  // ---- simulated panel actions (what turning a knob on the FM-1 does) ----------------------------------
  devTurn(scope, id, value) {
    if (scope === SCOPE.GLOBAL) this.g[id] = value; else this.tracks[this.sel].p[id] = value;
    if (this.watch & 1) this._send(frame(CMD.CHANGED, [scope, id, ...encV14(value)]));
  }
  devTurnTrack(track, id, value) {
    if (track === this.sel) return this.devTurn(SCOPE.TRACK, id, value);
    this.tracks[track].p[id] = value;
    if (this.watch & 2) this._send(frame(CMD.TRACK_CHANGED, [track, id, ...encV14(value)]));
  }
  devSelect(track) {
    this.sel = track;
    const t = this.tracks[track];
    if (this.watch & 1) this._send(frame(CMD.RELOAD, [t.engine, t.preset, track]));
  }
  devStepEdit(index, step) {
    const t = this.tracks[this.sel];
    if (t.drum) t.dsteps[index] = step; else t.steps[index] = step;
    if (this.watch & 1) this._send(frame(CMD.STEP_CHANGED, [index, this.sel]));
  }

  /** A key of the FM-1 pressed (down) or let go: its note goes out on the selected track's channel (MIDI OUT = KEYS). */
  devKey(note, down, vel = 100) {
    const ch = this.channelOf(this.sel);
    if (ch) this._send([(down ? 0x90 : 0x80) | (ch - 1), note & 127, down ? vel : 0]);
  }

  /** A track's MIDI channel (GLO › MIDI), 0: OFF. */
  channelOf(t) { return t === DRUM ? this.g[G.DRCH] ?? 10 : this.g[[G.CH1, G.CH2, G.CH3][t]] ?? t + 1; }

  /** MIDI OUT = SEQ: the sequencer's notes go out as it plays them (at their time: they are scheduled ahead). */
  _seqOut(t, time, data, gate) {
    if (this.g[G.MIDI] !== 1) return;
    const ch = this.channelOf(t);
    if (!ch) return;
    const notes = data.step ? (data.step.time === STEP_TIME.NOTE ? data.step.notes : [])
      : data.lanes.map((l, k) => (l.on ? DRUM_GM[k] : -1)).filter((n) => n >= 0);
    if (!notes.length) return;
    const wait = Math.max(0, (time - this.opts.now()) * 1000);
    setTimeout(() => notes.forEach((n) => this._send([0x90 | (ch - 1), n, 100])), wait);
    setTimeout(() => notes.forEach((n) => this._send([0x80 | (ch - 1), n, 0])), wait + gate * 1000);
  }

  // ---- the sequencer ----------------------------------------------------------------------------------
  get bpm() { return this.g[G.BPM]; }
  get barDur() { return (60 / this.bpm) * 4; }
  stepDur(t) { return (60 / this.bpm / 4) * divSixteenths(this.tracks[t].p[P.SDIV]); }
  /** The track listening on a MIDI channel (1..16), or -1 (GLO › MIDI: CH1..CH3, the drums' channel). */
  trackOfChannel(ch) {
    if (ch === (this.g[G.DRCH] ?? 10)) return 3;
    return [G.CH1, G.CH2, G.CH3].findIndex((id, t) => (this.g[id] ?? t + 1) === ch);
  }
  lenOf(t) { return clamp(this.tracks[t].p[P.SLEN] || 16, 1, NSTEP); }

  get songOrder() { return decodeSong(this.settings); }

  /** Song mode, at a bar: move through the order (arranger.h arr_next). False when a song without loop has ended. */
  _songBar() {
    const order = this.songOrder, s = this.song;
    if (s.bar === 0 && s.entry === 0 && !s.started) { s.started = true; this.sectionNext = order.entries[0].section; return true; }
    if (++s.bar < order.entries[s.entry].bars) return true;
    s.bar = 0;
    if (++s.entry >= order.entries.length) {
      if (!order.loop) { this.song = null; return false; }
      s.entry = 0;
    }
    this.sectionNext = order.entries[s.entry].section;
    return true;
  }

  start(at = this.opts.now() + 0.05) {
    if (this.playing) return;
    if (this.songMode) this.song = { entry: 0, bar: 0, started: false };
    this.playing = true;
    this.pos.fill(0);
    this.nextStepAt.fill(at);
    this.nextBarAt = at;
    this.bar = 0;
    this.startedAt = at;
    this.onTransport?.(true, at);
  }
  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.song = null;
    this.onTransport?.(false, this.opts.now());
  }

  audible(t) {
    const tr = this.tracks[t];
    if (this.solo) return !!((this.solo >> t) & 1);
    return !tr.p[P.MUTE];
  }

  /** Runs the sequencer up to time `until` (schedule ahead: the caller asks a little into the future). */
  advance(until) {
    if (!this.playing) return;
    while (this.nextBarAt < until) {
      const at = this.nextBarAt;
      if (this.song && !this._songBar()) { this.stop(); return; }
      if (this.sectionNext >= 0) this._loadSection(this.sectionNext);
      this.onBar?.(at, this.bar++);
      this.nextBarAt += this.barDur;
    }
    for (let t = 0; t < NTRK; t++) {
      const tr = this.tracks[t];
      while (this.nextStepAt[t] < until) {
        const i = this.pos[t] % this.lenOf(t);
        const data = tr.drum ? { lanes: tr.dsteps[i] } : { step: tr.steps[i] };
        if (this.audible(t)) { this.onStep?.(t, i, this.nextStepAt[t], data, tr); this._seqOut(t, this.nextStepAt[t], data, this.stepDur(t) * 0.8); }
        this.pos[t] = (i + 1) % this.lenOf(t);
        this.nextStepAt[t] += this.stepDur(t);
      }
    }
  }

  _storeSection(k) {
    this.sections[k] = JSON.parse(JSON.stringify(this.tracks.map((t) => ({ p: t.p, steps: t.steps, dsteps: t.dsteps }))));
  }
  _loadSection(k) {
    const s = this.sections[k];
    this.sectionNext = -1;
    if (!s) return;
    s.forEach((x, i) => Object.assign(this.tracks[i], JSON.parse(JSON.stringify(x))));
    this.section = k;
    if (this.watch & 1) this._send(frame(CMD.RELOAD, [this.tracks[this.sel].engine, 0, this.sel]));
  }

  _liveState() {
    const now = this.opts.now();
    return {
      playing: this.playing, bpm: this.bpm, section: this.section, sectionNext: this.sectionNext,
      mutes: this.tracks.reduce((m, t, i) => m | (t.p[P.MUTE] ? 1 << i : 0), 0), solos: this.solo,
      recTracks: this.rec, sel: this.sel, fx: -1, cpu: this.playing ? 21 : 9,
      sectionsStored: this.sections.reduce((m, s, k) => m | (s ? 1 << k : 0), 0),
      tracks: this.tracks.map((t, i) => ({
        step: this.playing ? (this.pos[i] + this.lenOf(i) - 1) % this.lenOf(i) : 0, len: this.lenOf(i),
        meter: this.playing && this.audible(i) ? 96 + Math.round(16 * Math.abs(Math.sin(now * 7 + i))) : 0,
      })),
      master: this.master, songMode: this.songMode, songPlays: !!this.song,
      songEntry: this.song ? this.song.entry : 0, songEntries: this.songOrder.entries.length,
      songBar: this.song ? this.song.bar : 0, songEntryBars: this.song ? this.songOrder.entries[this.song.entry].bars : 0,
    };
  }

  _live(a) {
    const op = a[0];
    if (op === LIVE_OP.PLAY) {
      const play = a[1] === 2 ? !this.playing : !!a[1];
      if (play) this.start(); else this.stop();
    } else if (op === LIVE_OP.LAYER_KEY && a.length >= 4 && a[3]) {
      const [, layer, key] = a;
      if (layer === LAYER.GLO && key < 4) this.tracks[key].p[P.MUTE] ^= 1;
      else if (layer === LAYER.GLO && key >= 4 && key < 8) this.solo ^= 1 << (key - 4);
      else if (layer === LAYER.SAVE && key < 4) {
        if (this.playing) this.sectionNext = key; else this._loadSection(key);
      } else if (layer === LAYER.SAVE && key >= 4 && key < 8) this._storeSection(key - 4);
      else if (layer === LAYER.SAVE && key === 12 && !this.playing) this.songMode = !this.songMode;
    } else if (op === LIVE_OP.REC) this.rec = this.rec ? 0 : 1 << this.sel;
    else if (op === LIVE_OP.MASTER) this.master = a[1] >= 127 ? 0 : a[1] + 1;
    return [op, ...liveStateBytes(this._liveState())];
  }

  _desc(scope, id) {
    const t = this.tracks[this.sel];
    let d;
    if (scope === SCOPE.GLOBAL) d = GLOBAL_PARAMS[id];
    else if (id >= P_E0) d = engineDesc(t.drum, id - P_E0);
    else d = TRACK_PARAMS[id];
    if (!d) return null;
    const out = [scope, id, d.fmt, ...encV14(d.min), ...encV14(d.max), ...encV14(d.def), ...encString(d.label), ...encString(d.unit || '')];
    if (d.fmt === FMT.ENUM && d.names) d.names.forEach((n) => out.push(...encString(n)));
    return out;
  }

  _clampP(t, id, v) {
    const d = id >= P_E0 ? engineDesc(this.tracks[t].drum, id - P_E0) : TRACK_PARAMS[id];
    return d.max > d.min ? clamp(v, d.min, d.max) : this.tracks[t].p[id];
  }

  _stepOut(t, i) {
    const tr = this.tracks[t];
    if (!tr.drum) return stepBytes(tr.steps[i]);
    const on = tr.dsteps[i].filter((l) => l.on);
    return stepBytes({ n: Math.min(4, on.length), notes: [], time: on.length ? 0 : 2, flags: 0, vel: 100, lvl: 0, rat: 0 });
  }

  _drumStepBytes(i) {
    const lanes = this.tracks[DRUM].dsteps[i];
    let on = 0, lvl = 0, rat = 0;
    lanes.forEach((l, k) => { if (l.on) { on += 2 ** k; lvl += l.level * 4 ** k; rat += l.ratchet * 4 ** k; } });
    return [i, ...encU7n(on, 3), ...encU7n(lvl, 5), ...encU7n(rat, 5)];
  }

  _handle(cmd, a) {
    const sel = this.tracks[this.sel];
    switch (cmd) {
      case CMD.INFO: {
        const out = [...encString('FELUCCA SLOOP 2.7 (DEMO)'), ENGINE_NAMES.length, P_COUNT, GLOBAL_PARAMS.length, NSTEP, P_E0];
        ENGINE_NAMES.forEach((n) => out.push(...encString(n)));
        out.push(NTRK, 12);
        return out;
      }
      case CMD.WATCH: this.watch = a[0] & 3; return [this.watch];
      case CMD.PING: return [0];
      case CMD.DESC: return this._desc(a[0], a[1]);
      case CMD.GET: case CMD.SET: {
        const arr = a[0] === SCOPE.GLOBAL ? this.g : sel.p;
        if (a[1] >= arr.length) return null;
        if (cmd === CMD.SET && a.length >= 4) {
          const v = decV14(a[2], a[3]);
          if (a[0] === SCOPE.GLOBAL && a[1] === G.ENGSEL) {
            if (!sel.drum) {
              sel.engine = clamp(v, 0, ENGINE_NAMES.length - 1);
              for (let k = 0; k < 8; k++) sel.p[P_E0 + k] = engineDesc(false, k).def;
              arr[a[1]] = sel.engine;
              if (this.watch & 1) queueMicrotask(() => this._send(frame(CMD.RELOAD, [sel.engine, 0, this.sel])));
            }
          } else if (a[0] === SCOPE.GLOBAL) { const d = GLOBAL_PARAMS[a[1]]; if (d.max > d.min) arr[a[1]] = clamp(v, d.min, d.max); }
          else arr[a[1]] = this._clampP(this.sel, a[1], v);
        }
        return [a[0], a[1], ...encV14(arr[a[1]])];
      }
      case CMD.DUMP: return [sel.engine, sel.preset, ...sel.p.flatMap(encV14), ...this.g.flatMap(encV14)];
      case CMD.TRACK: {
        if (a.length >= 1 && a[0] < NTRK) this.sel = a[0];
        const out = [this.sel, NTRK];
        this.tracks.forEach((t, i) => out.push(t.engine, t.preset, ...encV14(i === DRUM ? this.g[G.DRLVL] : t.p[P.LEVEL]), t.p[P.MUTE] ? 1 : 0, (this.rec >> i) & 1));
        out.push(this.solo);
        return out;
      }
      case CMD.TRACK_MIX: {
        if (a[0] >= NTRK) return null;
        const t = this.tracks[a[0]], drum = a[0] === DRUM;
        if (a.length >= 4) {
          const lv = clamp(decV14(a[1], a[2]), 0, 127);
          if (drum) this.g[G.DRLVL] = lv; else t.p[P.LEVEL] = lv;
          t.p[P.MUTE] = a[3] ? 1 : 0;
        }
        return [a[0], ...encV14(drum ? this.g[G.DRLVL] : t.p[P.LEVEL]), t.p[P.MUTE] ? 1 : 0];
      }
      case CMD.TRACK_DUMP: {
        const t = this.tracks[a[0]];
        return t ? [a[0], t.engine, t.preset, ...t.p.flatMap(encV14)] : null;
      }
      case CMD.TRACK_PARAM: {
        const t = this.tracks[a[0]];
        if (!t || a[1] >= P_COUNT) return null;
        if (a.length >= 4) t.p[a[1]] = this._clampP(a[0], a[1], decV14(a[2], a[3]));
        return [a[0], a[1], ...encV14(t.p[a[1]])];
      }
      case CMD.TRACK_STEP: {
        const t = this.tracks[a[0]];
        if (!t || a[1] >= NSTEP) return null;
        if (a.length >= 10 && !t.drum) t.steps[a[1]] = readStep(new Reader(a.slice(2)));
        return [a[0], a[1], ...this._stepOut(a[0], a[1])];
      }
      case CMD.STEP_GET: case CMD.STEP_SET: {
        if (a[0] >= NSTEP) return null;
        if (cmd === CMD.STEP_SET && a.length >= 9 && !sel.drum) sel.steps[a[0]] = readStep(new Reader(a.slice(1)));
        return [a[0], ...this._stepOut(this.sel, a[0])];
      }
      case CMD.DRUM_STEP: {
        if (a[0] >= NSTEP) return null;
        if (a.length >= 14) {
          const r = new Reader(a.slice(1));
          const on = r.u(3), lvl = r.u(5), rat = r.u(5);
          this.tracks[DRUM].dsteps[a[0]] = Array.from({ length: 16 }, (_, l) => {
            const o = !!((on >> l) & 1);
            return { on: o, level: o ? Math.floor(lvl / 4 ** l) % 4 : 0, ratchet: o ? Math.floor(rat / 4 ** l) % 4 : 0 };
          });
        }
        return this._drumStepBytes(a[0]);
      }
      case CMD.LIVE: return this._live(a);
      case CMD.BK_LIST: {
        // the snapshot: the settings and the stored sections (a section never stored: length 0)
        this.bkSnap = new Map([[BK.SETTINGS, Uint8Array.from(this.settings)],
          ...BK.SECTIONS.map((id, k) => [id, this.sections[k] ? new TextEncoder().encode(JSON.stringify(this.sections[k])) : new Uint8Array(0)])]);
        const out = [0, this.bkSnap.size];
        for (const [id, d] of this.bkSnap) out.push(id, ...encU7n(d.length, 5), ...encU7n(crc32(d), 5));
        return out;
      }
      case CMD.BK_GET: {
        const r = new Reader(a);
        const id = r.b(), off = r.u(5), n = r.b() | (r.b() << 7);
        const d = this.bkSnap?.get(id);
        const rc = !this.bkSnap ? 5 : !d || !n || n > 256 || off + n > d.length ? 1 : 0;
        return [id, rc, ...encU7n(off, 5), n & 0x7f, (n >> 7) & 0x7f, ...(rc ? [] : pack7(d.subarray(off, off + n)))];
      }
      case CMD.BK_PUT: {
        const r = new Reader(a);
        const op = r.b(), id = r.b();
        let rc = 1;
        if (op === 0) {
          const len = r.u(5), crc = r.u(5) >>> 0;
          if (id === BK.SETTINGS) { this.bkPut = { id, len, crc, pos: 0, buf: new Uint8Array(len) }; this.bkSnap = null; rc = 0; }
        } else if (!this.bkPut || this.bkPut.id !== id) rc = 5;
        else if (op === 1) {
          const off = r.u(5), d = Uint8Array.from(unpack7(r.rest()));
          if (off === this.bkPut.pos && d.length <= this.bkPut.len - off) { this.bkPut.buf.set(d, off); this.bkPut.pos += d.length; rc = 0; }
        } else if (op === 2) {
          const put = this.bkPut;
          this.bkPut = null;
          const order = put.pos === put.len && crc32(put.buf) === put.crc && put.buf.length >= SONG.OFF + SONG.SIZE ? decodeSong(put.buf) : null;
          if (!order || !validSong(order)) rc = 2;
          else if (this.playing && JSON.stringify(order) !== JSON.stringify(this.songOrder)) rc = 3;
          else { this.settings = put.buf; rc = 0; }
        } else if (op === 3) { this.bkPut = null; rc = 0; }
        return [op, id, rc];
      }
      default: return null;
    }
  }
}
