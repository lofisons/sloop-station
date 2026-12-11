// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir: the FM-1's companion. Wires the FM-1 (or the demo device), its USB audio and the interface: a header
// with the transport, and every SLOOP screen (src/ui/device-panel.js).
import './platform/install.js';
import { h, toggleSwitch, segmented, clear, toast, dialog, icon, setKey } from './ui/dom.js';
import { t, getLang } from './i18n.js';
import { SloopDevice } from './protocol/device.js';
import { MockSloop } from './protocol/mock.js';
import { G, SECTION_NAMES } from './protocol/params.js';
import { LAYER } from './protocol/sysex.js';
import { midiSupported, getAccess, listPairs, portFromPair } from './midi/access.js';
import { AudioInput, trimSilence } from './audio/input.js';
import { MockSynth } from './audio/mock-synth.js';
import { normalizePeak, wavBlob, mp3Blob, saveBlob } from './audio/export.js';
import { inArtifact } from './util/host.js';
import { Learn } from './ui/learn.js';
import { store } from './store/db.js';
import { DevicePanel, SCREENS } from './ui/device-panel.js';
import { songSeconds } from './ui/song.js';
import { schemePicker, pickPicture, ownColours } from './ui/scheme.js';
import { CUSTOM, SCHEMES, choiceModes, keepChoice, readChoice } from './design/core/schemes.js';

const AUDIO_NAME = /felucca|sloop|fm-?1|m-?vave/i;
const isAndroid = () => window.mjolnirHost?.kind === 'android' || /Android/i.test(navigator.userAgent);

