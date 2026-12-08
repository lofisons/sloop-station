// SPDX-License-Identifier: GPL-3.0-only
// Offline: the app's files, cached on install; network first so an update shows up at the next start.
const CACHE = 'm-jolnir-v1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'src/styles.css', 'src/app.js', 'src/util/emitter.js',
  'src/protocol/sysex.js', 'src/protocol/params.js', 'src/protocol/param-tables.js', 'src/protocol/device.js', 'src/protocol/mock.js',
  'src/midi/access.js', 'src/sync/barclock.js',
  'src/audio/capture.js', 'src/audio/capture-worklet.js', 'src/audio/ring.js', 'src/audio/mock-synth.js', 'src/audio/player.js',
  'src/audio/render.js', 'src/audio/wav.js', 'src/audio/mp3-worker.js',
  'src/model/project.js', 'src/store/db.js',
  'src/ui/dom.js', 'src/ui/knob.js', 'src/ui/device-panel.js', 'src/ui/steps.js', 'src/ui/timeline.js',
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
