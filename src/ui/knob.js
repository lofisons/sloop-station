// SPDX-License-Identifier: GPL-3.0-only
// A knob that mirrors one of the FM-1's: drag (up/down or left/right), wheel, arrow keys, double click for the
// default. set(value, {fromDevice}) moves it without calling onInput, and flashes it when the FM-1 moved it.
import { h, svg } from './dom.js';
import { formatValue } from '../protocol/params.js';
import { knob as knobGeometry, knobSize } from '../lofisounds/core/geometry.js';
import { bandStyle } from '../model/bands.js';

// lofisounds' knob (2.0, board 03), in lofisounds' own markup so lofisounds.css draws it: from its edge inward the
// travel (3 px, in the thing's colour: --tone; ink without one), eleven ticks, then the cap, a flat disc outlined
// in ink with its lower right shaded and one hard shadow, the needle from its middle; its word under it in
// capitals and its value at rest under the word. In the hand the cap is ink and its shadow peach. Sizes in px,
// made fit for a finger on a touch screen (44 at least).
const SIZES = { md: 60, sm: 48, xs: 36 };
const coarse = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

export class Knob {
  constructor({ desc, value, hue = null, onInput, size = 'md' }) {
    this.desc = desc;
    this.value = value ?? desc.def ?? 0;
    this.onInput = onInput;
    this.px = knobSize(SIZES[size] || SIZES.md, coarse());
    const px = this.px;
    const g = knobGeometry(px, 0);
    const line = (cls) => svg('line', { class: cls });
    this.ticks = g.ticks.map((t) => {
      const l = line(t.long ? 'tick long' : 'tick');
      l.setAttribute('x1', t.from[0]); l.setAttribute('y1', t.from[1]); l.setAttribute('x2', t.to[0]); l.setAttribute('y2', t.to[1]);
      return l;
    });
    this.ring = svg('circle', { class: 'ring', cx: g.ring.c, cy: g.ring.c, r: g.ring.r });
    this.shade = svg('path', { class: 'shade', d: g.shade });
    this.fill = svg('path', { class: 'travel' });
    this.needle = line('needle');
    this.svg = svg('svg', { width: px, height: px, viewBox: `0 0 ${px} ${px}`, class: 'knob-svg', 'aria-hidden': 'true' },
      ...this.ticks, this.ring, this.shade, this.fill, this.needle);
    this.valueEl = h('span.knob-value.lofi-knob-at-rest');
    this.labelEl = h('span.knob-label.lofi-knob-name');
    this.el = h(`div.knob.lofi-knob.knob-${size}`, {
      tabindex: 0, role: 'slider',
      style: { ...(hue === null ? {} : bandStyle(hue)), '--lofi-knob': `${px}px`, '--lofi-knob-tick': g.tick, '--lofi-knob-needle': g.needleW, '--lofi-knob-shadow': `${g.shadow}px` },
    }, h('div', { 'data-slot': 'knob-control' }, this.svg), this.labelEl, this.valueEl);
    this._bind();
    this.setDesc(desc);
  }

  setDesc(desc) {
    this.desc = desc;
    this.labelEl.textContent = desc.label;
    this.el.setAttribute('aria-label', desc.label);
    this.el.setAttribute('aria-valuemin', desc.min);
    this.el.setAttribute('aria-valuemax', desc.max);
    const fixed = !(desc.max > desc.min);
    this.el.classList.toggle('fixed', fixed);
    this.el.toggleAttribute('data-disabled', fixed);
    this._draw();
  }

  set(value, { fromDevice = false } = {}) {
    if (value === undefined || value === null) return;
    const changed = value !== this.value;
    this.value = value;
    this._draw();
    if (fromDevice && changed) {
      this.el.classList.remove('flash');
      void this.el.offsetWidth;
      this.el.classList.add('flash');
    }
  }

  _frac(v = this.value) {
    const { min, max } = this.desc;
    return max > min ? (v - min) / (max - min) : 0;
  }

  _draw() {
    const { min, max } = this.desc;
    const f = Math.max(0, Math.min(1, this._frac()));
    const anchor = min < 0 && max > 0 ? this._frac(0) : 0;          // a bipolar value (pan, detune) from its middle
    const g = knobGeometry(this.px, f, anchor);
    this.fill.setAttribute('d', g.travel);
    const [a, b] = [g.needle.from, g.needle.to];
    this.needle.setAttribute('x1', a[0]); this.needle.setAttribute('y1', a[1]);
    this.needle.setAttribute('x2', b[0]); this.needle.setAttribute('y2', b[1]);
    const text = formatValue(this.desc, this.value);
    this.valueEl.textContent = text;
    this.el.setAttribute('aria-valuenow', this.value);
    this.el.setAttribute('aria-valuetext', text);
  }

  _commit(v) {
    const { min, max } = this.desc;
    const nv = Math.max(min, Math.min(max, Math.round(v)));
    if (nv === this.value) return;
    this.value = nv;
    this._draw();
    this.onInput?.(nv);
  }

  _bind() {
    const el = this.el;
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      if (!(this.desc.max > this.desc.min)) return;
      el.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY, v: this.value };
      el.classList.add('active');
      el.dataset.dragging = '';
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const range = this.desc.max - this.desc.min;
      const px = e.shiftKey ? 600 : 180;                      // pixels for the whole range
      const d = (e.clientX - start.x) - (e.clientY - start.y);
      this._commit(start.v + (d / px) * range);
    });
    const end = () => { start = null; el.classList.remove('active'); delete el.dataset.dragging; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => this._commit(this.desc.def ?? 0));
    el.addEventListener('wheel', (e) => {
      if (!(this.desc.max > this.desc.min)) return;
      e.preventDefault();
      const step = this._step(e.shiftKey);
      this._commit(this.value + (e.deltaY < 0 ? step : -step));
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      // lofisounds: Escape lets a drag go back where it started
      if (e.key === 'Escape' && start) { e.preventDefault(); this._commit(start.v); end(); return; }
      const step = this._step(e.shiftKey);
      const k = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 8, PageDown: -step * 8 }[e.key];
      if (k) { e.preventDefault(); this._commit(this.value + k); }
      else if (e.key === 'Home') this._commit(this.desc.min);
      else if (e.key === 'End') this._commit(this.desc.max);
    });
  }

  _step(fine) {
    const range = this.desc.max - this.desc.min;
    return fine || range <= 32 ? 1 : Math.max(1, Math.round(range / 64));
  }
}
