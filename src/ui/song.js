// SPDX-License-Identifier: GPL-3.0-only
// SONG: SLOOP's song order (arranger.h: up to 16 entries, each a section A..D played for 1..64 bars, looped or
// not), as blocks as wide as their bars. Tap a block to change its section or bars, drag its edge to stretch it, move
// it, copy it. Each change is written to the FM-1 (the settings backup object), which takes it only while stopped:
// a change made while it plays waits for the stop. Under it, the export: the FM-1 plays its song in song mode and
// the app records its USB audio to WAV or MP3.
import { h, clear, toast, dialog, icon } from './dom.js';
import { t } from '../i18n.js';
import { SECTION_NAMES, G } from '../protocol/params.js';
import { LAYER, SONG } from '../protocol/sysex.js';
import { bandStyle, hueNamed } from '../model/bands.js';

/** A section's colour, as the board prints A to D: red, lilac, sky, orange. */
const SECTION_BANDS = ['red', 'lilac', 'sky', 'orange'];
export const sectionStyle = (k) => bandStyle(hueNamed(SECTION_BANDS[k % SECTION_BANDS.length]));

const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export class SongScreen {
  constructor(root, app) {
    this.root = root;
    this.app = app;
    this.dev = app.dev;
    this.song = null;            // {loop, entries, stored}
    this.sel = 0;
    this.state = 'loading';      // loading | saved | pending (waits for a stop) | saving | error
    this.unsub = [this.dev.on('live', (st) => this._onLive(st))];
    this.load();
  }

  destroy() { this.unsub.forEach((u) => u()); clearTimeout(this._timer); this.dead = true; }

  async load() {
    clear(this.root, h('p.hint', {}, t('Reading the song order from the FM-1…')));
    if (!this.dev.hasSong) {
      clear(this.root, h('p.hint', {}, t('This SLOOP has no song order over USB: update it to 2.5 or newer.')));
      return;
    }
    try {
      this.song = await this.dev.readSong();
      this.state = 'saved';
    } catch (e) {
      if (this.dead) return;
      clear(this.root, h('p.error', {}, t('Could not read the song order: {m}', { m: e.message })),
        h('button.btn', { type: 'button', onclick: () => this.load() }, t('Try again')));
      return;
    }
    if (!this.dead) this.render();
  }

  get bars() { return this.song.entries.reduce((n, e) => n + e.bars, 0); }

  render() {
    const song = this.song;
    const live = this.dev.liveState;
    const bpm = this.dev.g[G.BPM] || 120;
    this.sel = Math.min(this.sel, song.entries.length - 1);
    const total = this.bars;
    // the blocks, each as wide as its bars (a minimum so a 1-bar block can still be tapped)
    this.blocks = song.entries.map((e, i) => {
      const empty = !song.stored[e.section];
      const b = h(`button.song-block${i === this.sel ? '.on' : ''}${empty ? '.empty' : ''}`, {
        type: 'button', style: { ...sectionStyle(e.section), flexGrow: e.bars },
        'aria-label': t('Entry {i}: section {s}, {b} bars', { i: i + 1, s: SECTION_NAMES[e.section], b: e.bars }),
        'aria-pressed': String(i === this.sel), onclick: () => { this.sel = i; this.render(); },
      }, h('b', { 'data-slot': 'display', 'data-size': 'title' }, SECTION_NAMES[e.section]), h('span', {}, t('{b} bars', { b: e.bars })),
      h('i.song-progress'), h('span.song-grip', { 'aria-hidden': 'true' }));
      this._bindStretch(b, i);
      return b;
    });
    const add = h('div.song-add', { role: 'group', 'aria-label': t('Add a section') },
      SECTION_NAMES.map((n, k) => h('button.btn.small', {
        type: 'button', style: sectionStyle(k), disabled: song.entries.length >= SONG.STEPS,
        title: t('Add section {s} at the end', { s: n }), onclick: () => this._add(k),
      }, icon('add'), n)));
    const e = song.entries[this.sel];
    const editor = h('div.song-entry', { 'data-help': 'ui:song-entry' },
      h('span.legend', {}, t('Entry {i}', { i: this.sel + 1 })),
      h('div.seg', { role: 'group', 'aria-label': t('Section') }, SECTION_NAMES.map((n, k) => h(`button.btn.small${e.section === k ? '.on' : ''}`, {
        type: 'button', style: sectionStyle(k), 'aria-pressed': String(e.section === k), onclick: () => this._set({ section: k }),
      }, n))),
      h('div.seg.bars-ctl', {},
        h('button.btn.small', { type: 'button', 'aria-label': t('One bar less'), disabled: e.bars <= 1, onclick: () => this._set({ bars: e.bars - 1 }) }, '−'),
        h('b', {}, t('{b} bars', { b: e.bars })),
        h('button.btn.small', { type: 'button', 'aria-label': t('One bar more'), disabled: e.bars >= SONG.MAX_BARS, onclick: () => this._set({ bars: e.bars + 1 }) }, '+'),
        h('button.btn.small', { type: 'button', title: t('Double its bars'), disabled: e.bars * 2 > SONG.MAX_BARS, onclick: () => this._set({ bars: e.bars * 2 }) }, '×2')),
      h('div.seg', {},
        h('button.btn.small', { type: 'button', 'aria-label': t('Move earlier'), disabled: this.sel === 0, onclick: () => this._move(-1) }, icon('left')),
        h('button.btn.small', { type: 'button', 'aria-label': t('Move later'), disabled: this.sel >= song.entries.length - 1, onclick: () => this._move(1) }, icon('right')),
        h('button.btn.small', { type: 'button', title: t('Copy it after itself'), disabled: song.entries.length >= SONG.STEPS, onclick: () => this._copy() }, icon('copy'), t('Copy')),
        h('button.btn.small.danger', { type: 'button', 'aria-label': t('Remove this entry'), disabled: song.entries.length <= 1, onclick: () => this._remove() }, icon('delete'))));
    const empties = [...new Set(song.entries.filter((x) => !song.stored[x.section]).map((x) => SECTION_NAMES[x.section]))];
    this.statusEl = h('span.song-state');
    const head = h('div.song-head', {},
      h('span.legend', {}, t('Song order')),
      h('span.song-total', {}, t('{n} entries · {b} bars · {d} at {bpm} BPM', { n: song.entries.length, b: total, d: fmtDur((total * 240) / bpm), bpm })),
      h('label.switch', { 'data-slot': 'choice', 'data-help': 'ui:song-loop' }, h('input', { type: 'checkbox', checked: song.loop, onchange: (ev) => { song.loop = ev.target.checked; this._changed(); } }), ' ', t('Loop')),
      h('span.spacer'),
      this.statusEl,
      h('button.btn.small', { type: 'button', title: t('Read it again from the FM-1'), onclick: () => this.load() }, icon('refresh'), t('Reload')));
    this.modeEl = h('div.song-mode');
    clear(this.root,
      head,
      h('div.song-lane', { 'data-help': 'ui:song-lane' }, this.blocks, add),
      empties.length ? h('p.warn-line', {}, t('No loop stored in {s}: store one there (SAVE) or the FM-1 will not play this song.', { s: empties.join(', ') })) : null,
      editor,
      this.modeEl,
      this._exportPanel());
    this._paintState();
    if (live) this._onLive(live);
  }

  // ---- editing ---------------------------------------------------------------------------------------------
  _set(patch) { Object.assign(this.song.entries[this.sel], patch); this._changed(); }
  _add(k) {
    const last = this.song.entries[this.song.entries.length - 1];
    this.song.entries.push({ section: k, bars: last?.bars || 4 });
    this.sel = this.song.entries.length - 1;
    this._changed();
  }
  _copy() {
    this.song.entries.splice(this.sel + 1, 0, { ...this.song.entries[this.sel] });
    this.sel++;
    this._changed();
  }
  _remove() {
    this.song.entries.splice(this.sel, 1);
    this._changed();
  }
  _move(d) {
    const es = this.song.entries, j = this.sel + d;
    [es[this.sel], es[j]] = [es[j], es[this.sel]];
    this.sel = j;
    this._changed();
  }

  /** Dragging a block's right edge stretches it: bars follow the pointer, Escape puts them back. */
  _bindStretch(b, i) {
    const grip = b.querySelector('.song-grip');
    grip.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const entry = this.song.entries[i];
      const from = entry.bars, x0 = e.clientX;
      const perBar = b.getBoundingClientRect().width / from;
      const move = (ev) => {
        const bars = Math.max(1, Math.min(SONG.MAX_BARS, Math.round(from + (ev.clientX - x0) / Math.max(8, perBar))));
        if (bars === entry.bars) return;
        entry.bars = bars;
        b.style.flexGrow = bars;
        b.children[1].textContent = t('{b} bars', { b: bars });
      };
      const end = (ev, keep = true) => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', end);
        grip.removeEventListener('pointercancel', cancel);
        window.removeEventListener('keydown', esc);
        if (!keep) entry.bars = from;
        this.sel = i;
        if (entry.bars !== from) this._changed(); else this.render();
      };
      const cancel = (ev) => end(ev, false);
      const esc = (ev) => { if (ev.key === 'Escape') end(ev, false); };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', end);
      grip.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', esc);
    });
  }

  _changed() {
    this.state = 'pending';
    this.render();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this._save(), 350);
  }

  async _save() {
    if (this.state !== 'pending' || this._saving) return;
    if (this.dev.liveState?.playing) { this._paintState(); return; }        // waits for the stop (_onLive)
    this._saving = true;
    this.state = 'saving';
    this._paintState();
    try {
      const r = await this.dev.writeSong(this.song);
      this.state = r === 'ok' ? 'saved' : 'pending';
    } catch (e) {
      this.state = 'error';
      this.error = e.message;
    }
    this._saving = false;
    this._paintState();
  }

  _paintState() {
    if (!this.statusEl) return;
    const playing = this.dev.liveState?.playing;
    const [txt, signal] = {
      saved: [t('Saved on the FM-1'), 'go'],
      saving: [t('Saving…'), 'warn'],
      pending: [playing ? t('Stop the FM-1 to save the order') : t('Saving…'), 'warn'],
      error: [t('Not saved: {m}', { m: this.error || '' }), 'stop'],
      loading: ['', null],
    }[this.state];
    clear(this.statusEl, h('i.dot', { 'data-slot': 'led', 'data-signal': signal || undefined }), h('span', {}, txt));
  }

  _onLive(st) {
    if (!this.blocks) return;
    // where the song is: the entry playing, and how far into it
    this.blocks.forEach((b, i) => {
      const on = st.songPlays && st.songEntry === i;
      b.classList.toggle('playing', on);
      b.querySelector('.song-progress').style.transform = `scaleX(${on && st.songEntryBars ? (st.songBar + 1) / st.songEntryBars : 0})`;
    });
    if (this.modeEl) {
      const mode = st.songMode;
      if (this.modeEl.dataset.mode !== String(mode) || this.modeEl.dataset.playing !== String(st.playing)) {
        this.modeEl.dataset.mode = String(mode);
        this.modeEl.dataset.playing = String(st.playing);
        clear(this.modeEl,
          h('span', {}, mode ? t('The FM-1 is in song mode: PLAY plays this order.') : t('The FM-1 is in loop mode: PLAY plays the section on screen.')),
          h('button.btn.small', { type: 'button', disabled: st.playing, 'data-help': 'ui:song-mode', title: st.playing ? t('Stop the FM-1 first') : '',
            onclick: () => this.dev.layerTap(LAYER.SAVE, 12).catch((e) => toast(e.message, { kind: 'error' })) },
          mode ? t('Loop mode') : t('Song mode')));
      }
    }
    if (!st.playing && this.state === 'pending') this._save();
    else this._paintState();
  }

  // ---- export -----------------------------------------------------------------------------------------------
  _exportPanel() {
    const fmt = h('select', { 'aria-label': t('Format'), 'data-size': 'lg' }, h('option', { value: 'wav' }, 'WAV'), h('option', { value: 'mp3', selected: this.app.settings.exportFormat === 'mp3' }, 'MP3'));
    fmt.addEventListener('change', () => { this.app.settings.exportFormat = fmt.value; this.app.saveSettings(); });
    return h('div.song-export', { 'data-slot': 'card', 'data-help': 'ui:song-export' },
      h('span.legend', {}, t('Export')),
      h('p.hint', {}, t('The FM-1 plays the song from the start in song mode and m-jolnir records its USB audio, then saves it as a file.')),
      h('div.row', {}, fmt, h('button.btn.big.primary', { type: 'button', onclick: () => this.app.exportSong({ format: fmt.value, song: this.song }) }, icon('record'), t('Record the song'))));
  }
}

/** The song's length in seconds at a tempo (each bar 4 beats, as the arranger counts: arr_next's 240 s / BPM). */
export const songSeconds = (song, bpm) => song.entries.reduce((n, e) => n + e.bars, 0) * (240 / bpm);
