// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir: the app. Wires the FM-1 (or the demo device), the capture engine, the arrangement and the UI.
import './platform/install.js';
import { h, clear, toast, dialog, fmtTime, icon, setKey } from './ui/dom.js';
import { SloopDevice } from './protocol/device.js';
import { MockSloop } from './protocol/mock.js';
import { G, P, patternBars } from './protocol/params.js';
import { midiSupported, getAccess, listPairs, portFromPair } from './midi/access.js';
import { BarClock } from './sync/barclock.js';
import { CaptureEngine } from './audio/capture.js';
import { MockSynth } from './audio/mock-synth.js';
import { Player } from './audio/player.js';
import { renderProject, wavBlob, mp3Blob, saveBlob } from './audio/render.js';
import { inArtifact } from './util/host.js';
import { Session } from './audio/session.js';
import { Learn } from './ui/learn.js';
import { encodeWav } from './audio/wav.js';
import { store } from './store/db.js';
import { createProject, addSource, normalizeProject, projectEnd, barDur, trackLane, isTrackLane, addLane, setCell, TRACK_NAMES, SECTION_NAMES } from './model/project.js';
import { DevicePanel } from './ui/device-panel.js';
import { Timeline } from './ui/timeline.js';

const AUDIO_NAME = /felucca|sloop|fm-?1|m-?vave/i;

