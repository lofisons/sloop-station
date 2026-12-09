// SPDX-License-Identifier: GPL-3.0-only
// The keyboard (lofisounds' keys: cream keys, ink sharps, a held key in peach) or, on the drum track, the pads: what you play here sounds on the FM-1 (MIDI notes
// on the track's channel), and what is played on the FM-1 lights here (its keys, MIDI OUT = KEYS; its sequencer, OUT
// = SEQ). A line under it says why a note would not sound, when the FM-1's settings stop it.
import { h, clear, icon } from './dom.js';
import { t } from '../i18n.js';
import { DRUM_LANES } from '../protocol/sysex.js';
import { noteName, noteSpoken, pianoKey } from '../lofisounds/core/keys.js';
import { trackStyle } from './tracks.js';

const BLACK = [1, 3, 6, 8, 10];
const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];   // a semitone's white key in its octave

/** Why a note may not sound, as the user reads it (device.soundCheck's codes). */
export function soundProblem(code) {
  return {
    'channel-off': t('This track has no MIDI channel (GLO › MIDI): notes from the app cannot reach it.'),
    'in-clock': t('The FM-1 takes only the clock over MIDI (GLO › MIDI 2 › IN = CLOCK): set IN to NOTES.'),
    'in-channel': t('The FM-1 listens to one MIDI channel only (GLO › MIDI 2 › IN): set IN to NOTES.'),
    muted: t('This track is muted.'),
    silent: t('This track’s level is at 0.'),
    'solo-other': t('Another track is soloed.'),
    'sync-external': t('The FM-1 follows an external clock (GLO › SYSTEM › SYNC): its sequencer waits for it.'),
  }[code] || code;
}

