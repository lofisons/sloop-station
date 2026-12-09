import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SloopDevice } from '../src/protocol/device.js';
import { MockSloop } from '../src/protocol/mock.js';
import { P, G } from '../src/protocol/params.js';
import { SCOPE, LAYER } from '../src/protocol/sysex.js';
import { sleep } from '../src/util/emitter.js';

async function setup() {
  let t = 0;
  const mock = new MockSloop({ replyDelayMs: 0, now: () => t });
  const dev = new SloopDevice(mock.port, { timeoutMs: 100, pingMs: 60_000, liveMs: 60_000, trackPollMs: 60_000 });
  await dev.connect();
  return { mock, dev, setTime: (x) => { t = x; } };
}

test('connect reads info, tracks and parameters', async () => {
  const { dev } = await setup();
  assert.equal(dev.info.nTrk, 4);
  assert.equal(dev.info.proto, 12);
  assert.equal(dev.watchV4, true);
  assert.equal(dev.tracks.length, 4);
  assert.equal(dev.g[G.BPM], 90);
  assert.equal(dev.descOf(SCOPE.GLOBAL, G.BPM).label, 'BPM');
  assert.equal(dev.descOf(SCOPE.TRACK, dev.info.pE0).label, 'SHAPE');
  assert.equal(dev.engineName(3), 'DRUMS');
  dev.disconnect();
});

test('app → device: knobs, mix, selection', async () => {
  const { dev, mock } = await setup();
  assert.equal(await dev.setGlobal(G.BPM, 300), 240);   // clamped by the device
  assert.equal(mock.g[G.BPM], 240);
  await dev.setParam(0, P.REV, 77);
  assert.equal(mock.tracks[0].p[P.REV], 77);
  await dev.setParam(2, P.PAN, -20);                     // not selected: TRACK_PARAM
  assert.equal(mock.tracks[2].p[P.PAN], -20);
  await dev.setMix(3, { level: 64, mute: true });
  assert.equal(mock.g[G.DRLVL], 64);
  assert.equal(mock.tracks[3].p[P.MUTE], 1);
  await dev.selectTrack(3);
  assert.equal(mock.sel, 3);
  assert.equal(dev.descOf(SCOPE.TRACK, dev.info.pE0).label, 'KIT');
  dev.disconnect();
});

test('device → app: pushes', async () => {
  const { dev, mock } = await setup();
  const seen = [];
  dev.on('param', (e) => seen.push(e));
  mock.devTurn(SCOPE.TRACK, P.DLY, 99);
  mock.devTurn(SCOPE.GLOBAL, G.BPM, 101);
  mock.devTurnTrack(2, P.LEVEL, 33);
  await sleep(5);
  assert.equal(dev.tracks[0].p[P.DLY], 99);
  assert.equal(dev.g[G.BPM], 101);
  assert.equal(dev.tracks[2].level, 33);
  assert.equal(seen.length, 3);

  const reloads = [];
  dev.on('reload', (e) => reloads.push(e));
  mock.devSelect(1);
  await sleep(10);
  assert.equal(dev.sel, 1);
  assert.equal(reloads.length, 1);

  const steps = [];
  dev.on('step', (e) => steps.push(e));
  mock.devStepEdit(4, { n: 1, notes: [60], time: 0, flags: 0, vel: 100, lvl: 0, rat: 0 });
  await sleep(5);
  assert.deepEqual(steps, [{ track: 1, index: 4 }]);
  dev.disconnect();
});

test('steps: synth and drums', async () => {
  const { dev, mock } = await setup();
  const s = await dev.readStep(0, 0);
  assert.deepEqual(s.notes, [36]);
  await dev.writeStep(2, 5, { notes: [60, 67], time: 0, flags: 0, vel: 90, lvl: 0, rat: 0 });
  assert.deepEqual(mock.tracks[2].steps[5].notes, [60, 67]);
  const lanes = await dev.readDrumStep(0);
  assert.equal(lanes[0].on, true);
  lanes[13] = { on: true, level: 2, ratchet: 1 };
  const back = await dev.writeDrumStep(0, lanes);
  assert.deepEqual(back[13], { on: true, level: 2, ratchet: 1 });
  dev.disconnect();
});