class App {
  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.clock = new BarClock();
    this.capture = new CaptureEngine(this.ctx, this.clock);
    this.buffers = new Map();
    this.project = createProject();
    this.player = new Player(this.ctx, () => this.project, this.buffers);
    this.session = new Session(this.ctx, this.player, () => this.project);
    this.player.on('play', () => this.session.stopAll());   // one or the other: the arrangement or the session
    this.dev = null;
    this.mock = null;
    this.synth = null;
    this.undoStack = [];
    this.redoStack = [];
    this.pendingDeletes = new Set();
    this.settings = { latencyMs: 0, autoAdd: true, bars: 'auto', mp3kbps: 192, monitor: false, inputId: null, learn: true, tourSeen: false, extraLayers: false, capTarget: 0 };
    this.capturing = null;
  }

  async init() {
    this.settings = { ...this.settings, ...(await store.get('settings', {}).catch(() => ({}))) };
    this.capture.latency = this.settings.latencyMs / 1000;
    this.learn = new Learn();
    this.learn.set(this.settings.learn);
    this._buildShell();
    this.panel = new DevicePanel(document.getElementById('device'), this);
    this.timeline = new Timeline(document.getElementById('arrange'), this);
    const last = await store.get('lastProject').catch(() => null);
    if (last) await this.openProject(last, { quiet: true }).catch(() => {});
    this._afterProjectChange();
    document.addEventListener('pointerdown', () => { if (this.ctx.state !== 'running') this.ctx.resume(); }, { capture: true });
    if (inArtifact()) {
      // a Claude artifact cannot reach USB MIDI or audio: straight to the demo device
      this.startDemo();
      toast('Dentro de Claude solo funciona el modo demo. Para conectar tu FM-1 abre m-jolnir en Chrome (Linux o Android).', { kind: 'warn', ms: 9000 });
      this._meterLoop();
      this._offerTour();
      return;
    }
    if (!midiSupported()) {
      toast('Este navegador no tiene Web MIDI: usa Chrome/Chromium (Linux o Android) para conectar el FM-1. El modo demo funciona igual.', { kind: 'warn', ms: 9000 });
    }
    this._meterLoop();
    if (new URLSearchParams(location.search).has('demo')) this.startDemo();
    this._offerTour();
  }

  /** First visit with the learning mode on: offer the tour once (not over a ?demo link, which tests use). */
  _offerTour() {
    if (!this.settings.learn || this.settings.tourSeen || /[?&](demo|notour)\b/.test(location.search)) return;
    setTimeout(() => this.learn.offer(() => { this.settings.tourSeen = true; this._saveSettings(); }), 1200);
  }

  // ---- shell -------------------------------------------------------------------------------------------
  _buildShell() {
    // the FM-1's state: an LED beside its word (lofisounds: the LED is the only colour a key has)
    this.statusEl = h('button.btn.status', { 'data-help': 'ui:status', onclick: () => (this.dev ? this.disconnectDialog() : this.connect()) }, h('i.dot', { 'data-slot': 'led' }), h('span', {}, 'Sin conectar'));
    this.projName = h('button.proj-name', { title: `${this.project.name} · Proyectos`, onclick: () => this.projectsDialog() }, this.project.name);
    this.barsSel = h('select', { 'aria-label': 'Compases a capturar', 'data-help': 'ui:bars', title: 'Compases a capturar', onchange: (e) => { this.settings.bars = e.target.value; this._saveSettings(); } },
      [['auto', 'Auto'], ['1', '1'], ['2', '2'], ['4', '4'], ['8', '8'], ['16', '16']].map(([v, l]) => h('option', { value: v, selected: String(this.settings.bars) === v }, l)));
    this.capNextBtn = h('button.btn.capture', { 'aria-label': 'Capturar', 'data-help': 'ui:capture', title: 'Graba los próximos compases del FM-1, empezando en el siguiente compás', onclick: () => this.captureLoop('next') }, icon('record'), h('span', {}, 'Capturar'));
    this.capLastBtn = h('button.btn', { 'aria-label': 'Lo último', 'data-help': 'ui:capture-last', title: 'Guarda los compases que acaban de sonar (captura retroactiva)', onclick: () => this.captureLoop('last') }, icon('back'), h('span', {}, 'Lo último'));
    this.freeBtn = h('button.btn', { 'aria-label': 'Toma libre', 'data-help': 'ui:capture-free', title: 'Graba libremente (una toma larga) hasta que lo vuelvas a pulsar', onclick: () => this.toggleFree() }, icon('mic'), h('span', {}, 'Toma libre'));
    this.targetSel = h('select', { 'aria-label': 'Qué capturar', onchange: (e) => { this.settings.capTarget = e.target.value === 'mix' ? 'mix' : Number(e.target.value); this._saveSettings(); } });
    this._fillTargets();
    this.inMeter = h('div.in-meter', { 'data-help': 'ui:meter', title: 'Nivel de entrada (audio USB del FM-1)' }, h('div'));
    this.syncEl = h('span.sync', { 'data-help': 'ui:sync', title: 'Cómo sabe m-jolnir dónde empieza cada compás' }, 'sin sincronía');
    this.capStatus = h('span.cap-status');
    const header = h('header.top', {},
      // lofisons' identity: the app's name in lowercase in its corner, no logo (the icon is for the system); the key home
      h('button.brand', { title: 'Proyectos', onclick: () => this.projectsDialog() }, 'm-jolnir'),
      this.projName,
      this.statusEl,
      h('div.capture-box', {},
        h('label.inline.cap-target', { 'data-help': 'ui:cap-target' }, h('span.lbl', {}, 'Pista '), this.targetSel),
        h('label.inline', {}, h('span.lbl', {}, 'Compases '), this.barsSel),
        this.capNextBtn, this.capLastBtn, this.freeBtn, this.inMeter, this.syncEl, this.capStatus),
      h('div.spacer'),
      h('button.btn.icon.settings-btn', { title: 'Ajustes', 'aria-label': 'Ajustes', 'data-help': 'ui:settings', onclick: () => this.settingsDialog() }, icon('settings')));
    const nav = h('nav.mobile-nav', {},
      h('button.on', { dataset: { view: 'device' } }, 'FM-1'),
      h('button', { dataset: { view: 'arrange' } }, 'Timeline'));
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      nav.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      document.body.dataset.view = b.dataset.view;
      if (b.dataset.view === 'arrange') this.timeline.render();
    });
    document.body.dataset.view = 'device';
    clear(document.getElementById('header'), header);
    document.getElementById('nav').replaceWith(nav);
  }

  _setStatus(text, kind) {
    this.statusEl.className = `btn status ${kind || ''}`;
    const led = this.statusEl.firstChild;
    if (kind === 'ok') led.dataset.signal = 'go'; else if (kind === 'busy') led.dataset.signal = 'warn'; else delete led.dataset.signal;
    led.toggleAttribute('data-blink', kind === 'busy');
    this.statusEl.lastChild.textContent = text;
  }

  // ---- connecting --------------------------------------------------------------------------------------
  async connect() {
    if (inArtifact()) {
      await dialog('Conectar el FM-1', h('p', {}, 'Un artifact de Claude corre en un marco aislado sin acceso a MIDI ni al audio USB, así que aquí solo hay modo demo. Para tu FM-1 abre m-jolnir en Chrome o Chromium (Linux) o en Chrome para Android.'));
      return;
    }
    if (!midiSupported()) {
      await dialog('Web MIDI no disponible', h('p', {}, 'Abre m-jolnir en Chrome o Chromium (Linux) o en Chrome para Android: son los navegadores con Web MIDI y SysEx. Mientras, puedes usar el modo demo.'));
      return;
    }
    let acc;
    try { acc = await getAccess(); } catch (e) {
      toast(`Sin permiso de MIDI: ${e.message}`, { kind: 'error' });
      return;
    }
    let pairs = listPairs(acc);
    let pair = pairs.find((p) => p.likely);
    if (!pair) {
      if (!pairs.length) {
        await dialog('No encuentro el FM-1', h('div', {},
          h('p', {}, 'No hay puertos MIDI. Revisa que:'),
          h('ul', {}, h('li', {}, 'el FM-1 esté conectado por USB y encendido con SLOOP;'),
            h('li', {}, 'en Android, el cable OTG funcione y Chrome tenga permiso de MIDI;'),
            h('li', {}, 'en Linux, ningún otro programa tenga el puerto "Felucca" abierto en exclusiva.'))));
        return;
      }
      const sel = h('select', {}, pairs.map((p, i) => h('option', { value: i }, p.name)));
      const ok = await dialog('Elige el puerto del FM-1', h('div', {}, h('p', {}, 'No vi un puerto llamado "Felucca". ¿Cuál es el FM-1?'), sel),
        [{ label: 'Cancelar', value: false }, { label: 'Conectar', value: true, primary: true }]);
      if (!ok) return;
      pair = pairs[Number(sel.value)];
    }
    acc.onstatechange = (e) => {
      if (this.dev && !this.mock && e.port.state === 'disconnected' && (e.port.id === pair.output.id || e.port.id === pair.input?.id)) {
        toast('El FM-1 se desconectó', { kind: 'warn' });
        this._dropDevice();
      }
    };
    await this._attach(portFromPair(pair), pair.name);
    await this.pickAudioInput({ auto: true });
  }

  async startDemo() {
    if (this.dev) this._dropDevice();
    // without a click yet the browser keeps audio suspended and resume() waits for one: don't block on it
    // (the first pointerdown anywhere resumes it)
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    this.mock = new MockSloop({ now: () => this.ctx.currentTime });
    this.synth = new MockSynth(this.ctx, this.mock);
    this.synth.out.connect(this.ctx.destination);
    this.mock.onBar = (t) => this.clock.bar(t, this.mock.barDur);
    this.mock.onTransport = (playing) => { if (!playing) this.clock.clockStop(); };
    this.synth.start();
    await this.capture.attachNode(this.synth.out, { latency: 0 });
    await this._attach(this.mock.port, 'Demo');
    toast('Modo demo: un FM-1 simulado. Pulsa ▶ en la pestaña Mezcla y captura loops.', { ms: 6000 });
  }

  async _attach(port, name) {
    this._setStatus('Conectando…', 'busy');
    const dev = new SloopDevice(port);
    try {
      const info = await dev.connect();
      this.dev = dev;
      this._setStatus(`${name === 'Demo' ? 'DEMO' : 'FM-1'} · ${info.version.replace(/^FELUCCA\s*/, '')}`, 'ok');
      if (info.proto < 12) toast('Tu SLOOP es anterior a 2.7: sin transporte/secciones remotos. Actualízalo para todo.', { kind: 'warn', ms: 8000 });
      if (info.nTrk < 4) toast('Firmware sin pistas (Felucca antiguo): solo una pista.', { kind: 'warn' });
    } catch (e) {
      dev.disconnect();
      port.close?.();
      this._setStatus('Sin conectar');
      await dialog('El FM-1 no responde', h('div', {},
        h('p', {}, `Encontré el puerto "${name}", pero no contesta al protocolo de SLOOP (${e.message}).`),
        h('p', {}, '¿Tiene instalado SLOOP? El firmware de fábrica de M-VAVE no habla este protocolo.')));
      return;
    }
    dev.on('lost', () => { toast('Se perdió la comunicación con el FM-1', { kind: 'error' }); this._dropDevice(); });
    dev.on('clock', (e) => this._onClock(e));
    dev.on('live', (st) => this._onLiveSync(st));
    dev.on('reload', () => this._refreshTrackNames());
    this.port = port;
    this.clock.setTempo(dev.g[G.BPM]);
    this.panel.setDevice(dev);
    this._refreshTrackNames();
  }

  _dropDevice() {
    const dev = this.dev;
    this.dev = null;
    dev?.disconnect();
    this.port?.close?.();
    this.port = null;
    if (this.synth) { this.synth.stop(); this.synth.out.disconnect(); this.synth = null; }
    this.mock = null;
    this.capture.detach();
    this.clock = Object.assign(this.clock, new BarClock());
    this.panel.setDevice(null);
    this._refreshTrackNames();
    this._setStatus('Sin conectar');
  }

  async disconnectDialog() {
    const r = await dialog('Conexión', h('p', {}, this.mock ? 'Estás en modo demo.' : `Conectado a ${this.dev.info.version}.`),
      [{ label: 'Entrada de audio…', value: 'audio' }, { label: 'Desconectar', value: 'off', danger: true }, { label: 'Cerrar', value: null, primary: true }]);
    if (r === 'off') this._dropDevice();
    if (r === 'audio') this.pickAudioInput({ auto: false });
  }

  /** The FM-1's USB audio ("Felucca", SLOOP 2.3+). */
  async pickAudioInput({ auto }) {
    if (this.mock) return;
    if (!navigator.mediaDevices?.getUserMedia) { toast('Este navegador no deja grabar audio', { kind: 'error' }); return; }
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });   // labels need the permission
      tmp.getTracks().forEach((t) => t.stop());
    } catch (e) {
      toast(`Sin permiso para el audio: ${e.message}. Sin él no se pueden capturar loops.`, { kind: 'error', ms: 8000 });
      return;
    }
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
    let chosen = inputs.find((d) => d.deviceId === this.settings.inputId) || inputs.find((d) => AUDIO_NAME.test(d.label));
    if (!chosen || !auto) {
      const sel = h('select', {}, inputs.map((d) => h('option', { value: d.deviceId, selected: chosen && d.deviceId === chosen.deviceId }, d.label || 'Entrada')));
      const ok = await dialog('Entrada de audio del FM-1', h('div', {},
        h('p', {}, 'SLOOP 2.3+ manda su audio por el mismo USB ("Felucca"). Elígelo para capturar loops. En Android suele aparecer como "USB audio".'), sel),
      [{ label: 'Ahora no', value: false }, { label: 'Usar esta', value: true, primary: true }]);
      if (!ok) return;
      chosen = inputs.find((d) => d.deviceId === sel.value);
    }
    try {
      const label = await this.capture.attachInput(chosen?.deviceId);
      this.capture.setMonitor(this.settings.monitor);
      this.settings.inputId = chosen?.deviceId || null;
      this._saveSettings();
      toast(`Audio: ${label}`);
    } catch (e) {
      toast(`No se pudo abrir la entrada de audio: ${e.message}`, { kind: 'error' });
    }
  }

  // ---- sync --------------------------------------------------------------------------------------------
  _onClock(e) {
    const t = this.capture.perfToCtx(e.time);
    if (e.type === 'tick') this.clock.clockTick(t);
    else if (e.type === 'start') this.clock.clockStart();
    else if (e.type === 'stop') this.clock.clockStop();
  }

  _onLiveSync(st) {
    this.clock.setTempo(st.bpm);
    if (this.mock) return;     // the demo device reports its bars exactly
    const divs = this.dev.tracks.map((t) => t.p[P.SDIV] ?? 2);
    this.clock.live(this.ctx.currentTime - 0.012, st.playing, st.tracks, divs);
  }

  onDeviceTempo(bpm) { this.clock.setTempo(bpm); }

  _autoBars() {
    const dev = this.dev;
    if (!dev) return 4;
    const st = dev.liveState;
    let bars = 1;
    dev.tracks.forEach((t, i) => {
      const audible = st ? !((st.mutes >> i) & 1) && (!st.solos || (st.solos >> i) & 1) : !t.mute;
      if (!audible) return;
      const len = st?.tracks[i]?.len ?? t.p[P.SLEN] ?? 16;
      bars = Math.max(bars, patternBars(len, t.p[P.SDIV] ?? 2));
    });
    return Math.min(16, bars);
  }

  _meterLoop() {
    const tick = () => {
      const pk = this.capture.peak;
      this.inMeter.firstChild.style.transform = `scaleX(${Math.min(1, pk)})`;
      this.inMeter.classList.toggle('clip', pk > 0.98);
      const src = { clock: 'reloj MIDI', live: 'estimado', exact: 'exacto', none: 'sin sincronía' }[this.clock.source];
      this.syncEl.textContent = this.clock.running ? `⏱ ${src}` : `⏸ ${src}`;
      this.syncEl.className = `sync ${this.clock.source}`;
      if (this.capturing) {
        const { start, end } = this.capturing;
        const now = this.ctx.currentTime;
        const bars = (end - start) / this.clock.barDur;
        this.capStatus.textContent = this.capturing.preparing ? 'preparando…' : now < start
          ? `espera ${Math.max(0, start - now).toFixed(1)} s…`
          : `grabando ${Math.min(bars, Math.floor((now - start) / this.clock.barDur) + 1)}/${Math.round(bars)}`;
      } else if (this.capture.free) {
        this.capStatus.textContent = `toma libre ${fmtTime(this.ctx.currentTime - this.capture.free.start)}`;
      } else this.capStatus.textContent = '';
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---- the FM-1's tracks ---------------------------------------------------------------------------------
  /** What a track plays now, as the FM-1 says (T1 · ANALOG): its engine, or nothing for the drums / no device. */
  trackSound(t) {
    const dev = this.dev;
    if (!dev || t >= dev.nTrk || dev.isDrum(t)) return '';
    return dev.engineName(t);
  }

  _target() {
    const t = this.settings.capTarget;
    if (t === 'mix') return this.settings.extraLayers ? 'mix' : 0;
    return Number.isInteger(t) && t >= 0 && t < TRACK_NAMES.length ? t : 0;
  }

  _fillTargets() {
    const cur = this._target();
    const opts = TRACK_NAMES.map((n, t) => { const sound = this.trackSound(t); return [String(t), sound ? `${n} · ${sound}` : n]; });
    if (this.settings.extraLayers) opts.push(['mix', 'Mezcla']);
    clear(this.targetSel, opts.map(([v, l]) => h('option', { value: v, selected: String(cur) === v }, l)));
  }

  _refreshTrackNames() {
    const key = TRACK_NAMES.map((_, t) => this.trackSound(t)).join('|');
    if (key === this._soundsKey) return;
    this._soundsKey = key;
    this._fillTargets();
    this.timeline?.render();
  }

  /** Mutes every FM-1 track but `track` (and unmutes it) for a capture; returns what puts the mix back. */
  async _isolate(track) {
    const dev = this.dev;
    if (!dev || dev.nTrk <= track) return null;
    if (dev.solo) toast('Hay un solo activo en el FM-1: puede tapar el aislamiento de la pista', { kind: 'warn' });
    const before = dev.tracks.map((t) => t.mute);
    const want = before.map((_, i) => i !== track);
    const changed = want.map((m, i) => m !== before[i]);
    if (!changed.some(Boolean)) return null;
    let done = false;
    const restore = async () => {
      if (done) return;
      done = true;
      await Promise.all(before.map((m, i) => (changed[i] ? dev.setMix(i, { mute: m }).catch(() => {}) : null)));
    };
    // all or nothing: if one mute does not take, the ones that did are given back
    const set = await Promise.allSettled(want.map((m, i) => (changed[i] ? dev.setMix(i, { mute: m }) : null)));
    const failed = set.find((r) => r.status === 'rejected');
    if (failed) { await restore(); throw failed.reason; }
    return restore;
  }

  // ---- capture ------------------------------------------------------------------------------------------
  _canCapture() {
    if (!this.capture.source) {
      if (this.dev && !this.mock) this.pickAudioInput({ auto: false });
      else toast('Conecta el FM-1 (o el modo demo) para capturar', { kind: 'warn' });
      return false;
    }
    return true;
  }

  async captureLoop(when) {
    if (this.capturing) {                     // a second press cancels the capture waiting / recording
      this.capturing.ac.abort();
      return;
    }
    if (!this._canCapture()) return;
    const ac = new AbortController();
    const now = this.ctx.currentTime;
    this.capturing = { start: now, end: now, ac, preparing: true };
    const btn = when === 'last' ? this.capLastBtn : this.capNextBtn;
    btn.classList.add('busy');
    const off = this.capture.on('armed', ({ start, end }) => Object.assign(this.capturing, { start, end, preparing: false }));
    let restore = null, offSection = null;
    try {
      const bars = this.settings.bars === 'auto' ? this._autoBars() : Number(this.settings.bars);
      const dev = this.dev;
      const st = dev?.hasLive ? await dev.live(0).catch(() => dev.liveState) : dev?.liveState;
      // the section that sounds when the take starts: a section queued on the FM-1 comes in on the next bar
      const sectionOf = (live) => {
        const k = when === 'next' && live?.sectionNext >= 0 ? live.sectionNext : live?.section;
        return k >= 0 ? SECTION_NAMES[k] : null;
      };
      let section = sectionOf(st);
      offSection = this.capture.on('armed', () => { if (when === 'next' && dev?.liveState) section = sectionOf(dev.liveState) ?? section; });
      let startAt = null;
      if (when === 'next' && dev?.hasLive && st && !st.playing) {
        // stopped: start the FM-1 and record from its very first bar
        const t0 = this.ctx.currentTime;
        await dev.play(1);
        await new Promise((r) => setTimeout(r, this.mock ? 120 : 80));
        if (!(this.clock.anchor > t0 - 0.005)) {
          // no MIDI clock: the transport started about when the reply came back
          this.clock.bar(t0 + (this.ctx.currentTime - t0) / 2, 240 / dev.g[G.BPM]);
          this.clock.source = 'live';
        }
        startAt = this.clock.anchor;
      } else if (when === 'last' && !this.clock.known) {
        toast('Nada sonó todavía: dale ▶ al FM-1', { kind: 'warn' });
        return;
      }
      if (!this.clock.known) toast('Sin sincronía de compás: grabo desde ya. Activa GLO › MIDI 3 › CLOCK = OUT en el FM-1 para cortes exactos.', { kind: 'warn', ms: 7000 });
      const target = this._target();
      // one track: the others are muted on the FM-1 for the take ("lo último" is already recorded: the mix)
      if (when === 'next' && target !== 'mix') restore = await this._isolate(target);
      const res = await this.capture.captureBars(bars, when, { signal: ac.signal, startAt });
      if (restore) { await restore(); restore = null; }
      const bpm = Math.round((240 / res.barDur) * 10) / 10;
      await this._addCaptured(res, { bars, bpm, section, mode: when, target, isolated: when === 'next' && target !== 'mix' });
    } catch (e) {
      if (e.name === 'AbortError') toast('Captura cancelada');
      else toast(`Captura fallida: ${e.message}`, { kind: 'error' });
    } finally {
      if (restore) await restore();
      off();
      offSection?.();
      this.capturing = null;
      btn.classList.remove('busy');
    }
  }

  toggleFree() {
    if (!this.capture.free) {
      if (!this._canCapture()) return;
      this.capture.startFree();
      this.freeBtn.classList.add('on');
      setKey(this.freeBtn, 'stop', 'Parar toma');
      return;
    }
    const res = this.capture.stopFree({ snap: this.clock.known });
    this.freeBtn.classList.remove('on');
    setKey(this.freeBtn, 'mic', 'Toma libre');
    if (!res || res.channels[0].length < this.ctx.sampleRate * 0.2) { toast('Toma demasiado corta', { kind: 'warn' }); return; }
    const bpm = Math.round((240 / res.barDur) * 10) / 10;
    this._addCaptured(res, { bars: res.bars || res.channels[0].length / this.ctx.sampleRate / res.barDur, bpm, mode: 'free', target: this._target() });
  }

  async _addCaptured(res, { bars, bpm, section, mode, target = 'mix', isolated = false }) {
    const { channels, sampleRate } = res;
    const buf = this.ctx.createBuffer(2, channels[0].length, sampleRate);
    buf.copyToChannel(channels[0], 0);
    buf.copyToChannel(channels[1], 1);
    const n = Object.keys(this.project.sources).length + 1;
    const what = isolated ? `${TRACK_NAMES[target]} ${this.trackSound(target)}`.trim() : 'Mezcla';
    const name = `${mode === 'free' ? 'Toma' : what} ${n}${section ? ` (${section})` : ''}`;
    const src = addSource(this.project, { name, bars, bpm, duration: buf.duration, sampleRate, meta: { section, mode, track: isolated ? target : null } });
    this.buffers.set(src.id, buf);
    await store.saveAudio(src.id, { channels, sampleRate }).catch((e) => toast(`No se pudo guardar el audio: ${e.message}`, { kind: 'error' }));
    let msg = `${name} capturado · ${+bars.toFixed(2)} compases`;
    // its lane: the track's when it was isolated; the whole mix goes on its own layer, "Mezcla", so it does not
    // sound on top of the tracks it already holds
    const p = this.project, tl = this.timeline;
    const lane = (isolated && trackLane(p, target)) || p.lanes.find((l) => !isTrackLane(l) && l.name === 'Mezcla') || addLane(p, 'Mezcla');
    const row = section ? SECTION_NAMES.indexOf(section) : -1;
    if (row >= 0) { setCell(p, lane.id, row, src.id); msg += ` → Sesión ${lane.name}·${section}`; }
    if (target !== 'mix' && !isolated) msg += ' (mezcla completa: solo "Capturar" aísla la pista)';
    if (this.settings.autoAdd) {
      const laneId = lane.id;
      const end = this.project.clips.filter((c) => c.laneId === laneId).reduce((m, c) => Math.max(m, c.start + c.length), 0);
      tl.selectedLane = laneId;
      tl.addToLane(src.id, { at: Math.ceil(end) });
      msg += ' → timeline';
      return toast(msg);
    }
    this.commit();
    toast(msg);
  }

  async importAudio(file) {
    try {
      const data = await file.arrayBuffer();
      const buf = await this.ctx.decodeAudioData(data);
      const stereo = this.ctx.createBuffer(2, buf.length, buf.sampleRate);
      stereo.copyToChannel(buf.getChannelData(0), 0);
      stereo.copyToChannel(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0), 1);
      const bars = stereo.duration / barDur(this.project);
      const src = addSource(this.project, { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), bars, bpm: this.project.bpm, duration: stereo.duration, sampleRate: stereo.sampleRate, meta: { mode: 'import' } });
      this.buffers.set(src.id, stereo);
      await store.saveAudio(src.id, { channels: [stereo.getChannelData(0), stereo.getChannelData(1)], sampleRate: stereo.sampleRate });
      this.commit();
      toast(`Importado: ${src.name}`);
    } catch (e) {
      toast(`No pude leer ese audio: ${e.message}`, { kind: 'error' });
    }
  }

  dropAudio(srcId) { this.pendingDeletes.add(srcId); }

  // ---- project, undo -----------------------------------------------------------------------------------
  /** After a change to the project: remember it for undo (the state before), save, redraw. */
  commit({ snapshot = true } = {}) {
    if (snapshot && this._lastSaved && this._lastSaved !== JSON.stringify(this.project)) {
      this.undoStack.push(this._lastSaved);
      if (this.undoStack.length > 100) this.undoStack.shift();
      this.redoStack = [];
    }
    this._afterProjectChange();
  }

  _afterProjectChange() {
    this._lastSaved = JSON.stringify(this.project);
    this.projName.textContent = this.project.name;
    this.projName.title = `${this.project.name} · Proyectos`;
    this.player.syncMix();
    this.timeline.render();
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => this._save(), 400);
  }

  async _save() {
    try {
      await store.saveProject(this.project);
      await store.set('lastProject', this.project.id);
    } catch (e) { toast(`No se pudo guardar: ${e.message}`, { kind: 'error' }); }
  }

  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(prev);
    this._afterProjectChange();
  }
  redo() {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(next);
    this._afterProjectChange();
  }

  async _gcAudio() {
    for (const id of this.pendingDeletes) {
      if (!this.project.sources[id]) { await store.deleteAudio(id).catch(() => {}); this.buffers.delete(id); }
    }
    this.pendingDeletes.clear();
  }

  async openProject(id, { quiet = false } = {}) {
    const raw = await store.getProject(id);
    if (!raw) throw new Error('no existe');
    await this._gcAudio();
    this.player.stop(true);
    this.session.stopAll();
    const p = normalizeProject(raw);
    for (const srcId of Object.keys(p.sources)) {
      if (this.buffers.has(srcId)) continue;
      const a = await store.getAudio(srcId).catch(() => null);
      if (!a) { delete p.sources[srcId]; continue; }
      const buf = this.ctx.createBuffer(a.channels.length, a.channels[0].length, a.sampleRate);
      a.channels.forEach((ch, c) => buf.copyToChannel(ch, c));
      this.buffers.set(srcId, buf);
    }
    p.clips = p.clips.filter((c) => p.sources[c.srcId]);
    this.project = p;
    this.undoStack = [];
    this.redoStack = [];
    if (this.timeline) this._afterProjectChange();
    if (!quiet) toast(`Abierto: ${p.name}`);
  }

  async newProject() {
    await this._gcAudio();
    this.player.stop(true);
    this.session.stopAll();
    this.project = createProject({ bpm: this.dev?.g[G.BPM] || 90 });
    this.undoStack = [];
    this.redoStack = [];
    this._afterProjectChange();
  }

  async projectsDialog() {
    const list = await store.listProjects().catch(() => []);
    const name = h('input', { value: this.project.name, maxlength: 60, onchange: (e) => { this.project.name = e.target.value.trim() || this.project.name; this.commit({ snapshot: false }); } });
    const bpm = h('input', { type: 'number', min: 40, max: 240, step: 0.1, value: this.project.bpm, onchange: (e) => {
      const v = Number(e.target.value);
      if (v >= 40 && v <= 240) { this.project.bpm = v; this.commit(); }
    } });
    const rows = list.map((p) => h(`div.proj-row${p.id === this.project.id ? '.current' : ''}`, {},
      h('div', {}, h('b', {}, p.name), h('span.hint', {}, ` · ${p.clips} clips · ${new Date(p.updatedAt).toLocaleString()}`)),
      h('div.row', {},
        p.id !== this.project.id ? h('button.btn.small', { onclick: async () => { close(); await this.openProject(p.id); } }, 'Abrir') : h('span.hint', {}, 'abierto'),
        p.id !== this.project.id ? h('button.btn.small.danger', { onclick: async () => {
          const ok = await dialog(`¿Borrar "${p.name}"?`, h('p', {}, 'Se borran sus loops y su audio. No se puede deshacer.'), [{ label: 'Cancelar', value: false }, { label: 'Borrar', value: true, danger: true }]);
          if (ok) { await store.deleteProject(p.id); close(); this.projectsDialog(); }
        } }, 'Borrar') : null)));
    let close = () => {};
    const body = h('div.projects', {},
      h('div.form-grid', {}, h('label', {}, 'Nombre'), name, h('label', {}, 'Tempo del proyecto (BPM)'), bpm),
      h('p.hint', {}, 'El tempo lo pone el primer loop capturado; cambiarlo mueve la rejilla, no estira el audio.'),
      h('div.row', {},
        h('button.btn', { onclick: async () => { close(); await this.newProject(); } }, '+ Proyecto nuevo'),
        h('button.btn', { onclick: () => this.exportProjectFile() }, 'Guardar archivo .mr'),
        h('label.btn', {}, 'Abrir archivo…', h('input', { type: 'file', accept: '.mr,.mjolnir,.json,application/json', hidden: true, onchange: async (e) => { const f = e.target.files[0]; if (f) { close(); await this.importProjectFile(f); } } }))),
      h('h3', {}, 'En este dispositivo'), rows.length ? rows : h('p.hint', {}, 'Ninguno guardado todavía.'));
    const pr = dialog('Proyecto', body, [{ label: 'Cerrar', value: true, primary: true }], { wide: true });
    close = () => document.querySelector('dialog.modal[open]')?.dispatchEvent(new Event('cancel'));
    await pr;
  }

  /** A project with its audio in one file (to move it between the phone and the laptop). */
  async exportProjectFile() {
    const p = this.project;
    const audio = {};
    for (const id of Object.keys(p.sources)) {
      const buf = this.buffers.get(id);
      if (!buf) continue;
      const wav = encodeWav([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate);
      audio[id] = await blobToBase64(new Blob([wav]));
    }
    const blob = new Blob([JSON.stringify({ ...p, audio })], { type: 'application/json' });
    await saveBlob(blob, `${safeName(p.name)}.mr`);
  }

  async importProjectFile(file) {
    try {
      const x = JSON.parse(await file.text());
      const p = normalizeProject(x);
      const exists = await store.getProject(p.id);
      if (exists) p.id = `${p.id}_${Date.now().toString(36)}`;
      for (const [id, b64] of Object.entries(x.audio || {})) {
        if (!p.sources[id]) continue;
        const buf = await this.ctx.decodeAudioData(base64ToBuffer(b64));
        const ch = [buf.getChannelData(0), buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0)];
        await store.saveAudio(id, { channels: ch, sampleRate: buf.sampleRate });
      }
      await store.saveProject(p);
      await this.openProject(p.id);
    } catch (e) {
      toast(`No pude abrir el archivo: ${e.message}`, { kind: 'error' });
    }
  }

  // ---- export --------------------------------------------------------------------------------------------
  async exportDialog() {
    const p = this.project;
    const end = projectEnd(p);
    if (!(end > 0)) { toast('El timeline está vacío: captura o arrastra algún loop primero', { kind: 'warn' }); return; }
    const fmt = h('select', {}, h('option', { value: 'mp3' }, 'MP3'), inArtifact() ? null : h('option', { value: 'wav' }, 'WAV (sin pérdida)'));
    const kbps = h('select', {}, [128, 192, 256, 320].map((k) => h('option', { value: k, selected: k === this.settings.mp3kbps }, `${k} kbps`)));
    const range = h('select', {}, h('option', { value: 'all' }, `Todo (${+end.toFixed(2)} compases)`),
      p.loop ? h('option', { value: 'loop' }, `Región de loop (${p.loop.start + 1}–${p.loop.end + 1})`) : null);
    const tail = h('input', { type: 'checkbox', checked: true });
    const name = h('input', { value: safeName(p.name), maxlength: 80 });
    const bar = h('div.progress', { hidden: true }, h('div.progress-fill'));
    const body = h('div.form-grid', {},
      h('label', {}, 'Formato'), fmt, h('label', {}, 'Calidad'), kbps, h('label', {}, 'Qué'), range,
      h('label', {}, 'Cola de 2 s (reverb/delay)'), tail, h('label', {}, 'Archivo'), name, bar);
    fmt.onchange = () => { kbps.disabled = fmt.value !== 'mp3'; };
    const go = await dialog('Exportar', body, [{ label: 'Cancelar', value: false }, { label: 'Exportar', value: true, primary: true }]);
    if (!go) return;
    this.settings.mp3kbps = Number(kbps.value);
    this._saveSettings();
    const t = toast('Mezclando…', { kind: 'busy', ms: 10 * 60_000 });
    try {
      const mix = await renderProject(p, this.buffers, {
        range: range.value === 'loop' ? p.loop : null, tail: tail.checked ? 2 : 0,
      });
      let blob;
      if (fmt.value === 'mp3') {
        t.say('Codificando MP3… 0%');
        blob = await mp3Blob(mix, { kbps: this.settings.mp3kbps, onProgress: (x) => { t.say(`Codificando MP3… ${Math.round(x * 100)}%`); } });
      } else blob = wavBlob(mix);
      t.dismiss();
      const file = `${safeName(name.value || p.name)}.${fmt.value}`;
      const how = await saveBlob(blob, file);
      if (how !== 'cancelled') toast(`Listo: ${file} (${(blob.size / 1048576).toFixed(1)} MB)`, { kind: 'ok', ms: 5000 });
      if (mix.peak > 0.98) toast('La mezcla saturaba: bajé el volumen general para evitar distorsión.', { kind: 'warn', ms: 6000 });
    } catch (e) {
      t.dismiss();
      toast(`Exportación fallida: ${e.message}`, { kind: 'error' });
    }
  }

  // ---- settings ------------------------------------------------------------------------------------------
  _saveSettings() { store.set('settings', this.settings).catch(() => {}); }

  async settingsDialog() {
    const s = this.settings;
    const lat = h('input', { type: 'number', min: -200, max: 500, step: 1, value: s.latencyMs });
    const auto = h('input', { type: 'checkbox', checked: s.autoAdd });
    const mon = h('input', { type: 'checkbox', checked: s.monitor });
    const dev = this.dev;
    const clockOut = dev && dev.g[G.CLKOUT] !== undefined ? h('input', { type: 'checkbox', checked: !!dev.g[G.CLKOUT] }) : null;
    const learn = h('input', { type: 'checkbox', checked: s.learn });
    const layers = h('input', { type: 'checkbox', checked: s.extraLayers });
    const body = h('div.form-grid', {},
      h('label', {}, 'Modo aprendizaje'), learn,
      h('p.hint.span2', {}, 'Explica cada control al pasar el cursor (o al tocarlo en el teléfono): qué es un LFO, una envolvente, un arpegiador… ',
        h('button.btn.small', { type: 'button', onclick: () => { document.querySelector('dialog.modal[open]')?.dispatchEvent(new Event('cancel')); this.learn.tour(); } }, 'Ver el recorrido')),
      h('label', {}, 'Añadir cada captura al timeline'), auto,
      h('label', {}, 'Capas extra'), layers,
      h('p.hint.span2', {}, 'Además de las 4 pistas del FM-1 (T1, T2, T3, DRUMS): capas para tomas de la mezcla completa o audio importado.'),
      h('label', {}, 'Escuchar la entrada (monitor)'), mon,
      h('label', {}, 'Compensación de latencia (ms)'), lat,
      h('p.hint.span2', {}, 'Si los loops capturados empiezan un poco tarde, sube este valor; si cortan el golpe inicial, bájalo.'),
      clockOut ? h('label', {}, 'Reloj MIDI del FM-1 (CLOCK OUT)') : null, clockOut,
      clockOut ? h('p.hint.span2', {}, 'Recomendado: el FM-1 manda su reloj por USB y los loops se cortan exactos en el compás. Es un ajuste del FM-1 (GLO › MIDI 3 › CLOCK).') : null,
      h('label', {}, 'Entrada de audio'), h('button.btn.small', { disabled: !dev || !!this.mock, onclick: () => this.pickAudioInput({ auto: false }) }, 'Elegir…'));
    const ok = await dialog('Ajustes', body, [{ label: 'Cancelar', value: false }, { label: 'Guardar', value: true, primary: true }]);
    if (!ok) return;
    s.latencyMs = Number(lat.value) || 0;
    s.autoAdd = auto.checked;
    s.monitor = mon.checked;
    s.learn = learn.checked;
    s.extraLayers = layers.checked;
    this._fillTargets();
    this.timeline.render();
    this.learn.set(s.learn);
    this.capture.latency = this.mock ? 0 : s.latencyMs / 1000;
    this.capture.setMonitor(s.monitor && !this.mock);
    this._saveSettings();
    if (clockOut && !!dev.g[G.CLKOUT] !== clockOut.checked) {
      await dev.setGlobal(G.CLKOUT, clockOut.checked ? 1 : 0).then(() => toast(`CLOCK OUT ${clockOut.checked ? 'activado' : 'desactivado'} en el FM-1`))
        .catch((e) => toast(e.message, { kind: 'error' }));
    }
  }
}

