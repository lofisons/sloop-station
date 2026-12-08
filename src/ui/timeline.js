// SPDX-License-Identifier: GPL-3.0-only
// The arrangement: the captured loops (library) and the lanes they are put on. Clips move by dragging, grow to
// the right (they repeat their loop), go to other lanes; the ruler seeks and sets the loop region.
import { h, clear, toast, dialog, fmtTime, icon, setKey } from './dom.js';
import { SessionView } from './session.js';
import { bandStyle } from '../model/bands.js';
import {
  addClip, moveClip, resizeClip, duplicateClip, splitClip, deleteClip, projectEnd, barDur, addLane, removeLane, isTrackLane,
  removeSource, sourceBars, snap, setCell,
} from '../model/project.js';

const HEAD_W = 132;

export class Timeline {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.pxPerBar = 96;
    this.grid = 1;              // snap in bars (0: free)
    this.selected = null;       // clip id
    this.selectedLane = null;
    this.peaks = new Map();     // srcId → {min: Float32Array, max: Float32Array, per: seconds per bucket}
    this.view = 'arr';          // 'arr' (the timeline) | 'session' (the clip launcher)
    this._build();
    this._bindKeys();
    this.app.player.on('play', () => this._animate());
    this.app.player.on('stop', () => this._paintPlayhead());
    this.app.player.on('seek', () => this._paintPlayhead());
  }

  get p() { return this.app.project; }

  // ---- static layout ---------------------------------------------------------------------------------------
  _build() {
    const player = this.app.player;
    this.playBtn = h('button.btn.big', { title: 'Reproducir el timeline · espacio', 'aria-label': 'Reproducir el timeline', onclick: () => this.togglePlay() }, icon('play'));
    this.timeEl = h('div.time', {}, '0:00.0');
    this.barEl = h('div.time.bar', {}, '1.1');
    this.loopBtn = h('button.btn', { title: 'Repetir la región marcada en la regla (arrástrala sobre la regla)', onclick: () => this._toggleLoop() }, icon('loop'), 'Loop');
    this.snapSel = h('select', { title: 'Ajuste a la rejilla', onchange: (e) => { this.grid = Number(e.target.value); } },
      [[1, 'Compás'], [0.5, '1/2'], [0.25, 'Tiempo'], [0, 'Libre']].map(([v, l]) => h('option', { value: v, selected: v === this.grid }, l)));
    this.viewBtns = [['arr', 'Arreglo', 'ui:view-arr'], ['session', 'Sesión', 'ui:view-session']].map(([v, label, help]) => h('button.btn', {
      role: 'tab', 'data-help': help, dataset: { v }, onclick: () => this.setView(v),
    }, label));
    this.playBtn.dataset.help = 'ui:tl-play';
    this.loopBtn.dataset.help = 'ui:tl-loop';
    const toolbar = h('div.arr-toolbar', {},
      h('div.seg.view-switch', { role: 'tablist', 'aria-label': 'Vista' }, this.viewBtns),
      h('div.arr-only', {},
        this.playBtn,
        h('button.btn', { title: 'Al inicio', 'aria-label': 'Al inicio', onclick: () => player.seek(0) }, icon('start')),
        h('div.time-box', {}, this.barEl, this.timeEl),
        this.loopBtn,
        h('label.inline', { 'data-help': 'ui:tl-grid' }, 'Rejilla ', this.snapSel),
        h('div.zoom', {},
          h('button.mini', { title: 'Alejar', 'aria-label': 'Alejar', onclick: () => this.zoom(1 / 1.4) }, '−'),
          h('button.mini', { title: 'Acercar', 'aria-label': 'Acercar', onclick: () => this.zoom(1.4) }, '+'))),
      h('div.spacer'),
      this.layerBtn = h('button.btn', { 'data-help': 'ui:tl-lane', title: 'Una capa extra, aparte de las 4 pistas del FM-1', onclick: () => { addLane(this.p); this.app.commit(); } }, icon('add'), 'Capa'),
      h('button.btn.primary', { 'data-help': 'ui:export', onclick: () => this.app.exportDialog() }, 'Exportar MP3'));
    this.libEl = h('div.library');
    this.scroll = h('div.tl-scroll');
    this.inner = h('div.tl-inner');
    this.ruler = h('div.ruler');
    this.lanesEl = h('div.lanes');
    this.playhead = h('div.playhead');
    this.armEl = h('div.arm-region', { hidden: true });
    this.inner.append(this.ruler, this.lanesEl, this.playhead);
    this.scroll.append(this.inner);
    this.clipBar = h('div.clip-bar', { hidden: true });
    this.sessEl = h('div.session', { hidden: true });
    this.sessionView = new SessionView(this.sessEl, this.app);
    this.libEl.dataset.help = 'ui:library';
    clear(this.root, toolbar, this.libEl, this.scroll, this.sessEl, this.clipBar);
    this._bindRuler();
    // the waves are drawn in the theme's ink: draw them again when the system turns light or dark
    document.addEventListener('themechange', () => this.render());
  }

  setView(v) {
    this.view = v;
    this.render();
  }

  zoom(k) {
    const center = (this.scroll.scrollLeft + this.scroll.clientWidth / 2 - HEAD_W) / this.pxPerBar;
    this.pxPerBar = Math.max(24, Math.min(480, this.pxPerBar * k));
    this.render();
    this.scroll.scrollLeft = center * this.pxPerBar + HEAD_W - this.scroll.clientWidth / 2;
  }

  togglePlay() {
    const pl = this.app.player;
    if (pl.playing) pl.stop(); else pl.play();
  }

  _toggleLoop() {
    const p = this.p;
    if (p.loop) p.loop = null;
    else {
      const end = Math.max(1, Math.ceil(projectEnd(p)) || 4);
      p.loop = { start: 0, end };
    }
    this.app.commit({ quiet: true });
  }

  // ---- rendering -----------------------------------------------------------------------------------------
  render() {
    const p = this.p;
    const bars = Math.max(32, Math.ceil(projectEnd(p)) + 8);
    this.bars = bars;
    const width = HEAD_W + bars * this.pxPerBar;
    this.inner.style.width = `${width}px`;
    this.inner.style.setProperty('--bar', `${this.pxPerBar}px`);
    this.inner.style.setProperty('--head', `${HEAD_W}px`);
    this._renderRuler(bars);
    this._renderLanes();
    this._renderLibrary();
    this.layerBtn.hidden = !this.app.settings.extraLayers;
    const sess = this.view === 'session';
    this.root.classList.toggle('mode-session', sess);
    this.viewBtns.forEach((b) => { const on = b.dataset.v === this.view; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    this.scroll.hidden = sess;
    this.sessEl.hidden = !sess;
    if (sess) { this.sessionView.render(); this.clipBar.hidden = true; return; }
    this._renderClipBar();
    this.loopBtn.classList.toggle('on', !!p.loop);
    this._paintPlayhead();
  }

  _renderRuler(bars) {
    const marks = [];
    const every = this.pxPerBar < 40 ? 4 : this.pxPerBar < 70 ? 2 : 1;
    for (let b = 0; b < bars; b += every) marks.push(h('span.mark', { style: { left: `${HEAD_W + b * this.pxPerBar}px` } }, String(b + 1)));
    const loop = this.p.loop;
    const loopEl = loop ? h('div.loop-region', { style: { left: `${HEAD_W + loop.start * this.pxPerBar}px`, width: `${(loop.end - loop.start) * this.pxPerBar}px` } }) : null;
    clear(this.ruler, h('div.ruler-head', {}, `${this.p.bpm} BPM`), marks, loopEl, this.armEl);
  }

  _renderLanes() {
    const p = this.p;
    const lanes = p.lanes.map((lane) => {
      const body = h('div.lane-body', { dataset: { lane: lane.id } });
      body.addEventListener('pointerdown', (e) => {
        if (e.target !== body) return;
        this.selected = null;
        this.selectedLane = lane.id;
        this._renderClipBar();
        this.root.querySelectorAll('.clip.sel').forEach((x) => x.classList.remove('sel'));
        this.root.querySelectorAll('.lane.sel').forEach((x) => x.classList.remove('sel'));
        body.parentElement.classList.add('sel');
      });
      for (const clip of p.clips.filter((c) => c.laneId === lane.id)) body.append(this._clip(clip, lane));
      const vol = h('input', {
        type: 'range', min: 0, max: 1.5, step: 0.01, value: lane.gain, 'aria-label': `Volumen ${lane.name}`,
        oninput: (e) => { lane.gain = Number(e.target.value); this.app.player.syncMix(); },
        onchange: () => this.app.commit({ quiet: true }),
      });
      const track = isTrackLane(lane);
      const name = track
        ? h('div.lane-name.track', { 'data-help': 'ui:tl-track', title: `Pista ${lane.name} del FM-1` }, h('b', {}, lane.name), h('small', {}, this.app.trackSound(lane.track)))
        : h('input.lane-name', { value: lane.name, 'aria-label': 'Nombre de la capa', onchange: (e) => { lane.name = e.target.value || lane.name; this.app.commit({ quiet: true }); } });
      const head = h('div.lane-head', { style: bandStyle(lane.hue) },
        name,
        h('div.lane-btns', {},
          h(`button.mini.mute${lane.mute ? '.on' : ''}`, { title: 'Silenciar', onclick: () => { lane.mute = !lane.mute; this.app.player.syncMix(); this.app.commit({ quiet: true }); } }, 'M'),
          h(`button.mini.solo${lane.solo ? '.on' : ''}`, { title: 'Solo', onclick: () => { lane.solo = !lane.solo; this.app.player.syncMix(); this.app.commit({ quiet: true }); } }, 'S'),
          track ? null : h('button.mini', { title: 'Quitar capa', 'aria-label': `Quitar ${lane.name}`, onclick: () => this._removeLane(lane) }, icon('close', 12))),
        vol);
      return h(`div.lane${this.selectedLane === lane.id ? '.sel' : ''}`, { style: bandStyle(lane.hue) }, head, body);
    });
    clear(this.lanesEl, lanes);
  }

  async _removeLane(lane) {
    const n = this.p.clips.filter((c) => c.laneId === lane.id).length;
    if (n) {
      const ok = await dialog(`¿Quitar "${lane.name}"?`, h('p', {}, `Tiene ${n} clip(s). Los loops siguen en la biblioteca.`),
        [{ label: 'Cancelar', value: false }, { label: 'Quitar', value: true, danger: true }]);
      if (!ok) return;
    }
    removeLane(this.p, lane.id);
    this.app.commit();
  }

  _clip(clip, lane) {
    const p = this.p;
    const src = p.sources[clip.srcId];
    const el = h(`div.clip${this.selected === clip.id ? '.sel' : ''}${clip.mute ? '.muted' : ''}`, {
      style: { left: `${clip.start * this.pxPerBar}px`, width: `${clip.length * this.pxPerBar}px`, ...bandStyle(lane.hue) },
      tabindex: 0, 'aria-label': `${clip.name}, compás ${clip.start + 1}, ${clip.length} compases`,
    });
    const canvas = h('canvas.wave');
    const label = h('div.clip-label', {}, clip.name, src && Math.abs(src.bpm - p.bpm) > 0.5 ? h('span.warn', { title: `Capturado a ${src.bpm} BPM` }, ` · ${src.bpm}`) : null);
    const handle = h('div.clip-handle', { title: 'Arrastra para alargar (repite el loop)' });
    el.append(canvas, label, handle);
    requestAnimationFrame(() => this._drawClip(canvas, clip, src));
    this._dragClip(el, clip, handle);
    return el;
  }

  _drawClip(canvas, clip, src) {
    if (!src) return;
    const pk = this._peaks(src.id);
    const w = Math.min(8000, Math.max(1, Math.round(clip.length * this.pxPerBar)));
    const hgt = canvas.clientHeight || 56;
    canvas.width = w;
    canvas.height = hgt;
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, w, hgt);
    if (!pk) return;
    const bd = barDur(this.p);
    const secPerPx = (clip.length * bd) / w;
    const mid = hgt / 2;
    // the wave in the lane's own ink (--tone-ink, through the canvas's CSS colour: a canvas can't read a token)
    g.fillStyle = getComputedStyle(canvas).color;
    const offset = clip.offset * bd;
    for (let x = 0; x < w; x++) {
      const t0 = ((offset + x * secPerPx) % src.duration + src.duration) % src.duration;
      const i0 = Math.floor(t0 / pk.per);
      const i1 = Math.max(i0 + 1, Math.floor((t0 + secPerPx) / pk.per));
      let lo = 0, hi = 0;
      for (let i = i0; i < i1 && i < pk.max.length; i++) { lo = Math.min(lo, pk.min[i]); hi = Math.max(hi, pk.max[i]); }
      g.fillRect(x, mid - hi * mid * 0.95, 1, Math.max(1, (hi - lo) * mid * 0.95));
    }
    // where the loop starts over
    g.globalAlpha = 0.45;
    for (let t = src.duration - (offset % src.duration); t < clip.length * bd - 1e-6; t += src.duration) {
      g.fillRect(Math.round(t / secPerPx), 0, 2, hgt);
    }
    g.globalAlpha = 1;
  }

  _peaks(srcId) {
    if (this.peaks.has(srcId)) return this.peaks.get(srcId);
    const buf = this.app.buffers.get(srcId);
    if (!buf) return null;
    const per = 256;
    const n = Math.ceil(buf.length / per);
    const min = new Float32Array(n), max = new Float32Array(n);
    const chans = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
    for (let i = 0; i < n; i++) {
      let lo = 0, hi = 0;
      for (let k = i * per, e = Math.min(buf.length, k + per); k < e; k++) {
        for (const ch of chans) { const v = ch[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      }
      min[i] = lo;
      max[i] = hi;
    }
    const pk = { min, max, per: per / buf.sampleRate };
    this.peaks.set(srcId, pk);
    return pk;
  }

  _dragClip(el, clip, handle) {
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      this.selected = clip.id;
      this.selectedLane = clip.laneId;
      this.root.querySelectorAll('.clip.sel').forEach((x) => x.classList.remove('sel'));
      el.classList.add('sel');
      this._renderClipBar();
      drag = { x: e.clientX, y: e.clientY, start: clip.start, length: clip.length, resize: e.target === handle, moved: false, lane: clip.laneId };
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = (e.clientX - drag.x) / this.pxPerBar;
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) drag.moved = true;
      if (!drag.moved) return;
      if (drag.resize) {
        const len = Math.max(this.grid || 0.25, snap(drag.length + dx, this.grid));
        el.style.width = `${len * this.pxPerBar}px`;
        drag.newLength = len;
      } else {
        const start = Math.max(0, snap(drag.start + dx, this.grid));
        el.style.left = `${start * this.pxPerBar}px`;
        drag.newStart = start;
        const under = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains('lane-body'));
        drag.newLane = under ? under.dataset.lane : drag.lane;
        el.classList.toggle('other-lane', drag.newLane !== drag.lane);
      }
    });
    const end = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.moved) return;
      if (d.resize && d.newLength !== undefined) resizeClip(this.p, clip.id, d.newLength, this.grid);
      if (!d.resize) moveClip(this.p, clip.id, { start: d.newStart ?? clip.start, laneId: d.newLane }, this.grid);
      this.app.commit();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => this.renameClip(clip));
  }

  // ---- selected clip ---------------------------------------------------------------------------------------
  _renderClipBar() {
    const clip = this.p.clips.find((c) => c.id === this.selected);
    this.clipBar.hidden = !clip;
    if (!clip) return;
    clear(this.clipBar,
      h('b', {}, clip.name), h('span.hint', {}, `compás ${+(clip.start + 1).toFixed(2)} · ${+clip.length.toFixed(2)} compases`),
      h('button.btn', { onclick: () => this._op('dup') }, 'Duplicar'),
      h('button.btn', { title: 'Corta el clip en el cabezal', onclick: () => this._op('split') }, 'Dividir'),
      h('button.btn', { onclick: () => this.renameClip(clip) }, 'Renombrar'),
      h(`button.btn${clip.mute ? '.on' : ''}`, { onclick: () => { clip.mute = !clip.mute; this.app.commit(); } }, clip.mute ? 'Activar' : 'Silenciar'),
      h('label.inline', {}, 'Ganancia ', h('input', {
        type: 'range', min: 0, max: 2, step: 0.01, value: clip.gain,
        oninput: (e) => { clip.gain = Number(e.target.value); }, onchange: () => this.app.commit({ quiet: true }),
      })),
      h('button.btn.danger', { onclick: () => this._op('del') }, 'Borrar'));
  }

  async renameClip(clip) {
    const input = h('input', { value: clip.name, maxlength: 40 });
    const ok = await dialog('Nombre del clip', input, [{ label: 'Cancelar', value: false }, { label: 'Guardar', value: true, primary: true }]);
    if (ok && input.value.trim()) { clip.name = input.value.trim(); this.app.commit(); }
  }

  _op(op) {
    const id = this.selected;
    if (!id) return;
    if (op === 'dup') { const c = duplicateClip(this.p, id); if (c) this.selected = c.id; }
    else if (op === 'del') { deleteClip(this.p, id); this.selected = null; }
    else if (op === 'split') {
      const at = this.app.player.time / barDur(this.p);
      if (!splitClip(this.p, id, snap(at, this.grid))) { toast('Pon el cabezal dentro del clip para dividirlo', { kind: 'warn' }); return; }
    }
    this.app.commit();
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'select', 'textarea'].includes(tag) || e.target.isContentEditable) return;
      if (document.querySelector('dialog[open]')) return;
      if (!this.root.offsetParent) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.code === 'Space' && !e.target.closest?.('.device')) { e.preventDefault(); if (this.view === 'session') this.app.session.stopAll(); else this.togglePlay(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) { e.preventDefault(); this._op('del'); }
      else if (mod && e.key.toLowerCase() === 'd' && this.selected) { e.preventDefault(); this._op('dup'); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.app.redo(); else this.app.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.app.redo(); }
      else if (e.key.toLowerCase() === 's' && !mod && this.selected) this._op('split');
    });
  }

  // ---- ruler: seek, loop region ----------------------------------------------------------------------------
  _bindRuler() {
    let drag = null;
    const barAt = (e) => Math.max(0, (e.clientX - this.ruler.getBoundingClientRect().left - HEAD_W) / this.pxPerBar);
    this.ruler.addEventListener('pointerdown', (e) => {
      this.ruler.setPointerCapture(e.pointerId);
      drag = { from: barAt(e), moved: false };
    });
    this.ruler.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const at = barAt(e);
      if (Math.abs(at - drag.from) * this.pxPerBar > 6) drag.moved = true;
      if (!drag.moved) return;
      const g = this.grid || 0.25;
      const a = snap(Math.min(drag.from, at), g), b = snap(Math.max(drag.from, at), g);
      if (b > a) { this.p.loop = { start: a, end: b }; this._renderRuler(this.bars); this.loopBtn.classList.add('on'); }
    });
    this.ruler.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.moved) this.app.commit({ quiet: true });
      else this.app.player.seek(snap(barAt(e), this.grid || 0) * barDur(this.p));
    });
  }

  // ---- playhead --------------------------------------------------------------------------------------------
  _paintPlayhead() {
    const t = this.app.player.time;
    const bars = t / barDur(this.p);
    this.playhead.style.transform = `translateX(${HEAD_W + bars * this.pxPerBar}px)`;
    this.timeEl.textContent = fmtTime(t);
    const beat = Math.floor((bars % 1) * 4);
    this.barEl.textContent = `${Math.floor(bars) + 1}.${beat + 1}`;
    const playing = this.app.player.playing;
    if (this.playBtn.dataset.playing !== String(playing)) { this.playBtn.dataset.playing = String(playing); setKey(this.playBtn, playing ? 'stop' : 'play'); }
    this.playBtn.classList.toggle('on', playing);
    return HEAD_W + bars * this.pxPerBar;
  }

  _animate() {
    const step = () => {
      const x = this._paintPlayhead();
      if (!this.app.player.playing) return;
      const s = this.scroll;
      if (x > s.scrollLeft + s.clientWidth - 40 || x < s.scrollLeft + HEAD_W) s.scrollLeft = x - HEAD_W - 40;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** The region the FM-1 capture will record, shown on the ruler (seconds of the capture clock → nothing to place). */
  showArmed(text) {
    this.armEl.hidden = !text;
    this.armEl.textContent = text || '';
  }

  // ---- library ---------------------------------------------------------------------------------------------
  _renderLibrary() {
    const p = this.p;
    const srcs = Object.values(p.sources).sort((a, b) => b.createdAt - a.createdAt);
    const cards = srcs.map((src) => this._card(src));
    clear(this.libEl,
      h('div.lib-head', {}, h('b', {}, `Loops (${srcs.length})`),
        h('span.hint', {}, srcs.length ? (this.view === 'session' ? 'Arrastra un loop a una casilla, o pulsa + para ponerlo en la primera libre' : 'Arrastra un loop a una pista, o tócalo y pulsa +') : 'Captura loops del FM-1 con los botones de captura de arriba, o importa un audio.'),
        h('label.btn.small', {}, 'Importar audio', h('input', { type: 'file', accept: 'audio/*', hidden: true, onchange: (e) => { const f = e.target.files[0]; if (f) this.app.importAudio(f); e.target.value = ''; } }))),
      h('div.lib-cards', {}, cards));
  }

  _card(src) {
    const p = this.p;
    const used = p.clips.some((c) => c.srcId === src.id);
    const canvas = h('canvas.wave');
    const card = h('div.loop-card', { title: `${src.name} · ${+src.bars.toFixed(2)} compases · ${src.bpm} BPM` },
      canvas,
      h('div.loop-name', {}, src.name),
      h('div.loop-meta', {}, `${+sourceBars(p, src).toFixed(2)} c · ${src.bpm} BPM${src.meta?.section ? ` · sec ${src.meta.section}` : ''}`),
      h('div.loop-btns', {},
        h('button.mini', { title: 'Escuchar', 'aria-label': 'Escuchar', onclick: (e) => { e.stopPropagation(); this.app.player.preview(src.id); } }, icon('play', 12)),
        h('button.mini', { title: 'Añadir (al arreglo en el cabezal, o a la sesión)', 'aria-label': 'Añadir', onclick: (e) => { e.stopPropagation(); if (this.view === 'session') this.sessionView.place(src.id); else this.addToLane(src.id); } }, icon('add', 12)),
        h('button.mini', { title: 'Renombrar', 'aria-label': 'Renombrar', onclick: (e) => { e.stopPropagation(); this._renameSource(src); } }, icon('text', 12)),
        h('button.mini', { title: 'Borrar de la biblioteca', 'aria-label': 'Borrar', onclick: (e) => { e.stopPropagation(); this._deleteSource(src, used); } }, icon('delete', 12))));
    requestAnimationFrame(() => {
      const fake = { length: src.duration / barDur(p), offset: 0 };
      const keep = this.pxPerBar;
      this.pxPerBar = 120 / Math.max(0.01, fake.length);
      this._drawClip(canvas, fake, src);
      this.pxPerBar = keep;
    });
    this._dragCard(card, src);
    return card;
  }

  _dragCard(card, src) {
    let drag = null;
    card.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      drag = { x: e.clientX, y: e.clientY, ghost: null, id: e.pointerId };
    });
    card.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
        card.setPointerCapture(drag.id);
        drag.ghost = h('div.drag-ghost', {}, src.name);
        document.body.append(drag.ghost);
      }
      if (drag.ghost) drag.ghost.style.transform = `translate(${e.clientX + 8}px, ${e.clientY + 8}px)`;
    });
    const end = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.ghost) return;
      d.ghost.remove();
      const under = document.elementsFromPoint(e.clientX, e.clientY);
      const cell = under.find((x) => x.classList?.contains('sess-cell'));
      if (cell) { setCell(this.p, cell.dataset.lane, Number(cell.dataset.row), src.id); this.app.commit(); return; }
      const body = under.find((x) => x.classList?.contains('lane-body'));
      if (!body) return;
      const bar = (e.clientX - body.getBoundingClientRect().left) / this.pxPerBar;
      const clip = addClip(this.p, { laneId: body.dataset.lane, srcId: src.id, start: snap(Math.max(0, bar), this.grid || 0.25) });
      this.selected = clip.id;
      this.app.commit();
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', () => { drag?.ghost?.remove(); drag = null; });
  }

  /** Puts a loop on the selected lane (or the first empty one) at the playhead, snapped. */
  addToLane(srcId, { at } = {}) {
    const p = this.p;
    let laneId = this.selectedLane;
    if (!laneId || !p.lanes.some((l) => l.id === laneId)) {
      const empty = p.lanes.find((l) => !p.clips.some((c) => c.laneId === l.id));
      laneId = (empty || p.lanes[0] || addLane(p)).id;
    }
    const start = at ?? snap(this.app.player.time / barDur(p), this.grid || 1);
    const clip = addClip(p, { laneId, srcId, start });
    this.selected = clip.id;
    this.selectedLane = laneId;
    this.app.commit();
    return clip;
  }

  async _renameSource(src) {
    const input = h('input', { value: src.name, maxlength: 40 });
    const ok = await dialog('Nombre del loop', input, [{ label: 'Cancelar', value: false }, { label: 'Guardar', value: true, primary: true }]);
    if (!ok || !input.value.trim()) return;
    const old = src.name;
    src.name = input.value.trim();
    this.p.clips.forEach((c) => { if (c.srcId === src.id && c.name === old) c.name = src.name; });
    this.app.commit();
  }

  async _deleteSource(src, used) {
    const ok = await dialog(`¿Borrar "${src.name}"?`, h('p', {}, used ? 'También se quitarán sus clips del timeline.' : 'Se borrará su audio.'),
      [{ label: 'Cancelar', value: false }, { label: 'Borrar', value: true, danger: true }]);
    if (!ok) return;
    removeSource(this.p, src.id);
    this.peaks.delete(src.id);
    this.app.dropAudio(src.id);
    this.app.commit();
  }
}
