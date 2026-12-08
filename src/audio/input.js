// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's sound in the app: its USB audio (or the demo synth) feeds an analyser (HOME's oscilloscope, the level),
// can be heard through an output the user picks (monitor), and can be recorded (a song's export). The FM-1 has no
// USB audio output: nothing goes back to it.
import { Emitter } from '../util/emitter.js';

const WORKLET_URL = new URL('./capture-worklet.js', import.meta.url);

export class AudioInput extends Emitter {
  constructor(ctx) {
    super();
    this.ctx = ctx;
    this.source = null;
    this.stream = null;
    this.label = '';
    this.node = null;            // the recorder (an AudioWorklet), made on first use
    this.rec = null;             // a recording in progress: {chunks, frames}
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0;
    this.wave = new Float32Array(this.analyser.fftSize);
    this.monitor = ctx.createGain();
    this.monitor.gain.value = 0;
    this.monitor.connect(ctx.destination);
  }

  get attached() { return !!this.source; }

  async _recorder() {
    if (this.node) return this.node;
    await this.ctx.audioWorklet.addModule(WORKLET_URL);
    this.node = new AudioWorkletNode(this.ctx, 'mjolnir-capture', {
      numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit',
    });
    this.node.port.onmessage = (e) => this._chunk(e.data);
    this.source?.connect(this.node);
    return this.node;
  }

  _chunk({ l, r }) {
    if (!this.rec) return;
    this.rec.chunks.push([l, r]);
    this.rec.frames += l.length;
  }

  _wire(source) {
    this.source = source;
    source.connect(this.analyser);
    if (this.node) source.connect(this.node);
  }

  /** Listens to a node of this context (the demo synth); `monitor`: it is heard already, no monitor. */
  attachNode(node, label = 'demo') {
    this.detach();
    this._wire(node);
    this.label = label;
    this.emit('source', { kind: 'node', label });
  }

  /** Listens to an audio input (the FM-1's USB audio, "Felucca"). Resolves its label. */
  async attachInput(deviceId) {
    this.detach();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false, noiseSuppression: false, autoGainControl: false,
        channelCount: { ideal: 2 }, sampleRate: { ideal: this.ctx.sampleRate },
      },
    });
    this.stream = stream;
    const src = this.ctx.createMediaStreamSource(stream);
    this._wire(src);
    src.connect(this.monitor);
    const track = stream.getAudioTracks()[0];
    this.label = track?.label || 'audio';
    this.emit('source', { kind: 'input', label: this.label });
    return this.label;
  }

  detach() {
    try { this.source?.disconnect(); } catch { /* not connected */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source = null;
    this.stream = null;
    this.label = '';
    this.emit('source', null);
  }

  setMonitor(on) { this.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02); }

  /** Where the app's sound goes (desktop): an output's deviceId, '' for the system's. False where it cannot choose. */
  static get canPickOutput() { return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype; }
  async setOutput(deviceId) {
    if (!AudioInput.canPickOutput) return false;
    await this.ctx.setSinkId(deviceId || '');
    return true;
  }

  /** The waveform now (−1..1, fftSize samples) and its peak. */
  read() {
    this.analyser.getFloatTimeDomainData(this.wave);
    let peak = 0;
    for (let i = 0; i < this.wave.length; i++) { const a = Math.abs(this.wave[i]); if (a > peak) peak = a; }
    return { wave: this.wave, peak };
  }

  // ---- recording ----------------------------------------------------------------------------------------

  async startRecording() {
    await this._recorder();
    this.rec = { chunks: [], frames: 0, start: this.ctx.currentTime };
  }

  get recording() { return !!this.rec; }
  get recordedSeconds() { return this.rec ? this.rec.frames / this.ctx.sampleRate : 0; }

  /** Ends the recording: {channels: [L, R], sampleRate}, or null if none was running. */
  stopRecording() {
    const rec = this.rec;
    this.rec = null;
    if (!rec) return null;
    const l = new Float32Array(rec.frames), r = new Float32Array(rec.frames);
    let at = 0;
    for (const [cl, cr] of rec.chunks) { l.set(cl, at); r.set(cr, at); at += cl.length; }
    return { channels: [l, r], sampleRate: this.ctx.sampleRate };
  }
}

/** Trims silence (below about −60 dB) from both ends, leaving `pad` seconds; returns the same shape. */
export function trimSilence({ channels, sampleRate }, { floor = 0.001, pad = 0.05 } = {}) {
  const [l, r] = channels;
  const loud = (i) => Math.abs(l[i]) > floor || Math.abs(r[i]) > floor;
  let a = 0, b = l.length - 1;
  while (a < l.length && !loud(a)) a++;
  while (b > a && !loud(b)) b--;
  if (a >= l.length) return { channels: [new Float32Array(0), new Float32Array(0)], sampleRate };
  const p = Math.round(pad * sampleRate);
  a = Math.max(0, a - p);
  b = Math.min(l.length, b + 1 + p);
  return { channels: [l.slice(a, b), r.slice(a, b)], sampleRate };
}
