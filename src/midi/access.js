// SPDX-License-Identifier: GPL-3.0-only
// Web MIDI: finds the FM-1 (SLOOP keeps Felucca's port name, "Felucca"; the emulator's is "Felucca (emu)")
// and wraps an input/output pair as the port SloopDevice talks through.

const NAME_RANK = [/felucca/i, /sloop/i, /fm-?1/i, /m-?vave/i];

export function midiSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

let access = null;
export async function getAccess() {
  if (access) return access;
  access = await navigator.requestMIDIAccess({ sysex: true });
  return access;
}

function rank(name) {
  const i = NAME_RANK.findIndex((re) => re.test(name || ''));
  return i < 0 ? NAME_RANK.length : i;
}

/** In/out pairs by name, the likely FM-1 first. */
export function listPairs(acc) {
  const outs = [...acc.outputs.values()];
  const ins = [...acc.inputs.values()];
  const pairs = outs.map((o) => {
    const base = (o.name || '').replace(/\s*(MIDI\s*)?\d*\s*$/i, '');
    const i = ins.find((x) => x.name === o.name) || ins.find((x) => (x.name || '').startsWith(base)) || null;
    return { id: o.id, name: o.name || o.id, output: o, input: i, likely: rank(o.name) < NAME_RANK.length };
  }).filter((p) => p.input);
  return pairs.sort((a, b) => rank(a.name) - rank(b.name));
}

export function portFromPair(pair) {
  const listeners = new Set();
  pair.input.onmidimessage = (e) => { for (const fn of [...listeners]) fn(e.data, e.timeStamp); };
  return {
    name: pair.name,
    send: (data) => pair.output.send(data),
    listen: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    close: () => { pair.input.onmidimessage = null; listeners.clear(); },
  };
}
