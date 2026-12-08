// SPDX-License-Identifier: GPL-3.0-only
// A stereo ring buffer addressed by absolute frame numbers (the AudioContext's frames).

export class FrameRing {
  constructor(capacity) {
    this.capacity = capacity;
    this.l = new Float32Array(capacity);
    this.r = new Float32Array(capacity);
    this.end = 0;        // one past the newest frame written
    this.begin = 0;      // the oldest frame still held
  }

  /** Writes frames starting at absolute frame `frame`. A gap (dropped chunk) is filled with silence. */
  write(frame, l, r) {
    if (frame > this.end) this._silence(this.end, frame - this.end);
    if (frame < this.end) {                           // overlap: keep only the new part
      const skip = this.end - frame;
      if (skip >= l.length) return;
      l = l.subarray(skip);
      r = r.subarray(skip);
      frame = this.end;
    }
    const cap = this.capacity;
    let pos = frame % cap;
    let i = 0;
    while (i < l.length) {
      const n = Math.min(l.length - i, cap - pos);
      this.l.set(l.subarray(i, i + n), pos);
      this.r.set(r.subarray(i, i + n), pos);
      i += n;
      pos = (pos + n) % cap;
    }
    this.end = frame + l.length;
    this.begin = Math.max(this.begin, this.end - cap);
  }

  _silence(frame, n) {
    const z = new Float32Array(Math.min(n, this.capacity));
    let left = n, f = frame;
    while (left > 0) {
      const k = Math.min(left, z.length);
      this.end = f;
      this.write(f, z.subarray(0, k), z.subarray(0, k));
      f += k;
      left -= k;
    }
  }

  has(start, length) {
    return start >= this.begin && start + length <= this.end;
  }

  /** Copies [start, start+length) out, or null if it is not (any more / yet) held. */
  read(start, length) {
    if (!this.has(start, length)) return null;
    const l = new Float32Array(length), r = new Float32Array(length);
    const cap = this.capacity;
    let pos = start % cap, i = 0;
    while (i < length) {
      const n = Math.min(length - i, cap - pos);
      l.set(this.l.subarray(pos, pos + n), i);
      r.set(this.r.subarray(pos, pos + n), i);
      i += n;
      pos = (pos + n) % cap;
    }
    return [l, r];
  }
}
