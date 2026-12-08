// SPDX-License-Identifier: GPL-3.0-only
// The capture engine: records the FM-1's USB audio (or the demo synth) all the time into a ring buffer and
// cuts loops out of it, aligned to the device's bars: the next N bars, or the last N bars (retroactive).
import { Emitter } from '../util/emitter.js';
import { FrameRing } from './ring.js';

const WORKLET_URL = new URL('./capture-worklet.js', import.meta.url);

export class CaptureEngine extends Emitter {
  constructor(ctx, clock, { seconds = 75 } = {}) {
    super();
    this.ctx = ctx;
    this.clock = clock;
    this.ring = new FrameRing(Math.ceil(ctx.sampleRate * seconds));
    this.latency = 0;          // seconds the sound takes to reach the recorder (compensation)
    this.source = null;
    this.stream = null;
    this.node = null;
    this.peak = 0;
    this.free = null;          // a free recording in progress: {start, chunks}
    this.monitor = ctx.createGain();
    this.monitor.gain.value = 0;
    this.monitor.connect(ctx.destination);
  }

  async init() {
    if (this.node) return;
    await this.ctx.audioWorklet.addModule(WORKLET_URL);
    this.node = new AudioWorkletNode(this.ctx, 'mjolnir-capture', {
      numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit',
    });
    this.node.port.onmessage = (e) => this._chunk(e.data);
  }

  _chunk({ frame, l, r, peak }) {
    this.ring.write(frame, l, r);
    this.peak = Math.max(peak, this.peak * 0.85);
    if (this.free) this.free.chunks.push({ frame, l, r });
  }

  /** Records from a node of this context (the demo synth). */
  async attachNode(node, { latency = 0 } = {}) {
    await this.init();
    this.detach();
    this.source = node;
    node.connect(this.node);
    this.latency = latency;
    this.emit('source', { kind: 'node' });
  }

  /** Records from an audio input (the FM-1's USB audio, "Felucca"). */
  async attachInput(deviceId) {
    await this.init();
    this.detach();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        channelCount: { ideal: 2 }, sampleRate: { ideal: this.ctx.sampleRate },
      },
    });
    this.stream = stream;
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.node);
    this.source.connect(this.monitor);
    const track = stream.getAudioTracks()[0];
    this.emit('source', { kind: 'input', label: track?.label || 'audio' });
    return track?.label;
  }

  detach() {
    try { this.source?.disconnect(); } catch { /* not connected */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source = null;
    this.stream = null;
  }

  setMonitor(on) { this.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02); }

  get now() { return this.ctx.currentTime; }

  /** performance.now() milliseconds (MIDI event time stamps) → this context's time. */
  perfToCtx(ms) {
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && ts.performanceTime) {
      // contextTime is what is heard at performanceTime; the graph runs ahead of it by the output latency
      const ahead = (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0);
      return ts.contextTime + (ms - ts.performanceTime) / 1000 + ahead;
    }
    return this.ctx.currentTime + (ms - performance.now()) / 1000;
  }

  /** Inputs to their audio, seconds in the context → the recorded frame (the latency compensated). */
  frameAt(t) { return Math.round((t + this.latency) * this.ctx.sampleRate); }

  /** Cuts [t0, t0 + dur) once it has been recorded. */
  async cut(t0, dur, { signal } = {}) {
    const start = this.frameAt(t0);
    const length = Math.round(dur * this.ctx.sampleRate);
    for (;;) {
      if (signal?.aborted) throw new DOMException('cancelled', 'AbortError');
      const got = this.ring.read(start, length);
      if (got) return { channels: got, sampleRate: this.ctx.sampleRate };
      if (start < this.ring.begin) throw new Error('Ese audio ya no está en el búfer de captura');
      await new Promise((r) => setTimeout(r, 40));
    }
  }

  /**
   * A loop of `bars` bars. when: 'next' (starts at the next bar) or 'last' (the bars that just played).
   * Emits 'armed' {start, end} for 'next'.
   */
  async captureBars(bars, when = 'next', { signal, startAt = null } = {}) {
    const barDur = this.clock.barDur;
    const dur = bars * barDur;
    let start;
    if (startAt !== null) {
      start = startAt;
      this.emit('armed', { start, end: start + dur });
    } else if (when === 'last') {
      const end = this.clock.lastBar(this.now - this.latency - 0.06);
      start = end - dur;
    } else {
      start = this.clock.nextBar(this.now + 0.03);
      this.emit('armed', { start, end: start + dur });
    }
    const res = await this.cut(start, dur, { signal });
    return { ...res, bars, barDur, start };
  }

  /** Free recording: everything from now until stopFree(). */
  startFree() {
    this.free = { start: this.now, chunks: [] };
    // keep the audio just before the start too: snapping to the bar may move the start back
    const back = Math.min(this.ring.end - this.ring.begin, Math.round(this.clock.barDur * 1.5 * this.ctx.sampleRate));
    const pre = this.ring.read(this.ring.end - back, back);
    if (pre) this.free.chunks.push({ frame: this.ring.end - back, l: pre[0], r: pre[1] });
    return this.free.start;
  }
  stopFree({ snap = true } = {}) {
    const f = this.free;
    this.free = null;
    if (!f) return null;
    let t0 = f.start, t1 = this.now;
    if (snap && this.clock.known) {
      t0 = this.clock.lastBar(t0 + this.clock.barDur * 0.25);
      t1 = this.clock.nextBar(t1 - this.clock.barDur * 0.25);
    }
    const start = this.frameAt(t0), end = this.frameAt(t1);
    const length = Math.max(0, end - start);
    const l = new Float32Array(length), r = new Float32Array(length);
    for (const c of f.chunks) {
      const from = Math.max(start, c.frame), to = Math.min(end, c.frame + c.l.length);
      if (to <= from) continue;
      l.set(c.l.subarray(from - c.frame, to - c.frame), from - start);
      r.set(c.r.subarray(from - c.frame, to - c.frame), from - start);
    }
    const bars = this.clock.known ? Math.round((t1 - t0) / this.clock.barDur) : 0;
    return { channels: [l, r], sampleRate: this.ctx.sampleRate, bars, barDur: this.clock.barDur, start: t0 };
  }
}
