// SPDX-License-Identifier: GPL-3.0-only
// The selected track's pattern, all of it at once: the drum track as 16 lanes × LEN steps, a synth track as a
// small piano roll. Edits go to the FM-1 step by step; edits made on the FM-1 come back (STEP_CHANGED).
// Writing a beat or a melody by hand: click or drag to paint (mouse/pen), tap on touch screens, hear each hit as it
// goes in, ties for long notes, pattern length, ×2 (copy the pattern after itself), clear, octave up/down.
import { h, clear, toast, dialog, icon } from './dom.js';
import { t } from '../i18n.js';
import { P, noteName } from '../protocol/params.js';
import { DRUM_LANES, LEVEL_NAMES, STEP_TIME } from '../protocol/sysex.js';

const LEVEL_CLASS = ['norm', 'ghost', 'soft', 'hard'];

export class StepEditor {
  constructor(root, dev, toneOf) {
    this.root = root;
    this.dev = dev;
    this.toneOf = toneOf;               // a track's band style (--tone inside it)
    this.track = null;
    this.steps = [];
    this.playhead = null;
    this.tool = 'note';                 // piano roll: 'note' | 'tie'
    this.audition = true;
    this.view = null;                   // where the roll was scrolled to, kept across redraws {track, top, left}
    this.ver = [];                      // per-step write counters: only the latest write's echo is kept
    this.unsub = [
      dev.on('step', (e) => { if (e.track === this.track) this._reread(e.index); }),
      dev.on('param', (e) => {
        if (e.scope === 0 && e.track === this.track && e.id === P.SLEN && !this._busy) this.load(this.track);
      }),
      // a key held on the FM-1 (or its sequencer's note, with MIDI OUT = SEQ) lights its row's name
      dev.on('note', (e) => {
        if (e.track !== this.track || this.drum) return;
        this.laneNames?.[e.note]?.toggleAttribute('data-held', this.dev.heldOn(this.track).has(e.note));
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
    clear(this.root, h('p.hint', {}, t('Reading {n} steps from the FM-1…', { n: len })), bar);
    const steps = [];
    try {
      for (let i = 0; i < len; i++) {
        if (this.dead || this._token !== token) return;
        steps.push(this.drum ? await this.dev.readDrumStep(i) : await this.dev.readStep(track, i));
        bar.firstChild.style.transform = `scaleX(${(i + 1) / len})`;
      }
    } catch (e) {
      clear(this.root, h('p.error', {}, t('Could not read the steps: {msg}', { msg: e.message })), h('button.btn', { onclick: () => this.load(track) }, t('Try again')));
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
    const len = this.len;
    const lenBtn = (label, title, fn, dis) => h('button.btn.small', { type: 'button', title, disabled: dis || this._busy, onclick: fn }, label);
    const tools = h('div.steps-tools', {},
      h('span.len-ctl', { 'data-help': 'ui:steps-len' },
        lenBtn('−', t('One step less'), () => this.setLength(len - 1), len <= 1),
        h('b', { title: t('Pattern length (LEN)') }, t('{n} steps', { n: len })),
        lenBtn('+', t('One step more'), () => this.setLength(len + 1), len >= this.dev.info.nStep),
        lenBtn('×2', t('Double: copies the pattern after itself'), () => this.double(), len * 2 > this.dev.info.nStep)),
      this.drum ? null : h('span.seg', { role: 'group', 'aria-label': t('Tool'), 'data-help': 'ui:steps-tool' },
        ...[['note', 'draw', t('Notes')], ['tie', 'cut', t('Tie')]].map(([k, ic, label]) => h(`button.btn.small${this.tool === k ? '.on' : ''}`, {
          type: 'button', 'aria-pressed': String(this.tool === k), onclick: () => { this.tool = k; this.render(); },
        }, icon(ic, 12), label))),
      this.drum ? null : h('span.seg', { 'data-help': 'ui:steps-oct' },
        h('button.btn.small', { type: 'button', title: t('Octave down'), onclick: () => this._scrollOctave(-1) }, icon('down', 12), '8va'),
        h('button.btn.small', { type: 'button', title: t('Octave up'), onclick: () => this._scrollOctave(1) }, icon('up', 12), '8va')),
      h(`button.btn.small${this.audition ? '.on' : ''}`, {
        type: 'button', 'data-help': 'ui:steps-hear', 'aria-pressed': String(this.audition), title: t('Hear each hit or note as it goes in'),
        onclick: () => { this.audition = !this.audition; this.render(); },
      }, icon(this.audition ? 'volume' : 'headphone'), t('Listen')),
      h('button.btn.small.danger', { type: 'button', disabled: this._busy, onclick: () => this.clearAll() }, t('Clear all')));
    const finger = matchMedia('(pointer: coarse)').matches;   // a finger taps squares and drags the roll along
    const hint = h('p.hint.steps-hint', {}, this.drum
      ? (finger ? t('Tap to add/remove hits · hold for the level (GHOST/SOFT/HARD) · drag to scroll')
        : t('Click or drag to add/remove hits · right-click or hold for the level (GHOST/SOFT/HARD)'))
      : this.tool === 'tie'
        ? t('Tap a step to stretch the note before it up to there (a tie); tap again to remove it')
        : finger ? t('Tap to add/remove notes (up to 4 per step = chords) · drag to scroll')
          : t('Click or drag to add/remove notes (up to 4 per step = chords)'));
    this.grid = h(this.drum ? 'div.step-grid.drums' : 'div.step-grid', { style: this.toneOf(this.track), 'data-help': 'ui:steps-grid' });
    // keep the view where it was while the same track is redrawn (a length change, a tool, an edit from the FM-1)
    const old = this.scroller;
    if (old && this.view?.track === this.track) Object.assign(this.view, { top: old.scrollTop, left: old.scrollLeft });
    this.scroller = h('div.step-scroll', {}, this.grid);
    clear(this.root, tools, hint, this.scroller);
    this._bindPaint();
    if (this.drum) this._renderDrums(); else this._renderRoll();
    this._placeView();
  }

  /** The first time a track shows: its notes in the middle of the roll (C4 when it has none). Then where it was. */
  _placeView() {
    const sc = this.scroller;
    if (this.view?.track === this.track) { sc.scrollTop = this.view.top; sc.scrollLeft = this.view.left; return; }
    if (!this.drum && !this.steps?.length) return;   // still reading: place it once the notes are here
    this.view = { track: this.track, top: 0, left: 0 };
    if (this.drum) return;
    const notes = this.steps.flatMap((st) => st.notes || []);
    const mid = notes.length ? Math.round((Math.min(...notes) + Math.max(...notes)) / 2) : 60;
    requestAnimationFrame(() => {
      const now = this.scroller, row = this.laneNames[mid] || this.laneNames[60];
      if (!now?.isConnected || !row) return;
      now.scrollTop = Math.max(0, row.offsetTop - now.clientHeight / 2);
      this.view.top = now.scrollTop;
    });
  }

  /** ▲▼ 8va: the roll moves an octave, smoothly (at once when the system asks for less motion). */
  _scrollOctave(dir) {
    const sc = this.scroller, row = this.laneNames?.[60];
    if (!sc || !row) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    sc.scrollBy({ top: -dir * 12 * (row.offsetHeight + 1), behavior: smooth ? 'smooth' : 'auto' });
  }

  /** The ruler over the steps: their numbers, a beat in ink, sticky on top so it stays while the roll scrolls. */
  _ruler(len) {
    this.grid.append(h('span.ruler.corner', { 'aria-hidden': 'true' }));
    for (let s = 0; s < len; s++) this.grid.append(h(`span.ruler${s % 4 === 0 ? '.beat' : ''}`, { 'aria-hidden': 'true', dataset: { step: s } }, s % 4 === 0 ? String(s + 1) : '·'));
  }

  // One gesture handler for the whole grid. Mouse/pen: press and drag paints (or erases, if the first cell was on).
  // Touch: a tap toggles and a long press sets the drum level, so the grid still scrolls with a finger.
  _bindPaint() {
    const g = this.grid;
    const cellAt = (x, y) => { const c = document.elementFromPoint(x, y)?.closest?.('.cell'); return c && g.contains(c) ? c : null; };
    let stroke = null, timer = null, long = false;
    g.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.cell');
      if (!c || e.button !== 0) return;
      if (e.pointerType === 'touch') {
        long = false;
        clearTimeout(timer);
        if (this.drum) timer = setTimeout(() => { long = true; this._level(c); }, 500);
        return;
      }
      e.preventDefault();
      stroke = { on: !this._isOn(c), seen: new Set([c]) };
      this._apply(c, stroke.on);
    });
    g.addEventListener('pointermove', (e) => {
      if (!stroke || !(e.buttons & 1)) return;
      const c = cellAt(e.clientX, e.clientY);
      if (!c || stroke.seen.has(c)) return;
      stroke.seen.add(c);
      this._apply(c, stroke.on);
    });
    g.addEventListener('pointerup', (e) => {
      clearTimeout(timer);
      if (e.pointerType !== 'touch' || long) return;
      const c = e.target.closest('.cell');
      if (c) this._apply(c, !this._isOn(c));
    });
    g.addEventListener('pointercancel', () => clearTimeout(timer));
    g.addEventListener('contextmenu', (e) => {
      const c = e.target.closest('.cell');
      if (!c) return;
      e.preventDefault();
      if (this.drum) this._level(c);
    });
    const end = () => { stroke = null; };
    window.addEventListener('pointerup', end);
    this.unsub.push(() => window.removeEventListener('pointerup', end));
    g.addEventListener('keydown', (e) => {
      const c = e.target.closest('.cell');
      if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this._apply(c, !this._isOn(c)); }
    });
  }

  _isOn(c) {
    const s = Number(c.dataset.step);
    if (this.drum) return !!this.steps[s]?.[Number(c.dataset.lane)]?.on;
    if (this.tool === 'tie') return this.steps[s]?.time === STEP_TIME.TIE;
    const st = this.steps[s];
    return st?.time === STEP_TIME.NOTE && st.notes.includes(Number(c.dataset.note));
  }

  _apply(c, on) {
    const s = Number(c.dataset.step);
    if (this.drum) this._drumSet(s, Number(c.dataset.lane), on);
    else if (this.tool === 'tie') this._tieSet(s, on);
    else this._noteSet(s, Number(c.dataset.note), on);
  }

  _hear(note, vel = 100) {
    if (!this.audition) return;
    if (!this.dev.note(this.track, note, vel)) return;
    setTimeout(() => this.dev.note(this.track, note, 0), 180);
  }

  _cell(step, extra = {}) {
    return h(`button.cell${step % 4 === 0 ? '.beat' : ''}`, { dataset: { step }, ...extra });
  }

  // ---- drums ----------------------------------------------------------------------------------------------
  _renderDrums() {
    const len = this.steps.length;
    this.grid.style.gridTemplateColumns = `7.5em repeat(${len}, minmax(22px, 1fr))`;
    this._ruler(len);
    this.cells = [];
    DRUM_LANES.forEach((ln, lane) => {
      this.grid.append(h('button.lane-name', { type: 'button', title: t('Hear {lane}', { lane: ln.name }), onclick: () => this._hear(ln.gm) }, ln.name));
      this.cells[lane] = [];
      for (let s = 0; s < len; s++) {
        const c = this._cell(s, { 'aria-label': t('{lane} step {n}', { lane: ln.name, n: s + 1 }) });
        c.dataset.lane = lane;
        this.cells[lane][s] = c;
        this.grid.append(c);
      }
    });
    for (let s = 0; s < len; s++) this._paintColumn(s);
  }

  /** Optimistic write: paint now, send, keep the device's answer unless a newer edit of the same step went out. */
  async _write(s, next) {
    const before = this.steps[s];
    const v = (this.ver[s] = (this.ver[s] || 0) + 1);
    this.steps[s] = next;
    this._paintColumn(s);
    try {
      const got = this.drum ? await this.dev.writeDrumStep(s, next) : await this.dev.writeStep(this.track, s, next);
      if (this.ver[s] === v) this.steps[s] = got;
    } catch (e) {
      if (this.ver[s] === v) this.steps[s] = before;
      toast(t('Could not write the step: {msg}', { msg: e.message }), { kind: 'error' });
    }
    this._paintColumn(s);
  }

  _drumSet(s, lane, on) {
    const lanes = this.steps[s].map((x) => ({ ...x }));
    if (!!lanes[lane].on === on) return;
    lanes[lane] = on ? { on: true, level: 0, ratchet: 0 } : { on: false, level: 0, ratchet: 0 };
    if (on) this._hear(DRUM_LANES[lane].gm);
    this._write(s, lanes);
  }

  _level(c) {
    const s = Number(c.dataset.step), lane = Number(c.dataset.lane);
    const lanes = this.steps[s].map((x) => ({ ...x }));
    const l = lanes[lane];
    lanes[lane] = l.on ? { ...l, level: (l.level + 1) % 4 } : { on: true, level: 3, ratchet: 0 };
    toast(t('{lane} · step {n}: {level}', { lane: DRUM_LANES[lane].name, n: s + 1, level: LEVEL_NAMES[lanes[lane].level] }), { ms: 1200 });
    this._hear(DRUM_LANES[lane].gm, [100, 40, 70, 127][lanes[lane].level]);
    this._write(s, lanes);
  }

  // ---- synth (piano roll) ---------------------------------------------------------------------------------
  _range() {
    let lo = 127, hi = 0;
    for (const st of this.steps) for (const n of st.notes || []) { lo = Math.min(lo, n); hi = Math.max(hi, n); }
    const empty = lo > hi;
    // C1..C7, the keyboard a synth part lives on, widened to hold every note there is; the roll scrolls through it
    let a = 24, b = 96;
    if (!empty) { a = Math.min(a, lo - 2); b = Math.max(b, hi + 2); }
    return [Math.max(0, a), Math.min(127, b)];
  }

  _renderRoll() {
    const len = this.steps.length;
    const [lo, hi] = (this.noteRange = this._range());
    this.grid.style.gridTemplateColumns = `3.5em repeat(${len}, minmax(22px, 1fr))`;
    this.grid.classList.add('roll');
    this._ruler(len);
    this.cells = {};
    this.laneNames = {};
    const held = this.dev.heldOn(this.track);
    for (let n = hi; n >= lo; n--) {
      const black = [1, 3, 6, 8, 10].includes(n % 12);
      const name = h(`button.lane-name${black ? '.black' : ''}`, { type: 'button', onclick: () => this._hear(n) }, noteName(n));
      if (held.has(n)) name.setAttribute('data-held', '');
      this.laneNames[n] = name;
      this.grid.append(name);
      this.cells[n] = [];
      for (let s = 0; s < len; s++) {
        const c = this._cell(s, { class: black ? 'black' : '', 'aria-label': t('{lane} step {n}', { lane: noteName(n), n: s + 1 }) });
        c.dataset.note = n;
        this.cells[n][s] = c;
        this.grid.append(c);
      }
    }
    for (let s = 0; s < len; s++) this._paintColumn(s);
  }

  _noteSet(s, note, on) {
    const st = this.steps[s];
    let notes = st.time === STEP_TIME.NOTE ? [...st.notes] : [];
    if (notes.includes(note) === on) return;
    if (on) { if (notes.length >= 4) notes.shift(); notes.push(note); this._hear(note, st.vel || 100); }
    else notes = notes.filter((x) => x !== note);
    this._write(s, { ...st, notes, n: notes.length, time: notes.length ? STEP_TIME.NOTE : STEP_TIME.REST, vel: st.vel || 100 });
  }

  _tieSet(s, on) {
    const st = this.steps[s];
    if ((st.time === STEP_TIME.TIE) === on) return;
    if (on && !this._held(s).length) { toast(t('There is no note before it to stretch'), { kind: 'warn', ms: 1500 }); return; }
    this._write(s, { ...st, notes: [], n: 0, time: on ? STEP_TIME.TIE : STEP_TIME.REST });
  }

  /** The notes a tie at step s holds: those of the closest note step before it (wrapping round the pattern). */
  _held(s) {
    const len = this.steps.length;
    for (let k = 1; k < len; k++) {
      const st = this.steps[(s - k + len) % len];
      if (st?.time === STEP_TIME.NOTE) return st.notes;
      if (st?.time !== STEP_TIME.TIE) return [];
    }
    return [];
  }

  // ---- whole pattern ----------------------------------------------------------------------------------------
  async _run(label, fn) {
    if (this._busy) return;
    this._busy = true;
    this.render();
    try { await fn(); } catch (e) { toast(`${label}: ${e.message}`, { kind: 'error' }); }
    this._busy = false;
    await this.load(this.track);
  }

  setLength(n) {
    const len = Math.max(1, Math.min(this.dev.info.nStep, n));
    return this._run(t('Could not change the length'), () => this.dev.setParam(this.track, P.SLEN, len));
  }

  double() {
    const len = this.steps.length;
    if (len * 2 > this.dev.info.nStep) return;
    const copy = this.steps.slice(0, len);
    return this._run(t('Could not double it'), async () => {
      for (let i = 0; i < len; i++) {
        if (this.drum) await this.dev.writeDrumStep(len + i, copy[i]);
        else await this.dev.writeStep(this.track, len + i, copy[i]);
      }
      await this.dev.setParam(this.track, P.SLEN, len * 2);
    });
  }

  async clearAll() {
    const ok = await dialog(t('Clear the pattern'), h('p', {}, t('All {n} steps of this track are cleared on the FM-1.', { n: this.steps.length })), [
      { label: t('Cancel'), value: false }, { label: t('Clear all'), value: true, danger: true }]);
    if (!ok) return;
    const len = this.steps.length;
    const emptyDrum = DRUM_LANES.map(() => ({ on: false, level: 0, ratchet: 0 }));
    const emptyNote = { n: 0, notes: [], time: STEP_TIME.REST, flags: 0, vel: 100, lvl: 0, rat: 0 };
    await this._run(t('Could not clear it'), async () => {
      for (let i = 0; i < len; i++) {
        if (this.drum) await this.dev.writeDrumStep(i, emptyDrum);
        else await this.dev.writeStep(this.track, i, { ...this.steps[i], ...emptyNote });
      }
    });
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
    const tie = st.time === STEP_TIME.TIE;
    const notes = new Set(st.time === STEP_TIME.NOTE ? st.notes : tie ? this._held(s) : []);
    for (const [n, row] of Object.entries(this.cells)) {
      const c = row[s];
      if (!c) continue;
      c.classList.toggle('on', notes.has(Number(n)));
      c.classList.toggle('tie', tie);
      c.classList.toggle('col-on', s === this.playhead);
    }
    if (st.time === STEP_TIME.NOTE) {
      // a later tie shows this step's notes: repaint the run of ties after it
      for (let k = s + 1; k < this.steps.length && this.steps[k]?.time === STEP_TIME.TIE; k++) this._paintColumn(k);
    }
    const outside = st.time === STEP_TIME.NOTE && st.notes.some((n) => !this.cells[n]);
    if (outside && !this._repainting) { this._repainting = true; this.render(); this._repainting = false; }
  }
}