function safeName(s) { return String(s || 'm-jolnir').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'm-jolnir'; }

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
function base64ToBuffer(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

const app = new App();
window.mjolnir = app;
const ready = app.init().catch((e) => { console.error(e); toast(`Error al iniciar: ${e.message}`, { kind: 'error', ms: 10000 }); });

// .mr project files: opened with the installed app (file_handlers in the manifest) or dropped on the window;
// an audio file dropped on the window goes to the loop library
const isProjectFile = (f) => /\.(mr|mjolnir|mr\.json)$/i.test(f.name);
if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async ({ files }) => {
    await ready;
    for (const h of files || []) { const f = await h.getFile(); if (isProjectFile(f)) await app.importProjectFile(f); }
  });
}
// the desktop and Android shells hand over the .mr files opened from the file manager
if (window.mjolnirHost?.onOpenFile) {
  ready.then(() => window.mjolnirHost.onOpenFile(({ name, data }) => app.importProjectFile(new File([data], name, { type: 'application/json' }))))
    .catch((e) => toast(`No se pudo abrir el archivo: ${e.message}`, { kind: 'error' }));
}
window.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
window.addEventListener('drop', async (e) => {
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) return;
  e.preventDefault();
  for (const f of files) {
    if (isProjectFile(f)) await app.importProjectFile(f);
    else if (/^audio\//.test(f.type) || /\.(wav|mp3|ogg|flac|m4a)$/i.test(f.name)) await app.importAudio(f);
  }
});

// offline use: the PWA keeps its files in a service worker (the desktop and Android apps carry them already)
if (!inArtifact() && !window.mjolnirHost && 'serviceWorker' in navigator && location.protocol !== 'file:' && !location.search.includes('nosw')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

