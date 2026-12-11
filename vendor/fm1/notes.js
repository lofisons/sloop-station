// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// Notes as a song writes them (a pitch, a beat, a length) turned into MIDI
// bytes at the audio frame each is heard, for the FM-1's MIDI IN jack.
const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** A MIDI note number from a number or a name (C4 is 60, sharps # and flats b). */
export function noteNumber(n) {
    if (typeof n === "number")
        return Number.isInteger(n) && n >= 0 && n <= 127 ? n : undefined;
    const m = /^\s*([a-gA-G])([#b]?)(-?\d)\s*$/.exec(n);
    if (!m)
        return undefined;
    const v = NAMES[m[1].toLowerCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12;
    return v >= 0 && v <= 127 ? v : undefined;
}
/** The bytes of `notes` at their frames, note-offs first at a shared frame. Throws, saying why, on a note it cannot play. */
export function schedule(notes, { bpm, rate, channel = 1 }) {
    if (!(bpm > 0))
        throw new RangeError(`a tempo of ${bpm} plays nothing: give beats per minute above 0`);
    const ch = Math.min(16, Math.max(1, Math.round(channel))) - 1;
    const at = (beat) => Math.round((beat * 60 * rate) / bpm);
    const out = [];
    for (const n of notes) {
        const pitch = noteNumber(n.note);
        if (pitch === undefined)
            throw new RangeError(`${n.note} is not a note: give a MIDI number 0 to 127 or a name like C4`);
        if (!(n.beat >= 0))
            throw new RangeError(`a note at beat ${n.beat} is before the start`);
        if (!(n.length > 0))
            throw new RangeError(`a note of length ${n.length} is not heard: give beats above 0`);
        const velocity = Math.min(127, Math.max(1, Math.round(n.velocity ?? 100)));
        out.push({ frame: at(n.beat), bytes: [0x90 | ch, pitch, velocity], off: false });
        out.push({ frame: at(n.beat + n.length), bytes: [0x80 | ch, pitch, 0], off: true });
    }
    out.sort((a, b) => a.frame - b.frame || Number(b.off) - Number(a.off));
    return out.map(({ frame, bytes }) => ({ frame, bytes }));
}
/** Where the last note ends, in seconds, or `atLeast` when that is longer. */
export function songSeconds(notes, bpm, atLeast = 0) {
    const end = notes.reduce((e, n) => Math.max(e, n.beat + n.length), 0);
    return Math.max(atLeast, (end * 60) / bpm);
}
/** The same notes on the panel's keys (matrix ids), for a firmware that reads its keys and not MIDI; `keyOf` says a note's key or undefined. */
export function scheduleKeys(notes, { bpm, rate, keyOf }) {
    return schedule(notes, { bpm, rate }).map((e) => {
        const key = keyOf(e.bytes[1]);
        if (key === undefined)
            throw new RangeError(`note ${e.bytes[1]} has no key on the panel`);
        return { frame: e.frame, key, down: (e.bytes[0] & 0xf0) === 0x90 };
    });
}
