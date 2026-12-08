// SPDX-License-Identifier: GPL-3.0-only
// Plays the arrangement in real time: a look-ahead scheduler over segments(), looping the loop region.
import { Emitter } from '../util/emitter.js';
import { segments, projectEnd, barDur } from '../model/project.js';

const AHEAD = 0.25;   // seconds scheduled ahead
const TICK = 50;      // ms between scheduler runs

export class Player extends Emitter {
  constructor(ctx, getProject, buffers) {
    super();
    this.ctx = ctx;
    this.getProject = getProject;
    this.buffers = buffers;     // Map srcId → AudioBuffer
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.lanes = new Map();
    this.playing = false;
    this.position = 0;          // seconds in the arrangement while stopped
    this.nodes = new Set();
    this.metronome = false;
  }

  _lane(lane) {
    let g = this.lanes.get(lane.id);
    if (!g) { g = this.ctx.createGain(); g.connect(this.master); this.lanes.set(lane.id, g); }
    return g;
  }

  /** Lane gains, mutes and the master follow the project at once (also while playing). */
  syncMix() {
    const p = this.getProject();
    const solo = p.lanes.some((l) => l.solo);
    for (const lane of p.lanes) {
      const on = solo ? lane.solo : !lane.mute;
      this._lane(lane).gain.setTargetAtTime(on ? lane.gain : 0, this.ctx.currentTime, 0.015);
    }
    this.master.gain.setTargetAtTime(p.master ?? 1, this.ctx.currentTime, 0.015);
  }

  get time() {
    if (!this.playing) return this.position;
    return this._arrTime(this.ctx.currentTime);
  }

  _arrTime(ctxTime) {
    const p = this.getProject();
    const t = this.t0 + (ctxTime - this.ctx0);
    const loop = this._loopSec(p);
    if (loop && t >= loop.end) return loop.start + ((t - loop.start) % (loop.end - loop.start));
    return t;
  }

  _loopSec(p) {
    if (!p.loop || !(p.loop.end > p.loop.start)) return null;
    const bd = barDur(p);
    return { start: p.loop.start * bd, end: p.loop.end * bd };
  }

  seek(sec) {
    const was = this.playing;
    if (was) this.stop(false);
    this.position = Math.max(0, sec);
    if (was) this.play();
    this.emit('seek', this.position);
  }

  async play() {
    if (this.playing) return;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.syncMix();
    this.playing = true;
    this.ctx0 = this.ctx.currentTime + 0.05;
    this.t0 = this.position;
    this.scheduledTo = this.t0;        // arrangement time scheduled up to (unwrapped)
    this._run();
    this.timer = setInterval(() => this._run(), TICK);
    this.emit('play');
  }

  stop(rewind = false) {
    if (!this.playing) { if (rewind) { this.position = 0; this.emit('seek', 0); } return; }
    this.position = rewind ? 0 : this.time;
    this.playing = false;
    clearInterval(this.timer);
    for (const n of this.nodes) { try { n.stop(); } catch { /* ended */ } }
    this.nodes.clear();
    this.emit('stop');
  }

  _run() {
    const p = this.getProject();
    const horizon = this.ctx.currentTime + AHEAD;                   // context time
    const unwrappedEnd = this.t0 + (horizon - this.ctx0);
    const loop = this._loopSec(p);
    const end = loop ? Infinity : projectEnd(p) * barDur(p);
    if (!loop && this.t0 + (this.ctx.currentTime - this.ctx0) > end + 0.1) {
      this.stop(false);
      this.position = 0;
      this.emit('ended');
      return;
    }
    while (this.scheduledTo < unwrappedEnd) {
      const from = this.scheduledTo;
      let to = unwrappedEnd;
      // the unwrapped time maps to the arrangement; with a loop, cut at each wrap
      let arrFrom = from, offset = 0;
      if (loop && from >= loop.end) {
        const len = loop.end - loop.start;
        const k = Math.floor((from - loop.start) / len);
        offset = k * len;
        arrFrom = from - offset;
      }
      if (loop) to = Math.min(to, loop.end + offset);
      const arrTo = to - offset;
      for (const s of segments(p, { from: arrFrom, to: arrTo })) this._schedule(s, s.when + offset);
      this.scheduledTo = to;
    }
  }

  _schedule(s, arrWhen) {
    const buf = this.buffers.get(s.src.id);
    if (!buf) return;
    const p = this.getProject();
    const lane = p.lanes.find((l) => l.id === s.clip.laneId);
    if (!lane) return;
    const node = this.ctx.createBufferSource();
    node.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = s.clip.gain;
    node.connect(g).connect(this._lane(lane));
    const when = this.ctx0 + (arrWhen - this.t0);
    const late = Math.max(0, this.ctx.currentTime - when);
    node.start(when + late, s.offset + late, Math.max(0.001, s.duration - late));
    this.nodes.add(node);
    node.onended = () => this.nodes.delete(node);
  }

  /** Plays one source (the library's preview). */
  preview(srcId) {
    this.stopPreview();
    const buf = this.buffers.get(srcId);
    if (!buf) return;
    const n = this.ctx.createBufferSource();
    n.buffer = buf;
    n.connect(this.master);
    n.start();
    this._preview = n;
    n.onended = () => { if (this._preview === n) { this._preview = null; this.emit('preview-end'); } };
  }
  stopPreview() {
    try { this._preview?.stop(); } catch { /* ended */ }
    this._preview = null;
  }
}