export class Keyboard {
  constructor(dev, { octave = 4 } = {}) {
    this.dev = dev;
    this.octave = octave;
    this.down = new Map();          // pointerId | 'k:'+key → note
    this.el = h('div.keyboard-wrap', { 'data-help': 'ui:keyboard' });
    this.unsub = [
      dev.on('note', (e) => { if (e.track === this.track) this._light(e.note, e.vel > 0, 'device'); }),
      dev.on('param', () => this._check()),
      dev.on('mix', () => this._check()),
      dev.on('live', () => this._check()),
    ];
    this._onKey = (e) => this._computerKey(e);
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKey);
    this.render();
  }

  destroy() {
    this.unsub.forEach((u) => u());
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKey);
    this._allOff();
  }

  get track() { return this.dev.sel; }
  get drum() { return this.dev.isDrum(this.track); }

  render() {
    this._allOff();
    const dev = this.dev;
    const ch = dev.channelOf(this.track);
    this.problem = h('p.kb-problem', { role: 'status' });
    const head = h('div.kb-head', {},
      this.drum ? null : h('button.mini', { type: 'button', 'aria-label': t('Octave down'), disabled: this.octave <= 0, onclick: () => { this.octave--; this.render(); } }, icon('down')),
      h('span.kb-title', {}, this.drum ? t('Pads · channel {ch}', { ch: ch || 'OFF' }) : t('C{o} · channel {ch}', { o: this.octave, ch: ch || 'OFF' })),
      this.drum ? null : h('button.mini', { type: 'button', 'aria-label': t('Octave up'), disabled: this.octave >= 8, onclick: () => { this.octave++; this.render(); } }, icon('up')));
    this.keys = new Map();
    const body = this.drum ? this._pads() : this._piano();
    clear(this.el, head, body, this.problem);
    this.el.setAttribute('style', '');
    Object.entries(trackStyle(this.track)).forEach(([k, v]) => this.el.style.setProperty(k, v));
    for (const n of dev.heldOn(this.track)) this._light(n, true, 'device');
    this._check();
  }

  _piano() {
    const base = 12 * (this.octave + 1);
    const span = 25;                                   // two octaves and the C above
    const whites = [];
    for (let n = 0; n < span; n++) if (!BLACK.includes(n % 12)) whites.push(n);
    const box = h('div.keys', { 'data-slot': 'keys', role: 'group', 'aria-label': t('Keyboard') });
    const w = 100 / whites.length;
    for (let n = 0; n < span; n++) {
      const note = base + n;
      const black = BLACK.includes(n % 12);
      const k = h('button', {
        type: 'button', 'data-slot': black ? 'keys-black' : 'keys-white', 'aria-label': noteSpoken(note), dataset: { note },
      }, !black && note % 12 === 0 ? h('span', { 'data-slot': 'keys-name' }, noteName(note)) : null);
      if (black) {
        const left = (Math.floor(n / 12) * 7 + WHITE_INDEX[n % 12] + 1) * w;
        k.style.left = `calc(${left}% - ${w * 0.32}%)`;
        k.style.width = `${w * 0.64}%`;
      }
      this._bind(k, note);
      this.keys.set(note, k);
      box.append(k);
    }
    return box;
  }

  _pads() {
    const box = h('div.pads', { 'data-slot': 'pads', role: 'group', 'aria-label': t('Pads') });
    // pad 1 at the bottom left, as lofisounds' pads: rows from the top are the last lanes
    const rows = [];
    for (let r = 3; r >= 0; r--) rows.push(DRUM_LANES.slice(r * 4, r * 4 + 4).map((ln, c) => ({ ln, i: r * 4 + c })));
    for (const { ln, i } of rows.flat()) {
      const p = h('button', { type: 'button', 'data-slot': 'pad', 'aria-label': ln.name, dataset: { note: ln.gm } },
        h('span', { 'data-slot': 'pad-number' }, String(i + 1)), h('span', { 'data-slot': 'pad-name' }, ln.name));
      this._bind(p, ln.gm);
      this.keys.set(ln.gm, p);
      box.append(p);
    }
    return box;
  }

  _bind(el, note) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      this._play(e.pointerId, note);
    });
    const up = (e) => this._release(e.pointerId);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); this._play(`kb:${note}`, note); } });
    el.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') this._release(`kb:${note}`); });
  }

  /** The computer's keyboard as a piano (A W S E D F…), as lofisounds' keys play; not while typing in a field. */
  _computerKey(e) {
    if (this.drum || e.ctrlKey || e.metaKey || e.altKey || !this.el.isConnected) return;
    if (e.target.closest?.('input, select, textarea, dialog')) return;
    const k = pianoKey(e.key);
    if (k < 0) return;
    const id = `pc:${e.key.toLowerCase()}`;
    if (e.type === 'keydown') { if (!e.repeat) this._play(id, 12 * (this.octave + 1) + k); }
    else this._release(id);
  }

  _play(id, note, vel = 100) {
    if (this.down.has(id)) return;
    this.down.set(id, note);
    this._light(note, true, 'app');
    if (!this.dev.note(this.track, note, vel)) this._check(true);
  }

  _release(id) {
    const note = this.down.get(id);
    if (note === undefined) return;
    this.down.delete(id);
    this._light(note, false, 'app');
    this.dev.note(this.track, note, 0);
  }

  _allOff() {
    for (const [id] of this.down) this._release(id);
  }

  /** A key lit or let go, by the app (a finger) or the FM-1: it stays lit while either holds it. */
  _light(note, on, who) {
    const k = this.keys?.get(note);
    if (!k) return;
    const by = new Set((k.dataset.by || '').split(' ').filter(Boolean));
    if (on) by.add(who); else by.delete(who);
    k.dataset.by = [...by].join(' ');
    k.toggleAttribute('data-held', by.size > 0);
    if (k.dataset.slot === 'pad') { if (by.size) k.dataset.lit = 'strong'; else delete k.dataset.lit; k.style.setProperty('--lit', by.size ? '1' : '0'); }
  }

  _check() {
    if (!this.problem) return;
    const codes = this.dev.soundCheck(this.track);
    this.problem.textContent = codes.map(soundProblem).join(' ');
    this.problem.hidden = !codes.length;
  }
}
