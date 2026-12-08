// SPDX-License-Identifier: GPL-3.0-only
// The arrangement: lanes of clips on a bar grid. Plain data (saved as JSON); the audio of each loop is kept
// apart (store/db.js) under its source id. Positions are in bars of the project's tempo; a clip repeats its
// source (a captured loop) for as long as it lasts.

export const LANE_COLORS = ['#ff7a45', '#36cfc9', '#b37feb', '#ffd666', '#73d13d', '#ff85c0', '#69c0ff', '#ffa940'];

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function createProject({ name = 'Beat nuevo', bpm = 90, lanes = 4 } = {}) {
  const p = {
    format: 'm-jolnir-project', version: 1, id: uid('prj'), name, bpm, createdAt: Date.now(), updatedAt: Date.now(),
    lanes: [], clips: [], sources: {}, loop: null, master: 1,
    scenes: 4, session: {},   // the session grid: session[laneId][row] = srcId | null (a clip launcher)
  };
  for (let i = 0; i < lanes; i++) addLane(p);
  return p;
}

export function addLane(p, name) {
  const i = p.lanes.length;
  const lane = { id: uid('lane'), name: name || `Pista ${i + 1}`, color: LANE_COLORS[i % LANE_COLORS.length], gain: 1, mute: false, solo: false };
  p.lanes.push(lane);
  return lane;
}

export function removeLane(p, laneId) {
  p.lanes = p.lanes.filter((l) => l.id !== laneId);
  p.clips = p.clips.filter((c) => c.laneId !== laneId);
  if (p.session) delete p.session[laneId];
}

// ---- the session grid (a clip launcher: lanes are columns, scenes are rows) ------------------------------
export function cellOf(p, laneId, row) { return p.session?.[laneId]?.[row] || null; }

export function setCell(p, laneId, row, srcId) {
  p.session ||= {};
  const col = (p.session[laneId] ||= []);
  while (col.length <= row) col.push(null);
  col[row] = srcId || null;
  p.scenes = Math.max(p.scenes || 0, row + 1);
}

export function addScene(p) { p.scenes = (p.scenes || 0) + 1; return p.scenes - 1; }

/** The rows that hold anything, and whether a row is empty. */
export function sceneHasClips(p, row) { return p.lanes.some((l) => cellOf(p, l.id, row)); }

/** A captured loop: its audio lives in the store under `id`. */
export function addSource(p, { name, bars, bpm, duration, sampleRate, channels = 2, meta = {} }) {
  const src = { id: uid('src'), name, bars, bpm, duration, sampleRate, channels, createdAt: Date.now(), meta };
  p.sources[src.id] = src;
  if (!p.clips.length && !Object.keys(p.sources).slice(0, -1).length && bpm) p.bpm = bpm;   // the first loop sets the tempo
  return src;
}

export function removeSource(p, srcId) {
  delete p.sources[srcId];
  p.clips = p.clips.filter((c) => c.srcId !== srcId);
  for (const col of Object.values(p.session || {})) col.forEach((x, i) => { if (x === srcId) col[i] = null; });
}

export function barDur(p) { return 240 / p.bpm; }

/** The bars a source lasts at the project's tempo (a loop captured at another tempo keeps its own speed). */
export function sourceBars(p, src) {
  return src.duration / barDur(p);
}

export function addClip(p, { laneId, srcId, start = 0, length, gain = 1 }) {
  const src = p.sources[srcId];
  if (!src) throw new Error('unknown source');
  const lane = p.lanes.find((l) => l.id === laneId) || p.lanes[0];
  const natural = Math.max(0.25, Math.round(sourceBars(p, src) * 4) / 4);
  const clip = {
    id: uid('clip'), laneId: lane.id, srcId, start: Math.max(0, start), length: length ?? natural, offset: 0, gain,
    mute: false, name: src.name,
  };
  p.clips.push(clip);
  return clip;
}

export function snap(x, grid) { return grid > 0 ? Math.round(x / grid) * grid : x; }

export function moveClip(p, clipId, { start, laneId }, grid = 1) {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c) return null;
  if (start !== undefined) c.start = Math.max(0, snap(start, grid));
  if (laneId && p.lanes.some((l) => l.id === laneId)) c.laneId = laneId;
  return c;
}

export function resizeClip(p, clipId, length, grid = 1) {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c) return null;
  c.length = Math.max(grid > 0 ? grid : 0.25, snap(length, grid));
  return c;
}

