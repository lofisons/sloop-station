import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encV14, decV14, pack7, unpack7, frame, parseFrame, encU7n, decU7n, parseDrumStep, drumStepArgs, parseLive,
  liveStateBytes, stepBytes, readStep, Reader, CMD,
} from '../src/protocol/sysex.js';
import { buildPages, formatValue, patternBars, P, G } from '../src/protocol/params.js';
import { FMT } from '../src/protocol/sysex.js';

test('v14 round trip and range', () => {
  for (const v of [-8192, -1, 0, 1, 90, 127, 8191]) assert.equal(decV14(...encV14(v)), v);
  assert.deepEqual(encV14(0), [0, 64]);
  assert.equal(decV14(...encV14(99999)), 8191);
});

test('pack7 round trip', () => {
  const data = Array.from({ length: 300 }, (_, i) => (i * 37) & 255);
  const packed = pack7(data);
  assert.ok(packed.every((b) => b < 128));
  assert.deepEqual(unpack7(packed), data);
  assert.equal(pack7(new Array(16).fill(255)).length, 19);   // FILL_GET: 16 bytes are 19 on the wire
});

test('u7n', () => {
  assert.equal(decU7n(encU7n(0xffff, 3)), 0xffff);
  assert.equal(decU7n(encU7n(2 ** 32 - 1, 5)), 2 ** 32 - 1);
});

test('frames', () => {
  const f = frame(CMD.SET, [1, 0, ...encV14(120)]);
  assert.deepEqual(Array.from(f.slice(0, 5)), [0xf0, 0x7d, 0x46, 0x4c, 3]);
  assert.equal(f[f.length - 1], 0xf7);
  assert.deepEqual(parseFrame(f), { cmd: 3, args: [1, 0, ...encV14(120)] });
  assert.equal(parseFrame(Uint8Array.from([0xf0, 0x43, 0, 0, 0xf7])), null);
  assert.throws(() => frame(3, [200]));
});

test('drum step encode/decode', () => {
  const lanes = Array.from({ length: 16 }, (_, l) => ({ on: l % 3 === 0, level: l % 4, ratchet: (l >> 1) % 4 }));
  const got = parseDrumStep(drumStepArgs(5, lanes));
  assert.equal(got.index, 5);
  got.lanes.forEach((ln, l) => {
    assert.equal(ln.on, lanes[l].on);
    if (ln.on) { assert.equal(ln.level, lanes[l].level); assert.equal(ln.ratchet, lanes[l].ratchet); }
  });
  // lane 15 at level 3 uses bit 31: no sign trouble
  const hi = parseDrumStep(drumStepArgs(0, Array.from({ length: 16 }, (_, l) => ({ on: l === 15, level: 3, ratchet: 3 }))));
  assert.deepEqual(hi.lanes[15], { on: true, level: 3, ratchet: 3 });
});

test('synth step bytes keep level/ratchet top bits', () => {
  const s = { notes: [60, 64, 67], time: 0, flags: 1, vel: 100, lvl: 0b11000011, rat: 0b10000001 };
  const back = readStep(new Reader(stepBytes(s)));
  assert.equal(back.n, 3);
  assert.deepEqual(back.notes, [60, 64, 67]);
  assert.equal(back.lvl, s.lvl);
  assert.equal(back.rat, s.rat);
});

test('LIVE state parse', () => {
  const s = {
    playing: true, bpm: 93, section: 1, sectionNext: -1, mutes: 0b0100, solos: 0, recTracks: 1, sel: 2, fx: -1,
    sectionsStored: 0b11, tracks: [{ step: 3, len: 16, meter: 100 }, { step: 0, len: 32, meter: 0 }, { step: 7, len: 8, meter: 90 }, { step: 15, len: 16, meter: 110 }],
  };
  const st = parseLive([0, ...liveStateBytes(s)]);
  assert.equal(st.playing, true);
  assert.equal(st.bpm, 93);
  assert.equal(st.section, 1);
  assert.equal(st.sectionNext, -1);
  assert.equal(st.sel, 2);
  assert.equal(st.mutes, 4);
  assert.equal(st.tracks.length, 4);
  assert.equal(st.tracks[1].len, 32);
  assert.equal(st.tracks[3].step, 15);
  assert.equal(st.drumTw.length, 16);
});

test('pages for a SLOOP 2.6+ device and an older one', () => {
  const pages = buildPages({ pCount: 71, pE0: 63, gCount: 50 });
  const env = pages.find((p) => p.title === 'ENV');
  assert.deepEqual(env.ids, [P.ATK, P.DEC, P.SUS, P.REL]);
  assert.deepEqual(pages.find((p) => p.title === 'EDIT 2').ids, [67, 68, 69, 70]);
  assert.equal(pages.find((p) => p.title === 'GLOBAL').ids[0], G.BPM);
  const drum = buildPages({ pCount: 71, pE0: 63, gCount: 50 }, { drum: true });
  assert.equal(drum[0].title, 'KIT');
  assert.ok(!drum.some((p) => p.title === 'ENV'));
  const old = buildPages({ pCount: 61, pE0: 53, gCount: 33 });
  assert.equal(old.filter((p) => !p.global).length, Math.ceil(61 / 4));
});

test('value formatting', () => {
  assert.equal(formatValue({ fmt: FMT.SWING, min: 0, max: 100 }, 100), '75%');
  assert.equal(formatValue({ fmt: FMT.FILT, min: -64, max: 63 }, 0), 'OFF');
  assert.equal(formatValue({ fmt: FMT.FILT, min: -64, max: 63 }, -64), 'LP 100%');
  assert.equal(formatValue({ fmt: FMT.ENUM, min: 0, max: 1, names: ['OFF', 'ON'] }, 1), 'ON');
  assert.equal(formatValue({ fmt: FMT.PCT, min: 0, max: 127 }, 127), '100%');
});

test('pattern bars', () => {
  assert.equal(patternBars(16, 2), 1);
  assert.equal(patternBars(32, 2), 2);
  assert.equal(patternBars(64, 2), 4);
  assert.equal(patternBars(16, 1), 2);   // 1/8
  assert.equal(patternBars(12, 2), 1);
});
