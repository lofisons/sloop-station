// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
/** The rate the firmwares' I2S runs at, and the emulator hands out. */
export const AUDIO_RATE = 44100;
/** The JIT's host side (web/jit.js): a hot block's module compiled here and put in the emulator's table. */
function jitImports(exports) {
    let next;
    return {
        fm1_jit_compile(ptr, len, hRead, hWrite, hOp) {
            try {
                const x = exports();
                const table = x.__indirect_function_table;
                const bytes = new Uint8Array(x.memory.buffer, ptr, len).slice();
                const env = { memory: x.memory, h_read: table.get(hRead), h_write: table.get(hWrite), h_op: table.get(hOp) };
                const run = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env }).exports.run;
                if (next === undefined || next >= table.length) {
                    next = table.length;
                    table.grow(256);
                }
                const slot = next++;
                table.set(slot, run);
                return slot;
            }
            catch {
                return 0;
            }
        },
    };
}
/** A fresh emulator from the wasm build, its hot code compiled to WebAssembly unless `jit` is false. */
export async function instantiate(wasm, { jit = true } = {}) {
    const made = {};
    const imports = { env: jit ? jitImports(() => made.x) : { fm1_jit_compile: () => 0 } };
    const instance = wasm instanceof WebAssembly.Module ? await WebAssembly.instantiate(wasm, imports) : (await WebAssembly.instantiate(wasm, imports)).instance;
    const x = (made.x = instance.exports);
    x.fm1_jit?.(jit ? 1 : 0, 0);
    return x;
}
const copyIn = (x, bytes) => {
    const p = x.fm1_alloc(bytes.byteLength);
    new Uint8Array(x.memory.buffer, p, bytes.byteLength).set(bytes);
    return p;
};
/** Boot a firmware's update package (.fwsc) at `mhz`, with saved flash sectors over it (records of a 4-byte offset and 4 KiB). */
export function bootPackage(x, pkg, { mhz = 240, sectors } = {}) {
    if (x.fm1_boot_fwsc(copyIn(x, pkg), pkg.byteLength, 0, 0, mhz) !== 0)
        throw new Error("not an FM-1 update package: open a .fwsc made for the FM-1");
    if (sectors?.byteLength && x.fm1_flash_restore(copyIn(x, sectors), sectors.byteLength) !== 0)
        throw new Error("the saved flash does not fit this firmware");
}
export function renderOffline(x, o) {
    const quantum = Math.min(1024, Math.max(16, o.quantum ?? 512));
    const mhz = o.mhz ?? 240;
    const budget = o.budget ?? mhz * 1e6 * 0.02;
    const frames = Math.max(0, Math.round(o.seconds * AUDIO_RATE));
    const left = new Float32Array(frames), right = new Float32Array(frames);
    // a call that makes no audio still runs `budget` cycles of emulated time, at most
    const callsIn = (seconds) => Math.max(1, Math.ceil((seconds * mhz * 1e6) / budget));
    const take = (n, into) => {
        const have = x.fm1_render(n, budget);
        if (into && have > 0) {
            const l = new Float32Array(x.memory.buffer, x.fm1_out_l(), have), r = new Float32Array(x.memory.buffer, x.fm1_out_r(), have);
            const room = Math.min(have, frames - into.at);
            left.set(l.subarray(0, room), into.at);
            right.set(r.subarray(0, room), into.at);
            into.at += room;
        }
        return have;
    };
    // the firmware boots until it first sounds
    let have = 0;
    for (let calls = callsIn(o.bootSeconds ?? 20); have === 0; calls--) {
        if (calls <= 0 || x.fm1_halted())
            throw new Error(`the firmware made no sound in ${o.bootSeconds ?? 20} s of its own time: is it one that plays on its own, or does it wait for a key?`);
        have = take(quantum);
    }
    for (let warm = have, need = Math.round((o.warmup ?? 1) * AUDIO_RATE); warm < need;) {
        const got = take(quantum);
        if (got === 0 && x.fm1_halted())
            throw new Error("the firmware stopped while it warmed up");
        warm += got || quantum;
    }
    // the song: each event in at the quantum it falls in, before that quantum is rendered
    const at = { at: 0 };
    let next = 0, silent = 0;
    const stall = callsIn(o.stallSeconds ?? 2);
    while (at.at < frames) {
        while (next < o.events.length && o.events[next].frame <= at.at)
            for (const b of o.events[next++].bytes)
                x.fm1_midi(b);
        const upTo = next < o.events.length ? Math.max(1, o.events[next].frame - at.at) : quantum;
        const got = take(Math.min(quantum, upTo, frames - at.at), at);
        if (got > 0)
            silent = 0;
        else if (++silent >= stall || x.fm1_halted())
            break;
        o.onProgress?.(at.at / frames);
    }
    o.onProgress?.(1);
    return { rate: AUDIO_RATE, left, right };
}