class App {
  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.audio = new AudioInput(this.ctx);
    this.dev = null;
    this.mock = null;
    this.synth = null;
    this.settings = { inputId: null, outputId: '', monitor: false, learn: true, tourSeen: false, exportFormat: 'wav', mp3kbps: 192, screen: 'HOME' };
    this.exporting = null;
  }

  async init() {
    this.settings = { ...this.settings, ...(await store.get('settings', {}).catch(() => ({}))) };
    this.learn = new Learn();
    this.learn.set(this.settings.learn);
    this._buildShell();
    this.panel = new DevicePanel(document.getElementById('device'), this);
    if (SCREENS.includes(this.settings.screen)) this.panel.screen = this.settings.screen;
    document.addEventListener('pointerdown', () => { if (this.ctx.state !== 'running') this.ctx.resume(); }, { capture: true });
    if (this.settings.outputId) this.audio.setOutput(this.settings.outputId).catch(() => {});
    this._meterLoop();
    if (inArtifact()) {
      // a Claude artifact cannot reach USB MIDI or audio: straight to the demo device
      this.startDemo();
      toast(t('Inside Claude only the demo works. To connect your FM-1, open m-jolnir in Chrome, or install the app.'), { kind: 'warn', ms: 9000 });
      this._offerTour();
      return;
    }
    if (!midiSupported()) {
      toast(t('This browser has no Web MIDI: use Chrome or Chromium, or the app, to connect the FM-1. The demo works anyway.'), { kind: 'warn', ms: 9000 });
    }
    if (new URLSearchParams(location.search).has('demo')) this.startDemo();
    this._offerTour();
  }

  /** First visit with the learning mode on: offer the tour once (not over a ?demo link, which tests use). */
  _offerTour() {
    if (!this.settings.learn || this.settings.tourSeen || /[?&](demo|notour)\b/.test(location.search)) return;
    setTimeout(() => this.learn.offer(() => { this.settings.tourSeen = true; this.saveSettings(); }), 1200);
  }

  saveSettings() { store.set('settings', this.settings).catch(() => {}); }

  // ---- shell -------------------------------------------------------------------------------------------
  _buildShell() {
    // the FM-1's state: an LED beside its word (the LED is the only colour a key has)
    this.statusEl = h('button.btn.status', { type: 'button', 'data-help': 'ui:status', onclick: () => (this.dev ? this.connectionDialog() : this.connect()) },
      h('i.dot', { 'data-slot': 'led' }), h('span', {}, t('Not connected')));
    this.playBtn = h('button.btn.play', { type: 'button', 'data-help': 'ui:fm1-play', 'aria-label': t('Play / Stop'), title: t('PLAY / STOP on the FM-1'), disabled: true, onclick: () => this.dev?.play(2).catch(this._err) }, icon('play'));
    this.recBtn = h('button.btn.rec', { type: 'button', 'data-help': 'ui:fm1-rec', 'aria-label': t('Record on the FM-1'), title: t('REC: records into the FM-1’s sequencer'), disabled: true, onclick: () => this.dev?.live(4).catch(this._err) }, icon('record', 16, 'stop'));
    // the tempo in the screen's numerals, its legend (BPM, the section or where the song is), and the bar's
    // sixteen steps as ticks (a beat taller), the one that sounds in vermilion: an ornament, said by the words
    this.bpmEl = h('b.pos-bpm');
    this.whereEl = h('span.pos-where');
    this.beatEl = h('span.pos-beat', { 'aria-hidden': 'true' }, Array.from({ length: 16 }, () => h('i')));
    this.posEl = h('span.position', { 'data-help': 'ui:position', hidden: true }, this.bpmEl, this.whereEl, this.beatEl);
    this.meterEl = h('div.in-meter', { 'data-help': 'ui:meter', title: t('The FM-1’s USB audio level') }, h('div'));
    const header = h('header.top', {},
      // the app's name in lowercase in its corner, no logo (the icon is for the system)
      h('span.brand', {}, 'm-jolnir'),
      this.statusEl,
      h('div.transport', { role: 'group', 'aria-label': t('Transport') }, this.playBtn, this.recBtn, this.posEl),
      this.meterEl,
      h('div.spacer'),
      // the name again in katakana: an ornament, never read
      h('span.kana', { 'data-slot': 'kana', lang: 'ja', 'aria-hidden': 'true' }, 'ミョルニル'),
      h('button.btn.icon.quiet.settings-btn', { type: 'button', title: t('Settings'), 'aria-label': t('Settings'), 'data-help': 'ui:settings', onclick: () => this.settingsDialog() }, icon('settings')));
    clear(document.getElementById('header'), header);
  }

  _setStatus(text, kind) {
    this.statusEl.className = `btn status ${kind || ''}`;
    const led = this.statusEl.firstChild;
    if (kind === 'ok') led.dataset.signal = 'go'; else if (kind === 'busy') led.dataset.signal = 'warn'; else delete led.dataset.signal;
    led.toggleAttribute('data-blink', kind === 'busy');
    this.statusEl.lastChild.textContent = text;
  }

  _onLive(st) {
    this.playBtn.classList.toggle('on', st.playing);
    if (this.playBtn.dataset.playing !== String(st.playing)) { this.playBtn.dataset.playing = String(st.playing); setKey(this.playBtn, st.playing ? 'stop' : 'play'); }
    this.recBtn.classList.toggle('on', !!st.recTracks || st.recWait);
    let pos = 'BPM';
    if (st.songPlays) pos += ` · SONG ${st.songEntry + 1}/${st.songEntries}`;
    else if (st.section >= 0) pos += ` · ${SECTION_NAMES[st.section]}${st.sectionNext >= 0 && st.sectionNext !== st.section ? `→${SECTION_NAMES[st.sectionNext]}` : ''}`;
    this.posEl.hidden = false;
    this.bpmEl.textContent = String(st.bpm);
    this.whereEl.textContent = pos;
    // where the bar is: the selected track's step, on a bar of sixteen
    const at = st.playing ? (st.tracks[this.dev?.sel ?? 0]?.step ?? -1) % 16 : -1;
    if (at !== this._beatAt) {
      this._beatAt = at;
      [...this.beatEl.children].forEach((b, i) => { b.className = i === at ? 'now' : i < at ? 'done' : ''; });
    }
  }

  _meterLoop() {
    const tick = () => {
      const pk = this.audio.attached ? this.audio.read().peak : 0;
      this.meterEl.firstChild.style.transform = `scaleX(${Math.min(1, pk)})`;
      this.meterEl.classList.toggle('clip', pk > 0.98);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---- connecting --------------------------------------------------------------------------------------
  async connect() {
    if (inArtifact()) {
      await dialog(t('Connect the FM-1'), h('p', {}, t('A Claude artifact runs in a sealed frame with no MIDI or USB audio, so only the demo works here. For your FM-1, open m-jolnir in Chrome or install the app.')));
      return;
    }
    if (!midiSupported()) {
      await dialog(t('No Web MIDI'), h('p', {}, t('Open m-jolnir in Chrome or Chromium, or install the app for Linux, Windows or Android: they have Web MIDI with SysEx. Meanwhile you can try the demo.')));
      return;
    }
    let acc;
    try { acc = await getAccess(); } catch (e) {
      toast(t('No MIDI permission: {m}', { m: e.message }), { kind: 'error' });
      return;
    }
    const pairs = listPairs(acc);
    let pair = pairs.find((p) => p.likely);
    if (!pair) {
      if (!pairs.length) {
        await dialog(t('No FM-1 found'), h('div', {},
          h('p', {}, t('There are no MIDI ports. Check that:')),
          h('ul', {}, h('li', {}, t('the FM-1 is plugged in over USB and on, running SLOOP;')),
            h('li', {}, t('on Android, the OTG cable works and the app may use MIDI;')),
            h('li', {}, t('on Linux, no other program holds the "Felucca" port.')))));
        return;
      }
      const sel = h('select', { 'aria-label': t('MIDI port') }, pairs.map((p, i) => h('option', { value: i }, p.name)));
      const ok = await dialog(t('Choose the FM-1’s port'), h('div', {}, h('p', {}, t('I saw no port named "Felucca". Which one is the FM-1?')), sel),
        [{ label: t('Cancel'), value: false }, { label: t('Connect'), value: true, primary: true }]);
      if (!ok) return;
      pair = pairs[Number(sel.value)];
    }
    acc.onstatechange = (e) => {
      if (this.dev && !this.mock && e.port.state === 'disconnected' && (e.port.id === pair.output.id || e.port.id === pair.input?.id)) {
        toast(t('The FM-1 was unplugged'), { kind: 'warn' });
        this._dropDevice();
      }
    };
    await this._attach(portFromPair(pair), pair.name);
    if (this.dev) await this.pickAudio({ auto: true });
  }

  async startDemo() {
    if (this.dev) this._dropDevice();
    // without a click yet the browser keeps audio suspended and resume() waits for one: don't block on it
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    this.mock = new MockSloop({ now: () => this.ctx.currentTime });
    this.synth = new MockSynth(this.ctx, this.mock);
    this.synth.out.connect(this.ctx.destination);
    this.synth.start();
    this.audio.attachNode(this.synth.out, 'demo');
    await this._attach(this.mock.port, 'Demo');
    toast(t('Demo: a simulated FM-1. Press ▶ at the top and look around its screens.'), { ms: 6000 });
  }

  async _attach(port, name) {
    this._setStatus(t('Connecting…'), 'busy');
    const dev = new SloopDevice(port);
    try {
      const info = await dev.connect();
      this.dev = dev;
      this._setStatus(`${name === 'Demo' ? 'DEMO' : 'FM-1'} · ${info.version.replace(/^FELUCCA\s*/, '')}`, 'ok');
      if (info.proto < 12) toast(t('Your SLOOP is older than 2.7: no remote transport or sections. Update it for everything.'), { kind: 'warn', ms: 8000 });
      if (info.nTrk < 4) toast(t('Firmware without tracks (an old Felucca): one track only.'), { kind: 'warn' });
    } catch (e) {
      dev.disconnect();
      port.close?.();
      this._setStatus(t('Not connected'));
      await dialog(t('The FM-1 does not answer'), h('div', {},
        h('p', {}, t('I found the port "{n}", but it does not answer SLOOP’s protocol ({m}).', { n: name, m: e.message })),
        h('p', {}, t('Is SLOOP installed? M-VAVE’s own firmware does not speak this protocol.'))));
      return;
    }
    dev.on('lost', () => { toast(t('Lost contact with the FM-1'), { kind: 'error' }); this._dropDevice(); });
    dev.on('live', (st) => this._onLive(st));
    this.port = port;
    this.playBtn.disabled = this.recBtn.disabled = !dev.hasLive;
    this.panel.setDevice(dev);
    // a first look at what stops the app's notes (only once per connection, and only the settings that matter most)
    const codes = dev.soundCheck(dev.sel).filter((c) => c === 'in-clock' || c === 'in-channel' || c === 'channel-off');
    if (codes.length && !this.mock) toast(t('The FM-1 will not play the app’s notes: see the line under the keyboard.'), { kind: 'warn', ms: 7000 });
  }

  _dropDevice() {
    const dev = this.dev;
    this.dev = null;
    dev?.disconnect();
    this.port?.close?.();
    this.port = null;
    if (this.synth) { this.synth.stop(); this.synth.out.disconnect(); this.synth = null; }
    if (this.mock) this.audio.detach();
    this.mock = null;
    this.playBtn.disabled = this.recBtn.disabled = true;
    this.posEl.hidden = true;
    this.panel.setDevice(null);
    this._setStatus(t('Not connected'));
  }

  async connectionDialog() {
    const r = await dialog(t('Connection'), h('p', {}, this.mock ? t('You are in the demo.') : t('Connected to {v}.', { v: this.dev.info.version })),
      [{ label: t('Audio…'), value: 'audio' }, { label: t('Disconnect'), value: 'off', danger: true }, { label: t('Close'), value: null, primary: true }]);
    if (r === 'off') this._dropDevice();
    if (r === 'audio') this.settingsDialog();
  }

  // ---- audio -------------------------------------------------------------------------------------------
  async _audioDevices() {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });   // labels need the permission
      tmp.getTracks().forEach((x) => x.stop());
    } catch (e) {
      toast(t('No permission for audio: {m}. Without it there is no oscilloscope and no export.', { m: e.message }), { kind: 'error', ms: 8000 });
      return null;
    }
    return navigator.mediaDevices.enumerateDevices();
  }

  /**
   * The FM-1's USB audio ("Felucca", SLOOP 2.3+) as the input. auto: take it when it is found (on Android it is the
   * only USB input), ask otherwise.
   */
  async pickAudio({ auto = false } = {}) {
    if (this.mock) { toast(t('The demo’s sound is already in the app.')); return; }
    if (!navigator.mediaDevices?.getUserMedia) { toast(t('This browser cannot record audio'), { kind: 'error' }); return; }
    const all = await this._audioDevices();
    if (!all) return;
    const inputs = all.filter((d) => d.kind === 'audioinput');
    let chosen = inputs.find((d) => d.deviceId === this.settings.inputId) || inputs.find((d) => AUDIO_NAME.test(d.label))
      || (isAndroid() ? inputs.find((d) => /usb/i.test(d.label)) : null);
    if (!chosen || !auto) { await this.settingsDialog(); return; }
    await this._useInput(chosen.deviceId);
  }

  async _useInput(deviceId) {
    try {
      const label = await this.audio.attachInput(deviceId);
      this.audio.setMonitor(this.settings.monitor);
      this.settings.inputId = deviceId || null;
      this.saveSettings();
      toast(t('Audio: {l}', { l: label }));
      if (this.panel.screen === 'HOME') this.panel.render();
    } catch (e) {
      toast(t('Could not open the audio input: {m}', { m: e.message }), { kind: 'error' });
    }
  }

  // ---- the song's export ---------------------------------------------------------------------------------
  /**
   * The FM-1 plays its song from the start in song mode while the app records its USB audio; then it is saved as WAV or
   * MP3. The FM-1 must be stopped first; a looping song is recorded once round (its length from the order).
   */
  async exportSong({ format = 'wav', song }) {
    const dev = this.dev;
    if (!dev?.hasLive) { toast(t('Exporting needs SLOOP 2.7 or newer'), { kind: 'warn' }); return; }
    if (!this.audio.attached) { await this.pickAudio({ auto: true }); if (!this.audio.attached) return; }
    if (song.entries.some((e) => !song.stored[e.section])) { toast(t('Some sections of the song have no loop stored'), { kind: 'warn' }); return; }
    if (dev.liveState?.playing) {
      const ok = await dialog(t('Stop the FM-1?'), h('p', {}, t('The song is recorded from its start: the FM-1 stops, then plays it in song mode.')),
        [{ label: t('Cancel'), value: false }, { label: t('Stop and record'), value: true, primary: true }]);
      if (!ok) return;
      await dev.play(0);
    }
    const bpm = dev.g[G.BPM] || 120;
    const seconds = songSeconds(song, bpm);
    let cancelled = false, finished = false;
    const box = h('div', {}, h('p', {}, t('Recording the song: {d}.', { d: `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}` })),
      h('div.progress', {}, h('div.progress-fill')));
    const fill = box.querySelector('.progress-fill');
    const busy = dialog(t('Export'), box, [{ label: t('Cancel'), value: 'cancel', danger: true }]).then(() => { if (!finished) cancelled = true; });
    // the app closes it when the recording ends: that is no cancel
    const closeBusy = () => { finished = true; document.querySelector('dialog.modal[open]')?.dispatchEvent(new Event('cancel')); };
    try {
      let st = await dev.live(0);
      if (!st.songMode) st = await dev.layerTap(LAYER.SAVE, 12);
      if (!st.songMode) throw new Error(t('the FM-1 did not go into song mode'));
      await this.audio.startRecording();
      await new Promise((r) => setTimeout(r, 150));            // a moment of silence before it, trimmed after
      await dev.play(1);
      const t0 = performance.now();
      let started = false;
      // until the song ends (a song without loop stops by itself), or once round a looping one, plus a tail for the
      // echoes and the reverb
      for (;;) {
        await new Promise((r) => setTimeout(r, 200));
        const now = dev.liveState;
        const el = (performance.now() - t0) / 1000;
        fill.style.transform = `scaleX(${Math.min(1, el / seconds)})`;
        if (now?.songPlays) started = true;
        if (cancelled) break;
        if (started && now && !now.playing) break;
        if (el > seconds + (song.loop ? 0 : 4)) break;
      }
      if (dev.liveState?.playing) await dev.play(0);
      await new Promise((r) => setTimeout(r, cancelled ? 0 : 2000));
      const wasCancelled = cancelled;
      const rec = this.audio.stopRecording();
      closeBusy();
      await busy;
      if (wasCancelled) { toast(t('Export cancelled')); return; }
      const take = normalizePeak(trimSilence(rec));
      if (!take.channels[0].length) { toast(t('Nothing was heard: is the FM-1’s audio the input?'), { kind: 'warn', ms: 7000 }); return; }
      await this._save(take, format);
    } catch (e) {
      this.audio.stopRecording();
      closeBusy();
      toast(t('Export failed: {m}', { m: e.message }), { kind: 'error' });
    }
  }

  async _save(take, format) {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
    const file = `m-jolnir-song-${stamp}.${format}`;
    const tt = toast(t('Encoding…'), { kind: 'busy', ms: 10 * 60_000 });
    try {
      const blob = format === 'mp3'
        ? await mp3Blob(take, { kbps: this.settings.mp3kbps, onProgress: (x) => tt.say(t('Encoding MP3… {p}%', { p: Math.round(x * 100) })) })
        : wavBlob(take);
      tt.dismiss();
      const how = await saveBlob(blob, file);
      if (how !== 'cancelled') toast(t('Saved: {f} ({s} MB)', { f: file, s: (blob.size / 1048576).toFixed(1) }), { kind: 'ok', ms: 5000 });
      if (take.peak > 0.98) toast(t('The recording clipped: it was turned down to avoid distortion.'), { kind: 'warn', ms: 6000 });
    } catch (e) {
      tt.dismiss();
      toast(t('Could not save: {m}', { m: e.message }), { kind: 'error' });
    }
  }

  // ---- settings ------------------------------------------------------------------------------------------
  /**
   * Settings, as an app has them: a few groups of rows, a name on the left and its control on the right. Every change
   * takes effect at once; the dialog only closes.
   */
  async settingsDialog() {
    const s = this.settings;
    const real = this.dev && !this.mock;
    const devices = real || !this.dev ? await this._audioDevices() : null;
    const inputs = (devices || []).filter((d) => d.kind === 'audioinput');
    const outputs = (devices || []).filter((d) => d.kind === 'audiooutput');
    const current = this.audio.stream?.getAudioTracks()[0]?.getSettings().deviceId || s.inputId;
    const row = (name, control, note) => h('div.set-row', { 'data-slot': 'field', 'data-orientation': 'horizontal' },
      h('div.set-name', {}, h('span', { 'data-slot': 'field-label' }, name), note ? h('span', { 'data-slot': 'field-description' }, note) : null),
      control);
    const group = (name, ...rows) => h('fieldset.set-group', { 'data-slot': 'fieldset' }, h('legend', { 'data-slot': 'field-legend' }, name), rows);
    const value = (text) => h('span.set-value', {}, text);

    const inSel = this.mock ? null : h('select', {
      'aria-label': t('Audio input'),
      onchange: async () => {
        if (inSel.value) await this._useInput(inSel.value);
        else if (this.audio.attached) { this.audio.detach(); s.inputId = null; this.saveSettings(); this.panel?.render(); }
      },
    }, h('option', { value: '' }, t('None')),
      inputs.map((d) => h('option', { value: d.deviceId, selected: d.deviceId === current }, d.label || t('Input'))));
    const canOut = AudioInput.canPickOutput && !isAndroid() && outputs.length > 0;
    const outSel = canOut ? h('select', {
      'aria-label': t('Audio output'),
      onchange: async () => {
        s.outputId = outSel.value;
        this.saveSettings();
        await this.audio.setOutput(s.outputId).catch((e) => toast(t('Could not use that output: {m}', { m: e.message }), { kind: 'error' }));
      },
    }, h('option', { value: '' }, t('The system’s')),
      outputs.filter((d) => d.deviceId !== 'default').map((d) => h('option', { value: d.deviceId, selected: d.deviceId === s.outputId }, d.label || t('Output')))) : null;
    const theme = window.mjolnirTheme;
    const closeThen = (fn) => () => { document.querySelector('dialog.modal[open]')?.dispatchEvent(new Event('cancel')); fn(); };

    const body = h('div.settings', {},
      group(t('Audio'),
        row(t('Input'), inSel || value(t('Demo'))),
        outSel ? row(t('Output'), outSel) : null,
        row(t('Monitor'), toggleSwitch({ on: s.monitor, label: t('Monitor'), onChange: (on) => { s.monitor = on; this.saveSettings(); if (!this.mock) this.audio.setMonitor(on); } }),
          isAndroid() ? null : t('Hear the FM-1 here'))),
      group(t('Export'),
        row('MP3', segmented({
          label: t('MP3 quality'), value: s.mp3kbps,
          options: [128, 192, 256, 320].map((k) => ({ value: k, label: String(k) })),
          onChange: (k) => { s.mp3kbps = Number(k); this.saveSettings(); },
        }), 'kbps')),
      group(t('Appearance'),
        theme ? this._schemeRow(theme) : null,
        row(t('Language'), value(getLang() === 'es' ? 'Español' : 'English'), t('The device’s'))),
      group(t('Help'),
        row(t('Learning mode'), toggleSwitch({ on: s.learn, label: t('Learning mode'), onChange: (on) => { s.learn = on; this.learn.set(on); this.saveSettings(); } }),
          t('Explains each control')),
        row(t('Guided tour'), h('button.btn', { type: 'button', onclick: closeThen(() => this.learn.tour()) }, t('Start')))),
      real ? group('FM-1', row(t('Firmware'), value(this.dev.info.version.replace(/^FELUCCA\s*/, '')))) : null);
    await dialog(t('Settings'), body, [{ label: t('Done'), value: true, primary: true }]);
  }

  /**
   * Settings' theme: lofisounds' scheme picker (the lights, then the schemes printed in the one chosen), and while
   * your own scheme is chosen its three colours. A picture is asked for from its card. Each change is kept and painted
   * at once (src/theme.js).
   */
  _schemeRow(theme) {
    let choice = readChoice(theme.choice());
    const askPicture = async () => {
      const picture = await pickPicture();
      if (picture) keep({ ...choice, scheme: 'picture', picture });
    };
    const picker = schemePicker({
      value: choice,
      onChange: (c) => keep(c),
      onPickPicture: askPicture,
      modeLabel: (m) => ({ system: t('Auto'), light: t('Light'), dark: t('Dark'), amoled: 'AMOLED' })[m],
      nameLabel: (n) => ({ softpaper: t('Soft paper'), softcarbon: t('Soft carbon'), monochrome: t('Monochrome'),
        picture: t('From a picture'), custom: t('Your own') })[n] || SCHEMES[n].label,
      modesLabel: t('Theme'), schemesLabel: t('Colour scheme'),
    });
    // your colours may change the light they print in (a dark paper is a dark)
    const own = ownColours({
      value: choice.custom ?? CUSTOM,
      labels: { paper: t('Paper'), ink: t('Ink'), accent: t('Accent') },
      onChange: (custom) => keep({ ...choice, scheme: 'custom', custom, mode: choiceModes('custom', { custom })[0] }),
    });
    const another = h('button.btn', { type: 'button', onclick: askPicture }, t('Another picture'));
    const show = () => { own.hidden = choice.scheme !== 'custom'; another.hidden = choice.scheme !== 'picture'; };
    function keep(c) {
      choice = readChoice(c);
      theme.keep(keepChoice(choice));
      picker.update(choice);
      own.update(choice.custom ?? CUSTOM);
      show();
    }
    show();
    return h('div.set-row.set-wide', { 'data-slot': 'field', 'data-orientation': 'vertical' },
      h('div.set-name', {}, h('span', { 'data-slot': 'field-label' }, t('Theme'))), picker, own, another);
  }

  _err = (e) => { toast(e?.message || String(e), { kind: 'error' }); };
}

const app = new App();
window.mjolnir = app;
app.init().catch((e) => { console.error(e); toast(t('Could not start: {m}', { m: e.message }), { kind: 'error', ms: 10000 }); });
// remember the screen the user was on
addEventListener('pagehide', () => { if (app.panel) { app.settings.screen = app.panel.screen; app.saveSettings(); } });

// offline use: the web app keeps its files in a service worker (the desktop and Android apps carry them already)
if (!inArtifact() && !window.mjolnirHost && 'serviceWorker' in navigator && location.protocol !== 'file:' && !location.search.includes('nosw')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
