// SPDX-License-Identifier: GPL-3.0-only
// The numbers behind the keyboard and the pads: a note's name, how hard a key or a pad is struck, which computer key plays what.

const NAMES = ["c", "c#", "d", "d#", "e", "f", "f#", "g", "g#", "a", "a#", "b"];
const SPOKEN = ["C", "C sharp", "D", "D sharp", "E", "F", "F sharp", "G", "G sharp", "A", "A sharp", "B"];

const pc = (p) => ((Math.round(p) % 12) + 12) % 12;
const octaveOf = (p) => Math.floor(Math.round(p) / 12) - 1;

export const noteName = (pitch) => `${NAMES[pc(pitch)]}${octaveOf(pitch)}`;

export const noteSpoken = (pitch) => `${SPOKEN[pc(pitch)]} ${octaveOf(pitch)}`;

export function scaleMark(pitch, scale) {
  if (!scale) return 0;
  const rel = pc(pitch - scale.root);
  if (rel === 0) return 2;
  for (const i of scale.intervals) if (pc(i) === rel) return 1;
  return 0;
}

export const markDots = (mark) => (mark === 2 ? "··" : mark === 1 ? "·" : "");

export const isNamed = (pitch, scale) => pc(pitch) === 0 || scaleMark(pitch, scale) === 2;

export function strike(share, soft = 0.5) {
  const s = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 1;
  return Math.round((soft + (1 - soft) * s) * 1000) / 1000;
}

export const VELOCITY = 0.85;

export const PIANO_ROW = "awsedftgyhujkolp;";

export const pianoKey = (key) => PIANO_ROW.indexOf(key.toLowerCase());

export const PAD_ROWS = ["zxcvbnm,", "asdfghjk", "qwertyui", "12345678"];

export function padKey(key, columns, count, from = "bottom") {
  const k = key.toLowerCase();
  const r = PAD_ROWS.findIndex((row) => row.includes(k));
  if (r < 0) return -1;
  const c = PAD_ROWS[r].indexOf(k);
  const rows = Math.ceil(count / columns);
  if (c >= columns || r >= rows) return -1;
  const i = (from === "bottom" ? r : rows - 1 - r) * columns + c;
  return i < count ? i : -1;
}

export function padCell(i, columns, count, from = "bottom") {
  const rows = Math.ceil(count / columns);
  const r = Math.floor(i / columns);
  return { row: from === "bottom" ? rows - r : r + 1, column: (i % columns) + 1 };
}
