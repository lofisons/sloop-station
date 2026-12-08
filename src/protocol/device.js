// SPDX-License-Identifier: GPL-3.0-only
// SloopDevice: talks to an FM-1 running SLOOP over a MIDI port pair, keeps a model of its state and
// reports what changes on the device (knobs, track selection, steps) as events.
//
// Port: { send(Uint8Array|number[]), listen(fn(data: Uint8Array, timeStamp: number)) -> unlisten() }
import { Emitter } from '../util/emitter.js';
import {
  CMD, PUSH_CMDS, SCOPE, LIVE_OP, frame, parseFrame, parseInfo, parseDesc, parseDump, parseTrackDump, parseTrack,
  parseTrackStep, stepBytes, parseDrumStep, drumStepArgs, STEP_TIME, parseLive, encV14, decV14, Reader,
  BK, parseBkList, bkGetArgs, parseBkGet, bkBeginArgs, bkDataArgs, bkCommitArgs, parseBkPut, crc32,
  isSettings, decodeSong, encodeSong, validSong,
} from './sysex.js';
import { P, G, TABLE_P_COUNT, TRACK_PARAMS, tableDesc } from './params.js';

export const DRUM_TRACK = 3;

export class TimeoutError extends Error {}

export class SloopDevice extends Emitter {
  constructor(port, opts = {}) {
    super();
    this.port = port;
    this.opts = { timeoutMs: 400, pingMs: 1000, liveMs: 125, trackPollMs: 600, ...opts };
    this.queue = [];
    this.current = null;
    this.timeouts = 0;
    this.connected = false;
    this.info = null;
    this.sel = 0;
    this.solo = 0;
    this.tracks = [];
    this.g = [];
    this.liveState = null;
    this.watchV4 = false;
    this.desc = { common: [], global: [], engine: new Map() };
    this.held = new Map();          // track → Set of the notes held on it now (the FM-1's keys, or its sequencer)
    this.lit = new Map();           // track → [step → 0 rest | 1 a note or a hit | 2 a tie]: the TRACKS screen's squares
    this._timers = [];
    this._unlisten = port.listen((data, ts) => this._onMidi(data, ts));
  }

  // ---- transport --------------------------------------------------------------------------------------

