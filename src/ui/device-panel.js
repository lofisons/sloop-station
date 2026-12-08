// SPDX-License-Identifier: GPL-3.0-only
// The FM-1, bigger: its tracks (mixer), transport and sections, every page of the selected track's sound and
// the global pages, a keyboard. Every control moves the device and follows it (pushes, LIVE state).
import { h, clear, toast, dialog, pressable, icon, setKey } from './dom.js';
import { Knob } from './knob.js';
import { buildPages, P, G, TRACK_PARAMS, GLOBAL_PARAMS } from '../protocol/params.js';
import { SCOPE, LAYER, DRUM_LANES } from '../protocol/sysex.js';
import { DRUM_TRACK } from '../protocol/device.js';
import { StepEditor } from './steps.js';
import { knobHelpKey } from './help-texts.js';
import { TRACK_NAMES, SECTION_NAMES } from '../model/project.js';
import { bandHue, bandStyle } from '../model/bands.js';

/** A knob's key: global params have no track. */
const knobKey = (scope, track, id) => `${scope}:${scope ? '' : track}:${id}`;

// each FM-1 track is drawn in its band (src/model/bands.js): --tone inside it
export const trackStyle = (i) => bandStyle(bandHue(i));

export class DevicePanel {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.dev = null;
    this.tab = 'mix';
    this.knobs = new Map();       // `${scope}:${track}:${id}` → Knob[]
    this.strips = [];
    this.storeMode = false;
    this.octave = 4;
    this.unsub = [];
    this.render();
  }

  setDevice(dev) {
    this.unsub.forEach((u) => u());
    this.unsub = [];
    this.dev = dev;
    this.touched = null;
    this.steps?.destroy();
    this.steps = null;
    if (dev) {
      const on = (t, fn) => this.unsub.push(dev.on(t, fn));
      on('param', (e) => this._onParam(e));
      on('live', (st) => this._onLive(st));
      on('mix', () => this._onMix());
      on('reload', () => { this._renderTrackViews(); });
      on('state', () => this._onMix());
    }
    this.render();
  }

  // ---- layout -----------------------------------------------------------------------------------------
  render() {
    const dev = this.dev;
    if (!dev) {
      clear(this.root, h('div.empty-device', {},
        h('div.fm1-sketch', { 'aria-hidden': 'true' }, h('div.fm1-screen', {}, 'SLOOP'), h('div.fm1-knobs', {}, h('i'), h('i'), h('i'), h('i'))),
        h('h3', {}, 'Conecta tu FM-1'),
        h('p', {}, 'Conecta el M-VAVE FM-1 con SLOOP por USB y pulsa ', h('b', {}, 'Conectar'), '. Sus perillas, pistas y pasos aparecerán aquí y se moverán en los dos sentidos.'),
        h('div.row', {},
          h('button.btn.primary', { onclick: () => this.app.connect() }, 'Conectar FM-1'),
          h('button.btn', { onclick: () => this.app.startDemo() }, 'Probar en modo demo'))));
      return;
    }
    const tabs = [['mix', 'Mezcla'], ['sound', 'Sonido'], ['steps', 'Pasos'], ['global', 'Global']];
    this.tabsEl = h('div.tabs', { role: 'tablist', 'data-help': 'ui:tabs' }, tabs.map(([id, label]) => h(`button.tab${this.tab === id ? '.on' : ''}`, {
      role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => { this.tab = id; this.render(); },
    }, label)));
    this.touchedEl = h('button.last-touched', { type: 'button', hidden: true, 'data-help': 'ui:last-touched', onclick: () => this._goTouched() });
    this.tabsEl.append(this.touchedEl);
    this._paintTouched();
    this.body = h('div.device-body');
    clear(this.root, this.tabsEl, this.body);
    this.knobs.clear();
    this.steps?.destroy();
    this.steps = null;
    if (this.tab === 'mix') this._renderMix();
    else if (this.tab === 'sound') this._renderSound();
    else if (this.tab === 'steps') this._renderSteps();
    else this._renderGlobal();
  }

  _renderTrackViews() {
    if (this.tab === 'sound' || this.tab === 'steps') this.render();
    else this._onMix();
  }

  _regKnob(scope, track, id, knob) {
    const key = knobKey(scope, track, id);
    if (!this.knobs.has(key)) this.knobs.set(key, []);
    this.knobs.get(key).push(knob);
  }

  _knob(scope, id, track, opts = {}) {
    const dev = this.dev;
    const desc = dev.descOf(scope, id, track);
    const knob = new Knob({
      desc, value: dev.valueOf(scope, id, track), hue: scope ? null : bandHue(track),
      size: opts.size || 'md',
      onInput: (v) => {
        const p = scope === SCOPE.GLOBAL ? dev.setGlobal(id, v) : dev.setParam(track, id, v);
        p.then((clamped) => { if (clamped !== v) knob.set(clamped); this._afterLocal(scope, track, id); }).catch(() => {});
      },
    });
    const table = scope === SCOPE.GLOBAL ? GLOBAL_PARAMS : TRACK_PARAMS;
    knob.el.dataset.help = knobHelpKey(scope, table[id]?.key);
    this._regKnob(scope, track, id, knob);
    if (this._isTouched(scope, track, id)) knob.el.classList.add('touched');
    return knob;
  }

  _afterLocal(scope, track, id) {
    if (scope === SCOPE.GLOBAL && id === G.BPM) this.app.onDeviceTempo(this.dev.g[G.BPM]);
    if (scope === SCOPE.TRACK && (id === P.LEVEL || id === P.MUTE || id === P.PAN)) this._onMix();
  }

  // ---- mixer, transport, sections ----------------------------------------------------------------------
  _renderMix() {
    const dev = this.dev;
    const live = dev.hasLive;
    const transport = h('div.transport-fm1', {},
      h('button.btn.big.play', { 'data-help': 'ui:fm1-play', title: 'PLAY / STOP del FM-1', disabled: !live, 'aria-label': 'Play / Stop', onclick: () => dev.play(2).catch(this._err) }, icon('play')),
      h('button.btn.big.rec', { 'data-help': 'ui:fm1-rec', title: 'REC (graba en el secuenciador del FM-1)', disabled: !live, 'aria-label': 'Grabar en el FM-1', onclick: () => dev.live(4).catch(this._err) }, icon('record')),
      h('button.btn', { 'data-help': 'ui:fm1-fill', title: 'FILL mientras lo mantienes', disabled: !live,
        onpointerdown: () => dev.layerKey(LAYER.GLO, 8, true).catch(this._err),
        onpointerup: () => dev.layerKey(LAYER.GLO, 8, false).catch(this._err),
        onpointerleave: (e) => { if (e.buttons) dev.layerKey(LAYER.GLO, 8, false).catch(() => {}); } }, 'FILL'),
      h('button.btn', { 'data-help': 'ui:fm1-undo', title: 'Deshacer en el FM-1', disabled: !live, 'aria-label': 'Deshacer en el FM-1', onclick: () => dev.live(5, 0).catch(this._err) }, icon('undo')),
      h('button.btn', { 'data-help': 'ui:fm1-undo', title: 'Rehacer en el FM-1', disabled: !live, 'aria-label': 'Rehacer en el FM-1', onclick: () => dev.live(5, 1).catch(this._err) }, icon('redo')),
      h('button.btn', { 'data-help': 'ui:fm1-tap', title: 'TAP tempo', disabled: !live, onclick: () => dev.layerTap(LAYER.GLO, 15).catch(this._err) }, 'TAP'),
      h('div.bpm-knob', {}, this._knob(SCOPE.GLOBAL, G.BPM, null, { size: 'sm' }).el));
    this.playBtn = transport.querySelector('.play');
    this.recBtn = transport.querySelector('.rec');

    this.sectionBtns = SECTION_NAMES.map((name, k) => {
      const b = h('button.section', { title: `Sección ${name}: tócala para que suene en el próximo compás` }, h('span', {}, name));
      pressable(b, { onClick: () => this._section(k, this.storeMode), onLong: () => this._section(k, true) });
      return b;
    });
    const sections = h('div.sections', { 'data-help': 'ui:sections' },
      h('div.sections-head', {}, h('span', {}, 'Secciones (loops del FM-1)'),
        h('label.switch', {}, h('input', { type: 'checkbox', checked: this.storeMode, onchange: (e) => { this.storeMode = e.target.checked; } }), ' Guardar')),
      h('div.section-row', {}, this.sectionBtns),
      !live ? h('p.hint', {}, 'Tu SLOOP no tiene el comando LIVE (2.7+): actualízalo para transporte y secciones.') : null);

    this.strips = dev.tracks.map((t, i) => this._strip(i));
    clear(this.body, transport, sections, h('div.strips', {}, this.strips.map((s) => s.el)));
    this._onMix();
    if (dev.liveState) this._onLive(dev.liveState);
  }

  async _section(k, store) {
    const dev = this.dev;
    if (!dev.hasLive) return;
    try {
      if (store) {
        const used = dev.liveState && (dev.liveState.sectionsStored >> k) & 1;
        if (used) {
          const ok = await dialog(`¿Sobrescribir la sección ${SECTION_NAMES[k]}?`, h('p', {}, 'El loop actual del FM-1 reemplazará lo que guarda esa sección.'),
            [{ label: 'Cancelar', value: false }, { label: 'Sobrescribir', value: true, danger: true }]);
          if (!ok) return;
          await dev.layerTap(LAYER.SAVE, 4 + k);
        }
        await dev.layerTap(LAYER.SAVE, 4 + k);
        toast(`Loop guardado en la sección ${SECTION_NAMES[k]}`);
      } else {
        await dev.layerTap(LAYER.SAVE, k);
      }
    } catch (e) { this._err(e); }
  }

  _strip(i) {
    const dev = this.dev;
    const drum = dev.isDrum(i);
    const name = h('div.strip-name');
    const meter = h('div.meter', {}, h('div.meter-fill'));
    const fader = h('input.fader', { 'data-help': 'ui:strip',
      type: 'range', min: 0, max: 127, step: 1, 'aria-label': `Nivel ${TRACK_NAMES[i]}`, orient: 'vertical',
      oninput: (e) => dev.setMix(i, { level: Number(e.target.value) }).catch(() => {}),
      ondblclick: () => dev.setMix(i, { level: drum ? 100 : 104 }).catch(() => {}),
    });
    const pan = this._knob(SCOPE.TRACK, P.PAN, i, { size: 'xs' });
    const mute = h('button.mini.mute', { 'data-help': 'ui:mute', title: 'Mute', onclick: () => this._mute(i) }, 'M');
    const solo = h('button.mini.solo', { 'data-help': 'ui:solo', title: 'Solo', disabled: !dev.hasLive, onclick: () => dev.layerTap(LAYER.GLO, 4 + i).catch(this._err) }, 'S');
    const select = h('button.mini.sel', { 'data-help': 'ui:edit', title: 'Editar esta pista (la selecciona en el FM-1)', 'aria-label': `Editar ${TRACK_NAMES[i]}`, onclick: () => this._select(i, 'sound') }, icon('draw', 12));
    const steps = h('div.step-dots');
    const el = h('div.strip', { style: trackStyle(i) },
      h('div.strip-head', {}, h('span.strip-tag', {}, TRACK_NAMES[i]), name),
      h('div.strip-mid', {}, meter, fader), pan ? h('div.strip-pan', {}, pan.el) : null,
      h('div.strip-btns', {}, mute, solo, select), steps);
    return { el, name, meter, fader, mute, solo, select, steps, i };
  }

  async _mute(i) {
    const dev = this.dev;
    try {
      if (dev.hasLive) await dev.layerTap(LAYER.GLO, i);
      else await dev.setMix(i, { mute: !dev.tracks[i].mute });
      this._onMix();
    } catch (e) { this._err(e); }
  }

  async _select(i, tab) {
    if (tab) this.tab = tab;
    try {
      if (this.dev.sel !== i) await this.dev.selectTrack(i);   // 'reload' redraws the current tab
      else if (tab) this.render();
    } catch (e) { this._err(e); }
  }

  _onMix() {
    const dev = this.dev;
    if (!dev || this.tab !== 'mix') return;
    for (const s of this.strips) {
      const t = dev.tracks[s.i];
      if (!t) continue;
      s.name.textContent = `${dev.engineName(s.i)}${dev.isDrum(s.i) ? '' : ` · P${t.preset + 1}`}`;
      if (document.activeElement !== s.fader) s.fader.value = t.level ?? 0;
      s.mute.classList.toggle('on', !!t.mute);
      s.solo.classList.toggle('on', !!((dev.solo >> s.i) & 1));
      s.el.classList.toggle('selected', dev.sel === s.i);
      s.el.classList.toggle('muted', !!t.mute);
    }
  }

  _onLive(st) {
    if (this.tab === 'steps') this.steps?.setPlayhead(st.playing ? st.tracks[this.dev.sel]?.step : null);
    if (this.tab !== 'mix') return;
    this.playBtn?.classList.toggle('on', st.playing);
    if (this.playBtn && this.playBtn.dataset.playing !== String(st.playing)) { this.playBtn.dataset.playing = String(st.playing); setKey(this.playBtn, st.playing ? 'stop' : 'play'); }
    this.recBtn?.classList.toggle('on', !!st.recTracks || st.recWait);
    this.sectionBtns?.forEach((b, k) => {
      b.classList.toggle('stored', !!((st.sectionsStored >> k) & 1));
      b.classList.toggle('playing', st.section === k);
      b.classList.toggle('next', st.sectionNext === k);
    });
    for (const s of this.strips) {
      const tr = st.tracks[s.i];
      if (!tr) continue;
      const lvl = tr.meter ? Math.max(0, Math.min(1, (tr.meter - 48) / 80)) : 0;
      s.meter.firstChild.style.transform = `scaleY(${lvl})`;
      const n = Math.min(16, tr.len);
      if (s.steps.childElementCount !== n) clear(s.steps, Array.from({ length: n }, () => h('i')));
      [...s.steps.children].forEach((d, k) => d.classList.toggle('on', st.playing && tr.step % n === k));
    }
    this._onMix();
  }

  // ---- the last control moved on the FM-1 -------------------------------------------------------------
  // Turning a knob on the device marks it here, and a chip next to the tabs says which one it was; the chip
  // opens the tab (and track) where that knob lives.
  _isTouched(scope, track, id) {
    const t = this.touched;
    return !!t && t.scope === scope && t.id === id && (scope === SCOPE.GLOBAL || t.track === track);
  }

  _touch(e) {
    const track = e.scope === SCOPE.GLOBAL ? null : e.track ?? this.dev.sel;
    this.touched = { scope: e.scope, track, id: e.id };
    this.root.querySelectorAll('.knob.touched').forEach((k) => k.classList.remove('touched'));
    for (const k of this.knobs.get(knobKey(e.scope, track, e.id)) || []) {
      k.el.classList.remove('touched');
      void k.el.offsetWidth;                         // restart the flash
      k.el.classList.add('touched');
    }
    this._paintTouched();
  }

  /** The tab a parameter's knob is on: the mixer (level, pan, BPM), the global pages or the sound pages. */
  _tabOf({ scope, id }) {
    if (scope === SCOPE.GLOBAL) return id === G.BPM ? 'mix' : 'global';
    return id === P.LEVEL || id === P.PAN || id === P.MUTE ? 'mix' : 'sound';
  }

  _paintTouched() {
    const t = this.touched, el = this.touchedEl;
    if (!el) return;
    el.hidden = !t;
    if (!t) return;
    const table = t.scope === SCOPE.GLOBAL ? GLOBAL_PARAMS : TRACK_PARAMS;
    const label = table[t.id]?.label || `#${t.id}`;
    const where = t.scope === SCOPE.GLOBAL ? 'GLO' : (TRACK_NAMES[t.track] ?? `T${t.track + 1}`);
    clear(el, h('span', {}, 'FM-1 '), h('b', {}, `${where} · ${label}`));
    el.title = `Lo último que moviste en el FM-1: ${where} ${label}. Toca para verlo.`;
  }

  async _goTouched() {
    const t = this.touched;
    if (!t) return;
    const tab = this._tabOf(t);
    if (tab === 'sound' && t.track !== this.dev.sel) await this.dev.selectTrack(t.track).catch(this._err);
    if (this.tab !== tab) { this.tab = tab; this.render(); }
    const el = this.root.querySelector('.knob.touched');
    el?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
  }

  _onParam(e) {
    const key = knobKey(e.scope, e.track, e.id);
    for (const k of this.knobs.get(key) || []) k.set(e.value, { fromDevice: e.source === 'device' });
    if (e.source === 'device') this._touch(e);
    if (e.scope === SCOPE.GLOBAL && e.id === G.BPM) this.app.onDeviceTempo(e.value);
    if (e.scope === SCOPE.TRACK && (e.id === P.LEVEL || e.id === P.MUTE)) this._onMix();
    if (e.scope === SCOPE.GLOBAL && e.id === G.DRLVL) this._onMix();
  }

  // ---- sound pages -------------------------------------------------------------------------------------
  _trackPicker(tab) {
    const dev = this.dev;
    return h('div.track-picker', { 'data-help': 'ui:track-pick' }, dev.tracks.map((t, i) => h(`button.track-btn${dev.sel === i ? '.on' : ''}`, {
      style: trackStyle(i), onclick: () => this._select(i, tab),
    }, h('b', {}, TRACK_NAMES[i]), h('span', {}, dev.engineName(i)))));
  }

  _renderSound() {
    const dev = this.dev;
    const sel = dev.sel;
    const drum = dev.isDrum(sel);
    const pages = buildPages(dev.info, { drum }).filter((p) => !p.global);
    const engineRow = drum ? null : h('div.engine-row', { 'data-help': 'ui:engine' },
      h('label', {}, 'Motor ',
        h('select', {
          onchange: (e) => dev.setGlobal(G.ENGSEL, Number(e.target.value)).catch(this._err),   // the device answers with RELOAD
        }, dev.info.engines.map((n, k) => h('option', { value: k, selected: dev.tracks[sel].engine === k }, n)))),
      h('span.hint', {}, 'Cambiar el motor carga sus valores por defecto.'));
    const grid = h('div.pages', {}, pages.map((pg) => h('section.page', {},
      h('h4', { 'data-help': `page:${pg.title}` }, pg.title),
      h('div.page-knobs', {}, pg.ids.map((id) => this._knob(SCOPE.TRACK, id, sel).el)))));
    clear(this.body, this._trackPicker('sound'), engineRow, grid, this._keyboard());
  }

  _renderGlobal() {
    const pages = buildPages(this.dev.info).filter((p) => p.global);
    clear(this.body, h('div.pages', {}, pages.map((pg) => h('section.page', {},
      h('h4', { 'data-help': `page:${pg.title}` }, pg.title),
      h('div.page-knobs', {}, pg.ids.map((id) => this._knob(SCOPE.GLOBAL, id, null).el))))),
    h('p.hint', {}, 'MIDI 3 › CLOCK = OUT hace que el FM-1 mande su reloj MIDI: m-jolnir lo usa para cortar los loops justo en el compás.'));
  }

  _renderSteps() {
    const wrap = h('div.steps-wrap');
    clear(this.body, this._trackPicker('steps'), wrap);
    this.steps = new StepEditor(wrap, this.dev, trackStyle);
    this.steps.load(this.dev.sel);
  }

  // ---- keyboard -----------------------------------------------------------------------------------------
  _keyboard() {
    const dev = this.dev;
    const sel = dev.sel;
    const ch = dev.channelOf(sel);
    const held = new Map();
    const play = (note, on, el) => {
      if (!dev.note(sel, note, on ? 100 : 0)) { if (on) toast('Esa pista no tiene canal MIDI (GLO › MIDI)', { kind: 'warn' }); return; }
      el.classList.toggle('down', on);
    };
    const bindKey = (el, note) => {
      el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); held.set(e.pointerId, note); play(note, true, el); });
      const up = (e) => { if (held.has(e.pointerId)) { held.delete(e.pointerId); play(note, false, el); } };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    };
    if (dev.isDrum(sel)) {
      const pads = DRUM_LANES.map((ln) => { const b = h('button.pad', {}, ln.name); bindKey(b, ln.gm); return b; });
      return h('div.keyboard-wrap', { 'data-help': 'ui:keyboard' }, h('div.kb-head', {}, h('span', {}, `Pads · canal ${ch || 'OFF'}`)), h('div.pads', {}, pads));
    }
    const base = 12 * (this.octave + 1);
    const keys = [];
    for (let n = 0; n < 25; n++) {
      const note = base + n;
      const black = [1, 3, 6, 8, 10].includes(n % 12);
      const k = h(`div.key${black ? '.black' : ''}`, { 'data-note': note });
      bindKey(k, note);
      keys.push(k);
    }
    return h('div.keyboard-wrap', { 'data-help': 'ui:keyboard' },
      h('div.kb-head', {},
        h('button.mini', { onclick: () => { this.octave = Math.max(0, this.octave - 1); this.render(); } }, 'OCT−'),
        h('span', {}, `C${this.octave} · canal ${ch || 'OFF'}`),
        h('button.mini', { onclick: () => { this.octave = Math.min(8, this.octave + 1); this.render(); } }, 'OCT+')),
      h('div.keyboard', {}, keys));
  }

  _err = (e) => { toast(e?.message || String(e), { kind: 'error' }); };
}

export { DRUM_TRACK };
