// SPDX-License-Identifier: GPL-3.0-only
// Records its input in chunks, each tagged with the context frame it starts at (AudioWorkletGlobalScope's
// currentFrame), so the main thread can cut exact bar-aligned ranges from it.
const CHUNK = 2048;

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.l = new Float32Array(CHUNK);
    this.r = new Float32Array(CHUNK);
    this.n = 0;
    this.start = 0;
    this.peak = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const frames = input && input[0] ? input[0].length : 128;
    if (this.n === 0) this.start = currentFrame;
    const L = input && input[0];
    const R = input && (input[1] || input[0]);
    for (let i = 0; i < frames; i++) {
      const a = L ? L[i] : 0, b = R ? R[i] : 0;
      this.l[this.n + i] = a;
      this.r[this.n + i] = b;
      const m = Math.max(Math.abs(a), Math.abs(b));
      if (m > this.peak) this.peak = m;
    }
    this.n += frames;
    if (this.n >= CHUNK) {
      this.port.postMessage({ frame: this.start, l: this.l, r: this.r, peak: this.peak }, [this.l.buffer, this.r.buffer]);
      this.l = new Float32Array(CHUNK);
      this.r = new Float32Array(CHUNK);
      this.n = 0;
      this.peak = 0;
    }
    return true;
  }
}

registerProcessor('mjolnir-capture', CaptureProcessor);
