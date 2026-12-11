// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's front panel, as m-jolnir prints everything: its screen in a frame, MASTER and the seven encoders, the
// fourteen buttons with their LEDs, and its 27 keys (F3 to G5). It plays the emulated FM-1 (vendor/fm1's Fm1Device)
// and is painted from its sources: the screen every frame it sends, the LEDs and held keys as its state changes.
import { h, svg, clear } from '../ui/dom.js';
import { t } from '../i18n.js';
import { Knob } from '../ui/knob.js';
import { FMT } from '../protocol/sysex.js';
import { encoder as encoderGeometry, knobSize, keys as keysGeometry, DETENTS } from '../design/core/geometry.js';
import { noteName, noteSpoken, pianoKey } from '../design/core/keys.js';
import { BUTTONS, ENCODERS, LOW_NOTE, HIGH_NOTE, ledOf, keyOfNote } from '../../vendor/fm1/panel.js';
import { LCD_SIZE } from '../../vendor/fm1/lcd.js';

const ROWS = [['OCT-', 'OCT+'], ['FX', 'SCL', 'ENV', 'LFO', 'EDIT', 'GLO'], ['HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC']];
const byName = new Map(BUTTONS.map((b) => [b.name, b]));
const coarse = () => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
// a click of an encoder for this many pixels of a drag
const CLICK_PX = 10;

/** An endless knob: a drag, the wheel or the arrows turn it click by click; it has no value, only turns. */
class Encoder {
  constructor({ label, size, onTurn }) {
    this.onTurn = onTurn;
    this.turned = 0;
    this.px = knobSize(size, coarse());
    const px = this.px;
    const g = encoderGeometry(px, 0);
    const line = (cls, from, to) => svg('line', { class: cls, x1: from[0], y1: from[1], x2: to[0], y2: to[1] });
    this.needle = line('needle', g.needle.from, g.needle.to);
    const art = svg('svg', { width: px, height: px, viewBox: `0 0 ${px} ${px}`, class: 'knob-svg', 'aria-hidden': 'true' },
      ...g.ticks.map((k) => line(k.long ? 'tick long' : 'tick', k.from, k.to)),
      svg('circle', { class: 'ring', cx: g.ring.c, cy: g.ring.c, r: g.ring.r }), svg('path', { class: 'shade', d: g.shade }), this.needle);
    this.el = h('div.knob.lofi-knob.encoder', {
      tabindex: 0, role: 'slider', 'aria-roledescription': t('encoder'), 'aria-label': label,
      'aria-valuemin': 0, 'aria-valuemax': DETENTS, 'aria-valuenow': 0, 'aria-valuetext': t('turned {n}', { n: 0 }),
      style: { '--lofi-knob': `${px}px`, '--lofi-knob-tick': g.tick, '--lofi-knob-needle': g.needleW, '--lofi-knob-shadow': `${g.shadow}px` },
    }, h('div', { 'data-slot': 'knob-control' }, art), h('span.knob-label.lofi-knob-name', {}, label));
    this._bind();
  }

  set disabled(off) { this.el.toggleAttribute('data-disabled', off); this.el.setAttribute('aria-disabled', String(off)); }
  get disabled() { return this.el.hasAttribute('data-disabled'); }

  turn(clicks) {
    if (!clicks || this.disabled) return;
    this.turned += clicks;
    const g = encoderGeometry(this.px, this.turned);
    for (const [k, v] of Object.entries({ x2: g.needle.to[0], y2: g.needle.to[1] })) this.needle.setAttribute(k, v);
    const at = ((this.turned % DETENTS) + DETENTS) % DETENTS;
    this.el.setAttribute('aria-valuenow', at);
    this.el.setAttribute('aria-valuetext', t('turned {n}', { n: this.turned }));
    this.onTurn(clicks);
  }

  _bind() {
    const el = this.el;
    let from = null;
    el.addEventListener('pointerdown', (e) => {
      if (this.disabled || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      from = { x: e.clientX, y: e.clientY, sent: 0 };
      el.dataset.dragging = '';
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!from) return;
      const clicks = Math.trunc(((e.clientX - from.x) - (e.clientY - from.y)) / CLICK_PX);
      if (clicks !== from.sent) { this.turn(clicks - from.sent); from.sent = clicks; }
    });
    const end = () => { from = null; delete el.dataset.dragging; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { if (this.disabled) return; e.preventDefault(); this.turn(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 4, PageDown: -4 }[e.key];
      if (k) { e.preventDefault(); this.turn(k); }
    });
  }
}

