// SPDX-License-Identifier: GPL-3.0-only
// Offline: the app's files, cached on install; network first so an update shows up at the next start.
const CACHE = 'm-jolnir-v5';
// every file of src/ and vendor/ (tests/sw.test.mjs checks none is missing)
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png',
  'src/app.js', 'src/audio/capture-worklet.js', 'src/audio/capture.js', 'src/audio/mock-synth.js',
  'src/audio/mp3-worker.js', 'src/audio/player.js', 'src/audio/render.js', 'src/audio/ring.js',
  'src/audio/session.js', 'src/audio/wav.js', 'src/lofisounds/colors.css', 'src/lofisounds/core/geometry.js',
  'src/lofisounds/core/grid.js', 'src/lofisounds/core/icons.js', 'src/lofisounds/core/keys.js',
  'src/lofisounds/core/level.js', 'src/lofisounds/core/pitch.js', 'src/lofisounds/core/position.js',
  'src/lofisounds/core/scope.js', 'src/lofisounds/core/time.js', 'src/lofisounds/lofisounds.css',
  'src/lofisounds/scale.css', 'src/lofisounds/theme.css', 'src/lofisounds/ui.css', 'src/midi/access.js',
  'src/midi/framer.js', 'src/model/bands.js', 'src/model/project.js', 'src/platform/android-host.js',
  'src/platform/android-midi.js', 'src/platform/install.js', 'src/protocol/device.js', 'src/protocol/mock.js',
  'src/protocol/param-tables.js', 'src/protocol/params.js', 'src/protocol/sysex.js', 'src/store/db.js',
  'src/styles.css', 'src/sync/barclock.js', 'src/theme.js', 'src/ui/device-panel.js', 'src/ui/dom.js',
  'src/ui/help-texts.js', 'src/ui/knob.js', 'src/ui/learn.js', 'src/ui/session.js', 'src/ui/steps.js',
  'src/ui/timeline.js', 'src/util/emitter.js', 'src/util/host.js', 'vendor/fonts/fonts.css',
  'vendor/fonts/geist-latin-ext-wght-normal.woff2', 'vendor/fonts/geist-latin-wght-normal.woff2',
  'vendor/fonts/geist-mono-latin-ext-wght-normal.woff2', 'vendor/fonts/geist-mono-latin-wght-normal.woff2',
  'vendor/lame.min.js',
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
