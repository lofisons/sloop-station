// SPDX-License-Identifier: GPL-3.0-only
// The FM-1, bigger: every screen SLOOP has, reached from a row of keys as the FM-1's own buttons reach them:
// HOME (the oscilloscope and the sound's four knobs), TRACKS (the mixer), NOTES (the pattern), SONG (the song order
// and its export), the sound pages by family (ENV, LFO, FX, SCALE, EDIT, ARP), GLO and SAVE (sections, tools).
// The app's screen and the FM-1's are independent (extended mode): each shows what its player chose, and every
// control moves the device and follows it (pushes, LIVE state).
import { h, clear, toast, dialog, pressable, icon } from './dom.js';
import { t } from '../i18n.js';
import { Knob } from './knob.js';
import { buildPages, homeParams, FAMILIES, P, G, TRACK_PARAMS, GLOBAL_PARAMS, SECTION_NAMES } from '../protocol/params.js';
import { SCOPE, LAYER } from '../protocol/sysex.js';
import { StepEditor } from './steps.js';
import { Keyboard } from './keyboard.js';
import { Scope } from './scope.js';
import { SongScreen, sectionStyle } from './song.js';
import { knobHelpKey } from './help-texts.js';
import { bandHue } from '../model/bands.js';
import { trackStyle, trackName } from './tracks.js';

export { trackStyle };

/** A knob's key: global params have no track. */
const knobKey = (scope, track, id) => `${scope}:${scope ? '' : track}:${id}`;

/** The screens, in the order of the row of keys. */
export const SCREENS = ['HOME', 'TRACKS', 'NOTES', 'SONG', ...FAMILIES, 'GLO', 'SAVE'];
const SCREEN_HELP = {
  HOME: 'ui:screen-home', TRACKS: 'ui:screen-tracks', NOTES: 'ui:screen-notes', SONG: 'ui:screen-song', GLO: 'ui:screen-glo', SAVE: 'ui:screen-save',
};

