// SPDX-License-Identifier: GPL-3.0-only
// The selected track's pattern, all of it at once: the drum track as 16 lanes × LEN steps, a synth track as a
// small piano roll. Edits go to the FM-1 step by step; edits made on the FM-1 come back (STEP_CHANGED).
import { h, clear, toast } from './dom.js';
import { P, noteName } from '../protocol/params.js';
import { DRUM_LANES, LEVEL_NAMES, STEP_TIME } from '../protocol/sysex.js';

const LEVEL_CLASS = ['norm', 'ghost', 'soft', 'hard'];

export class StepEditor {
  constructor(root, dev, colors) {
    this.root = root;
    this.dev = dev;
    this.colors = colors;
    this.track = null;
    this.steps = [];
    this.playhead = null;
    this.unsub = [
      dev.on('step', (e) => { if (e.track === this.track) this._reread(e.index); }),
      dev.on('param', (e) => {
        if (e.scope === 0 && e.track === this.track && e.id === P.SLEN) this.load(this.track);
      }),
    ];
  }

  destroy() { this.unsub.forEach((u) => u()); this.dead = true; }

  get drum() { return this.dev.isDrum(this.track); }
  get len() { return Math.max(1, Math.min(this.dev.info.nStep, this.dev.tracks[this.track]?.p[P.SLEN] || 16)); }

  async load(track) {
    this.track = track;
    const token = (this._token = {});
    const len = this.len;
    const bar = h('div.progress', {}, h('div.progress-fill'));
    clear(this.root, h('p.hint', {}, `Leyendo ${len} pasos del FM-1…`), bar);
    const steps = [];
    try {
      for (let i = 0; i < len; i++) {
        if (this.dead || this._token !== token) return;
        steps.push(this.drum ? await this.dev.readDrumStep(i) : await this.dev.readStep(track, i));
        bar.firstChild.style.width = `${((i + 1) / len) * 100}%`;
      }
    } catch (e) {
      clear(this.root, h('p.error', {}, `No se pudieron leer los pasos: ${e.message}`), h('button.btn', { onclick: () => this.load(track) }, 'Reintentar'));
      return;
    }
    this.steps = steps;
    this.render();
  }

  async _reread(index) {
    if (index >= this.steps.length) return;
    try {
      this.steps[index] = this.drum ? await this.dev.readDrumStep(index) : await this.dev.readStep(this.track, index);
      this._paintColumn(index);
    } catch { /* the next change fixes it */ }
  }

  setPlayhead(step) {
    const len = this.steps.length;
    const s = step === null || step === undefined || !len ? null : step % len;
    if (s === this.playhead) return;
    this.root.querySelectorAll('.col-on').forEach((x) => x.classList.remove('col-on'));
    this.playhead = s;
    if (s !== null) this.root.querySelectorAll(`[data-step="${s}"]`).forEach((x) => x.classList.add('col-on'));
  }

  render() {
    const color = this.colors[this.track];
    const head = h('div.steps-head', {},
      h('span', {}, `${this.len} pasos`),
      h('span.hint', {}, this.drum
        ? 'Toca para poner/quitar un golpe · mantén pulsado (o clic derecho) para cambiar su nivel'
        : 'Toca para poner/quitar una nota (hasta 4 por paso)'));
    this.grid = h('div.step-grid', { style: { '--c': color } });
    clear(this.root, head, h('div.step-scroll', {}, this.grid));
    if (this.drum) this._renderDrums(); else this._renderRoll();
  }

  _cell(step, extra = {}) {
    return h(`button.cell${step % 4 === 0 ? '.beat' : ''}`, { dataset: { step }, ...extra });
  }

  // ---- drums ----------------------------------------------------------------------------------------------
  _renderDrums() {
    const len = this.steps.length;
    this.grid.style.gridTemplateColumns = `7.5em repeat(${len}, minmax(22px, 1fr))`;
    this.cells = [];
    DRUM_LANES.forEach((ln, lane) => {
      this.grid.append(h('div.lane-name', {}, ln.name));
      this.cells[lane] = [];
      for (let s = 0; s < len; s++) {
        const c = this._cell(s, { 'aria-label': `${ln.name} paso ${s + 1}` });
        let timer = null, long = false;
        c.addEventListener('pointerdown', () => { long = false; timer = setTimeout(() => { long = true; this._drumLevel(s, lane); }, 500); });
        c.addEventListener('pointerup', () => clearTimeout(timer));
        c.addEventListener('pointerleave', () => clearTimeout(timer));
        c.addEventListener('click', () => { if (!long) this._drumToggle(s, lane); });
        c.addEventListener('contextmenu', (e) => { e.preventDefault(); this._drumLevel(s, lane); });
        this.cells[lane][s] = c;
        this.grid.append(c);
      }
    });
    for (let s = 0; s < len; s++) this._paintColumn(s);
  }

