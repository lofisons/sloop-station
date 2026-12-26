// SPDX-License-Identifier: GPL-3.0-only
// A knob that mirrors one of the FM-1's: drag (up/down or left/right), wheel, arrow keys, double click for the
// default. set(value, {fromDevice}) moves it without calling onInput, and flashes it when the FM-1 moved it.
import { h, svg } from './dom.js';
import { formatValue } from '../protocol/params.js';
import { Body, FEEL, Register } from '../design/silk/body.js';
import { arc, deg, dial } from '../design/silk/caps.js';
import { sleep, wake } from '../design/silk/clock.js';

// The knob, as Silk prints it: its marks, its travel in the accent, a cap with teeth that stands on its foot and goes
// down under a hand, the needle at the value and the same needle in the accent, which comes after it and hides under
// it at rest. Its word is over it, its value under it. Sizes in px, made fit for a finger on a touch screen.
const SIZES = { md: 60, sm: 52, xs: 44 };
const coarse = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
const clamp = (x) => Math.min(1, Math.max(0, x));

export class Knob {
  constructor({ desc, value, onInput, size = 'md' }) {
    this.desc = desc;
    this.value = value ?? desc.def ?? 0;
    this.onInput = onInput;
    const d = this.d = dial(Math.max(coarse() ? 48 : 0, SIZES[size] || SIZES.md));
    const line = (cls) => ([x1, y1, x2, y2]) => svg('line', { ...(cls ? { class: cls } : {}), x1, y1, x2, y2 });
    this.travel = svg('path', { class: 'travel' });
    this.foot = svg('path', { class: 'foot' });
    this.teeth = svg('g', { class: 'teeth' }, d.teeth.map(line()));
    this.second = line('second')(d.needle);
    this.needle = line('needle')(d.needle);
    this.top = svg('g', {}, svg('circle', { class: 'cap', cx: d.c, cy: d.c, r: d.r }), this.teeth, svg('g', { class: 'shade' }, d.hatch.map(line())), this.second, this.needle);
    this.svg = svg('svg', { width: d.S, height: d.S, viewBox: `0 0 ${d.S} ${d.S}`, class: 'knob-svg', 'aria-hidden': 'true' },
      d.ticks.map((t) => line(t.long ? 'tick long' : 'tick')(t.line)), svg('path', { class: 'groove', d: d.groove }), this.travel, this.foot, this.top);
    this.valueEl = h('span.knob-value');
    this.labelEl = h('span.knob-label');
    this.el = h(`div.knob.knob-${size}`, { tabindex: 0, role: 'slider', style: { '--needle': d.width } },
      this.labelEl, h('div', { 'data-slot': 'knob-control' }, this.svg), this.valueEl);
    // drawing only: where the needle and its second ink are on their way to the value, and how high the cap stands
    this.at = new Register(0, FEEL.travel);
    this.ink = new Register(0);
    this.body = new Body(d.rest, 1);
    this._drawBody();
    this._bind();
    this.setDesc(desc);
    this.at.settle(); this.ink.settle();
    sleep(this.at); sleep(this.ink);
    this._drawAt(); this._drawInk();
  }

  destroy() { for (const m of [this.at, this.ink, this.body]) sleep(m); }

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

  /** The value on its needle: at once under a hand (`hand`), by its spring otherwise. The second ink comes after. */
  _draw(hand = false) {
    const f = clamp(this._frac());
    if (hand) { this.at.snap(f); this._drawAt(); } else { this.at.follow(f); wake(this.at, () => this._drawAt()); }
    this.ink.follow(f);
    wake(this.ink, () => this._drawInk());
    const text = formatValue(this.desc, this.value);
    this.valueEl.textContent = text;
    this.el.setAttribute('aria-valuenow', this.value);
    this.el.setAttribute('aria-valuetext', text);
  }

  _turn(el, f) { el.setAttribute('transform', `rotate(${deg(f).toFixed(2)} ${this.d.c} ${this.d.c})`); }
  _drawAt() { this._turn(this.needle, this.at.at); this._turn(this.teeth, this.at.at); }
  _drawInk() {
    const { min, max } = this.desc, { c } = this.d;
    const from = min < 0 && max > 0 ? this._frac(0) : 0;          // a bipolar value (pan, detune) from its middle
    this.travel.setAttribute('d', arc(c, c * 0.82, deg(from), deg(clamp(this.ink.at))));
    this._turn(this.second, this.ink.at);
  }
  _drawBody() {
    const z = this.body.z;
    this.top.setAttribute('transform', `translate(0 ${(this.d.rest - z).toFixed(3)})`);
    this.foot.setAttribute('d', this.d.foot(z));
  }
  _press(on) { if (on) this.body.press(); else this.body.release(); wake(this.body, () => this._drawBody()); }

  _commit(v, hand = false) {
    const { min, max } = this.desc;
    const nv = Math.max(min, Math.min(max, Math.round(v)));
    if (nv === this.value) return;
    this.value = nv;
    this._draw(hand);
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
      this._press(true);
      el.dataset.dragging = '';
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const range = this.desc.max - this.desc.min;
      const px = e.shiftKey ? 600 : 180;                      // pixels for the whole range
      const d = (e.clientX - start.x) - (e.clientY - start.y);
      this._commit(start.v + (d / px) * range, true);
    });
    const end = () => { if (start) this._press(false); start = null; el.classList.remove('active'); delete el.dataset.dragging; };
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
      // Escape lets a drag go back where it started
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
