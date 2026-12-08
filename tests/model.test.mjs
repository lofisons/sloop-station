import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject, addSource, addClip, moveClip, resizeClip, splitClip, duplicateClip, segments, projectEnd,
  normalizeProject, removeSource, removeLane, addLane,
} from '../src/model/project.js';

function setup() {
  const p = createProject({ bpm: 120 });                         // a bar = 2 s
  const src = addSource(p, { name: 'L', bars: 1, bpm: 120, duration: 2, sampleRate: 48000 });
  return { p, src };
}

test('a clip repeats its loop over its length', () => {
  const { p, src } = setup();
  const c = addClip(p, { laneId: p.lanes[0].id, srcId: src.id, start: 1 });
  assert.equal(c.length, 1);
  resizeClip(p, c.id, 3);
  const s = segments(p);
  assert.deepEqual(s.map((x) => [x.when, x.offset, x.duration]), [[2, 0, 2], [4, 0, 2], [6, 0, 2]]);
  assert.equal(projectEnd(p), 4);
});

test('segments are cut to a range (playing from the middle)', () => {
  const { p, src } = setup();
  const c = addClip(p, { laneId: p.lanes[0].id, srcId: src.id, start: 0, length: 2 });
  const s = segments(p, { from: 1, to: 3 });
  assert.deepEqual(s.map((x) => [x.when, x.offset, x.duration]), [[1, 1, 1], [2, 0, 1]]);
  void c;
});

test('split keeps the audio where it was', () => {
  const { p, src } = setup();
  const c = addClip(p, { laneId: p.lanes[0].id, srcId: src.id, start: 0, length: 2 });
  const right = splitClip(p, c.id, 0.5);
  assert.equal(c.length, 0.5);
  assert.equal(right.start, 0.5);
  assert.equal(right.offset, 0.5);
  const s = segments(p);
  assert.deepEqual(s.map((x) => [x.when, x.offset, x.duration]), [[0, 0, 1], [1, 1, 1], [2, 0, 2]]);
});

test('move snaps and changes lanes; duplicate goes right after', () => {
  const { p, src } = setup();
  const c = addClip(p, { laneId: p.lanes[0].id, srcId: src.id });
  moveClip(p, c.id, { start: 2.4, laneId: p.lanes[2].id }, 1);
  assert.equal(c.start, 2);
  assert.equal(c.laneId, p.lanes[2].id);
  const d = duplicateClip(p, c.id);
  assert.equal(d.start, 3);
  moveClip(p, c.id, { start: -5 }, 1);
  assert.equal(c.start, 0);
});

test('mute and solo', () => {
  const { p, src } = setup();
  addClip(p, { laneId: p.lanes[0].id, srcId: src.id });
  addClip(p, { laneId: p.lanes[1].id, srcId: src.id });
  assert.equal(segments(p).length, 2);
  p.lanes[0].mute = true;
  assert.equal(segments(p).length, 1);
  p.lanes[0].mute = false;
  p.lanes[0].solo = true;
  assert.equal(segments(p)[0].clip.laneId, p.lanes[0].id);
});

test('a loop captured at another tempo keeps its speed', () => {
  const { p } = setup();
  const s2 = addSource(p, { name: 'slow', bars: 1, bpm: 60, duration: 4, sampleRate: 48000 });
  const c = addClip(p, { laneId: p.lanes[0].id, srcId: s2.id });
  assert.equal(c.length, 2);                 // 4 s at 120 BPM = 2 bars
  assert.equal(p.bpm, 120);                  // the first loop set it
});

test('the first loop sets the tempo', () => {
  const p = createProject({ bpm: 90 });
  addSource(p, { name: 'x', bars: 1, bpm: 101, duration: 240 / 101, sampleRate: 48000 });
  assert.equal(p.bpm, 101);
});

test('normalize repairs and rejects', () => {
  const { p, src } = setup();
  addClip(p, { laneId: p.lanes[0].id, srcId: src.id });
  const back = normalizeProject(JSON.parse(JSON.stringify({ ...p, clips: [...p.clips, { srcId: 'nope', laneId: p.lanes[0].id }] })));
  assert.equal(back.clips.length, 1);
  assert.throws(() => normalizeProject({ format: 'x' }));
  removeSource(back, src.id);
  assert.equal(back.clips.length, 0);
  removeLane(back, back.lanes[0].id);                          // the FM-1's tracks stay
  assert.equal(back.lanes.length, 4);
  const layer = addLane(back);
  assert.equal(layer.track, null);
  removeLane(back, layer.id);
  assert.equal(back.lanes.length, 4);
});

test('the lanes are the FM-1 tracks; old projects are mapped onto them', async () => {
  const { TRACK_NAMES, isTrackLane } = await import('../src/model/project.js');
  const p = createProject();
  assert.deepEqual(p.lanes.map((l) => [l.track, l.name]), TRACK_NAMES.map((n, t) => [t, n]));
  // a version-1 project: 2 plain lanes, one with a clip
  const old = JSON.parse(JSON.stringify(p));
  old.lanes = [{ id: 'a', name: 'Pista 1' }, { id: 'b', name: 'Mi bajo' }, { id: 'c', name: 'x' }, { id: 'd', name: 'y' }, { id: 'e', name: 'Capa vieja' }];
  const back = normalizeProject(old);
  assert.deepEqual(back.lanes.map((l) => l.name), [...TRACK_NAMES, 'Capa vieja']);
  assert.equal(back.lanes[1].id, 'b');
  assert.equal(isTrackLane(back.lanes[4]), false);
  const few = normalizeProject({ ...old, lanes: [{ id: 'a', name: 'Pista 1' }] });
  assert.equal(few.lanes.length, 4);
});

test('session cells follow sources and lanes; takes become clips', async () => {
  const { setCell, cellOf } = await import('../src/model/project.js');
  const { writeTakes } = await import('../src/audio/session.js');
  const { p, src } = setup();
  setCell(p, p.lanes[1].id, 5, src.id);                        // rows are the sections A–D: no row 6
  assert.equal(cellOf(p, p.lanes[1].id, 5), null);
  setCell(p, p.lanes[1].id, 3, src.id);
  assert.equal(p.scenes, 4);
  const back = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.equal(cellOf(back, p.lanes[1].id, 3), src.id);
  // played 2.9 bars from bar 1, joined the loop 0.5 s in (a 1-bar loop at 120 BPM = 2 s)
  const n = writeTakes(p, [{ laneId: p.lanes[0].id, srcId: src.id, startBar: 1, endBar: 3.9, offset: 0.5 }], 4);
  assert.equal(n, 1);
  const c = p.clips.at(-1);
  assert.deepEqual([c.start, c.length, c.offset], [5, 3, 0.25]);
  removeSource(p, src.id);
  assert.equal(cellOf(p, p.lanes[1].id, 3), null);
});