export function duplicateClip(p, clipId) {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c) return null;
  const copy = { ...c, id: uid('clip'), start: c.start + c.length };
  p.clips.push(copy);
  return copy;
}

/** Cuts a clip in two at bar `at` (absolute). */
export function splitClip(p, clipId, at) {
  const c = p.clips.find((x) => x.id === clipId);
  if (!c || at <= c.start || at >= c.start + c.length) return null;
  const right = { ...c, id: uid('clip'), start: at, length: c.start + c.length - at, offset: c.offset + (at - c.start) };
  c.length = at - c.start;
  p.clips.push(right);
  return right;
}

export function deleteClip(p, clipId) {
  p.clips = p.clips.filter((c) => c.id !== clipId);
}

/** The end of the last clip, in bars. */
export function projectEnd(p) {
  return p.clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
}

export function audibleLanes(p) {
  const solo = p.lanes.some((l) => l.solo);
  return new Set(p.lanes.filter((l) => (solo ? l.solo : !l.mute)).map((l) => l.id));
}

/**
 * What to play, in seconds: [{clip, src, when, offset, duration}] — the clip's source repeated (looped) over the
 * clip's length, the first repetition starting `offset` bars into it. Only clips of audible lanes; `from`/`to`
 * limit the time range (segments are cut to it).
 */
export function segments(p, { from = 0, to = Infinity } = {}) {
  const bd = barDur(p);
  const lanes = audibleLanes(p);
  const out = [];
  for (const clip of p.clips) {
    if (clip.mute || !lanes.has(clip.laneId)) continue;
    const src = p.sources[clip.srcId];
    if (!src || !(src.duration > 0)) continue;
    const c0 = clip.start * bd, c1 = (clip.start + clip.length) * bd;
    let srcPos = ((clip.offset * bd) % src.duration + src.duration) % src.duration;
    let t = c0;
    while (t < c1 - 1e-6) {
      const dur = Math.min(src.duration - srcPos, c1 - t);
      const s0 = Math.max(t, from), s1 = Math.min(t + dur, to);
      if (s1 > s0 + 1e-6) out.push({ clip, src, when: s0, offset: srcPos + (s0 - t), duration: s1 - s0 });
      t += dur;
      srcPos = 0;
      if (t > to) break;
    }
  }
  return out.sort((a, b) => a.when - b.when);
}

/** Checks and repairs a project read from a file or the store. Throws on something that is not one. */
export function normalizeProject(x) {
  if (!x || x.format !== 'm-jolnir-project') throw new Error('No es un proyecto de m-jolnir');
  const p = createProject({ name: String(x.name || 'Beat'), bpm: Number(x.bpm) > 0 ? Number(x.bpm) : 90, lanes: 0 });
  Object.assign(p, { id: x.id || p.id, createdAt: x.createdAt || p.createdAt, master: Number(x.master ?? 1) });
  p.lanes = (x.lanes || []).map((l, i) => ({
    id: String(l.id), name: String(l.name || `Pista ${i + 1}`), color: l.color || LANE_COLORS[i % LANE_COLORS.length],
    gain: Number(l.gain ?? 1), mute: !!l.mute, solo: !!l.solo,
  }));
  if (!p.lanes.length) addLane(p);
  p.sources = {};
  for (const [id, s] of Object.entries(x.sources || {})) {
    if (!(s.duration > 0)) continue;
    p.sources[id] = { ...s, id };
  }
  const laneIds = new Set(p.lanes.map((l) => l.id));
  p.clips = (x.clips || [])
    .filter((c) => p.sources[c.srcId] && laneIds.has(c.laneId))
    .map((c) => ({ ...c, start: Math.max(0, Number(c.start) || 0), length: Math.max(0.25, Number(c.length) || 1), offset: Number(c.offset) || 0, gain: Number(c.gain ?? 1) }));
  p.loop = x.loop && x.loop.end > x.loop.start ? { start: x.loop.start, end: x.loop.end } : null;
  p.scenes = Math.max(1, Math.min(64, Number(x.scenes) || 4));
  p.session = {};
  for (const [laneId, col] of Object.entries(x.session || {})) {
    if (!laneIds.has(laneId) || !Array.isArray(col)) continue;
    p.session[laneId] = col.slice(0, 64).map((id) => (id && p.sources[id] ? id : null));
    p.scenes = Math.max(p.scenes, p.session[laneId].length);
  }
  return p;
}
