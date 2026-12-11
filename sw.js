// SPDX-License-Identifier: GPL-3.0-only
// Offline: the app's files, cached on install; network first so an update shows up at the next start.
const CACHE = 'm-jolnir-v11';
// every file of src/ and vendor/ (tests/sw.test.mjs checks none is missing)
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/icon-maskable-512.png', 'src/app.js', 'src/start.js', 'src/modes.js', 'src/emulator/app.js', 'src/emulator/panel.js', 'src/audio/capture-worklet.js', 'src/audio/export.js',
  'src/audio/input.js', 'src/audio/mock-synth.js', 'src/audio/mp3-worker.js', 'src/audio/wav.js', 'src/i18n.js',
  'src/i18n/es.js', 'src/i18n/help-es.js', 'src/design/colors.css',
  'src/design/core/geometry.js', 'src/design/core/icons.js',
  'src/design/core/keys.js',
  'src/design/core/schemes.js', 'src/design/core/scope.js',
  'src/design/fonts/GeistPixel.woff2', 'src/design/parts.css',
  'src/design/scale.css', 'src/design/theme.css', 'src/design/ui.css', 'src/midi/access.js',
  'src/midi/framer.js', 'src/model/bands.js', 'src/platform/android-host.js', 'src/platform/android-midi.js',
  'src/platform/install.js', 'src/protocol/device.js', 'src/protocol/mock.js', 'src/protocol/param-tables.js',
  'src/protocol/params.js', 'src/protocol/sysex.js', 'src/store/db.js', 'src/styles.css', 'src/theme.js',
  'src/ui/device-panel.js', 'src/ui/dom.js', 'src/ui/help-texts.js', 'src/ui/keyboard.js', 'src/ui/knob.js',
  'src/ui/learn.js', 'src/ui/scheme.js', 'src/ui/scope.js', 'src/ui/song.js', 'src/ui/steps.js', 'src/ui/tracks.js',
  'src/util/emitter.js', 'src/util/host.js', 'vendor/fonts/dela-gothic-one-kana-400-normal.woff2',
  'vendor/fonts/dela-gothic-one-latin-400-normal.woff2',
  'vendor/fonts/dela-gothic-one-latin-ext-400-normal.woff2', 'vendor/fonts/fonts.css',
  'vendor/fonts/geist-latin-ext-wght-normal.woff2', 'vendor/fonts/geist-latin-wght-normal.woff2',
  'vendor/fonts/geist-mono-latin-ext-wght-normal.woff2', 'vendor/fonts/geist-mono-latin-wght-normal.woff2',
  'vendor/lame.min.js',
  // DEMO: the FM-1 emulated (its firmwares are fetched from their publishers, never cached here)
  'vendor/fm1/catalog.js', 'vendor/fm1/device.js', 'vendor/fm1/lcd.js', 'vendor/fm1/notes.js', 'vendor/fm1/offline.js',
  'vendor/fm1/panel.js', 'vendor/fm1/tap.js', 'vendor/fm1/tools.js', 'vendor/fm1/webmcp.js', 'vendor/fm1/worklet.js',
  'vendor/fm1/fm1_web.wasm', 'vendor/fm1/firmwares.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })),
  );
});
