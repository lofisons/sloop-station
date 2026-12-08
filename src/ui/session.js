// SPDX-License-Identifier: GPL-3.0-only
// The session view: a grid of loops to launch and combine before arranging. Columns are the FM-1's tracks
// (T1, T2, T3, DRUMS, then any extra layer), rows its song sections A–D: a loop captured while section B
// played lands in row B. A launch waits for the next bar; Grabar al arreglo writes what you play into the arrangement.
import { h, clear, toast, dialog, icon, setKey } from './dom.js';
import { cellOf, setCell, sourceBars, sceneHasClips, isTrackLane, SECTION_NAMES } from '../model/project.js';
import { bandStyle } from '../model/bands.js';

export class SessionView {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.cells = [];
    const s = app.session;
    s.on('change', () => this._paint());
    s.on('start', () => this._loop());
    s.on('stop', () => this._paint());
    s.on('rec', () => this._paintRec());
  }

  get p() { return this.app.project; }
  get s() { return this.app.session; }

  render() {
    const p = this.p;
    const lanes = p.lanes;
    const scenes = SECTION_NAMES.length;
    this.posEl = h('div.sess-pos', { 'data-help': 'ui:sess-pos' }, '—');
    this.cells = [];
    const grid = h('div.sess-grid', { style: { gridTemplateColumns: `56px repeat(${lanes.length}, minmax(0, 1fr))`, minWidth: `${56 + lanes.length * 124}px` } });
    grid.append(this.posEl);
    for (const lane of lanes) {
      grid.append(h('div.sess-head', { style: bandStyle(lane.hue) },
        h('span.sess-lane', { title: lane.name }, lane.name, isTrackLane(lane) ? h('small', {}, ` ${this.app.trackSound(lane.track)}`) : null),
        h('button.mini', { title: `Parar ${lane.name} en el próximo compás`, 'data-help': 'ui:sess-stop-lane', 'aria-label': `Parar ${lane.name}`, onclick: () => this.s.stopLane(lane.id) }, icon('stop', 12))));
    }
    for (let row = 0; row < scenes; row++) {
      grid.append(h(`button.sess-scene${sceneHasClips(p, row) ? '' : '.empty'}`, {
        title: `Sección ${SECTION_NAMES[row]}: lanza toda la fila`, 'data-help': 'ui:sess-scene', onclick: () => this.s.launchScene(row),
      }, icon('play', 12), SECTION_NAMES[row]));
      for (const lane of lanes) grid.append(this._cell(lane, row));
    }
    this.recBtn = h('button.btn', { 'data-help': 'ui:sess-rec', onclick: () => this._toggleRec() }, icon('record'), 'Grabar al arreglo');
    const foot = h('div.sess-foot', {},
      h('button.btn', { 'data-help': 'ui:sess-stop-all', onclick: () => this.s.stopAll() }, icon('stop'), 'Parar todo'),
      this.recBtn,
      h('span.hint', {}, Object.keys(p.sources).length
        ? 'Arrastra loops de arriba a las casillas. Toca una para lanzarla: entra en el próximo compás y se repite.'
        : 'Aquí combinas loops en vivo. Captura o importa alguno primero.'));
    clear(this.root, h('div.sess-scroll', {}, grid), foot);
    this._paint();
    this._paintRec();
    if (this.s.running) this._loop();
  }

  _cell(lane, row) {
    const p = this.p;
    const srcId = cellOf(p, lane.id, row);
    const src = srcId && p.sources[srcId];
    let el;
    if (!src) {
      el = h('button.sess-cell.empty', {
        dataset: { lane: lane.id, row }, 'aria-label': `Casilla vacía ${lane.name}, sección ${SECTION_NAMES[row]}`,
        onclick: () => this._pick(lane, row),
      }, '+');
    } else {
      const bar = h('div.sess-prog');
      el = h('div.sess-cell.full', {
        dataset: { lane: lane.id, row }, role: 'button', tabindex: 0, style: bandStyle(lane.hue), 'data-help': 'ui:sess-cell',
        'aria-label': `${src.name} en ${lane.name}, sección ${SECTION_NAMES[row]}`,
        onclick: (e) => { if (!e.target.closest('.sess-x')) this.s.launch(lane.id, row); },
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.s.launch(lane.id, row); } },
      },
      h('span.sess-icon', { dataset: { st: 'idle' } }, icon('play', 12)),
      h('span.sess-name', {}, src.name),
      h('span.sess-meta', {}, `${+sourceBars(p, src).toFixed(2)} c`),
      h('button.sess-x', { title: 'Quitar de la casilla', 'aria-label': 'Quitar', onclick: () => { this.s.stopLane(lane.id); setCell(p, lane.id, row, null); this.app.commit(); } }, icon('close', 12)),
      bar);
      el._bar = bar;
    }
    this.cells.push({ el, laneId: lane.id, row });
    return el;
  }

  async _pick(lane, row) {
    const p = this.p;
    const srcs = Object.values(p.sources).sort((a, b) => b.createdAt - a.createdAt);
    if (!srcs.length) { toast('Todavía no hay loops: captura uno del FM-1 o importa un audio', { kind: 'warn' }); return; }
    const id = await dialog(`${lane.name} · sección ${SECTION_NAMES[row]}`, (close) => h('div.pick-list', {}, srcs.map((src) => h('button.btn', {
      type: 'button', onclick: () => close(src.id),
    }, src.name, h('small', {}, ` · ${+sourceBars(p, src).toFixed(2)} c`)))), [{ label: 'Cancelar', value: null }]);
    if (id) { setCell(p, lane.id, row, id); this.app.commit(); }
  }

  /** Puts a loop in the first empty cell: of the chosen lane, else across the sections row by row; when every
   *  cell is taken, nothing is replaced: it says so. */
  place(srcId, laneId) {
    const p = this.p;
    const lane = laneId && p.lanes.find((l) => l.id === laneId);
    const rows = SECTION_NAMES.length;
    const spot = () => {
      if (lane) { for (let r = 0; r < rows; r++) if (!cellOf(p, lane.id, r)) return [lane.id, r]; return null; }
      for (let r = 0; r < rows; r++) for (const l of p.lanes) if (!cellOf(p, l.id, r)) return [l.id, r];
      return null;
    };
    const free = spot();
    if (!free) { toast(`No hay celdas libres${lane ? ` en ${lane.name}` : ''}: suelta el loop sobre la celda que quieras reemplazar`, { kind: 'warn' }); return; }
    const [id, row] = free;
    setCell(p, id, row, srcId);
    this.app.commit();
  }

  _toggleRec() {
    if (this.s.rec) {
      const n = this.s.stopRec();
      toast(n ? `${n} clip${n > 1 ? 's' : ''} al arreglo` : 'No sonó nada mientras grababa', { kind: n ? 'ok' : 'warn' });
      if (n) this.app.commit();
    } else {
      this.s.startRec();
      toast(this.s.running ? 'Grabando desde el próximo compás: lanza y para loops' : 'Grabará en cuanto lances algo');
    }
  }

  _paintRec() {
    if (!this.recBtn) return;
    this.recBtn.classList.toggle('rec-on', !!this.s.rec);
    setKey(this.recBtn, this.s.rec ? 'stop' : 'record', this.s.rec ? 'Terminar grabación' : 'Grabar al arreglo');
  }

  _paint() {
    for (const c of this.cells) {
      const st = this.s.stateOf(c.laneId, c.row);
      c.el.classList.toggle('playing', st === 'playing' || st === 'stopping');
      c.el.classList.toggle('queued', st === 'queued');
      c.el.classList.toggle('stopping', st === 'stopping');
      if (c.el._bar) {
        const ph = st === 'playing' || st === 'stopping' ? this.s.phaseOf(c.laneId) : null;
        c.el._bar.style.transform = `scaleX(${ph ?? 0})`;
      }
      const mark = c.el.querySelector('.sess-icon');
      if (mark && mark.dataset.st !== st) { mark.dataset.st = st; clear(mark, icon(st === 'playing' ? 'stop' : st === 'queued' ? 'timer' : 'play', 12)); }
    }
    if (this.posEl) {
      if (!this.s.running) this.posEl.textContent = '—';
      else {
        const b = this.s.position();
        this.posEl.textContent = `${Math.floor(b) + 1}.${Math.floor((b % 1) * 4) + 1}`;
      }
    }
  }

  _loop() {
    if (this._raf) return;
    const step = () => {
      this._paint();
      if (!this.s.running || !this.root.isConnected) { this._raf = null; return; }
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }
}