export class DevicePanel {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.dev = null;
    this.screen = 'HOME';
    this.knobs = new Map();       // knobKey → Knob[]
    this.strips = [];
    this.unsub = [];
    this.parts = [];              // what the current screen made and must end (scope, keyboard, steps, song)
    this.octave = 4;
    this.render();
  }

  setDevice(dev) {
    this.unsub.forEach((u) => u());
    this.unsub = [];
    this.dev = dev;
    this.touched = null;
    if (dev) {
      const on = (ev, fn) => this.unsub.push(dev.on(ev, fn));
      on('param', (e) => this._onParam(e));
      on('live', (st) => this._onLive(st));
      on('mix', () => this._onMix());
      on('lit', (e) => this._onLit(e));
      on('reload', () => this._onReload());
      on('state', () => this._onMix());
    }
    this.render();
  }

  show(screen) {
    if (!SCREENS.includes(screen)) return;
    this.screen = screen;
    this.render();
  }

  // ---- layout -----------------------------------------------------------------------------------------
  _end() {
    this.parts.forEach((p) => p.destroy?.() ?? p.stop?.());
    this.parts = [];
    this.steps = null;
    this.keyboard = null;
    this.scope = null;
  }

  render() {
    this._end();
    const dev = this.dev;
    if (!dev) {
      clear(this.root, h('div.empty-device', {},
        h('div.fm1-sketch', { 'aria-hidden': 'true' }, h('div.fm1-screen', {}, 'SLOOP'), h('div.fm1-knobs', {}, h('i'), h('i'), h('i'), h('i'))),
        // the view's one loud word, printed a little off register
        h('h2', { 'data-slot': 'display', 'data-misprint': '' }, t('Connect your FM-1')),
        h('p', {}, t('Plug the M-VAVE FM-1 running SLOOP in over USB and press Connect. Its screens, knobs, tracks and notes show up here and move both ways.')),
        h('div.row', {},
          h('button.btn.big.primary', { type: 'button', onclick: () => this.app.connect() }, t('Connect FM-1')),
          h('button.btn.big', { type: 'button', onclick: () => this.app.startDemo() }, t('Try the demo')))));
      return;
    }
    // lofisounds' tabs (ui.css): capitals, the open one over a line of ink
    this.navEl = h('div.screens', { role: 'tablist', 'data-slot': 'tabs-list', 'aria-label': t('FM-1 screens'), 'data-help': 'ui:screens' },
      SCREENS.map((s) => h(`button.screen-key${this.screen === s ? '.on' : ''}`, {
        type: 'button', role: 'tab', 'data-slot': 'tabs-tab', 'aria-selected': String(this.screen === s), 'data-help': SCREEN_HELP[s] || `fam:${s}`,
        onclick: () => this.show(s),
      }, s)));
    this.touchedEl = h('button.last-touched', { type: 'button', hidden: true, 'data-help': 'ui:last-touched', onclick: () => this._goTouched() });
    this.body = h('div.device-body', { role: 'tabpanel', 'aria-label': this.screen });
    clear(this.root, h('div.screens-bar', {}, this.navEl, this.touchedEl), this.body);
    this._paintTouched();
    this.knobs.clear();
    const s = this.screen;
    if (s === 'HOME') this._renderHome();
    else if (s === 'TRACKS') this._renderTracks();
    else if (s === 'NOTES') this._renderNotes();
    else if (s === 'SONG') this._renderSong();
    else if (s === 'GLO') this._renderGlobal();
    else if (s === 'SAVE') this._renderSave();
    else this._renderFamily(s);
    this.navEl.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (dev.liveState) this._onLive(dev.liveState);
  }

  _onReload() {
    // the selected track (or its engine) changed: the screens that show it are redrawn
    if (['TRACKS', 'SONG', 'GLO', 'SAVE'].includes(this.screen)) this._onMix();
    else this.render();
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
      // a knob of a track's sound prints its travel in the track's colour; plain (TRACKS, NOTES: the board's) in ink
      desc, value: dev.valueOf(scope, id, track), hue: scope || opts.plain ? null : bandHue(track),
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
    if (scope === SCOPE.GLOBAL && id === G.BPM) this.app.onDeviceTempo?.(this.dev.g[G.BPM]);
    if (scope === SCOPE.TRACK && (id === P.LEVEL || id === P.MUTE || id === P.PAN)) this._onMix();
    if (scope === SCOPE.GLOBAL) this.keyboard?._check();
  }

  // a page of the FM-1: a plate, its name a panel's head in the display face, its knobs parted by hairlines
  _page(pg, track, opts = {}) {
    return h('section.page', { 'data-slot': 'card', 'data-help': opts.plain ? `page:${pg.title}` : undefined },
      h('h4', { 'data-slot': 'display', 'data-size': 'title', 'data-help': `page:${pg.title}` }, pg.title),
      h('div.page-knobs', {}, pg.ids.map((id) => this._knob(pg.scope, id, pg.scope ? null : track, opts).el)));
  }

  _trackPicker() {
    const dev = this.dev;
    return h('div.track-picker', { role: 'group', 'aria-label': t('Track'), 'data-help': 'ui:track-pick' }, dev.tracks.map((tr, i) => h(`button.track-btn${dev.sel === i ? '.on' : ''}`, {
      type: 'button', style: trackStyle(i), 'aria-pressed': String(dev.sel === i), onclick: () => this._select(i),
    }, h('b', {}, trackName(i)), h('span', {}, dev.engineName(i)))));
  }

  async _select(i) {
    try {
      if (this.dev.sel !== i) await this.dev.selectTrack(i);   // 'reload' redraws the screen
    } catch (e) { this._err(e); }
  }

  _addKeyboard(parent) {
    this.keyboard = new Keyboard(this.dev, { octave: this.octave });
    const kb = this.keyboard;
    this.parts.push({ destroy: () => { this.octave = kb.octave; kb.destroy(); } });
    parent.append(kb.el);
  }

  // ---- HOME ---------------------------------------------------------------------------------------------
  _renderHome() {
    const dev = this.dev;
    const sel = dev.sel, drum = dev.isDrum(sel);
    const scope = new Scope(() => this.app.audio.attached ? this.app.audio.read() : null);
    this.scope = scope;
    this.parts.push(scope);
    const knobs = homeParams(dev.info, dev.tracks[sel]?.engine ?? 0, drum)
      .map(({ scope: sc, id }) => this._knob(sc, id, sc ? null : sel).el);
    const noAudio = this.app.audio.attached ? null : h('button.btn.scope-audio', { type: 'button', onclick: () => this.app.pickAudio() }, icon('mic'), t('Choose the FM-1’s audio'));
    const wrap = h('div.home', { style: trackStyle(sel) },
      this._trackPicker(),
      h('div.home-screen', { 'data-help': 'ui:scope' }, scope.el, noAudio),
      h('div.home-knobs', { 'data-help': 'ui:home-knobs' }, knobs));
    clear(this.body, wrap);
    this._addKeyboard(this.body);
    this._homeReadings();
    scope.start();
  }

  _homeReadings(st = this.dev.liveState) {
    const sc = this.scope;
    if (!sc) return;
    const dev = this.dev, sel = dev.sel, tr = dev.tracks[sel];
    sc.read('top-left', h('b', {}, trackName(sel)), h('span', {}, dev.isDrum(sel) ? '' : `${dev.engineName(sel)} · P${(tr?.preset ?? 0) + 1}`));
    sc.read('top-right', h('span', {}, `${dev.g[G.BPM] ?? '—'} BPM`));
    let where = '';
    if (st?.songPlays) where = t('SONG {e}/{n} · bar {b}', { e: st.songEntry + 1, n: st.songEntries, b: st.songBar + 1 });
    else if (st && st.section >= 0) where = t('section {s}', { s: SECTION_NAMES[st.section] });
    sc.read('bottom-left', h('span', {}, where));
    const m = st?.tracks[sel]?.db;
    sc.read('bottom-right', h('span', {}, Number.isFinite(m) ? `${m.toFixed(0)} dB` : ''));
    sc.el.setAttribute('aria-label', t('Oscilloscope: what the FM-1 plays'));
  }

  // ---- TRACKS: the mixer --------------------------------------------------------------------------------
  _renderTracks() {
    const dev = this.dev;
    const live = dev.hasLive;
    const perform = h('div.perform', { 'data-help': 'ui:perform' },
      h('div.seg', {},
      h('button.btn', { type: 'button', 'data-help': 'ui:fm1-fill', title: t('FILL while you hold it'), disabled: !live,
        onpointerdown: () => dev.layerKey(LAYER.GLO, 8, true).catch(this._err),
        onpointerup: () => dev.layerKey(LAYER.GLO, 8, false).catch(this._err),
        onpointerleave: (e) => { if (e.buttons) dev.layerKey(LAYER.GLO, 8, false).catch(() => {}); } }, 'FILL'),
      h('button.btn', { type: 'button', 'data-help': 'ui:fm1-undo', title: t('Undo on the FM-1'), disabled: !live, 'aria-label': t('Undo on the FM-1'), onclick: () => dev.live(5, 0).catch(this._err) }, icon('undo')),
      h('button.btn', { type: 'button', 'data-help': 'ui:fm1-undo', title: t('Redo on the FM-1'), disabled: !live, 'aria-label': t('Redo on the FM-1'), onclick: () => dev.live(5, 1).catch(this._err) }, icon('redo')),
      h('button.btn', { type: 'button', 'data-help': 'ui:fm1-tap', title: t('Tap tempo'), disabled: !live, onclick: () => dev.layerTap(LAYER.GLO, 15).catch(this._err) }, 'TAP')),
      h('div.bpm-knob', {}, this._knob(SCOPE.GLOBAL, G.BPM, null, { size: 'sm' }).el));
    this.strips = dev.tracks.map((_, i) => this._strip(i));
    // as the board lays TRACKS out: the sections A to D with the tempo beside them, a row a track, the selected
    // track's knobs, and the keyboard at the foot
    clear(this.body, h('div.tracks-top', {}, this._sections(), perform),
      h('div.tracks', { role: 'list' }, this.strips.map((s) => s.el)),
      this._trackKnobs());
    this._addKeyboard(this.body);
    this._onMix();
    this._readPatterns();
  }

  // a row a track, as the FM-1 draws its TRACKS screen: its number (selects it), its sound, its pattern's
  // sixteen squares (lit where a step holds a note, the playhead on the one playing), its level, mute and solo
  _strip(i) {
    const dev = this.dev;
    const tile = h('button.trk-num', { type: 'button', 'data-slot': 'display', 'data-size': 'title', 'data-help': 'ui:track-pick', 'aria-label': t('Select {t}', { t: trackName(i) }),
      onclick: () => this._select(i) }, String(i + 1));
    const name = h('span.trk-sound');
    const head = h('button.trk-name', { type: 'button', 'data-help': 'ui:edit', title: t('Edit this track (selects it on the FM-1)'),
      onclick: () => { this._select(i); this.show('HOME'); } }, h('b', {}, trackName(i)), name);
    const cells = Array.from({ length: 16 }, () => h('i'));
    const page = h('span.trk-page');
    const steps = h('button.trk-steps', { type: 'button', 'data-help': 'ui:trk-steps', 'aria-label': t('Steps of {t}', { t: trackName(i) }),
      onclick: () => { this._select(i); this.show('NOTES'); } }, h('span.trk-cells', {}, [0, 4, 8, 12].map((k) => h('span', {}, cells.slice(k, k + 4)))));
    const meter = h('div.trk-meter');
    const fader = h('input.trk-fader', { type: 'range', min: 0, max: 127, step: 1, 'aria-label': t('Level {t}', { t: trackName(i) }),
      oninput: (e) => dev.setMix(i, { level: Number(e.target.value) }).catch(() => {}),
      ondblclick: () => dev.setMix(i, { level: dev.isDrum(i) ? 100 : 104 }).catch(() => {}) });
    const level = h('div.trk-level', { 'data-help': 'ui:strip' }, meter, h('div.trk-amount'), fader);
    const mute = h('button.mini.mute', { type: 'button', 'data-help': 'ui:mute', title: 'Mute', 'aria-label': t('Mute {t}', { t: trackName(i) }), onclick: () => this._mute(i) }, 'M');
    const solo = h('button.mini.solo', { type: 'button', 'data-help': 'ui:solo', title: 'Solo', 'aria-label': t('Solo {t}', { t: trackName(i) }), disabled: !dev.hasLive, onclick: () => dev.layerTap(LAYER.GLO, 4 + i).catch(this._err) }, 'S');
    const el = h('div.trk', { role: 'listitem', style: trackStyle(i) }, tile, head, steps, level, page, h('div.trk-btns', {}, mute, solo));
    return { el, tile, name, cells, page, meter, level, fader, mute, solo, i, at: -1 };
  }

  // the selected track's SWING, LEVEL, STEPS and PAN, as the FM-1 shows them under its rows
  _trackKnobs() {
    const dev = this.dev;
    const i = dev.sel;
    const drum = dev.isDrum(i);
    const knobs = [[SCOPE.TRACK, P.SSWING], drum ? [SCOPE.GLOBAL, G.DRLVL] : [SCOPE.TRACK, P.LEVEL], [SCOPE.TRACK, P.SLEN], [SCOPE.TRACK, P.PAN]]
      .map(([scope, id]) => this._knob(scope, id, scope === SCOPE.TRACK ? i : null, { plain: true }))
      .filter(Boolean);
    return h('div.trk-knobs', { style: trackStyle(i), 'data-help': 'ui:trk-knobs' },
      h('span.trk-knobs-tag', {}, h('b', { 'data-slot': 'display', 'data-size': 'title' }, String(i + 1)), h('span', {}, trackName(i))),
      h('div.page-knobs', {}, knobs.map((k) => k.el)));
  }

  // reads the steps the rows still lack, one track after another, while TRACKS is on
  async _readPatterns() {
    const dev = this.dev;
    for (const s of this.strips) {
      if (this.screen !== 'TRACKS' || !s.el.isConnected) return;
      try { await dev.pattern(s.i); } catch { return; }
      this._paintSteps(s);
    }
  }

  _paintSteps(s) {
    const dev = this.dev;
    const lit = dev.lit.get(s.i) || [];
    const len = Math.max(1, Math.min(dev.info?.nStep || 64, dev.tracks[s.i]?.p[P.SLEN] || 16));
    const st = dev.liveState?.playing ? dev.liveState.tracks[s.i] : null;
    const at = st ? st.step % len : -1;
    const page = at >= 0 ? Math.floor(at / 16) : 0;
    s.cells.forEach((c, k) => {
      const n = page * 16 + k;
      c.className = n >= len ? 'out' : lit[n] === 1 ? 'note' : lit[n] === 2 ? 'tie' : '';
      if (n === at) c.classList.add('play');
    });
    // which sixteen of its steps show, of how many (1/1 for a pattern of one bar), as the FM-1 says it
    s.page.textContent = `${page + 1}/${Math.ceil(len / 16)}`;
    s.at = at;
  }

  _onLit({ track }) {
    if (this.screen !== 'TRACKS') return;
    if (track < 0) { this._readPatterns(); return; }
    const s = this.strips[track];
    if (s) this._paintSteps(s);
  }

  async _mute(i) {
    const dev = this.dev;
    try {
      if (dev.hasLive) await dev.layerTap(LAYER.GLO, i);
      else await dev.setMix(i, { mute: !dev.tracks[i].mute });
      this._onMix();
    } catch (e) { this._err(e); }
  }

  _onMix() {
    const dev = this.dev;
    if (!dev) return;
    this.keyboard?._check();
    if (this.screen !== 'TRACKS') return;
    for (const s of this.strips) {
      const tr = dev.tracks[s.i];
      if (!tr) continue;
      s.name.textContent = `${dev.engineName(s.i)}${dev.isDrum(s.i) ? '' : ` · P${tr.preset + 1}`}`;
      if (document.activeElement !== s.fader) s.fader.value = tr.level ?? 0;
      s.level.style.setProperty('--amount', String((tr.level ?? 0) / 127));
      s.mute.classList.toggle('on', !!tr.mute);
      s.solo.classList.toggle('on', !!((dev.solo >> s.i) & 1));
      s.el.classList.toggle('selected', dev.sel === s.i);
      s.tile.setAttribute('aria-pressed', String(dev.sel === s.i));
      s.el.classList.toggle('muted', !!tr.mute);
    }
  }

  // ---- sections (TRACKS and SAVE) ----------------------------------------------------------------------
  _sections({ store = false } = {}) {
    const dev = this.dev;
    const live = dev.hasLive;
    this.sectionBtns = SECTION_NAMES.map((name, k) => {
      const b = h('button.section', {
        type: 'button', style: sectionStyle(k), disabled: !live,
        title: store ? t('Store the loop playing now in section {s}', { s: name }) : t('Section {s}: plays on the next bar (stopped: loads it). Hold to store.', { s: name }),
      }, h('span.section-name', { 'data-slot': 'display', 'data-size': 'title' }, name), h('span.section-state'));
      pressable(b, { onClick: () => this._section(k, store), onLong: () => this._section(k, true) });
      return b;
    });
    return h('div.sections', { 'data-help': 'ui:sections' },
      h('div.sections-head', {}, h('span', {}, store ? t('Store the loop in a section') : t('Sections'))),
      h('div.section-row', { role: 'group', 'aria-label': t('Sections') }, this.sectionBtns),
      !live ? h('p.hint', {}, t('Your SLOOP has no LIVE command (2.7+): update it for transport and sections.')) : null);
  }

  async _section(k, store) {
    const dev = this.dev;
    if (!dev.hasLive) return;
    try {
      if (store) {
        const used = dev.liveState && (dev.liveState.sectionsStored >> k) & 1;
        if (used) {
          const ok = await dialog(t('Overwrite section {s}?', { s: SECTION_NAMES[k] }), h('p', {}, t('The FM-1’s loop now will replace what that section holds.')),
            [{ label: t('Cancel'), value: false }, { label: t('Overwrite'), value: true, danger: true }]);
          if (!ok) return;
          await dev.layerTap(LAYER.SAVE, 4 + k);
        }
        await dev.layerTap(LAYER.SAVE, 4 + k);
        toast(t('Loop stored in section {s}', { s: SECTION_NAMES[k] }));
      } else {
        await dev.layerTap(LAYER.SAVE, k);
      }
    } catch (e) { this._err(e); }
  }

  // ---- NOTES: the pattern -------------------------------------------------------------------------------
  _renderNotes() {
    const dev = this.dev;
    const sel = dev.sel;
    const pattern = buildPages(dev.info, { drum: dev.isDrum(sel) }).find((p) => p.title === 'PATTERN');
    const wrap = h('div.steps-wrap');
    clear(this.body, this._trackPicker(), pattern ? h('div.pages.one', {}, this._page(pattern, sel, { plain: true })) : null, wrap);
    this.steps = new StepEditor(wrap, dev, trackStyle);
    this.parts.push(this.steps);
    this.steps.load(sel);
    this._addKeyboard(this.body);
  }

  // ---- SONG ---------------------------------------------------------------------------------------------
  _renderSong() {
    const box = h('div.song');
    clear(this.body, box);
    this.parts.push(new SongScreen(box, this.app));
  }

  // ---- the sound pages, by family -----------------------------------------------------------------------
  _renderFamily(fam) {
    const dev = this.dev;
    const sel = dev.sel;
    const drum = dev.isDrum(sel);
    const pages = buildPages(dev.info, { drum }).filter((p) => p.fam === fam && p.title !== 'PATTERN');
    const engineRow = fam !== 'EDIT' || drum ? null : h('div.engine-row', { 'data-help': 'ui:engine' },
      h('label', {}, h('span.lbl', {}, t('Engine')), ' ',
        h('select', {
          onchange: (e) => dev.setGlobal(G.ENGSEL, Number(e.target.value)).catch(this._err),   // the device answers with RELOAD
        }, dev.info.engines.map((n, k) => h('option', { value: k, selected: dev.tracks[sel].engine === k }, n)))),
      h('span.hint', {}, t('Changing the engine loads its defaults.')));
    const grid = pages.length
      ? h('div.pages', {}, pages.map((pg) => this._page(pg, sel)))
      : h('p.hint', {}, t('The drum track has no {f} pages: it has no engine of its own.', { f: fam }));
    clear(this.body, this._trackPicker(), engineRow, grid);
    this._addKeyboard(this.body);
  }

  // ---- GLO ----------------------------------------------------------------------------------------------
  _renderGlobal() {
    const pages = buildPages(this.dev.info).filter((p) => p.fam === 'GLO');
    clear(this.body, h('div.pages', {}, pages.map((pg) => this._page(pg, null))),
      h('p.hint', {}, t('MIDI 2 › IN = NOTES lets the app play the FM-1. MIDI 2 › OUT = SEQ also sends the sequencer’s notes, which light up the app’s keyboard.')));
  }

  // ---- SAVE: sections, tools ----------------------------------------------------------------------------
  _renderSave() {
    const dev = this.dev;
    const tool = (id, label, what, danger) => h(`button.btn${danger ? '.danger' : ''}`, {
      type: 'button', onclick: async () => {
        const ok = await dialog(label, h('p', {}, what), [{ label: t('Cancel'), value: false }, { label: t('Do it'), value: true, danger: true }]);
        if (ok) dev.setGlobal(id, 1).then(() => { dev.forgetPatterns(); toast(t('Done on the FM-1')); }).catch(this._err);
      },
    }, label);
    clear(this.body,
      this._sections({ store: true }),
      h('p.hint', {}, t('Tap a section to store the loop playing now in it. TRACKS plays them; SONG puts them in order.')),
      h('section.page.tools', { 'data-slot': 'card', 'data-help': 'page:TOOLS' }, h('h4', { 'data-slot': 'display', 'data-size': 'title' }, 'TOOLS'),
        h('div.row', {},
          tool(G.CLRSEQ, t('Clear the pattern'), t('Clears the selected track’s steps on the FM-1.'), false),
          tool(G.INITSND, t('Initialise the sound'), t('Sets the selected track’s sound back to its engine’s defaults.'), false),
          tool(G.NEWPRJ, t('New project'), t('Clears every track, sound and pattern of the working project on the FM-1. Stored sections stay.'), true))));
  }

  // ---- the live state -----------------------------------------------------------------------------------
  _onLive(st) {
    if (this.screen === 'NOTES') this.steps?.setPlayhead(st.playing ? st.tracks[this.dev.sel]?.step : null);
    if (this.screen === 'HOME') this._homeReadings(st);
    this.sectionBtns?.forEach((b, k) => {
      if (!b.isConnected) return;
      b.classList.toggle('stored', !!((st.sectionsStored >> k) & 1));
      b.classList.toggle('playing', st.section === k);
      b.classList.toggle('next', st.sectionNext === k);
      // what the section holds or does, as a legend beside its letter
      const stored = !!((st.sectionsStored >> k) & 1);
      const state = st.section === k ? t('playing') : st.sectionNext === k ? t('next') : stored ? t('stored') : t('empty');
      if (b.lastChild.textContent !== state) b.lastChild.textContent = state;
    });
    if (this.screen !== 'TRACKS') return;
    for (const s of this.strips) {
      const tr = st.tracks[s.i];
      if (!tr) continue;
      const lvl = tr.meter ? Math.max(0, Math.min(1, (tr.meter - 48) / 80)) : 0;
      s.meter.style.transform = `scaleX(${lvl})`;
      this._paintSteps(s);
    }
    this._onMix();
  }

  // ---- the last control moved on the FM-1 -------------------------------------------------------------
  // Turning a knob on the device marks it here, and a chip beside the screens says which one it was; the chip
  // opens the screen (and track) where that knob lives.
  _isTouched(scope, track, id) {
    const tc = this.touched;
    return !!tc && tc.scope === scope && tc.id === id && (scope === SCOPE.GLOBAL || tc.track === track);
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

  /** The screen a parameter's knob is on. */
  _screenOf({ scope, id, track }) {
    const dev = this.dev;
    if (scope === SCOPE.GLOBAL && id === G.BPM) return 'TRACKS';
    if (scope === SCOPE.TRACK && (id === P.LEVEL || id === P.MUTE)) return 'TRACKS';
    const pages = buildPages(dev.info, { drum: dev.isDrum(track ?? dev.sel) });
    const pg = pages.find((p) => p.scope === scope && p.ids.includes(id));
    if (!pg) return scope === SCOPE.GLOBAL ? 'GLO' : 'HOME';
    return pg.fam === 'SEQ' ? 'NOTES' : pg.fam;
  }

  _paintTouched() {
    const tc = this.touched, el = this.touchedEl;
    if (!el) return;
    el.hidden = !tc;
    if (!tc) return;
    const table = tc.scope === SCOPE.GLOBAL ? GLOBAL_PARAMS : TRACK_PARAMS;
    const label = this.dev.descOf(tc.scope, tc.id, tc.track ?? this.dev.sel)?.label || table[tc.id]?.label || `#${tc.id}`;
    const where = tc.scope === SCOPE.GLOBAL ? 'GLO' : trackName(tc.track);
    clear(el, h('span', {}, 'FM-1 '), h('b', {}, `${where} · ${label}`));
    el.title = t('The last control you moved on the FM-1: {w} {l}. Tap to see it.', { w: where, l: label });
  }

  async _goTouched() {
    const tc = this.touched;
    if (!tc) return;
    const screen = this._screenOf(tc);
    if (tc.scope === SCOPE.TRACK && tc.track !== this.dev.sel && screen !== 'TRACKS') await this.dev.selectTrack(tc.track).catch(this._err);
    if (this.screen !== screen) this.show(screen);
    const el = this.root.querySelector('.knob.touched');
    el?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    el?.focus({ preventScroll: true });
  }

  _onParam(e) {
    const key = knobKey(e.scope, e.track, e.id);
    for (const k of this.knobs.get(key) || []) k.set(e.value, { fromDevice: e.source === 'device' });
    if (e.source === 'device') this._touch(e);
    if (e.scope === SCOPE.GLOBAL && e.id === G.BPM) this.app.onDeviceTempo?.(e.value);
    if (e.scope === SCOPE.TRACK && (e.id === P.LEVEL || e.id === P.MUTE)) this._onMix();
    if (e.scope === SCOPE.GLOBAL && e.id === G.DRLVL) this._onMix();
    if (e.scope === SCOPE.TRACK && e.id === P.SLEN && this.screen === 'TRACKS') this._readPatterns();
    if (e.scope === SCOPE.GLOBAL && [G.CH1, G.CH2, G.CH3, G.DRCH].includes(e.id)) this.keyboard?.render();
    // the engine's own knobs on HOME change with the engine; a step length change redraws NOTES (steps.js)
  }

  _err = (e) => { toast(e?.message || String(e), { kind: 'error' }); };
}
