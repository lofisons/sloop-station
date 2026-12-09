import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAndroidMidi } from '../src/platform/android-midi.js';

// A stand-in for Capacitor's native bridge running the MidiBridge plugin: two ports of one FM-1.
function fakeBridge() {
  const listeners = {};
  const sent = [];
  let ports = [
    { id: '7:0:in', name: 'Felucca', manufacturer: 'M-VAVE', type: 'input' },
    { id: '7:0:out', name: 'Felucca', manufacturer: 'M-VAVE', type: 'output' },
  ];
  return {
    sent,
    setPorts(p) { ports = p; listeners['MidiBridge:devices']?.({}); },
    receive(id, data, age = 0) { listeners['MidiBridge:midi']?.({ id, data, age }); },
    nativePromise: async (plugin, method, opts) => {
      assert.equal(plugin, 'MidiBridge');
      if (method === 'list') return { ports };
      if (method === 'send') { sent.push(opts); return {}; }
      throw new Error(`no ${method}`);
    },
    addListener: (plugin, event, cb) => { listeners[`${plugin}:${event}`] = cb; return 'cb1'; },
  };
}

test('requestMIDIAccess lists the device ports, with SysEx', async () => {
  const bridge = fakeBridge();
  const access = await createAndroidMidi(bridge, { now: () => 1000 })({ sysex: true });
  assert.equal(access.sysexEnabled, true);
  assert.deepEqual([...access.inputs.values()].map((p) => [p.id, p.name, p.type, p.state]), [['7:0:in', 'Felucca', 'input', 'connected']]);
  assert.deepEqual([...access.outputs.keys()], ['7:0:out']);
});

test('output.send goes to the plugin as plain numbers', async () => {
  const bridge = fakeBridge();
  const access = await createAndroidMidi(bridge)({ sysex: true });
  access.outputs.get('7:0:out').send(Uint8Array.from([0xf0, 0x7d, 1, 0xf7]));
  await Promise.resolve();
  assert.deepEqual(bridge.sent, [{ id: '7:0:out', data: [0xf0, 0x7d, 1, 0xf7] }]);
});

test('input bytes arrive as whole messages, stamped on the page clock', async () => {
  const bridge = fakeBridge();
  const access = await createAndroidMidi(bridge, { now: () => 5000 })({ sysex: true });
  const got = [];
  access.inputs.get('7:0:in').onmidimessage = (e) => got.push([[...e.data], e.timeStamp]);
  bridge.receive('7:0:in', [0xf0, 0x7d, 0x46], 12);
  bridge.receive('7:0:in', [0x4c, 0xf7, 0xf8], 2);
  bridge.receive('9:9:in', [0x90, 1, 1]);                  // another port: not ours
  assert.deepEqual(got, [[[0xf0, 0x7d, 0x46, 0x4c, 0xf7], 4998], [[0xf8], 4998]]);
});

test('plugging and unplugging updates the maps and tells onstatechange', async () => {
  const bridge = fakeBridge();
  const access = await createAndroidMidi(bridge)({ sysex: true });
  const input = access.inputs.get('7:0:in');
  const changes = [];
  access.onstatechange = (e) => changes.push([e.port.id, e.port.state]);
  bridge.setPorts([]);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(access.inputs.size, 0);
  assert.equal(input.state, 'disconnected');
  bridge.setPorts([{ id: '7:0:in', name: 'Felucca', type: 'input' }]);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(access.inputs.get('7:0:in'), input);        // the same port object comes back
  assert.equal(input.state, 'connected');
  assert.deepEqual(changes, [['7:0:in', 'disconnected'], ['7:0:out', 'disconnected'], ['7:0:in', 'connected']]);
});

test('without SysEx asked, it says so; a failed send is reported, not thrown', async () => {
  const bridge = fakeBridge();
  bridge.nativePromise = async (p, m) => { if (m === 'list') return { ports: [{ id: 'o', name: 'x', type: 'output' }] }; throw new Error('gone'); };
  const errors = [];
  const access = await createAndroidMidi(bridge, { onError: (e) => errors.push(e.message) })({});
  assert.equal(access.sysexEnabled, false);
  access.outputs.get('o').send([0x90, 1, 1]);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(errors, ['gone']);
});

test('two calls at once share one access, filled; a failed first call does not stick', async () => {
  const bridge = fakeBridge();
  const real = bridge.nativePromise;
  let fail = true;
  bridge.nativePromise = async (...a) => { if (fail && a[1] === 'list') { fail = false; throw new Error('not ready'); } return real(...a); };
  const request = createAndroidMidi(bridge);
  await assert.rejects(request({ sysex: true }), /not ready/);
  const [a, b] = await Promise.all([request({ sysex: true }), request({ sysex: true })]);
  assert.equal(a, b);
  assert.deepEqual([...a.inputs.keys()], ['7:0:in']);
});
