// SPDX-License-Identifier: GPL-3.0-only
// The learning mode: an explanation next to whatever you point at (any element with data-help), and a short
// guided tour. Turned on and off from ⚙ Ajustes; nothing here gets in the way of the controls themselves.
import { h, clear } from './dom.js';
import { helpFor, tourSteps } from './help-texts.js';
import { t } from '../i18n.js';

export class Learn {
  constructor() {
    this.on = false;
    this.tip = h('div.help-tip', { role: 'tooltip', hidden: true });
    document.body.append(this.tip);
    this._timer = null;
    this._target = null;
    const find = (e) => e.target?.closest?.('[data-help]');
    document.addEventListener('pointerover', (e) => {
      if (!this.on || e.pointerType === 'touch' || this.touring) return;
      const el = find(e);
      if (el === this._target) return;
      this._target = el;
      clearTimeout(this._timer);
      if (!el) { this._timer = setTimeout(() => this.hide(), 120); return; }
      this._timer = setTimeout(() => this.show(el), this.tip.hidden ? 450 : 60);
    });
    document.addEventListener('pointerdown', (e) => {
      if (!this.on || this.touring) return;
      if (e.pointerType !== 'touch') { clearTimeout(this._timer); this.tip.hidden = true; return; }
      const el = find(e);
      clearTimeout(this._timer);
      if (!el) { this.hide(); return; }
      this.show(el);
      this._timer = setTimeout(() => this.hide(), 4500);
    }, { capture: true });
    document.addEventListener('focusin', (e) => {
      if (!this.on || this.touring) return;
      const el = find(e);
      if (el && e.target.matches(':focus-visible')) this.show(el);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.hide(); });
    window.addEventListener('scroll', () => this.hide(), { capture: true, passive: true });
  }

  set(on) {
    this.on = !!on;
    document.documentElement.classList.toggle('learning', this.on);
    if (!this.on) this.hide();
  }

  static text(key) { return helpFor(key); }

  show(el) {
    const entry = helpFor(el.dataset.help);
    if (!entry) return;
    const [title, body, tip] = entry;
    clear(this.tip, h('b', {}, title), h('p', {}, body), tip ? h('p.help-tip-hint', {}, tip) : null);   // (replaceChildren would write "null")
    this.tip.hidden = false;
    this._place(this.tip, el.getBoundingClientRect());
  }

  hide() { this.tip.hidden = true; this._target = null; }

  _place(box, r) {
    const vw = window.innerWidth, vh = window.innerHeight, m = 8;
    box.style.left = '0px';
    box.style.top = '0px';
    const b = box.getBoundingClientRect();
    let top = r.bottom + m;
    if (top + b.height > vh - m) top = r.top - b.height - m;
    if (top < m) top = Math.min(vh - b.height - m, r.bottom + m);
    const left = Math.max(m, Math.min(vw - b.width - m, r.left + r.width / 2 - b.width / 2));
    box.style.left = `${Math.round(left)}px`;
    box.style.top = `${Math.round(Math.max(m, top))}px`;
  }

  // ---- the tour -------------------------------------------------------------------------------------------
  tour() {
    const steps = tourSteps().filter(([sel]) => { const el = document.querySelector(sel); return el && el.getClientRects().length; });
    if (!steps.length) return;
    this.hide();
    document.querySelector('.tour-offer')?.querySelector('.primary')?.click();   // answers the first-visit offer
    if (this.touring) return;
    this.touring = true;
    const shade = h('div.tour-spot');
    const card = h('div.tour-card', { role: 'dialog', 'aria-modal': 'false', 'aria-label': t('Tour') });
    document.body.append(shade, card);
    let i = 0;
    const end = () => { shade.remove(); card.remove(); this.touring = false; window.removeEventListener('resize', draw); document.removeEventListener('keydown', key); };
    const draw = () => {
      const [sel, title, text] = steps[i];
      const el = document.querySelector(sel);
      if (!el) { end(); return; }
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      const pad = 6;
      // moved by a transform (the GPU's), sized by its box
      Object.assign(shade.style, { transform: `translate(${r.left - pad}px, ${r.top - pad}px)`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      card.replaceChildren(
        h('div.tour-count', {}, t('{i} of {n}', { i: i + 1, n: steps.length })),
        h('b', {}, title), h('p', {}, text),
        h('div.tour-btns', {},
          h('button.btn.small', { type: 'button', onclick: end }, t('Exit')),
          h('span.spacer'),
          i > 0 ? h('button.btn.small', { type: 'button', onclick: () => { i--; draw(); } }, t('Back')) : null,
          h('button.btn.small.primary', { type: 'button', onclick: () => { if (i < steps.length - 1) { i++; draw(); } else end(); } }, i < steps.length - 1 ? t('Next') : t('Done'))));
      this._place(card, { left: r.left - pad, right: r.right + pad, top: r.top - pad, bottom: r.bottom + pad, width: r.width + pad * 2, height: r.height + pad * 2 });
      card.querySelector('.primary').focus({ preventScroll: true });
    };
    const key = (e) => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight' && i < steps.length - 1) { i++; draw(); } else if (e.key === 'ArrowLeft' && i > 0) { i--; draw(); }
    };
    window.addEventListener('resize', draw);
    document.addEventListener('keydown', key);
    draw();
  }

  /** A small, non-blocking offer of the tour (first visit). */
  offer(onAnswer) {
    const card = h('div.tour-offer', { role: 'status' },
      h('b', {}, t('First time with SLOOP Station?')),
      h('p', {}, t('A one-minute tour. With the learning mode on, hover (or tap) any control and it tells you what it does.')),
      h('div.tour-btns', {},
        h('button.btn.small', { type: 'button', onclick: () => { card.remove(); onAnswer(false); } }, t('Not now')),
        h('button.btn.small.primary', { type: 'button', onclick: () => { card.remove(); onAnswer(true); if (!this.touring) this.tour(); } }, t('Take the tour'))));
    document.body.append(card);
  }
}
