import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAndroidHost, followTheme, CHUNK } from '../src/platform/android-host.js';

function fakeBridge({ pick = true } = {}) {
  const calls = [];
  return {
    calls,
    nativePromise: async (plugin, method, opts) => {
      assert.equal(plugin, 'HostFiles');
      calls.push([method, opts]);
      if (method === 'saveBegin') return pick ? { token: 't1' } : { token: null };
      return {};
    },
  };
}


test('saving: the user picks where, the file goes over in chunks', async () => {
  const bridge = fakeBridge();
  const host = createAndroidHost(bridge);
  const bytes = new Uint8Array(CHUNK * 2 + 10).map((_, i) => i & 255);
  const res = await host.saveFile(new Blob([bytes], { type: 'audio/mpeg' }), 'Beat.mp3');
  assert.equal(res, 'saved');
  const [begin, ...rest] = bridge.calls;
  assert.deepEqual(begin, ['saveBegin', { name: 'Beat.mp3', mime: 'audio/mpeg' }]);
  const appends = rest.filter(([m]) => m === 'saveAppend');
  assert.equal(appends.length, 3);
  const joined = Buffer.concat(appends.map(([, o]) => Buffer.from(o.data, 'base64')));
  assert.deepEqual(new Uint8Array(joined), bytes);
  assert.deepEqual(rest.at(-1), ['saveFinish', { token: 't1' }]);
});

test('saving: cancelled in the picker writes nothing', async () => {
  const bridge = fakeBridge({ pick: false });
  const res = await createAndroidHost(bridge).saveFile(new Blob(['x']), 'a.mr');
  assert.equal(res, 'cancelled');
  assert.deepEqual(bridge.calls.map(([m]) => m), ['saveBegin']);
});

test('the system bars follow the theme: now, and at every change', async () => {
  const calls = [];
  const bridge = { nativePromise: async (plugin, method, opts) => { calls.push([plugin, method, opts]); return {}; } };
  const doc = new EventTarget();
  doc.documentElement = { classList: { contains: (c) => c === 'dark' } };
  followTheme(bridge, doc, null);
  const ev = new Event('themechange');
  ev.detail = { dark: false };
  doc.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['SystemBars', 'set', { dark: true }], ['SystemBars', 'set', { dark: false }]]);
});

test('the system bars take the scheme’s paper', async () => {
  const calls = [];
  const bridge = { nativePromise: async (plugin, method, opts) => { calls.push([plugin, method, opts]); return {}; } };
  const doc = new EventTarget();
  doc.documentElement = { classList: { contains: (c) => c === 'dark' } };
  followTheme(bridge, doc, { paper: () => '#282828' });
  const ev = new Event('themechange');
  ev.detail = { dark: false, paper: '#fbf1c7' };
  doc.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['SystemBars', 'set', { dark: true, paper: '#282828' }], ['SystemBars', 'set', { dark: false, paper: '#fbf1c7' }]]);
});