  /**
   * Queue a request; resolves with the reply's argument bytes. Options:
   *  key: coalesce with a queued (not yet sent) request of the same key (knob drags)
   *  low: skip if anything else is queued (polls)
   */
  request(cmd, args = [], { key = null, low = false, timeout = this.opts.timeoutMs, retries = 0 } = {}) {
    if (low && (this.queue.length || this.current)) return Promise.resolve(null);
    if (key) {
      const queued = this.queue.find((e) => e.key === key);
      if (queued) {
        queued.args = args;
        return new Promise((resolve, reject) => queued.waiters.push({ resolve, reject }));
      }
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ cmd, args, key, timeout, retries, waiters: [{ resolve, reject }] });
      this._pump();
    });
  }

  _pump() {
    if (this.current || !this.queue.length) return;
    const e = (this.current = this.queue.shift());
    try {
      this.port.send(frame(e.cmd, e.args));
    } catch (err) {
      this.current = null;
      e.waiters.forEach((w) => w.reject(err));
      this._pump();
      return;
    }
    e.timer = setTimeout(() => {
      if (this.current !== e) return;
      this.current = null;
      if (e.retries > 0) {
        e.retries--;
        this.queue.unshift(e);
      } else {
        this.timeouts++;
        e.waiters.forEach((w) => w.reject(new TimeoutError(`no reply to cmd ${e.cmd}`)));
        if (this.connected && this.timeouts >= 4) this._lost();
      }
      this._pump();
    }, e.timeout);
  }

  _onMidi(data, ts) {
    if (!data || !data.length) return;
    const s = data[0];
    if (s === 0xf0) {
      const f = parseFrame(data);
      if (!f) return;
      if (PUSH_CMDS.has(f.cmd)) { this._onPush(f.cmd, f.args); return; }
      const e = this.current;
      if (e && e.cmd === f.cmd) {
        clearTimeout(e.timer);
        this.current = null;
        this.timeouts = 0;
        e.waiters.forEach((w) => w.resolve(f.args));
        this._pump();
      }
      return;
    }
    // System real time: the MIDI clock SLOOP sends with GLO > MIDI 3 > CLOCK OUT
    if (s === 0xf8) this.emit('clock', { type: 'tick', time: ts });
    else if (s === 0xfa) this.emit('clock', { type: 'start', time: ts });
    else if (s === 0xfb) this.emit('clock', { type: 'continue', time: ts });
    else if (s === 0xfc) this.emit('clock', { type: 'stop', time: ts });
    else if (((s & 0xf0) === 0x90 || (s & 0xf0) === 0x80) && data.length >= 3) {
      // a note the FM-1 sends: its own keys (MIDI OUT = KEYS) or its sequencer (OUT = SEQ), on the track's channel
      const channel = (s & 15) + 1, note = data[1], vel = (s & 0xf0) === 0x90 ? data[2] : 0;
      const track = this.trackOfChannel(channel);
      if (track >= 0) {
        if (!this.held.has(track)) this.held.set(track, new Set());
        if (vel) this.held.get(track).add(note); else this.held.get(track).delete(note);
      }
      this.emit('note', { channel, note, vel, track, time: ts });
    }
  }

  // ---- connection -------------------------------------------------------------------------------------

  async connect() {
    const info = parseInfo(await this.request(CMD.INFO, [], { timeout: 800, retries: 2 }));
    this.info = info;
    const w = await this.request(CMD.WATCH, [3], { timeout: 600, retries: 1 }).catch(() => null);
    this.watchV4 = !!(w && w[0] & 2);
    this.knownLayout = info.pCount === TABLE_P_COUNT && info.pE0 === TRACK_PARAMS.length;
    await this._readDescs();
    await this.refresh();
    this.connected = true;
    this.timeouts = 0;
    this._startTimers();
    this.emit('connected', info);
    return info;
  }

  disconnect() {
    this._stopTimers();
    if (this.connected) this.request(CMD.WATCH, [0], { timeout: 200 }).catch(() => {});
    this.connected = false;
    this._unlisten?.();
    this.emit('disconnected');
  }

  _lost() {
    this._stopTimers();
    this.connected = false;
    this.emit('lost');
  }

  _startTimers() {
    this._stopTimers();
    const every = (ms, fn) => this._timers.push(setInterval(fn, ms));
    every(this.opts.pingMs, () => this.request(CMD.PING, [], { low: true }).catch(() => {}));
    if (this.hasLive) every(this.opts.liveMs, () => this.pollLive());
    else every(this.opts.trackPollMs, () => this._pollTracks());
  }
  _stopTimers() { this._timers.forEach(clearInterval); this._timers = []; }

  get hasLive() { return (this.info?.proto ?? 0) >= 12; }
  get hasDrumSteps() { return (this.info?.proto ?? 0) >= 5; }
  get nTrk() { return this.info?.nTrk ?? 1; }
  isDrum(t) { return this.nTrk > DRUM_TRACK && t === DRUM_TRACK; }

  // ---- reading state ----------------------------------------------------------------------------------

  async _readDescs() {
    const { pE0, pCount, gCount } = this.info;
    if (this.knownLayout) {
      for (let id = 0; id < pE0; id++) this.desc.common[id] = tableDesc(0, id, this.info);
      for (let id = 0; id < gCount; id++) this.desc.global[id] = tableDesc(1, id, this.info);
      return;
    }
    for (let id = 0; id < pE0 && id < pCount; id++) this.desc.common[id] = await this._desc(0, id);
    for (let id = 0; id < gCount; id++) this.desc.global[id] = await this._desc(1, id);
  }

  async _desc(scope, id) {
    try {
      return parseDesc(await this.request(CMD.DESC, [scope, id], { retries: 1 }));
    } catch {
      return tableDesc(scope, id, this.info);
    }
  }

  /** The descriptors of the selected track's engine parameters (cached per engine; the drum track's kit). */
  async _readEngineDescs() {
    const t = this.tracks[this.sel];
    if (!t) return;
    const key = this.isDrum(this.sel) ? 'drum' : t.engine;
    if (this.desc.engine.has(key)) return;
    const list = [];
    for (let k = 0; k < 8; k++) list.push(await this._desc(0, this.info.pE0 + k));
    this.desc.engine.set(key, list);
  }

  /** Everything: tracks, their parameters, the selected track, globals. */
  async refresh() {
    const n = this.nTrk;
    if (this.info.proto >= 3) {
      this._applyTrack(parseTrack(await this.request(CMD.TRACK, [])));
      for (let t = 0; t < n; t++) {
        const d = parseTrackDump(await this.request(CMD.TRACK_DUMP, [t]), this.info.pCount);
        Object.assign(this.tracks[t], { engine: d.engine, preset: d.preset, p: d.p });
      }
    } else {
      this.tracks = [{ engine: 0, preset: 0, level: 100, mute: false, armed: false, p: [] }];
      this.sel = 0;
    }
    await this._readSelected();
    this.emit('state');
  }

  async _readSelected() {
    const d = parseDump(await this.request(CMD.DUMP, []), this.info.pCount, this.info.gCount);
    const t = this.tracks[this.sel];
    Object.assign(t, { engine: d.engine, preset: d.preset, p: d.p });
    this.g = d.g;
    if (!this.isDrum(this.sel)) t.level = d.p[P.LEVEL] ?? t.level;
    t.mute = !!d.p[P.MUTE];
    await this._readEngineDescs();
  }

  _applyTrack(tr) {
    this.sel = tr.sel;
    this.solo = tr.solo;
    tr.tracks.forEach((x, i) => {
      this.tracks[i] = Object.assign(this.tracks[i] || { p: [] }, x);
    });
  }

  async _pollTracks() {
    const a = await this.request(CMD.TRACK, [], { low: true }).catch(() => null);
    if (!a) return;
    const before = this.sel;
    this._applyTrack(parseTrack(a));
    this.emit('mix');
    if (before !== this.sel) this._onReload();
  }

  async pollLive() {
    const a = await this.request(CMD.LIVE, [LIVE_OP.STATE], { low: true }).catch(() => null);
    if (a) this._applyLive(a);
  }

  _applyLive(args) {
    let st;
    try { st = parseLive(args, this.nTrk); } catch { return; }
    // another section playing (or loaded) is another pattern: the squares are read again
    if (this.liveState && st.section !== this.liveState.section) this.forgetPatterns();
    this.liveState = st;
    this.tracks.forEach((t, i) => { t.mute = !!((st.mutes >> i) & 1); });
    this.solo = st.solos;
    if (this.g.length > G.BPM && this.g[G.BPM] !== st.bpm) {
      this.g[G.BPM] = st.bpm;
      this.emit('param', { scope: SCOPE.GLOBAL, id: G.BPM, value: st.bpm, source: 'device' });
    }
    this.emit('live', st);
  }

  // ---- pushes -----------------------------------------------------------------------------------------

  _onPush(cmd, args) {
    try {
      const r = new Reader(args);
      if (cmd === CMD.CHANGED) {
        const scope = r.b(), id = r.b(), value = r.v();
        this._setLocal(scope, scope ? null : this.sel, id, value);
        this.emit('param', { scope, track: scope ? null : this.sel, id, value, source: 'device' });
      } else if (cmd === CMD.TRACK_CHANGED) {
        const track = r.b(), id = r.b(), value = r.v();
        this._setLocal(0, track, id, value);
        this.emit('param', { scope: 0, track, id, value, source: 'device' });
      } else if (cmd === CMD.RELOAD) {
        const engine = r.b(), preset = r.b();
        const sel = r.left ? r.b() : this.sel;
        this.sel = sel;
        if (this.tracks[sel]) Object.assign(this.tracks[sel], { engine, preset });
        this._onReload();
      } else if (cmd === CMD.STEP_CHANGED) {
        const index = r.b();
        const track = r.left ? r.b() : this.sel;
        this._relight(track, index);
        this.emit('step', { track, index });
      }
    } catch (e) {
      this.emit('log', `bad push ${cmd}: ${e.message}`);
    }
  }

  async _onReload() {
    try {
      await this._readSelected();
    } catch { /* a timeout: the next RELOAD or refresh fixes it */ }
    this.emit('reload', { sel: this.sel });
    this.emit('state');
  }

  _setLocal(scope, track, id, value) {
    if (scope === SCOPE.GLOBAL) {
      this.g[id] = value;
      if (id === G.DRLVL && this.tracks[DRUM_TRACK]) this.tracks[DRUM_TRACK].level = value;
      return;
    }
    const t = this.tracks[track];
    if (!t) return;
    t.p[id] = value;
    if (id === P.LEVEL && !this.isDrum(track)) t.level = value;
    if (id === P.MUTE) t.mute = !!value;
  }

  // ---- descriptors for the UI -------------------------------------------------------------------------

  descOf(scope, id, track = this.sel) {
    if (scope === SCOPE.GLOBAL) return this.desc.global[id] || tableDesc(1, id, this.info);
    if (id >= this.info.pE0) {
      const t = this.tracks[track];
      const key = this.isDrum(track) ? 'drum' : t?.engine;
      const list = this.desc.engine.get(key);
      return list?.[id - this.info.pE0] || tableDesc(0, id, this.info);
    }
    return this.desc.common[id] || tableDesc(0, id, this.info);
  }

  valueOf(scope, id, track = this.sel) {
    return scope === SCOPE.GLOBAL ? this.g[id] : this.tracks[track]?.p[id];
  }

  engineName(t) {
    const tr = this.tracks[t];
    if (!tr) return '';
    if (this.isDrum(t)) return 'DRUMS';
    return this.info?.engines[tr.engine] ?? `ENG ${tr.engine}`;
  }

  // ---- writing ----------------------------------------------------------------------------------------

  /** Set a track parameter (the selected track by SET, any other by TRACK_PARAM). Resolves the clamped value. */
  async setParam(track, id, value) {
    this._setLocal(0, track, id, value);
    let a;
    if (track === this.sel || this.info.proto < 4) {
      a = await this.request(CMD.SET, [SCOPE.TRACK, id, ...encV14(value)], { key: `p:${track}:${id}` });
      const v = decV14(a[2], a[3]);
      this._setLocal(0, track, id, v);
      return v;
    }
    a = await this.request(CMD.TRACK_PARAM, [track, id, ...encV14(value)], { key: `p:${track}:${id}` });
    const v = decV14(a[2], a[3]);
    this._setLocal(0, track, id, v);
    return v;
  }

  async setGlobal(id, value) {
    this._setLocal(SCOPE.GLOBAL, null, id, value);
    const a = await this.request(CMD.SET, [SCOPE.GLOBAL, id, ...encV14(value)], { key: `g:${id}` });
    const v = decV14(a[2], a[3]);
    this._setLocal(SCOPE.GLOBAL, null, id, v);
    return v;
  }

  async setMix(track, { level, mute }) {
    const t = this.tracks[track];
    const lv = level ?? t.level, mu = mute ?? t.mute;
    t.level = lv;
    t.mute = mu;
    const a = await this.request(CMD.TRACK_MIX, [track, ...encV14(lv), mu ? 1 : 0], { key: `mix:${track}` });
    const r = new Reader(a);
    r.b();
    t.level = r.v();
    t.mute = !!r.b();
    if (this.isDrum(track)) this.g[G.DRLVL] = t.level;
    else t.p[P.LEVEL] = t.level;
    t.p[P.MUTE] = t.mute ? 1 : 0;
    this.emit('mix');
    return t;
  }

  async selectTrack(track) {
    if (this.info.proto < 3) return;
    this._applyTrack(parseTrack(await this.request(CMD.TRACK, [track])));
    await this._readSelected();
    this.emit('reload', { sel: this.sel });
    this.emit('state');
  }

  async live(op, ...args) {
    if (!this.hasLive) throw new Error('LIVE needs SLOOP 2.7 or newer');
    const a = await this.request(CMD.LIVE, [op, ...args]);
    this._applyLive(a);
    return this.liveState;
  }

  play(mode = 2) { return this.live(LIVE_OP.PLAY, mode); }
  /** A layer key (6 GLO: 0..3 mute, 4..7 solo, 8 fill, 9 fill bar, 15 tap; 7 SAVE: 0..3 sections, 4..7 store). */
  layerKey(layer, key, down) { return this.live(LIVE_OP.LAYER_KEY, layer, key, down ? 1 : 0); }
  async layerTap(layer, key) { await this.layerKey(layer, key, true); return this.layerKey(layer, key, false); }

  // ---- steps ------------------------------------------------------------------------------------------

  async readStep(track, index) {
    return this._light(track, index, parseTrackStep(await this.request(CMD.TRACK_STEP, [track, index], { retries: 1 })).step);
  }
  async writeStep(track, index, step) {
    return this._light(track, index, parseTrackStep(await this.request(CMD.TRACK_STEP, [track, index, ...stepBytes(step)], { retries: 1 })).step);
  }
  async readDrumStep(index) {
    return this._light(DRUM_TRACK, index, parseDrumStep(await this.request(CMD.DRUM_STEP, [index], { retries: 1 })).lanes);
  }
  async writeDrumStep(index, lanes) {
    return this._light(DRUM_TRACK, index, parseDrumStep(await this.request(CMD.DRUM_STEP, drumStepArgs(index, lanes), { retries: 1 })).lanes);
  }

  /** How a step looks among the squares: a drum step's lanes, a synth step's notes or tie. Returns the step. */
  _light(track, index, step) {
    const v = Array.isArray(step) ? (step.some((l) => l.on) ? 1 : 0)
      : step.time === STEP_TIME.NOTE && step.notes.length ? 1 : step.time === STEP_TIME.TIE ? 2 : 0;
    let row = this.lit.get(track);
    if (!row) this.lit.set(track, (row = []));
    if (row[index] !== v) { row[index] = v; this.emit('lit', { track, index }); }
    return step;
  }

  /** A step changed on the FM-1: read it again for the squares if they are known (StepEditor reads its own). */
  _relight(track, index) {
    if (!this.lit.has(track)) return;
    const read = this.isDrum(track) ? this.readDrumStep(index) : this.readStep(track, index);
    read.catch(() => {});
  }

  /** The patterns changed wholesale (a section, a new project, a cleared sequence): read them again when shown. */
  forgetPatterns() {
    this.lit.clear();
    this.emit('lit', { track: -1 });
  }

  /** The squares of a track's pattern over its LEN: read once, then kept by every read, write and change. */
  async pattern(track) {
    const len = Math.max(1, Math.min(this.info?.nStep || 64, this.tracks[track]?.p[P.SLEN] || 16));
    const row = this.lit.get(track) || [];
    for (let i = 0; i < len; i++) {
      if (row[i] === undefined) await (this.isDrum(track) ? this.readDrumStep(i) : this.readStep(track, i));
    }
    return (this.lit.get(track) || []).slice(0, len);
  }

  // ---- the song order (v6 backup objects: the settings, SLOOP 2.5+) ----------------------------------------

  get hasSong() { return (this.info?.proto ?? 0) >= 6; }

  async _bkRead(item) {
    const data = new Uint8Array(item.len);
    for (let off = 0; off < item.len; off += 256) {
      const n = Math.min(256, item.len - off);
      const g = parseBkGet(await this.request(CMD.BK_GET, bkGetArgs(item.id, off, n), { timeout: 1500, retries: 2 }));
      if (g.rc || g.data.length !== n) throw new Error(`backup read ${item.id}+${off}: rc ${g.rc}`);
      data.set(g.data, off);
    }
    if (crc32(data) !== item.crc) throw new Error(`backup read ${item.id}: CRC`);
    return data;
  }

  async _bkWrite(id, d) {
    let r = parseBkPut(await this.request(CMD.BK_PUT, bkBeginArgs(id, d.length, crc32(d)), { timeout: 1500, retries: 1 }));
    if (r.rc) throw new Error(`backup write ${id}: begin rc ${r.rc}`);
    for (let off = 0; off < d.length; off += 256) {
      r = parseBkPut(await this.request(CMD.BK_PUT, bkDataArgs(id, off, d.subarray(off, off + 256)), { timeout: 1500, retries: 1 }));
      if (r.rc) throw new Error(`backup write ${id}+${off}: rc ${r.rc}`);
    }
    r = parseBkPut(await this.request(CMD.BK_PUT, bkCommitArgs(id), { timeout: 5000 }));
    return r.rc;
  }

  /** {loop, entries: [{section, bars}], stored: [bool × 4]}: the song order and which sections hold a loop. */
  async readSong() {
    const list = parseBkList(await this.request(CMD.BK_LIST, [], { timeout: 5000 }));
    if (list.rc) throw new Error(`backup list rc ${list.rc}`);
    const item = list.items.find((it) => it.id === BK.SETTINGS);
    if (!item) throw new Error('no settings object');
    const data = await this._bkRead(item);
    if (!isSettings(data)) throw new Error('settings without a song order');
    this._settings = data;
    const stored = BK.SECTIONS.map((id) => (list.items.find((it) => it.id === id)?.len ?? 0) > 0);
    return { ...decodeSong(data), stored };
  }

  /** Writes the song order (only while the FM-1 is stopped: it answers 'playing' then). Resolves 'ok' | 'playing'. */
  async writeSong(song) {
    if (!validSong(song)) throw new Error('invalid song order');
    if (!this._settings) await this.readSong();
    const data = encodeSong(this._settings, song);
    const rc = await this._bkWrite(BK.SETTINGS, data);
    if (rc === 3) return 'playing';
    if (rc) throw new Error(`song order not taken (rc ${rc})`);
    this._settings = data;
    return 'ok';
  }

  // ---- notes ------------------------------------------------------------------------------------------

  /** The MIDI channel (1..16) a track listens on, or 0 (GLO > MIDI: CH1..CH3, the drums' CH4). */
  channelOf(track) {
    if (this.isDrum(track)) return this.g[G.DRCH] ?? 10;
    const id = [G.CH1, G.CH2, G.CH3][track];
    return id !== undefined && this.g[id] !== undefined ? this.g[id] : track + 1;
  }
  /** The track a MIDI channel plays (the inverse of channelOf), or -1. */
  trackOfChannel(ch) {
    for (let t = 0; t < this.nTrk; t++) if (this.channelOf(t) === ch) return t;
    return -1;
  }
  /** Notes held on a track now. */
  heldOn(track) { return this.held.get(track) || new Set(); }

  /**
   * Why a note the app plays on a track, or its steps, may not sound on the FM-1: the settings that stop it, as
   * codes (the interface words them). An empty list: nothing in the way.
   */
  soundCheck(track) {
    const out = [];
    const g = this.g, t = this.tracks[track];
    const route = g[G.ROUTE] ?? 0;                     // MIDI IN: NOTES, CLOCK, or one channel (CH n) only
    if (!this.channelOf(track)) out.push('channel-off');
    else if (route === 1) out.push('in-clock');
    else if (route >= 2 && route - 1 !== this.channelOf(track)) out.push('in-channel');
    if (t?.mute) out.push('muted');
    if ((t?.level ?? 1) === 0) out.push('silent');
    if (this.solo && !((this.solo >> track) & 1)) out.push('solo-other');
    if ((g[G.SYNC] ?? 0) !== 0) out.push('sync-external');
    return out;
  }

  note(track, note, vel) {
    const ch = this.channelOf(track);
    if (!ch) return false;
    this.port.send(Uint8Array.from([(vel ? 0x90 : 0x80) | (ch - 1), note & 127, vel & 127]));
    return true;
  }
}
