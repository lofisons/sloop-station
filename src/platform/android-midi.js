// SPDX-License-Identifier: GPL-3.0-only
// Web MIDI for the Android app. Android's WebView has no navigator.requestMIDIAccess, so the app's MidiBridge
// plugin (android.media.midi) does the USB side and this gives the page the Web MIDI shape it already uses:
// inputs and outputs by id, send(), onmidimessage with whole messages, onstatechange on plug and unplug.
import { MidiFramer } from '../midi/framer.js';

const PLUGIN = 'MidiBridge';

class Port {
  constructor(info) {
    this.id = info.id;
    this.type = info.type;
    this.state = 'connected';
    this.connection = 'open';
    this.update(info);
  }
  update(info) {
    this.name = info.name || info.id;
    this.manufacturer = info.manufacturer || '';
    this.version = '';
  }
  open() { return Promise.resolve(this); }
  close() { return Promise.resolve(this); }
}

/**
 * @param bridge Capacitor's native bridge (window.Capacitor): nativePromise(plugin, method, opts) and
 *   addListener(plugin, event, cb)
 * @returns a requestMIDIAccess(options) function
 */
export function createAndroidMidi(bridge, { now = () => performance.now(), onError = (e) => console.error('MIDI:', e) } = {}) {
  // one access for the page, handed out once it is filled; a call that failed lets the next one try again
  let opening = null;
  return function requestMIDIAccess(options = {}) {
    opening ||= open(options).catch((e) => { opening = null; throw e; });
    return opening;
  };

  async function open(options) {
    const ports = new Map();                 // every port ever seen, so a replugged FM-1 keeps its objects
    const framers = new Map();
    const inputs = new Map(), outputs = new Map();
    const access = { inputs, outputs, sysexEnabled: !!options.sysex, onstatechange: null };

    const makeInput = (info) => {
      const port = new Port(info);
      port.onmidimessage = null;
      framers.set(port.id, new MidiFramer((data, timeStamp) => port.onmidimessage?.({ data, timeStamp, target: port })));
      return port;
    };
    const makeOutput = (info) => {
      const port = new Port(info);
      port.send = (data) => {
        bridge.nativePromise(PLUGIN, 'send', { id: port.id, data: Array.from(data) }).catch(onError);
      };
      return port;
    };

    const refresh = async (notify) => {
      const { ports: list = [] } = await bridge.nativePromise(PLUGIN, 'list', {});
      const live = new Set();
      const changed = [];
      for (const info of list) {
        if (info.type !== 'input' && info.type !== 'output') continue;
        live.add(info.id);
        let port = ports.get(info.id);
        if (!port) { port = info.type === 'input' ? makeInput(info) : makeOutput(info); ports.set(info.id, port); }
        else port.update(info);
        const map = port.type === 'input' ? inputs : outputs;
        if (!map.has(port.id) || port.state !== 'connected') {
          port.state = 'connected';
          map.set(port.id, port);
          changed.push(port);
        }
      }
      for (const port of ports.values()) {
        if (live.has(port.id) || port.state === 'disconnected') continue;
        port.state = 'disconnected';
        (port.type === 'input' ? inputs : outputs).delete(port.id);
        framers.get(port.id)?.reset();
        changed.push(port);
      }
      changed.sort((a, b) => (a.state === b.state ? 0 : a.state === 'disconnected' ? -1 : 1));
      if (notify) for (const port of changed) access.onstatechange?.({ port, target: access });
    };

    await refresh(false);
    bridge.addListener(PLUGIN, 'midi', (e) => {
      const framer = framers.get(e.id);
      if (framer && ports.get(e.id)?.state === 'connected') framer.push(e.data || [], now() - (e.age || 0));
    });
    bridge.addListener(PLUGIN, 'devices', () => { refresh(true).catch(onError); });
    return access;
  }
}

/** Puts Web MIDI on navigator when running in the Android app (Capacitor) and the browser has none. */
export function installAndroidMidi(cap = globalThis.Capacitor) {
  if (!cap?.isNativePlatform?.() || typeof navigator.requestMIDIAccess === 'function') return false;
  navigator.requestMIDIAccess = createAndroidMidi(cap);
  return true;
}
