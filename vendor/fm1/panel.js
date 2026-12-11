// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The FM-1's front panel as data: what a person, a page or an agent can
// touch, by the names printed on it, and the matrix ids the emulator takes
// (crates/fm1-live/src/panel.rs is the panel it draws; these are its ids).
/** Fourteen buttons: the octave pair, then two rows of six. */
export const BUTTONS = [
    { name: "OCT-", id: 0, words: ["octave down", "oct down", "octave-"] },
    { name: "OCT+", id: 1, words: ["octave up", "oct up", "octave+"] },
    { name: "FX", id: 2, words: ["effects", "effect"] },
    { name: "SCL", id: 3, words: ["scale"] },
    { name: "ENV", id: 4, words: ["envelope"] },
    { name: "LFO", id: 5, words: [] },
    { name: "EDIT", id: 6, words: [] },
    { name: "GLO", id: 7, words: ["global"] },
    { name: "HOME", id: 8, words: [] },
    { name: "SAVE", id: 9, words: [] },
    { name: "ARP", id: 10, words: ["arpeggiator"] },
    { name: "SEQ", id: 11, words: ["sequencer"] },
    { name: "PLAY", id: 12, words: ["start", "play/stop"] },
    { name: "REC", id: 13, words: ["record"] },
];
/** Seven endless encoders: matrix encoder numbers as the emulator takes them. */
export const ENCODERS = [
    { name: "SELECT", enc: 0, words: [] },
    { name: "PRESETS", enc: 6, words: ["preset"] },
    { name: "ALGORITHM", enc: 1, words: ["algo"] },
    { name: "KNOB1", enc: 2, words: ["knob 1", "1"] },
    { name: "KNOB2", enc: 3, words: ["knob 2", "2"] },
    { name: "KNOB3", enc: 4, words: ["knob 3", "3"] },
    { name: "KNOB4", enc: 5, words: ["knob 4", "4"] },
];
/** The lowest and highest notes of the 27 keys: F3 and G5. */
export const LOW_NOTE = 53;
export const HIGH_NOTE = 79;
const FIRST_KEY = 14;
const BLACK = new Set([1, 3, 6, 8, 10]);
export const KEYS = Array.from({ length: HIGH_NOTE - LOW_NOTE + 1 }, (_, i) => ({
    id: FIRST_KEY + i,
    note: LOW_NOTE + i,
    black: BLACK.has((LOW_NOTE + i) % 12),
}));
/** The MASTER pot's range, as the emulator takes it. */
export const POT_MAX = 1023;
/** How many LEDs the machine reports: one for each button and key, by matrix id. */
export const LED_COUNT = 41;
const plain = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function buttonOf(name) {
    const said = plain(name);
    return BUTTONS.find((b) => plain(b.name) === said || b.words.includes(said));
}
export function encoderOf(name) {
    const said = plain(name);
    return ENCODERS.find((e) => plain(e.name) === said || e.words.includes(said));
}
export const keyOfNote = (note) => (note >= LOW_NOTE && note <= HIGH_NOTE ? FIRST_KEY + note - LOW_NOTE : undefined);
export const noteOfKey = (id) => LOW_NOTE + id - FIRST_KEY;
/** How lit a button's or key's LED looks, 0..1: a lit LED is on about one tick in eleven, seen as the eye sees it. */
export function ledOf(leds, control) {
    const f = leds?.[control.id] ?? 0;
    return Math.sqrt(Math.min(1, Math.max(0, f / 0.08)));
}
