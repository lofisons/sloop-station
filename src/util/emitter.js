// SPDX-License-Identifier: GPL-3.0-only
export class Emitter {
  constructor() { this._h = new Map(); }
  on(type, fn) {
    if (!this._h.has(type)) this._h.set(type, new Set());
    this._h.get(type).add(fn);
    return () => this.off(type, fn);
  }
  off(type, fn) { this._h.get(type)?.delete(fn); }
  emit(type, payload) {
    for (const fn of [...(this._h.get(type) || [])]) {
      try { fn(payload); } catch (e) { console.error(`[${type}]`, e); }
    }
  }
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
