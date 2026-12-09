// SPDX-License-Identifier: GPL-3.0-only
// HOME's oscilloscope, as SLOOP draws it (ui_draw.c graph_scope: a rising zero crossing holds it still) and as
// lofisounds 2.0 prints a scope (core/scope.js, react/Scope.tsx): the signal as one 2 px line of ink over its
// register, the same line printed again a little down and to the right in the track's colour; no trail. Readings
// in its corners. It paints what the FM-1's USB audio plays (src/audio/input.js).
import { h } from './dom.js';
import { SCOPE, trace } from '../lofisounds/core/scope.js';

export class Scope {
  /** source(): {wave: Float32Array, peak} or null (no audio). */
  constructor(source) {
    this.source = source;
    this.canvas = h('canvas', { 'data-slot': 'scope-canvas', 'aria-hidden': 'true' });
    this.corners = {};
    const corner = (c) => (this.corners[c] = h('div', { 'data-slot': 'scope-reading', 'data-corner': c }));
    this.el = h('div.lofi-scope.home-scope', { role: 'img', 'data-slot': 'scope' }, this.canvas,
      corner('top-left'), corner('top-right'), corner('bottom-left'), corner('bottom-right'));
    this._raf = 0;
    this._frames = 0;
    // the inks are read from the sheet, and again when the system changes theme
    this._stale = () => { this._colors = null; };
    document.addEventListener('themechange', this._stale);
    this._frame = () => { this._paint(); this._raf = requestAnimationFrame(this._frame); };
  }

  start() { if (!this._raf) this._raf = requestAnimationFrame(this._frame); }
  stop() { cancelAnimationFrame(this._raf); this._raf = 0; document.removeEventListener('themechange', this._stale); }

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
    if (!this._colors || ++this._frames % 60 === 0) {
      // the canvas carries its inks as tokens (lofisounds.css): the line in ink, its register in the track's colour
      const cs = getComputedStyle(this.canvas);
      this._colors = { ink: cs.color, register: cs.outlineColor };
    }
    const col = this._colors;
    // a print has no trail: each frame is the whole picture
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, hh);
    const s = this.source();
    if (!s) return;
    const pts = trace(s.wave, w / dpr, hh / dpr);
    if (!pts.length) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineWidth = SCOPE.line;
    g.lineJoin = 'round';
    const stroke = (colour, off) => {
      g.strokeStyle = colour;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + off, y + off) : g.moveTo(x + off, y + off)));
      g.stroke();
    };
    stroke(col.register, SCOPE.register);
    stroke(col.ink, 0);
  }
}
