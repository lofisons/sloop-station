// SPDX-License-Identifier: GPL-3.0-only
// MIDI byte stream → whole messages, as Web MIDI delivers them. Android's MIDI API hands over bytes in
// whatever chunks the USB packets carried (a SysEx reply can come in many); the app's protocol code expects
// one complete message per event. Real-time bytes (the clock) are passed on at once, also from inside a
// SysEx; running status is expanded.

const MAX_SYSEX = 65536;

/** Data bytes after a status byte (channel and system common messages); -1: not a message start. */
function dataLength(status) {
  switch (status & 0xf0) {
    case 0x80: case 0x90: case 0xa0: case 0xb0: case 0xe0: return 2;
    case 0xc0: case 0xd0: return 1;
    default: break;
  }
  switch (status) {
    case 0xf1: case 0xf3: return 1;
    case 0xf2: return 2;
    case 0xf6: return 0;
    default: return -1;
  }
}

export class MidiFramer {
  /** @param {(data: Uint8Array, timestamp: number) => void} onMessage */
  constructor(onMessage) {
    this.onMessage = onMessage;
    this.reset();
  }

  reset() {
    this.sysex = null;          // bytes of a SysEx being received, or 'skip' after an overlong one
    this.running = 0;           // running status (channel messages only)
    this.msg = [];              // the message being assembled (status first)
    this.need = 0;
  }

  /** Feeds a chunk of bytes received at `timestamp`. */
  push(bytes, timestamp) {
    for (const b of bytes) this._byte(b & 0xff, timestamp);
  }

  _emit(bytes, t) { this.onMessage(Uint8Array.from(bytes), t); }

  _byte(b, t) {
    if (b >= 0xf8) { this._emit([b], t); return; }              // real time: anywhere, at once
    if (this.sysex !== null) {
      if (b === 0xf7) {
        if (this.sysex !== 'skip') { this.sysex.push(b); this._emit(this.sysex, t); }
        this.sysex = null;
        return;
      }
      if (b < 0x80) {
        if (this.sysex !== 'skip') {
          this.sysex.push(b);
          if (this.sysex.length > MAX_SYSEX) this.sysex = 'skip';
        }
        return;
      }
      this.sysex = null;                                           // cut short by another status: dropped
    }
    if (b === 0xf0) { this.sysex = [b]; this.running = 0; this.msg = []; return; }
    if (b >= 0x80) {
      const n = dataLength(b);
      this.running = b < 0xf0 ? b : 0;                             // system common ends running status
      this.msg = [];
      if (n < 0) return;                                           // F4, F5, a stray F7
      if (n === 0) { this._emit([b], t); return; }
      this.msg = [b];
      this.need = n;
      return;
    }
    // a data byte
    if (!this.msg.length) {
      if (!this.running) return;                                   // nothing to belong to
      this.msg = [this.running];
      this.need = dataLength(this.running);
    }
    this.msg.push(b);
    if (this.msg.length === this.need + 1) {
      this._emit(this.msg, t);
      this.msg = [];
    }
  }
}
