// SPDX-License-Identifier: GPL-3.0-only
// DEMO mode: the FM-1 emulated, with no device. Its real firmware runs in WebAssembly in an AudioWorklet
// (vendor/fm1, from the FM-1's fork by its ui/tools/vanilla.mjs); a firmware is picked from the catalog and fetched
// from its publisher when started, or opened from a .fwsc file. Its panel (./panel.js) plays it; an agent in the
// browser (WebMCP) gets the FM-1's tools too. Nothing here touches CREATION (src/app.js).
import '../platform/install.js';
import { h, clear, toast } from '../ui/dom.js';
import { t } from '../i18n.js';
import { modeHref } from '../modes.js';
import { Fm1Panel } from './panel.js';
import { Fm1Device } from '../../vendor/fm1/device.js';
import { catalogFrom, fetchFirmware } from '../../vendor/fm1/catalog.js';
import { webmcpTools, offerFm1Tools } from '../../vendor/fm1/webmcp.js';

const base = new URL('../../vendor/fm1/', import.meta.url);
const ASSETS = { wasm: new URL('fm1_web.wasm', base).href, worklet: new URL('worklet.js', base).href, tap: new URL('tap.js', base).href };

class EmulatorApp {
  constructor() {
    this.device = new Fm1Device(ASSETS);
    this.catalog = [];
  }

  async init() {
    document.documentElement.dataset.mode = 'demo';
    clear(document.getElementById('header'), h('header.top', {},
      h('span.brand', {}, 'm-jolnir'),
      h('span.mode-badge', { 'data-slot': 'badge' }, t('Demo')),
      h('div.spacer'),
      h('span.kana', { 'data-slot': 'kana', lang: 'ja', 'aria-hidden': 'true' }, 'ミョルニル'),
      h('a.btn.quiet.modes-key', { href: modeHref(location.search, null), 'data-slot': 'button', 'data-variant': 'ghost' }, t('Modes'))));
    this.pick = h('select', { 'aria-label': t('Firmware'), disabled: true }, h('option', { value: '' }, t('Loading the firmwares…')));
    this.file = h('input', { type: 'file', accept: '.fwsc', hidden: true, 'aria-hidden': 'true', tabindex: -1, onchange: () => this.open(this.file.files?.[0]) });
    this.start = h('button.btn.primary', { type: 'button', disabled: true, onclick: () => this.startChosen() }, t('Start'));
    const openKey = h('button.btn', { type: 'button', onclick: () => this.file.click() }, t('Open .fwsc'));
    this.panel = new Fm1Panel(document.getElementById('device'), this.device, { head: [this.pick, openKey, this.file, this.start] });
    this.device.state.subscribe(() => this._state());
    this.stopTools = offerFm1Tools(webmcpTools(() => this.device.host()));
    await this._catalog();
  }

  async _catalog() {
    try {
      const res = await fetch(new URL('firmwares.json', base));
      if (!res.ok) throw new Error(`${res.status}`);
      this.catalog = catalogFrom(await res.json());
    } catch (e) {
      toast(t('The list of firmwares could not be read: {m}', { m: e.message }), { kind: 'error', ms: 8000 });
      clear(this.pick, h('option', { value: '' }, t('No list: open a .fwsc')));
      return;
    }
    clear(this.pick, this.catalog.map((f) => h('option', { value: f.id }, f.version ? `${f.name} ${f.version}` : f.name)));
    this.pick.disabled = false;
    this._state();
  }

  _state() {
    const s = this.device.state.getSnapshot();
    this.start.disabled = !this.catalog.length || s.status === 'booting';
    this.start.textContent = s.status === 'on' ? t('Restart') : t('Start');
  }

  async startChosen() {
    const f = this.catalog.find((x) => x.id === this.pick.value);
    if (!f) return;
    let pkg;
    try {
      pkg = await fetchFirmware(f);
    } catch (e) {
      toast(t('{f} could not be downloaded: {m}. Open its .fwsc instead.', { f: f.name, m: e.message }), { kind: 'error', ms: 9000 });
      return;
    }
    await this._boot(pkg, f.name, Math.max(240, f.minMhz ?? 0));
  }

  async open(file) {
    if (!file) return;
    await this._boot(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.fwsc$/i, ''), 240);
    this.file.value = '';
  }

  async _boot(pkg, name, mhz) {
    try {
      await this.device.boot(pkg, name, { mhz });
      toast(t('{f} plays on the FM-1', { f: name }), { kind: 'ok' });
    } catch (e) {
      toast(t('{f} did not start: {m}', { f: name, m: e.message }), { kind: 'error', ms: 9000 });
    }
  }
}

const app = new EmulatorApp();
window.mjolnirDemo = app;
app.init().catch((e) => { console.error(e); toast(t('Could not start: {m}', { m: e.message }), { kind: 'error', ms: 10000 }); });
