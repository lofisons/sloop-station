#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Checks SLOOP Station's protocol code against the real SLOOP firmware running in the fm1-emu emulator (headless):
// sends a script of requests over the emulated USB, parses the replies with src/protocol/*.js and compares the
// device's own DESC with the tables SLOOP Station ships. No FM-1 needed.
//
//   node tools/emu-check.mjs --emu path/to/fm1-live --fwsc path/to/sloop.fwsc
//
// fm1-live: https://github.com/joakimeriksson/fm1-emu (cargo build --release -p fm1-live)
// sloop.fwsc: https://github.com/isod89/sloop-fm1 (docs/firmware/)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CMD, LIVE_OP, frame, parseFrame, parseInfo, parseDesc, parseDump, parseTrack, parseTrackDump, parseTrackStep,
  parseDrumStep, drumStepArgs, parseLive, encV14, decV14, stepBytes,
} from '../src/protocol/sysex.js';
import { TRACK_PARAMS, GLOBAL_PARAMS, P, G, TABLE_P_COUNT } from '../src/protocol/params.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : process.env[`SLOOP_STATION_${n.toUpperCase()}`]; };
const EMU = opt('emu');
const FWSC = opt('fwsc');
if (!EMU || !FWSC || !existsSync(EMU) || !existsSync(FWSC)) {
  console.error('usage: node tools/emu-check.mjs --emu path/to/fm1-live --fwsc path/to/sloop.fwsc');
  process.exit(2);
}

// ---- the script: one request every GAP ms (the device holds one SysEx frame at a time) ----
const GAP = 25;
let t = 2500;                                   // after the boot
const sends = [];
const expect = [];                              // [cmd, label, check(args)]
function req(cmd, a, label, check) {
  sends.push(`${t}:${Buffer.from(frame(cmd, a)).toString('hex')}`);
  expect.push({ at: t, cmd, label, check });
  t += GAP;
}
function raw(bytes) { sends.push(`${t}:${Buffer.from(bytes).toString('hex')}`); t += GAP; }

const results = [];
const ok = (name, cond, detail = '') => results.push({ name, ok: !!cond, detail });

