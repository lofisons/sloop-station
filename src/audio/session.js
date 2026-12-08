// SPDX-License-Identifier: GPL-3.0-only
// The session: a clip launcher. Each lane plays at most one loop, looping; a launch waits for the next bar so
// everything stays in time. While recording, what plays is written into the arrangement as clips.
import { Emitter } from '../util/emitter.js';
import { barDur, cellOf, projectEnd, addClip } from '../model/project.js';

const LEAD = 0.06;   // seconds between "start now" and the first bar

export class Session extends Emitter {
  constructor(ctx, player, getProject) {
    super();
    this.ctx = ctx;
    this.player = player;
    this.getProject = getProject;
    this.running = false;
    this.t0 = 0;                 // context time of bar 0
    this.lanes = new Map();      // laneId → [{srcId, row, at, end, node}] (the current one last)
    this.rec = null;             // {start: context time, base: arrangement bar}
  }

  get bd() { return barDur(this.getProject()); }
  now() { return this.ctx.currentTime; }
  nextBar(t = this.now()) {
    if (!this.running) return t + LEAD;
    const k = Math.ceil((t + 0.02 - this.t0) / this.bd);
    return this.t0 + Math.max(0, k) * this.bd;
  }
  /** Bars (float) since the session started. */
  position(t = this.now()) { return this.running ? Math.max(0, (t - this.t0) / this.bd) : 0; }

  async _ensure() {
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    if (this.running) return;
    if (this.player.playing) this.player.stop();
    this.player.syncMix();
    this.running = true;
    this.t0 = this.now() + LEAD;
    this.emit('start');
  }

  _current(laneId, t = this.now()) {
    const list = this.lanes.get(laneId) || [];
    return list.find((e) => e.at <= t + 1e-6 && (e.end === null || e.end > t)) || null;
  }

  /** What a cell shows: 'playing' | 'queued' | 'stopping' | null. */
  stateOf(laneId, row) {
    const t = this.now();
    const list = this.lanes.get(laneId) || [];
    for (const e of list) {
      if (e.row !== row) continue;
      if (e.at > t) return 'queued';
      if (e.end === null) return 'playing';
      if (e.end > t) return 'stopping';
    }
    return null;
  }
  /** 0..1 through the playing loop of a lane. */
  phaseOf(laneId) {
    const e = this._current(laneId);
    if (!e) return null;
    const dur = e.node?.buffer?.duration || 1;
    return ((this.now() - e.at) % dur) / dur;
  }
  playingRow(laneId) { return this._current(laneId)?.row ?? null; }

  async launch(laneId, row) {
    const p = this.getProject();
    const srcId = cellOf(p, laneId, row);
    if (!srcId) return this.stopLane(laneId);
    const buf = this.player.buffers.get(srcId);
    const lane = p.lanes.find((l) => l.id === laneId);
    if (!buf || !lane) return;
    // pressing the cell that plays (or is about to) stops it, as on a pad
    const st = this.stateOf(laneId, row);
    if (st === 'playing' || st === 'queued') return this.stopLane(laneId);
    await this._ensure();
    const at = this.nextBar();
    this._endLane(laneId, at);
    const node = this.ctx.createBufferSource();
    node.buffer = buf;
    node.loop = true;
    node.connect(this.player._lane(lane));
    node.start(at);
    const list = this.lanes.get(laneId) || [];
    list.push({ srcId, row, at, end: null, node });
    this.lanes.set(laneId, list.slice(-24));
    this.emit('change');
  }

  _endLane(laneId, at) {
    for (const e of this.lanes.get(laneId) || []) {
      if (e.end !== null && e.end <= at) continue;
      if (e.at >= at) { try { e.node.stop(); } catch { /* not started */ } e.end = e.at; continue; }   // a queued one: drop it
      e.end = at;
      try { e.node.stop(at); } catch { /* stopped */ }
    }
  }

  stopLane(laneId) {
    if (!this.running) return;
    this._endLane(laneId, this.nextBar());
    this.emit('change');
  }

  async launchScene(row) {
    const p = this.getProject();
    await this._ensure();
    for (const lane of p.lanes) {
      if (cellOf(p, lane.id, row)) {
        if (this.stateOf(lane.id, row) !== 'playing') await this.launch(lane.id, row);
      } else this.stopLane(lane.id);
    }
  }

  /** Stops everything now (and closes a recording). */
  stopAll() {
    if (!this.running) return;
    const t = this.now();
    if (this.rec) this.stopRec(t);
    for (const list of this.lanes.values()) {
      for (const e of list) {
        try { e.node.stop(); } catch { /* ended */ }
        if (e.end === null || e.end > t) e.end = Math.max(e.at, t);
      }
    }
    this.lanes.clear();
    this.running = false;
    this.emit('stop');
    this.emit('change');
  }

  // ---- recording into the arrangement --------------------------------------------------------------------
  /** Starts recording at the next bar (or at the first launch); clips go after the end of the arrangement. */
  startRec() {
    const p = this.getProject();
    this.rec = { start: this.running ? this.nextBar() : null, base: Math.ceil(projectEnd(p)) };
    this.emit('rec', true);
  }

  /** Writes what played since the recording started as clips. Returns how many were added. */
  stopRec(t = this.now()) {
    const rec = this.rec;
    this.rec = null;
    this.emit('rec', false);
    if (!rec) return 0;
    const start = rec.start ?? this.t0;
    const end = t;
    const takes = [];
    for (const [laneId, list] of this.lanes) {
      for (const e of list) {
        const a = Math.max(e.at, start), b = Math.min(e.end ?? end, end);
        if (b - a < 0.05) continue;
        takes.push({ laneId, srcId: e.srcId, startBar: (a - start) / this.bd, endBar: (b - start) / this.bd, offset: (a - e.at) });
      }
    }
    return writeTakes(this.getProject(), takes, rec.base);
  }
}

/**
 * Session takes → arrangement clips. Bars are rounded to the beat; a take that joined a loop midway keeps its place
 * in the loop (offset). Pure, for the tests.
 */
export function writeTakes(p, takes, base) {
  let n = 0;
  const q = (x) => Math.round(x * 4) / 4;
  for (const t of takes) {
    const start = q(t.startBar), end = q(t.endBar);
    if (end - start < 0.25 || !p.sources[t.srcId]) continue;
    const clip = addClip(p, { laneId: t.laneId, srcId: t.srcId, start: base + start, length: end - start });
    const dur = p.sources[t.srcId].duration;
    clip.offset = dur > 0 ? ((t.offset || 0) % dur) / barDur(p) : 0;
    n++;
  }
  return n;
}
