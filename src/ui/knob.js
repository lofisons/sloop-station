// SPDX-License-Identifier: GPL-3.0-only
// A knob that mirrors one of the FM-1's: drag (up/down or left/right), wheel, arrow keys, double click for the
// default. set(value, {fromDevice}) moves it without calling onInput, and flashes it when the FM-1 moved it.
import { h, svg } from './dom.js';
import { formatValue } from '../protocol/params.js';

const A0 = -135, A1 = 135;

function arc(r, a0, a1) {
  const p = (a) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${50 + r * Math.cos(rad)} ${50 + r * Math.sin(rad)}`;
  };
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M ${p(a0)} A ${r} ${r} 0 ${large} ${a1 > a0 ? 1 : 0} ${p(a1)}`;
}

export class Knob {
  constructor({ desc, value, color = 'var(--accent)', onInput, size = 'md' }) {
    this.desc = desc;
    this.value = value ?? desc.def ?? 0;
    this.onInput = onInput;
    this.track = svg('path', { class: 'knob-track', d: arc(38, A0, A1) });
    this.fill = svg('path', { class: 'knob-fill', stroke: color });
    this.dot = svg('circle', { class: 'knob-dot', r: 4, fill: color });
    this.svg = svg('svg', { viewBox: '0 0 100 100', class: 'knob-svg', 'aria-hidden': 'true' }, this.track, this.fill, this.dot);
    this.valueEl = h('div.knob-value');
    this.labelEl = h('div.knob-label');
    this.el = h(`div.knob.knob-${size}`, {
      tabindex: 0, role: 'slider',
    }, this.svg, this.valueEl, this.labelEl);
    this._bind();
    this.setDesc(desc);
  }

  setDesc(desc) {
    this.desc = desc;
    this.labelEl.textContent = desc.label;
    this.el.setAttribute('aria-label', desc.label);
    this.el.setAttribute('aria-valuemin', desc.min);
    this.el.setAttribute('aria-valuemax', desc.max);
    this.el.classList.toggle('fixed', !(desc.max > desc.min));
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
    const bipolar = min < 0 && max > 0;
    const zero = bipolar ? A0 + (A1 - A0) * this._frac(0) : A0;
    const a = A0 + (A1 - A0) * f;
    this.fill.setAttribute('d', Math.abs(a - zero) < 0.5 ? '' : arc(38, Math.min(zero, a), Math.max(zero, a)));
    const rad = ((a - 90) * Math.PI) / 180;
    this.dot.setAttribute('cx', 50 + 26 * Math.cos(rad));
    this.dot.setAttribute('cy', 50 + 26 * Math.sin(rad));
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
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!start) return;
      const range = this.desc.max - this.desc.min;
      const px = e.shiftKey ? 600 : 180;                      // pixels for the whole range
      const d = (e.clientX - start.x) - (e.clientY - start.y);
      this._commit(start.v + (d / px) * range);
    });
    const end = () => { start = null; el.classList.remove('active'); };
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
