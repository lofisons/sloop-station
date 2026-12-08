// SPDX-License-Identifier: GPL-3.0-only
// Where the FM-1's bars start, in the capture's time line (seconds). Sources, best first:
//  - the MIDI clock SLOOP sends with GLO > MIDI 3 > CLOCK = OUT (START + 24 ticks a beat): exact;
//  - the LIVE state (each track's step, polled ~8×/s): an estimate, smoothed;
//  - the demo device's own bar callback: exact.
import { divSixteenths } from '../protocol/params.js';

export class BarClock {
  constructor() {
    this.anchor = null;      // the time of some bar start
    this.barDur = 240 / 90;
    this.source = 'none';
    this.running = false;
    this._ticks = -1;        // ticks since the downbeat after START (-1: phase unknown)
    this._startPending = false;
    this._lastTick = null;
    this._tickDur = null;
  }

  setTempo(bpm) {
    if (!(bpm > 0)) return;
    // the clock's measured tempo wins while it runs
    if (this.source === 'clock' && this._tickDur && this.running) return;
    this.barDur = 240 / bpm;
  }

  // ---- MIDI clock ---------------------------------------------------------------------------------------
  clockStart() {
    this._startPending = true;
    this.running = true;
    this._ticks = -1;
  }
  clockStop() {
    this.running = false;
    this._startPending = false;
  }
  clockTick(t) {
    if (this._lastTick !== null) {
      const d = t - this._lastTick;
      if (d > 0.002 && d < 0.1) this._tickDur = this._tickDur ? this._tickDur * 0.9 + d * 0.1 : d;
    }
    this._lastTick = t;
    if (this._startPending) {           // the first tick after START is the downbeat
      this._startPending = false;
      this._ticks = 0;
      this.anchor = t;
      this.source = 'clock';
    } else if (this._ticks >= 0) {
      this._ticks++;
      if (this._ticks % 96 === 0) { this.anchor = t; this.source = 'clock'; }
    }
    if (this._tickDur) {
      this.running = true;
      if (this.source === 'clock') this.barDur = this._tickDur * 96;
    }
  }

  // ---- LIVE estimate --------------------------------------------------------------------------------------
  /**
   * t: when the state was read; tracks: [{step, len}], divs: each track's DIV index. Uses the track whose
   * pattern is the longest whole number of bars (all patterns start together at PLAY).
   */
  live(t, playing, tracks, divs) {
    if (!playing) { if (this.source !== 'clock') this.running = false; return; }
    if (this.source === 'clock' && this._ticks >= 0 && this.running) return;
    let best = null;
    tracks.forEach((tr, i) => {
      const six = divSixteenths(divs[i] ?? 2);
      const total = tr.len * six;
      if (total % 16 !== 0) return;
      if (!best || total > best.total) best = { tr, six, total };
    });
    if (!best) return;
    // the step index means "somewhere in that step": take its middle
    const intoBar = ((((best.tr.step + 0.5) * best.six) % 16) / 16) * this.barDur;
    const est = t - intoBar;
    this.running = true;
    if (this.anchor === null || this.source === 'none') {
      this.anchor = est;
      this.source = 'live';
      return;
    }
    let err = (est - this.anchor) % this.barDur;
    if (err > this.barDur / 2) err -= this.barDur;
    if (err < -this.barDur / 2) err += this.barDur;
    this.anchor += err * 0.25;
    this.source = 'live';
  }

  // ---- exact bars (demo) ------------------------------------------------------------------------------------
  bar(t, barDur) {
    this.anchor = t;
    if (barDur) this.barDur = barDur;
    this.source = 'exact';
    this.running = true;
  }

  // ---- queries ------------------------------------------------------------------------------------------------
  get known() { return this.anchor !== null; }

  nextBar(t) {
    if (this.anchor === null) return t;
    return this.anchor + Math.ceil((t - this.anchor) / this.barDur - 1e-9) * this.barDur;
  }
  lastBar(t) {
    if (this.anchor === null) return t;
    return this.anchor + Math.floor((t - this.anchor) / this.barDur + 1e-9) * this.barDur;
  }
  /** Position inside the bar, 0..1. */
  phase(t) {
    if (this.anchor === null) return 0;
    const x = ((t - this.anchor) / this.barDur) % 1;
    return x < 0 ? x + 1 : x;
  }
}