test('LIVE: transport, mutes, sections', async () => {
  const { dev, mock } = await setup();
  let st = await dev.play(1);
  assert.equal(st.playing, true);
  assert.equal(mock.playing, true);
  st = await dev.layerTap(LAYER.GLO, 1);
  assert.equal(st.mutes & 2, 2);
  assert.equal(dev.tracks[1].mute, true);
  st = await dev.layerTap(LAYER.SAVE, 4);       // store section A
  assert.equal(st.sectionsStored & 1, 1);
  st = await dev.play(0);
  assert.equal(st.playing, false);
  dev.disconnect();
});

test('knob drags coalesce', async () => {
  const mock = new MockSloop({ replyDelayMs: 3 });
  const dev = new SloopDevice(mock.port, { timeoutMs: 200, pingMs: 60_000, liveMs: 60_000, trackPollMs: 60_000 });
  await dev.connect();
  const sent = [];
  const orig = mock.port.send;
  const port = dev.port;
  dev.port = { send: (d) => { sent.push(d); port.send(d); }, listen: port.listen };
  const all = [];
  for (let v = 0; v < 40; v++) all.push(dev.setParam(0, P.CHOR, v));
  const res = await Promise.all(all);
  assert.equal(res.at(-1), 39);
  assert.ok(sent.length < 10, `sent ${sent.length} frames for 40 moves`);
  assert.equal(mock.tracks[0].p[P.CHOR], 39);
  void orig;
  dev.disconnect();
});

test('a silent device times out and is reported lost', async () => {
  const dev = new SloopDevice({ send() {}, listen: () => () => {} }, { timeoutMs: 20 });
  await assert.rejects(dev.connect());
});

test('song order: read from the FM-1, written back, refused while it plays another order', async () => {
  const { dev, mock } = await setup();
  const song = await dev.readSong();
  assert.deepEqual(song.entries.map((e) => e.section), [0, 1, 2, 3]);
  assert.equal(song.stored[0], true);
  const next = { loop: true, entries: [{ section: 0, bars: 8 }, { section: 1, bars: 2 }] };
  assert.equal(await dev.writeSong(next), 'ok');
  const back = await dev.readSong();
  assert.deepEqual({ loop: back.loop, entries: back.entries }, next);
  await assert.rejects(dev.writeSong({ loop: false, entries: [] }));
  mock.playing = true;
  assert.equal(await dev.writeSong({ loop: false, entries: [{ section: 2, bars: 4 }] }), 'playing');
  dev.disconnect();
});

test('notes both ways: the app plays the selected track, the FM-1’s keys come back', async () => {
  const { dev, mock } = await setup();
  const heard = [];
  mock.onNoteIn = (t, n, v) => heard.push([t, n, v]);
  assert.equal(dev.note(0, 60, 100), true);
  dev.note(0, 60, 0);
  await sleep(5);
  assert.deepEqual(heard, [[0, 60, 100], [0, 60, 0]]);
  const got = [];
  dev.on('note', (e) => got.push([e.track, e.note, e.vel]));
  mock.devKey(64, true);
  await sleep(5);
  assert.deepEqual(got, [[dev.sel, 64, 100]]);
  assert.ok(dev.heldOn(dev.sel).has(64));
  mock.devKey(64, false);
  await sleep(5);
  assert.ok(!dev.heldOn(dev.sel).has(64));
  dev.disconnect();
});

test('sound check: why the FM-1 would not sound the app’s notes', async () => {
  const { dev } = await setup();
  assert.deepEqual(dev.soundCheck(0), []);
  dev.g[G.ROUTE] = 1;
  assert.deepEqual(dev.soundCheck(0), ['in-clock']);
  dev.g[G.ROUTE] = 3;                                    // CH 2 only
  assert.deepEqual(dev.soundCheck(0), ['in-channel']);
  assert.deepEqual(dev.soundCheck(1), []);
  dev.g[G.ROUTE] = 0;
  dev.g[G.SYNC] = 1;
  assert.ok(dev.soundCheck(0).includes('sync-external'));
  dev.disconnect();
});
