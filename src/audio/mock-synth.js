// SPDX-License-Identifier: GPL-3.0-only
// The demo device's sound: plays MockSloop's steps with simple WebAudio voices (a stand-in for the FM-1's
// engines, not an emulation of them). Its output is what the capture engine records in demo mode.
import { P, G } from '../protocol/params.js';
import { DRUM_LANES } from '../protocol/sysex.js';

const LEVEL_GAIN = [0.8, 0.3, 0.55, 1.0];   // NORM GHOST SOFT HARD

export class MockSynth {
  constructor(ctx, mock) {
    this.ctx = ctx;
    this.mock = mock;
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.noise = this._noiseBuffer();
    this.tracks = [0, 1, 2, 3].map(() => {
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner();
      const rev = ctx.createGain();
      const dly = ctx.createGain();
      g.connect(pan).connect(this.out);
      pan.connect(rev);
      pan.connect(dly);
      return { g, pan, rev, dly };
    });
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.2);
    this.reverbOut = ctx.createGain();
    this.reverbOut.gain.value = 0.6;
    this.reverb.connect(this.reverbOut).connect(this.out);
    this.delay = ctx.createDelay(2);
    this.delayFb = ctx.createGain();
    this.delayFb.gain.value = 0.35;
    this.delay.connect(this.delayFb).connect(this.delay);
    this.delay.connect(this.out);
    this.tracks.forEach((t) => { t.rev.connect(this.reverb); t.dly.connect(this.delay); });
    mock.onStep = (track, i, time, data, tr) => this._step(track, time, data, tr, i);
    mock.onNoteIn = (track, note, vel) => this._live(track, note, vel);
    this._timer = null;
  }

  start() {
    if (this._timer) return;
    this._timer = setInterval(() => this.tick(), 25);
  }
  stop() { clearInterval(this._timer); this._timer = null; }
  tick() {
    this._mix();
    this.mock.advance(this.ctx.currentTime + 0.12);
  }

  _mix() {
    const now = this.ctx.currentTime;
    this.mock.tracks.forEach((tr, i) => {
      const t = this.tracks[i];
      const lvl = i === 3 ? this.mock.g[G.DRLVL] : tr.p[P.LEVEL];
      t.g.gain.setTargetAtTime((lvl / 104) ** 2 * (i === 3 ? 1 : 0.5), now, 0.02);
      t.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, tr.p[P.PAN] / 64)), now, 0.02);
      t.rev.gain.setTargetAtTime((tr.p[P.REV] / 127) * 0.8, now, 0.05);
      t.dly.gain.setTargetAtTime((tr.p[P.DLY] / 127) * 0.7, now, 0.05);
    });
    this.delay.delayTime.setTargetAtTime((60 / this.mock.bpm) * 0.75, now, 0.05);
  }

  _noiseBuffer() {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _impulse(sec) {
    const n = Math.round(this.ctx.sampleRate * sec);
    const b = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    }
    return b;
  }

  /** A note played into the demo FM-1 (the app's keyboard and pads, the step editor's preview). */
  _live(track, note, vel) {
    if (!vel || this.ctx.state !== 'running') return;
    const tr = this.mock.tracks[track];
    const t = this.ctx.currentTime + 0.01;
    if (tr.drum) {
      const lane = DRUM_LANES.findIndex((l) => l.gm === note);
      if (lane >= 0) this._drum(lane, t, vel / 127, track, tr);
    } else this._note(track, tr, note, t, 0.3, vel / 127);
  }

  _step(track, time, data, tr, index) {
    const stepDur = this.mock.stepDur(track);
    if (data.lanes) {
      data.lanes.forEach((ln, lane) => {
        if (!ln.on) return;
        const hits = ln.ratchet + 1;
        for (let h = 0; h < hits; h++) this._drum(lane, time + (h * stepDur) / hits, LEVEL_GAIN[ln.level], track, tr);
      });
      return;
    }
    const s = data.step;
    if (!s || s.time !== 0 || !s.notes.length) return;
    // following TIE steps hold the note: the gate runs to the last of them
    let ties = 0;
    const len = this.mock.lenOf(track);
    while (index !== undefined && ties < len - 1 && tr.steps[(index + ties + 1) % len]?.time === 1) ties++;
    const gate = ties ? stepDur * (ties + 0.9) : stepDur * Math.max(0.1, (tr.p[P.SGATE] / 64)) * 0.9;
    s.notes.forEach((n, k) => {
      const lv = (s.lvl >> (2 * k)) & 3;
      this._note(track, tr, n, time, gate, (s.vel / 127) * LEVEL_GAIN[lv]);
    });
  }

  _env(g, t, peak, a, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _osc(type, f0, f1, t, glide) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    return o;
  }

  _noise(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
    return s;
  }

  _drum(lane, t, vel, track) {
    const ctx = this.ctx, dest = this.tracks[track].g;
    const g = ctx.createGain();
    g.connect(dest);
    const filt = (type, f, q = 1) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
    const tone = (type, f0, f1, glide, dur, peak) => {
      const o = this._osc(type, f0, f1, t, glide);
      const eg = ctx.createGain();
      this._env(eg, t, peak * vel, 0.002, dur);
      o.connect(eg).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const noise = (type, f, dur, peak, q = 1, at = 0) => {
      const s = this._noise(t + at, dur);
      const eg = ctx.createGain();
      this._env(eg, t + at, peak * vel, 0.001, dur);
      s.connect(filt(type, f, q)).connect(eg).connect(g);
    };
    switch (lane) {
      case 0: tone('sine', 150, 45, 0.08, 0.45, 1.0); noise('lowpass', 1200, 0.01, 0.3); break;
      case 1: tone('sine', 110, 38, 0.1, 0.6, 1.0); break;
      case 2: case 8: tone('triangle', lane === 2 ? 190 : 230, 160, 0.05, 0.12, 0.5); noise('bandpass', lane === 2 ? 1800 : 2500, 0.18, 0.7, 0.8); break;
      case 3: [0, 0.012, 0.024].forEach((d) => noise('bandpass', 1500, 0.02, 0.5, 2, d)); noise('bandpass', 1300, 0.2, 0.6, 1.5, 0.03); break;
      case 4: noise('highpass', 7500, 0.045, 0.35); break;
      case 5: noise('highpass', 7000, 0.32, 0.3); break;
      case 6: noise('highpass', 6500, 0.08, 0.25); break;
      case 7: tone('square', 1700, 0, 0, 0.025, 0.2); break;
      case 9: tone('sine', 120, 85, 0.15, 0.35, 0.8); break;
      case 10: tone('sine', 200, 140, 0.12, 0.28, 0.7); break;
      case 11: noise('highpass', 4500, 1.4, 0.35); break;
      case 12: noise('bandpass', 8000, 0.7, 0.2, 0.7); tone('sine', 620, 0, 0, 0.5, 0.05); break;
      case 13: noise('highpass', 6000, 0.07, 0.25); break;
      case 14: tone('sine', 330, 290, 0.05, 0.22, 0.6); break;
      case 15: tone('square', 540, 0, 0, 0.25, 0.12); tone('square', 800, 0, 0, 0.25, 0.12); break;
      default: break;
    }
  }

  _note(track, tr, note, t, gate, vel) {
    const ctx = this.ctx;
    const f = 440 * 2 ** ((note - 69) / 12);
    const engine = tr.engine;
    const types = ['sawtooth', 'square', 'sine', 'triangle'];
    const e = (k) => tr.p[tr.p.length - 8 + k] ?? 64;
    const o = this._osc(types[engine % 4], f, 0, t, 0);
    const o2 = this._osc(types[(engine + 1) % 4], f * 1.003, 0, t, 0);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const cut = 150 * 2 ** ((e(2) / 127) * 6);
    lp.frequency.setValueAtTime(cut * 3, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(80, cut), t + 0.15);
    lp.Q.value = 0.7 + (e(3) / 127) * 10;
    const eg = ctx.createGain();
    const atk = 0.002 + (tr.p[P.ATK] / 127) ** 2 * 1.5;
    const rel = 0.03 + (tr.p[P.REL] / 127) ** 2 * 1.5;
    const sus = Math.max(0.0002, (tr.p[P.SUS] / 127) * vel * 0.5);
    eg.gain.setValueAtTime(0.0001, t);
    eg.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel * 0.5), t + atk);
    eg.gain.exponentialRampToValueAtTime(sus, t + atk + 0.12);
    eg.gain.setValueAtTime(sus, t + Math.max(gate, atk + 0.12));
    eg.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(gate, atk + 0.12) + rel);
    const mix = ctx.createGain();
    mix.gain.value = 0.5;
    o.connect(mix);
    o2.connect(mix);
    mix.connect(lp).connect(eg).connect(this.tracks[track].g);
    const end = t + Math.max(gate, atk + 0.12) + rel + 0.05;
    [o, o2].forEach((x) => { x.start(t); x.stop(end); });
  }
}