let info;
req(CMD.INFO, [], 'INFO', (a) => {
  info = parseInfo(a);
  ok('INFO parses', info.version.startsWith('FELUCCA'), info.version);
  ok(`layout matches the tables (P_COUNT ${info.pCount}, P_E0 ${info.pE0}, G_COUNT ${info.gCount})`,
    info.pCount === TABLE_P_COUNT && info.pE0 === TRACK_PARAMS.length && info.gCount === GLOBAL_PARAMS.length);
  ok(`4 tracks, protocol ${info.proto} (LIVE needs 12)`, info.nTrk === 4 && info.proto >= 12);
});
req(CMD.WATCH, [3], 'WATCH 3', (a) => ok('WATCH 3 → v4 pushes', a[0] === 3, `reply ${a[0]}`));
req(CMD.TRACK, [], 'TRACK', (a) => { const tr = parseTrack(a); ok('TRACK parses', tr.tracks.length === 4, JSON.stringify(tr.tracks.map((x) => x.engine))); });
for (let k = 0; k < 4; k++) req(CMD.TRACK_DUMP, [k], `TRACK_DUMP ${k}`, (a) => { const d = parseTrackDump(a, 71); ok(`TRACK_DUMP ${k}`, d.track === k && d.p.length === 71); });
req(CMD.DUMP, [], 'DUMP', (a) => { const d = parseDump(a, 71, 50); ok('DUMP: 71 + 50 values', d.p.length === 71 && d.g.length === 50, `BPM ${d.g[G.BPM]}`); });
// the device's own descriptors vs the shipped tables
for (let id = 0; id < TRACK_PARAMS.length; id++) {
  req(CMD.DESC, [0, id], `DESC 0 ${id}`, (a) => {
    const d = parseDesc(a), m = TRACK_PARAMS[id];
    ok(`DESC P ${id} ${m.key}`, d.label === m.label && d.min === m.min && d.max === m.max && d.fmt === m.fmt, `${d.label} ${d.fmt} ${d.min}..${d.max} vs ${m.label} ${m.fmt} ${m.min}..${m.max}`);
  });
}
for (let id = 0; id < GLOBAL_PARAMS.length; id++) {
  req(CMD.DESC, [1, id], `DESC 1 ${id}`, (a) => {
    const d = parseDesc(a), m = GLOBAL_PARAMS[id];
    ok(`DESC G ${id} ${m.key}`, d.label === m.label && d.min === m.min && d.max === m.max, `${d.label} ${d.min}..${d.max} vs ${m.label} ${m.min}..${m.max}`);
  });
}
for (let k = 0; k < 8; k++) req(CMD.DESC, [0, 63 + k], `DESC E${k}`, (a) => { const d = parseDesc(a); ok(`DESC engine E${k + 1} = ${d.label}`, d.label.length > 0); });
// writes
req(CMD.SET, [1, G.BPM, ...encV14(123)], 'SET BPM', (a) => ok('SET BPM 123', decV14(a[2], a[3]) === 123));
req(CMD.SET, [1, G.BPM, ...encV14(999)], 'SET BPM clamp', (a) => ok('SET clamps (BPM 999 → 240)', decV14(a[2], a[3]) === 240));
req(CMD.SET, [1, G.BPM, ...encV14(100)], 'SET BPM 100', () => {});
req(CMD.TRACK_PARAM, [2, P.PAN, ...encV14(-20)], 'TRACK_PARAM', (a) => ok('TRACK_PARAM pan T3 = -20', a[0] === 2 && a[1] === P.PAN && decV14(a[2], a[3]) === -20));
req(CMD.TRACK_MIX, [1, ...encV14(80), 0], 'TRACK_MIX', (a) => ok('TRACK_MIX T2 level 80', decV14(a[1], a[2]) === 80 && a[3] === 0));
req(CMD.TRACK_STEP, [0, 3, ...stepBytes({ notes: [60, 64, 67], time: 0, flags: 0, vel: 100, lvl: 0, rat: 0 })], 'TRACK_STEP set', (a) => {
  const s = parseTrackStep(a);
  ok('TRACK_STEP writes a chord', s.step.n === 3 && s.step.notes.join() === '60,64,67', JSON.stringify(s.step));
});
req(CMD.TRACK_STEP, [0, 3], 'TRACK_STEP get', (a) => { const s = parseTrackStep(a); ok('TRACK_STEP reads it back', s.step.notes.join() === '60,64,67'); });
const lanes = Array.from({ length: 16 }, (_, l) => ({ on: l === 0 || l === 13 || l === 15, level: l === 15 ? 3 : 1, ratchet: l === 13 ? 2 : 0 }));
req(CMD.DRUM_STEP, drumStepArgs(5, lanes), 'DRUM_STEP set', (a) => {
  const d = parseDrumStep(a);
  ok('DRUM_STEP lanes, levels, ratchets', d.lanes[0].on && d.lanes[13].ratchet === 2 && d.lanes[15].level === 3 && !d.lanes[1].on, JSON.stringify(d.lanes.filter((x) => x.on)));
});
req(CMD.LIVE, [LIVE_OP.STATE], 'LIVE', (a) => {
  const st = parseLive(a);
  ok('LIVE state parses', st.bpm === 100 && st.tracks.length === 4, `playing ${st.playing}, bpm ${st.bpm}, lens ${st.tracks.map((x) => x.len)}`);
});
req(CMD.SET, [1, G.CLKOUT, ...encV14(1)], 'CLOCK OUT', (a) => ok('SET CLOCK OUT = 1', decV14(a[2], a[3]) === 1));
req(CMD.LIVE, [LIVE_OP.PLAY, 0], 'LIVE stop', (a) => ok('LIVE PLAY 0 (stop) answers', parseLive(a).op === 1));
t += 200;
const playAt = t;
req(CMD.LIVE, [LIVE_OP.PLAY, 1], 'LIVE play', () => {});
t += 600;
req(CMD.LIVE, [LIVE_OP.STATE], 'LIVE playing', (a) => ok('transport runs after LIVE PLAY 1', parseLive(a).playing));
req(CMD.LIVE, [LIVE_OP.LAYER_KEY, 6, 1, 1], 'mute T2 down', () => {});
req(CMD.LIVE, [LIVE_OP.LAYER_KEY, 6, 1, 0], 'mute T2 up', (a) => ok('GLO key 2 mutes T2', (parseLive(a).mutes & 2) === 2, `mutes ${parseLive(a).mutes}`));
raw([0x90 | 0, 60, 100]);
raw([0x80 | 0, 60, 0]);
req(CMD.PING, [], 'PING', (a) => ok('PING', a[0] === 0));
const END = t + 300;