export class Fm1Panel {
  /** device: vendor/fm1's Fm1Device; head: what sits beside the firmware's name (its picker, Start). */
  constructor(root, device, { head = [] } = {}) {
    this.device = device;
    this.down = new Map();     // pointer id or computer key → note
    this.nameEl = h('h2', { 'data-slot': 'display' }, 'FM-1');
    this.stateEl = h('span.fm1-state', { role: 'status' });
    this.canvas = h('canvas', { width: LCD_SIZE, height: LCD_SIZE, role: 'img', 'aria-label': t('FM-1 screen') });
    this.screenEl = h('div.fm1-screen-frame', { 'data-slot': 'screen' }, this.canvas);
    this.master = new Knob({
      desc: { label: 'MASTER', min: 0, max: 100, def: 88, fmt: FMT.PCT },
      value: Math.round(device.state.getSnapshot().master * 100),
      size: 'sm',
      onInput: (v) => device.setMaster(v / 100),
    });
    const enc = (e, size) => new Encoder({ label: e.name, size, onTurn: (c) => device.turn(e.enc, c) });
    this.encoders = [...ENCODERS.slice(0, 3).map((e) => enc(e, 48)), ...ENCODERS.slice(3).map((e) => enc(e, 40))];
    this.buttons = new Map();
    const rows = ROWS.map((row) => h('div.fm1-row', {}, row.map((name) => this._button(byName.get(name)))));
    this.keyEls = new Map();
    clear(root, h('section.fm1-panel', { 'aria-label': 'FM-1' },
      h('header.fm1-head', {}, this.nameEl, this.stateEl, h('div.fm1-actions', {}, head)),
      h('div.fm1-body', {},
        h('div.fm1-left', {}, h('div.fm1-dials', {}, this.master.el, ...this.encoders.slice(0, 3).map((x) => x.el))),
        this.screenEl,
        h('div.fm1-right', {},
          h('div.fm1-dials', {}, ...this.encoders.slice(3).map((x) => x.el)),
          h('div.fm1-buttons', { role: 'group', 'aria-label': t('FM-1 buttons') }, rows))),
      this._keys()));
    this.ctx2d = this.canvas.getContext('2d');
    this.unsub = [device.screen.subscribe(() => this._paint()), device.state.subscribe(() => this._state())];
    this._onKey = (e) => this._computerKey(e);
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKey);
    this._paint();
    this._state();
  }

  destroy() {
    this.unsub.forEach((u) => u());
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKey);
  }

  _button(b) {
    const led = h('i', { 'data-slot': 'led' });
    let pointer = false;
    const el = h('button.btn.fm1-key', {
      type: 'button', 'data-keep-case': '', 'aria-label': b.name,
      onpointerdown: (e) => { if (e.button !== 0) return; pointer = true; el.setPointerCapture(e.pointerId); this.device.press(b.id, true); },
      onpointerup: () => this.device.press(b.id, false),
      onpointercancel: () => this.device.press(b.id, false),
      // a click with no pointer (Enter, Space, an agent's press) is a finger's tap
      onclick: () => { if (!pointer) this.device.tap(b.id, 80); pointer = false; },
    }, led, b.name);
    this.buttons.set(b.id, { el, led, button: b });
    return el;
  }

  _keys() {
    const { whites, blacks } = keysGeometry(LOW_NOTE, HIGH_NOTE);
    const w = 100 / whites.length;
    const box = h('div.fm1-keys', { 'data-slot': 'keys', role: 'group', 'aria-label': t('FM-1 keys') });
    const key = (note, black, at) => {
      const k = h('button', { type: 'button', 'data-slot': black ? 'keys-black' : 'keys-white', 'aria-label': noteSpoken(note), dataset: { note } },
        !black && note % 12 === 0 ? h('span', { 'data-slot': 'keys-name' }, noteName(note)) : null);
      if (black) { k.style.left = `calc(${at * w}% - ${w * 0.32}%)`; k.style.width = `${w * 0.64}%`; }
      k.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; k.setPointerCapture(e.pointerId); this._play(e.pointerId, note); });
      const up = (e) => this._release(e.pointerId);
      k.addEventListener('pointerup', up);
      k.addEventListener('pointercancel', up);
      k.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); this._play(`kb:${note}`, note); } });
      k.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') this._release(`kb:${note}`); });
      this.keyEls.set(note, k);
      return k;
    };
    whites.forEach((note) => box.append(key(note, false)));
    blacks.forEach(({ pitch, at }) => box.append(key(pitch, true, at)));
    return h('div.keyboard-wrap.fm1-keyboard', {}, box);
  }

  _play(id, note) {
    if (this.down.has(id) || !this.device.on) return;
    this.down.set(id, note);
    this.device.note(note, true);
  }

  _release(id) {
    const note = this.down.get(id);
    if (note === undefined) return;
    this.down.delete(id);
    this.device.note(note, false);
  }

  /** The computer's keys as the FM-1's (A W S E D F… from its first C); not while typing in a field. */
  _computerKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, select, textarea, dialog, [role=slider]')) return;
    const k = pianoKey(e.key);
    if (k < 0) return;
    const id = `pc:${e.key.toLowerCase()}`;
    const note = 60 + k;
    if (note > HIGH_NOTE) return;
    if (e.type === 'keydown') { if (!e.repeat) this._play(id, note); } else this._release(id);
  }

  _paint() {
    const frame = this.device.screen.getSnapshot();
    if (!frame) { this.ctx2d.clearRect(0, 0, LCD_SIZE, LCD_SIZE); return; }
    this.ctx2d.putImageData(new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height), 0, 0);
  }

  _state() {
    const s = this.device.state.getSnapshot();
    const off = s.status !== 'on';
    this.nameEl.textContent = s.firmware ?? 'FM-1';
    this.stateEl.textContent = s.status === 'booting' ? t('starting…') : s.status === 'failed' ? (s.error ?? t('it did not start')) : s.status === 'off' ? t('no firmware') : '';
    this.canvas.setAttribute('aria-description', s.firmware && !off ? t('what {f} shows', { f: s.firmware }) : t('dark: no firmware'));
    this.encoders.forEach((x) => { x.disabled = off; });
    for (const { el, led, button } of this.buttons.values()) {
      const lit = ledOf(s.leds, button);
      const signal = lit > 0.5 ? (button.name === 'PLAY' ? 'go' : 'warn') : lit > 0.15 ? 'ink' : null;
      if (signal) led.dataset.signal = signal; else delete led.dataset.signal;
      el.toggleAttribute('data-pressed', s.down.has(button.id));
      el.disabled = off;
    }
    for (const [note, k] of this.keyEls) {
      k.toggleAttribute('data-held', s.down.has(keyOfNote(note)));
      k.disabled = off;
    }
  }
}