  async _drumWrite(s, lanes) {
    const before = this.steps[s];
    this.steps[s] = lanes;
    this._paintColumn(s);
    try {
      this.steps[s] = await this.dev.writeDrumStep(s, lanes);
    } catch (e) {
      this.steps[s] = before;
      toast(`No se pudo escribir el paso: ${e.message}`, { kind: 'error' });
    }
    this._paintColumn(s);
  }

  _drumToggle(s, lane) {
    const lanes = this.steps[s].map((x) => ({ ...x }));
    lanes[lane] = lanes[lane].on ? { on: false, level: 0, ratchet: 0 } : { on: true, level: 0, ratchet: 0 };
    this._drumWrite(s, lanes);
  }

  _drumLevel(s, lane) {
    const lanes = this.steps[s].map((x) => ({ ...x }));
    const l = lanes[lane];
    lanes[lane] = l.on ? { ...l, level: (l.level + 1) % 4 } : { on: true, level: 3, ratchet: 0 };
    toast(`${DRUM_LANES[lane].name} · paso ${s + 1}: ${LEVEL_NAMES[lanes[lane].level]}`, { ms: 1200 });
    this._drumWrite(s, lanes);
  }

  // ---- synth (piano roll) ---------------------------------------------------------------------------------
  _range() {
    let lo = 127, hi = 0;
    for (const st of this.steps) for (const n of st.notes || []) { lo = Math.min(lo, n); hi = Math.max(hi, n); }
    if (lo > hi) { lo = 48; hi = 71; }
    const mid = Math.round((lo + hi) / 2);
    lo = Math.min(lo - 3, mid - 12);
    hi = Math.max(hi + 3, mid + 11);
    return [Math.max(0, lo), Math.min(127, hi)];
  }

  _renderRoll() {
    const len = this.steps.length;
    const [lo, hi] = (this.noteRange = this._range());
    this.grid.style.gridTemplateColumns = `3.5em repeat(${len}, minmax(22px, 1fr))`;
    this.grid.classList.add('roll');
    this.cells = {};
    for (let n = hi; n >= lo; n--) {
      const black = [1, 3, 6, 8, 10].includes(n % 12);
      this.grid.append(h(`div.lane-name${black ? '.black' : ''}`, {}, noteName(n)));
      this.cells[n] = [];
      for (let s = 0; s < len; s++) {
        const c = this._cell(s, { class: black ? 'black' : '', 'aria-label': `${noteName(n)} paso ${s + 1}`, onclick: () => this._noteToggle(s, n) });
        this.cells[n][s] = c;
        this.grid.append(c);
      }
    }
    for (let s = 0; s < len; s++) this._paintColumn(s);
  }

  async _noteToggle(s, note) {
    const st = this.steps[s];
    let notes = st.time === STEP_TIME.NOTE ? [...st.notes] : [];
    if (notes.includes(note)) notes = notes.filter((x) => x !== note);
    else { if (notes.length >= 4) notes.pop(); notes.push(note); }
    const next = { ...st, notes, n: notes.length, time: notes.length ? STEP_TIME.NOTE : STEP_TIME.REST, vel: st.vel || 100 };
    this.steps[s] = next;
    this._paintColumn(s);
    try {
      this.steps[s] = await this.dev.writeStep(this.track, s, next);
    } catch (e) {
      this.steps[s] = st;
      toast(`No se pudo escribir el paso: ${e.message}`, { kind: 'error' });
    }
    this._paintColumn(s);
  }

  _paintColumn(s) {
    const st = this.steps[s];
    if (!st || !this.cells) return;
    if (this.drum) {
      DRUM_LANES.forEach((_, lane) => {
        const c = this.cells[lane]?.[s];
        if (!c) return;
        const l = st[lane];
        c.className = `cell${s % 4 === 0 ? ' beat' : ''}${l.on ? ` on ${LEVEL_CLASS[l.level]}` : ''}${s === this.playhead ? ' col-on' : ''}`;
        c.textContent = l.on && l.ratchet ? `×${l.ratchet + 1}` : '';
      });
      return;
    }
    const notes = new Set(st.time === STEP_TIME.NOTE ? st.notes : []);
    for (const [n, row] of Object.entries(this.cells)) {
      const c = row[s];
      if (!c) continue;
      c.classList.toggle('on', notes.has(Number(n)));
      c.classList.toggle('tie', st.time === STEP_TIME.TIE);
    }
    const outside = [...notes].some((n) => !this.cells[n]);
    if (outside) this.render();
  }
}
