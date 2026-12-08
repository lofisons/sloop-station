import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAndroidHost, CHUNK } from '../src/platform/android-host.js';

function fakeBridge({ pick = true, pending = [] } = {}) {
  const calls = [];
  const listeners = {};
  return {
    calls,
    open(file) { listeners['HostFiles:openFile']?.(file); },
    nativePromise: async (plugin, method, opts) => {
      assert.equal(plugin, 'HostFiles');
      calls.push([method, opts]);
      if (method === 'saveBegin') return pick ? { token: 't1' } : { token: null };
      if (method === 'pending') return { files: pending };
      return {};
    },
    addListener: (plugin, event, cb) => { listeners[`${plugin}:${event}`] = cb; },
  };
}

const b64 = (bytes) => Buffer.from(bytes).toString('base64');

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

test('opened files: those waiting first, then new ones', async () => {
  const bridge = fakeBridge({ pending: [{ name: 'a.mr', data: b64([1, 2]) }] });
  const host = createAndroidHost(bridge);
  const got = [];
  await host.onOpenFile((f) => got.push([f.name, [...new Uint8Array(f.data)]]));
  bridge.open({ name: 'b.mr', data: b64([3]) });
  assert.deepEqual(got, [['a.mr', [1, 2]], ['b.mr', [3]]]);
});
