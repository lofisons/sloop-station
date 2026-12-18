// SPDX-License-Identifier: GPL-3.0-only
// The app's settings, in IndexedDB (key → value). The FM-1 keeps everything else: SLOOP Station has no projects of its
// own. (Versions before 0.4 also kept projects and loop audio here, in stores this version leaves alone.)

const DB = 'sloop-station';
const VERSION = 1;

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction('kv', mode);
    let result;
    const r = fn(t.objectStore('kv'));
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const store = {
  async get(key, def = null) { const v = await tx('readonly', (s) => s.get(key)); return v ?? def; },
  async set(key, value) { return tx('readwrite', (s) => s.put(value, key)); },
};
