// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The FM-1 playing in a page: the emulator in an AudioWorklet (web/worklet.js,
// the emulator's own), its panel's state as sources a view paints from
// without re-rendering, and its output recorded as it is heard. A host (a
// DAW, a sketchbook) owns one, gives it the two worklets' and the wasm's
// addresses, and boots a firmware's package into it.
import { LCD_SIZE, rgb565 } from "./lcd.js";
import { AUDIO_RATE } from "./offline.js";
import { LED_COUNT, POT_MAX, keyOfNote } from "./panel.js";
const LCD = LCD_SIZE;
function store(first) {
    let now = first;
    const heard = new Set();
    return {
        getSnapshot: () => now,
        subscribe: (on) => (heard.add(on), () => void heard.delete(on)),
        set(next) {
            now = next;
            for (const on of heard)
                on();
        },
    };
}
export class Fm1Device {
    assets;
    context;
    /** What a host connects onward; it goes to the speakers until a host says otherwise. */
    output;
    node = null;
    tapNode = null;
    wasm = null;
    seq = 0;
    pending = new Map();
    recording = null;
    timers = new Set();
    pixels = { width: LCD, height: LCD, data: new Uint8ClampedArray(LCD * LCD * 4) };
    screenStore = store(null);
    stateStore = store({ status: "off", firmware: null, error: null, down: new Set(), master: 900 / POT_MAX, leds: new Float32Array(LED_COUNT) });
    /** The LCD, 240 × 240, in RGBA: lofisounds' Screen takes it as it is. */
    screen = { getSnapshot: this.screenStore.getSnapshot, subscribe: this.screenStore.subscribe };
    /** Whether it plays, what, which buttons are held, the master and the LEDs. */
    state = { getSnapshot: this.stateStore.getSnapshot, subscribe: this.stateStore.subscribe };
    constructor(assets, context) {
        this.assets = assets;
        // the firmwares' I2S runs at 44.1 kHz: the emulator's context does too, whatever the host's
        this.context = context ?? new AudioContext({ sampleRate: AUDIO_RATE, latencyHint: "interactive" });
        this.output = this.context.createGain();
        this.output.connect(this.context.destination);
    }
    patch(change) {
        this.stateStore.set({ ...this.stateStore.getSnapshot(), ...change });
    }
    async ready() {
        if (this.node)
            return this.node;
        const [wasm] = await Promise.all([fetch(this.assets.wasm).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`the emulator could not be fetched (${r.status})`)))), this.context.audioWorklet.addModule(this.assets.worklet), this.context.audioWorklet.addModule(this.assets.tap)]);
        this.wasm = wasm;
        const node = new AudioWorkletNode(this.context, "fm1", { numberOfInputs: 0, outputChannelCount: [2] });
        const tap = new AudioWorkletNode(this.context, "fm1-tap", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        node.connect(tap).connect(this.output);
        node.port.onmessage = (e) => this.heard(e.data);
        tap.port.onmessage = (e) => this.taken(e.data);
        this.node = node;
        this.tapNode = tap;
        return node;
    }
    heard(m) {
        if (m.type === "booted" && m.seq !== undefined) {
            this.pending.get(m.seq)?.resolve();
            this.pending.delete(m.seq);
        }
        else if (m.type === "error") {
            const error = new Error(m.message ?? "the emulator stopped");
            if (m.seq !== undefined && this.pending.has(m.seq)) {
                this.pending.get(m.seq).reject(error);
                this.pending.delete(m.seq);
            }
            if (m.fatal || m.seq === this.seq)
                this.patch({ status: "failed", error: error.message });
        }
        else if (m.type === "frame" && m.seq === this.seq) {
            if (m.lcd) {
                rgb565(m.lcd, this.pixels.data);
                this.screenStore.set({ ...this.pixels });
            }
            if (m.leds)
                this.patch({ leds: m.leds });
        }
    }
    taken(m) {
        const rec = this.recording;
        if (!rec)
            return;
        if (m.l && m.r) {
            rec.l.push(m.l);
            rec.r.push(m.r);
        }
        if (m.done) {
            this.recording = null;
            const n = rec.l.reduce((s, b) => s + b.length, 0);
            const left = new Float32Array(n), right = new Float32Array(n);
            let at = 0;
            rec.l.forEach((b, i) => (left.set(b, at), right.set(rec.r[i], at), (at += b.length)));
            rec.done({ rate: this.context.sampleRate, left, right });
        }
    }
    /** Boot a firmware's update package (.fwsc); `name` is what it is called. */
    async boot(pkg, name, { mhz = 240, sectors } = {}) {
        this.patch({ status: "booting", firmware: name, error: null });
        try {
            const node = await this.ready();
            await this.context.resume();
            const seq = ++this.seq;
            const done = new Promise((resolve, reject) => this.pending.set(seq, { resolve, reject }));
            node.port.postMessage({ type: "boot", seq, wasm: this.wasm.slice(0), package: pkg.slice().buffer, sectors: sectors?.slice().buffer ?? null, syx: null, script: null, mhz, jit: true });
            await done;
            this.post({ type: "pot", value: Math.round(this.stateStore.getSnapshot().master * POT_MAX) });
            this.patch({ status: "on" });
        }
        catch (error) {
            this.patch({ status: "failed", error: error.message });
            throw error;
        }
    }
    post(m) {
        this.node?.port.postMessage(m);
    }
    get on() {
        return this.stateStore.getSnapshot().status === "on";
    }
    /** A button or key by matrix id, down or up. */
    press(id, down) {
        const held = new Set(this.stateStore.getSnapshot().down);
        if (down)
            held.add(id);
        else
            held.delete(id);
        this.patch({ down: held });
        this.post({ type: "key", id, down });
    }
    /** A press of `ms`, as a finger gives it. */
    tap(id, ms = 80) {
        this.press(id, true);
        return this.after(ms).then(() => this.press(id, false));
    }
    turn(enc, clicks) {
        if (clicks)
            this.post({ type: "enc", enc, clicks: Math.round(clicks) });
    }
    /** The MASTER pot, 0..1. */
    setMaster(level) {
        const v = Math.min(1, Math.max(0, level));
        this.patch({ master: v });
        this.post({ type: "pot", value: Math.round(v * POT_MAX) });
    }
    midi(bytes) {
        this.post({ type: "midi", bytes });
    }
    /** A note from a keyboard: on the panel's key when it has one, else by MIDI on `channel`. */
    note(note, on, { velocity = 100, channel = 1, panel = true } = {}) {
        const key = panel ? keyOfNote(note) : undefined;
        if (key !== undefined)
            this.press(key, on);
        else
            this.midi([(on ? 0x90 : 0x80) | ((channel - 1) & 15), note, on ? velocity : 0]);
    }
    after(ms) {
        return new Promise((resolve) => {
            const t = setTimeout(() => (this.timers.delete(t), resolve()), ms);
            this.timers.add(t);
        });
    }
    /** Play MIDI bytes, or the panel's keys, at their frames (at AUDIO_RATE) from now; resolves when the last is sent. */
    play(events) {
        const start = performance.now();
        return Promise.all(events.map((e) => this.after(Math.max(0, (e.frame / AUDIO_RATE) * 1000 - (performance.now() - start))).then(() => ("bytes" in e ? this.midi(e.bytes) : this.press(e.key, e.down))))).then(() => undefined);
    }
    /** Record what it plays while `during` runs, and `tail` seconds after (a release, an echo). */
    async record(during, tail = 0.5) {
        if (!this.on || !this.tapNode)
            throw new Error("the FM-1 is not playing: start a firmware first");
        if (this.recording)
            throw new Error("the FM-1 is already being recorded");
        const tap = this.tapNode;
        const taken = new Promise((done) => (this.recording = { l: [], r: [], done }));
        tap.port.postMessage("start");
        try {
            await during();
            await this.after(tail * 1000);
        }
        finally {
            tap.port.postMessage("stop");
        }
        return taken;
    }
    /** The screen as a PNG data URL (in a page), or null before a firmware draws. */
    screenPng() {
        const f = this.screenStore.getSnapshot();
        if (!f || typeof document === "undefined")
            return null;
        const canvas = document.createElement("canvas");
        canvas.width = f.width;
        canvas.height = f.height;
        const c = canvas.getContext("2d");
        if (!c)
            return null;
        const image = c.createImageData(f.width, f.height);
        image.data.set(f.data);
        c.putImageData(image, 0, 0);
        return canvas.toDataURL("image/png");
    }
    /** The device as tools.ts's host. */
    host() {
        return {
            state: () => this.state.getSnapshot(),
            press: (id, down) => this.press(id, down),
            tap: (id, ms) => this.tap(id, ms),
            turn: (enc, clicks) => this.turn(enc, clicks),
            setMaster: (level) => this.setMaster(level),
            play: (events) => this.play(events),
            record: (during, tail) => this.record(during, tail),
            screen: () => this.screenPng(),
        };
    }
    /** Every held button let go, every note stopped, the timers called off. */
    panic() {
        for (const t of this.timers)
            clearTimeout(t);
        this.timers.clear();
        for (const id of this.stateStore.getSnapshot().down)
            this.press(id, false);
        for (let ch = 0; ch < 16; ch++)
            this.midi([0xb0 | ch, 123, 0]);
    }
    async close() {
        this.panic();
        this.node?.disconnect();
        this.tapNode?.disconnect();
        await this.context.close();
    }
}
