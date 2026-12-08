// SPDX-License-Identifier: GPL-3.0-only
// HOME's oscilloscope, as SLOOP draws it (ui_draw.c graph_scope: a rising zero crossing holds it still) and as
// lofisounds draws a scope (core/scope.js): sand on the ground with a long exposure, a dotted zero line, readings in
// its corners. It paints what the FM-1's USB audio plays (src/audio/input.js).
import { h } from './dom.js';
import { SCOPE, trigger, sampleY, grain, sand } from '../lofisounds/core/scope.js';

export class Scope {
  /** source(): {wave: Float32Array, peak} or null (no audio). */
  constructor(source) {
    this.source = source;
    this.canvas = h('canvas', { 'data-slot': 'scope-canvas', 'aria-hidden': 'true' });
    this.corners = {};
    const corner = (c) => (this.corners[c] = h('div', { 'data-slot': 'scope-reading', 'data-corner': c }));
    this.el = h('div.lofi-scope.home-scope', { role: 'img' }, this.canvas,
      corner('top-left'), corner('top-right'), corner('bottom-left'), corner('bottom-right'));
    this.rnd = sand(7);
    this._raf = 0;
    this._frame = () => { this._paint(); this._raf = requestAnimationFrame(this._frame); };
  }

  start() { if (!this._raf) this._raf = requestAnimationFrame(this._frame); }
  stop() { cancelAnimationFrame(this._raf); this._raf = 0; }

  /** A corner's reading: nodes or text. */
  read(corner, ...content) { this.corners[corner].replaceChildren(...content.filter((c) => c !== null && c !== undefined)); }

  _fit() {
    const c = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * dpr), hh = Math.round(c.clientHeight * dpr);
    if (!w || !hh) return null;
    if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; this._colors = null; }
    return { w, h: hh, dpr };
  }

  _paint() {
    const size = this._fit();
    if (!size) return;
    const { w, h: hh, dpr } = size;
    const g = this.canvas.getContext('2d');
    if (!this._colors) {
      const cs = getComputedStyle(this.canvas);
      this._colors = { ground: cs.backgroundColor, ink: cs.color, line: cs.borderTopColor };
    }
    const col = this._colors;
    // the long exposure: what was drawn fades under the ground
    g.globalAlpha = 1 - SCOPE.exposure;
    g.fillStyle = col.ground;
    g.fillRect(0, 0, w, hh);
    g.globalAlpha = 1;
    // the zero line, dotted
    g.fillStyle = col.line;
    const step = SCOPE.dots * dpr;
    for (let x = 0; x < w; x += step) g.fillRect(x, Math.round(hh / 2), dpr, dpr);
    const s = this.source();
    if (!s) return;
    const { wave } = s;
    const t0 = trigger(wave);
    const n = Math.floor(wave.length / 2);
    g.fillStyle = col.ink;
    const grains = Math.max(1, Math.round(w / n / dpr) + 1);
    let py = sampleY(wave[t0], hh);
    for (let i = 1; i < n; i++) {
      const x0 = ((i - 1) / (n - 1)) * w, x1 = (i / (n - 1)) * w;
      const y = sampleY(wave[t0 + i], hh);
      for (let k = 0; k < grains; k++) {
        const a = grain(this.rnd());
        if (a === null) continue;
        const f = k / grains;
        g.globalAlpha = a;
        g.fillRect(x0 + (x1 - x0) * f, py + (y - py) * f, dpr * 1.5, dpr * 1.5);
      }
      py = y;
    }
    g.globalAlpha = 1;
  }
}
