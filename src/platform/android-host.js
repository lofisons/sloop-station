// SPDX-License-Identifier: GPL-3.0-only
// The Android app's file side (its HostFiles plugin): saving a song's export where the user chooses (the system's
// "save as" picker: Downloads, Drive, a USB stick…). The page sees it as window.mjolnirHost, as in the desktop app.

const PLUGIN = 'HostFiles';
export const CHUNK = 384 * 1024;          // bytes per call over the bridge (as base64: 512 KiB)

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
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
  };
}

export function installAndroidHost(cap = globalThis.Capacitor) {
  if (!cap?.isNativePlatform?.()) return false;
  window.mjolnirHost = createAndroidHost(cap);
  followTheme(cap);
  return true;
}

/**
 * The system's bars follow the page's colours: its paper behind them (the scheme's, as src/theme.js paints it), light
 * or dark icons on it (SystemBars plugin).
 */
export function followTheme(bridge, doc = document, theme = globalThis.window?.mjolnirTheme) {
  const paint = (dark, paper) => Promise.resolve()
    .then(() => bridge.nativePromise('SystemBars', 'set', paper ? { dark, paper } : { dark })).catch(() => {});
  paint(doc.documentElement.classList.contains('dark'), theme?.paper?.());
  doc.addEventListener('themechange', (e) => paint(!!e.detail?.dark, e.detail?.paper));
}
