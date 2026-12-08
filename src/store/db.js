// SPDX-License-Identifier: GPL-3.0-only
// IndexedDB: projects (JSON) and the audio of their loops (Float32 channels), and the app's settings.

const DB = 'm-jolnir';
const VERSION = 1;

let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export const store = {
  async saveProject(p) {
    p.updatedAt = Date.now();
    return tx('projects', 'readwrite', (s) => s.put(JSON.parse(JSON.stringify(p))));
  },
  async getProject(id) { return tx('projects', 'readonly', (s) => req(s.get(id))); },
  async listProjects() {
    const all = await tx('projects', 'readonly', (s) => req(s.getAll()));
    return (all || []).map((p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, clips: p.clips.length })).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async deleteProject(id) {
    const p = await this.getProject(id);
    await tx('projects', 'readwrite', (s) => s.delete(id));
    if (p) for (const srcId of Object.keys(p.sources || {})) await this.deleteAudio(srcId);
  },
  async saveAudio(id, { channels, sampleRate }) {
    return tx('audio', 'readwrite', (s) => s.put({ id, sampleRate, channels }));
  },
  async getAudio(id) { return tx('audio', 'readonly', (s) => req(s.get(id))); },
  async deleteAudio(id) { return tx('audio', 'readwrite', (s) => s.delete(id)); },
  async get(key, def = null) { const v = await tx('kv', 'readonly', (s) => req(s.get(key))); return v ?? def; },
  async set(key, value) { return tx('kv', 'readwrite', (s) => s.put(value, key)); },
};
