// SPDX-License-Identifier: GPL-3.0-only
// The Android app's file side (its HostFiles plugin): saving an export or a project where the user chooses
// (the system's "save as" picker: Downloads, Drive, a USB stick…), and the .mr files opened from a file
// manager or shared to the app. The page sees it as window.mjolnirHost, as in the desktop app.

const PLUGIN = 'HostFiles';
export const CHUNK = 384 * 1024;          // bytes per call over the bridge (as base64: 512 KiB)

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64) {
  const s = atob(b64 || '');
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export function createAndroidHost(bridge) {
  return {
    kind: 'android',
    platform: 'android',

    /** Returns 'saved' or 'cancelled'; throws when writing fails. */
    async saveFile(blob, name) {
      const { token } = await bridge.nativePromise(PLUGIN, 'saveBegin', { name, mime: blob.type || 'application/octet-stream' });
      if (!token) return 'cancelled';
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        for (let i = 0; i < bytes.length; i += CHUNK) {
          await bridge.nativePromise(PLUGIN, 'saveAppend', { token, data: toBase64(bytes.subarray(i, i + CHUNK)) });
        }
        await bridge.nativePromise(PLUGIN, 'saveFinish', { token });
        return 'saved';
      } catch (e) {
        await bridge.nativePromise(PLUGIN, 'saveAbort', { token }).catch(() => {});
        throw e;
      }
    },

    /** Calls `cb({ name, data })` for each file opened from outside, those already waiting first. */
    async onOpenFile(cb) {
      const take = (f) => cb({ name: f.name || 'proyecto.mr', data: fromBase64(f.data) });
      bridge.addListener(PLUGIN, 'openFile', take);
      const { files = [] } = await bridge.nativePromise(PLUGIN, 'pending', {});
      files.forEach(take);
    },
  };
}

export function installAndroidHost(cap = globalThis.Capacitor) {
  if (!cap?.isNativePlatform?.()) return false;
  window.mjolnirHost = createAndroidHost(cap);
  return true;
}