// ---- run ----
const dir = mkdtempSync(join(tmpdir(), 'sloop-station-emu-'));
const script = join(dir, 'send.txt');
writeFileSync(script, sends.join(';'));
const wav = join(dir, 'usb.raw');
const run = spawnSync(EMU, ['--fwsc', FWSC, '--usb', '--shot', String(END), '--midi', 'none', '--lcd-only'], {
  cwd: dir, env: { ...process.env, FM1_USB_SEND: `@${script}`, FM1_USB_WAV: wav }, encoding: 'utf8', maxBuffer: 64 << 20,
});
const out = `${run.stdout}\n${run.stderr}`;

// replies: "[  2504 ms] usb in:  f0 7d …"; one USB-MIDI packet may hold several messages
const ins = [];
for (const line of out.split('\n')) {
  const m = line.match(/\[\s*(\d+) ms\] usb in:\s+([0-9a-f ]+)/);
  if (m) ins.push({ ms: Number(m[1]), bytes: m[2].trim().split(/\s+/).map((x) => parseInt(x, 16)) });
}
const frames = [];
const realtime = [];
for (const { ms, bytes } of ins) {
  let cur = null;
  for (const b of bytes) {
    if (b >= 0xf8) { realtime.push({ ms, b }); continue; }
    if (b === 0xf0) cur = [b];
    else if (cur) { cur.push(b); if (b === 0xf7) { frames.push({ ms, f: parseFrame(Uint8Array.from(cur)) }); cur = null; } }
  }
}
const pending = [...expect];
for (const { ms, f } of frames) {
  if (!f) continue;
  const i = pending.findIndex((e) => e.cmd === f.cmd && e.at <= ms);
  if (i < 0) continue;
  const [e] = pending.splice(i, 1);
  try { e.check(f.args); } catch (err) { ok(e.label, false, err.message); }
}
for (const e of pending) ok(`${e.label}: a reply`, false, 'no reply');

const ticks = realtime.filter((x) => x.b === 0xf8 && x.ms > playAt);
const starts = realtime.filter((x) => x.b === 0xfa);
ok('CLOCK OUT: START and clock ticks arrive', starts.length >= 1 && ticks.length > 10, `${starts.length} START, ${ticks.length} ticks`);
if (ticks.length > 30) {
  const span = ticks[ticks.length - 1].ms - ticks[0].ms;
  const bpm = (60000 * (ticks.length - 1)) / span / 24;
  ok(`clock tempo ≈ 100 BPM (${bpm.toFixed(1)})`, Math.abs(bpm - 100) < 3);
}
if (existsSync(wav)) {
  const buf = readFileSync(wav);
  let peak = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(i)));
  ok('USB audio records (not silent)', statSync(wav).size > 1000 && peak > 100, `${buf.length} bytes, peak ${peak}`);
}

let fails = 0;
for (const r of results) {
  if (!r.ok) fails++;
  if (!r.ok || args.includes('-v')) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
}
console.log(`${results.length - fails}/${results.length} checks passed against ${info?.version || 'the emulator'}`);
if (run.status !== 0) console.log(`emulator exit ${run.status}: ${out.split('\n').slice(-5).join('\n')}`);
process.exit(fails ? 1 : 0);
