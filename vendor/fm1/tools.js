// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The FM-1 as tools for an agent: what each does in a sentence, its
// arguments' JSON Schema, and one function that runs a call on whatever
// plays the FM-1 (a page's Fm1Device, or a fake in a test). Words are the
// panel's own (PLAY, PRESETS, KNOB1); a call that cannot be done says why
// and what would do. A host offers these as they are (WebMCP, MCP) or folds
// them into its own actions (Bifrost's), and decides where a take goes.
import { BUTTONS, ENCODERS, HIGH_NOTE, LOW_NOTE, buttonOf, encoderOf, keyOfNote, ledOf } from "./panel.js";
import { schedule, scheduleKeys, songSeconds } from "./notes.js";
import { AUDIO_RATE } from "./offline.js";
const NOTE_ITEMS = {
    type: "object",
    properties: {
        note: { type: ["number", "string"], description: "MIDI number (60 is C4) or a name like C4, F#3, Bb2" },
        beat: { type: "number", description: "When it starts, in beats from the first (0)" },
        length: { type: "number", description: "How long it lasts, in beats" },
        velocity: { type: "number", description: "1 to 127; 100 if left out" },
    },
    required: ["note", "beat", "length"],
};
const NOTES = { type: "array", description: "The notes, each a pitch, a beat, a length and an optional velocity.", items: NOTE_ITEMS };
const VIA = { type: "string", enum: ["midi", "keys"], description: "midi (the default): into the FM-1's MIDI IN, any note, as most firmwares listen. keys: pressed on its 27 keys, F3 to G5 at the firmware's octave, for one that reads only its keys." };
export const FM1_TOOLS = [
    {
        name: "fm1_status",
        about: "What the emulated M-VAVE FM-1 is doing: whether a firmware plays and which, its master level, which buttons are held and which are lit.",
        params: {},
        reads: true,
    },
    {
        name: "fm1_screen",
        about: "The FM-1's screen as it is now, as a PNG picture (240 × 240): what the firmware shows, its menus, its preset's name.",
        params: {},
        reads: true,
    },
    {
        name: "fm1_press",
        about: `Press a button of the FM-1, as a finger does: ${BUTTONS.map((b) => b.name).join(", ")}. Several named together are held together (a firmware's shortcut), and let go in reverse.`,
        params: {
            button: { type: "string", description: "The button's name as printed, or a list of names held together." },
            times: { type: "number", description: "How many presses, 1 if left out." },
            hold_ms: { type: "number", description: "How long each press is held, in ms: 80 if left out; a long press is 600 or more." },
        },
        required: ["button"],
    },
    {
        name: "fm1_turn",
        about: `Turn one of the FM-1's endless encoders by clicks: ${ENCODERS.map((e) => e.name).join(", ")}. + is clockwise. What a click does is the firmware's: a preset, a menu item, a parameter's step.`,
        params: {
            knob: { type: "string", description: "The encoder's name as printed (SELECT, PRESETS, ALGORITHM, KNOB1 to KNOB4)." },
            clicks: { type: "number", description: "Whole clicks, + clockwise, − back; not 0." },
        },
        required: ["knob", "clicks"],
    },
    {
        name: "fm1_master",
        about: "Set the FM-1's MASTER pot: its output level, 0 (silent) to 1.",
        params: { level: { type: "number", description: "0 to 1." } },
        required: ["level"],
    },
    {
        name: "fm1_play",
        about: "Play notes on the FM-1 to hear its sound, without recording them. Times are in beats at the tempo given.",
        params: { notes: NOTES, bpm: { type: "number", description: "Beats per minute; the song's if left out." }, channel: { type: "number", description: "MIDI channel 1 to 16 (1 if left out; M-VAVE's own firmware listens on 2)." }, via: VIA },
        required: ["notes"],
    },
    {
        name: "fm1_record",
        about: "Play notes on the FM-1 and record what it sounds like, as it sounds now (the firmware, its preset and every knob as set), into an audio clip. It plays in real time, so it takes as long as the notes last and the tail.",
        params: {
            notes: NOTES,
            bpm: { type: "number", description: "Beats per minute; the song's if left out." },
            channel: { type: "number", description: "MIDI channel 1 to 16 (1 if left out)." },
            via: VIA,
            tail: { type: "number", description: "Seconds recorded after the last note ends, for its release and echoes: 1 if left out, at most 10." },
            bar: { type: "number", description: "The bar the take goes at, from 1." },
            name: { type: "string", description: "What the take is called." },
        },
        required: ["notes"],
    },
];
class Refused extends Error {
}
const refuse = (why, fix) => {
    throw new Refused(`${why} → ${fix}`);
};
const playing = (host) => {
    if (host.state().status !== "on")
        refuse("no firmware is playing on the FM-1", "start one first (open its .fwsc, or pick it from the list)");
};
function notesOf(args, bpm, channel, via) {
    const notes = args.notes;
    if (!Array.isArray(notes) || !notes.length)
        refuse("there are no notes to play", "give notes, each with a note, a beat and a length");
    try {
        if (via === "keys")
            return { events: scheduleKeys(notes, { bpm, rate: AUDIO_RATE, keyOf: keyOfNote }), notes: notes };
        return { events: schedule(notes, { bpm, rate: AUDIO_RATE, channel }), notes: notes };
    }
    catch (error) {
        const said = error.message;
        return refuse(said.includes("no key") ? `${said}: its keys play F3 to G5` : said, via === "keys" ? "keep the notes between F3 and G5, or play them by midi" : "fix the notes and try again");
    }
}
export async function runFm1Tool(host, name, args, { bpm: songBpm = 120 } = {}) {
    try {
        const bpm = args.bpm === undefined ? songBpm : Number(args.bpm);
        const channel = args.channel === undefined ? 1 : Number(args.channel);
        switch (name) {
            case "fm1_status": {
                const s = host.state();
                const lit = BUTTONS.filter((b) => ledOf(s.leds, b) > 0.5).map((b) => b.name);
                const held = BUTTONS.filter((b) => s.down.has(b.id)).map((b) => b.name);
                const said = s.status === "on" ? `${s.firmware} plays on the FM-1, master at ${Math.round(s.master * 100)} %${lit.length ? `, ${lit.join(" and ")} lit` : ""}` : s.status === "failed" ? `the FM-1 stopped: ${s.error}` : s.status === "booting" ? `${s.firmware} is starting on the FM-1` : "no firmware is playing on the FM-1";
                return { ok: true, said, data: { status: s.status, firmware: s.firmware, master: s.master, lit, held, error: s.error } };
            }
            case "fm1_screen": {
                const image = host.screen?.() ?? null;
                if (!image)
                    refuse("the FM-1's screen cannot be seen here", "start a firmware, and ask again once it shows something");
                return { ok: true, said: "the FM-1's screen", data: { image } };
            }
            case "fm1_press": {
                playing(host);
                const names = (Array.isArray(args.button) ? args.button : [args.button]).map(String);
                const buttons = names.map((n) => buttonOf(n) ?? refuse(`the FM-1 has no button ${n}`, `use one of ${BUTTONS.map((b) => b.name).join(", ")}`));
                const times = Math.max(1, Math.min(32, Math.round(Number(args.times ?? 1))));
                const hold = Math.max(10, Math.min(5000, Math.round(Number(args.hold_ms ?? 80))));
                for (let i = 0; i < times; i++) {
                    if (buttons.length === 1)
                        await host.tap(buttons[0].id, hold);
                    else {
                        for (const b of buttons)
                            host.press(b.id, true);
                        await new Promise((r) => setTimeout(r, hold));
                        for (const b of [...buttons].reverse())
                            host.press(b.id, false);
                    }
                }
                const what = buttons.map((b) => b.name).join("+");
                return { ok: true, said: `${what} pressed${times > 1 ? ` ${times} times` : ""}${hold >= 600 ? `, held ${hold} ms` : ""}` };
            }
            case "fm1_turn": {
                playing(host);
                const enc = encoderOf(String(args.knob ?? "")) ?? refuse(`the FM-1 has no encoder ${args.knob}`, `use one of ${ENCODERS.map((e) => e.name).join(", ")} (MASTER is fm1_master)`);
                const clicks = Math.round(Number(args.clicks));
                if (!clicks || !Number.isFinite(clicks))
                    refuse(`${args.clicks} clicks turns nothing`, "give whole clicks, + clockwise or − back");
                host.turn(enc.enc, clicks);
                return { ok: true, said: `${enc.name} turned ${clicks > 0 ? "+" : ""}${clicks}` };
            }
            case "fm1_master": {
                const level = Number(args.level);
                if (!(level >= 0 && level <= 1))
                    refuse(`${args.level} is not a level`, "give 0 to 1");
                host.setMaster(level);
                return { ok: true, said: `the FM-1's master at ${Math.round(level * 100)} %` };
            }
            case "fm1_play": {
                playing(host);
                const { events, notes } = notesOf(args, bpm, channel, args.via);
                await host.play(events);
                return { ok: true, said: `${notes.length} note${notes.length === 1 ? "" : "s"} played on the FM-1` };
            }
            case "fm1_record": {
                playing(host);
                const { events, notes } = notesOf(args, bpm, channel, args.via);
                const tail = Math.max(0, Math.min(10, Number(args.tail ?? 1)));
                const end = songSeconds(notes, bpm);
                const recording = await host.record(async () => {
                    await host.play(events);
                    // the last note-off is sent; what remains is its sound
                    await new Promise((r) => setTimeout(r, Math.max(0, end * 1000 - (events.at(-1).frame / AUDIO_RATE) * 1000)));
                }, tail);
                const seconds = recording.left.length / recording.rate;
                return { ok: true, said: `${notes.length} note${notes.length === 1 ? "" : "s"} recorded from the FM-1 (${host.state().firmware}): ${Math.round(seconds * 10) / 10} s`, recording };
            }
            default:
                return refuse(`there is no FM-1 tool ${name}`, `use one of ${FM1_TOOLS.map((t) => t.name).join(", ")}`);
        }
    }
    catch (error) {
        if (error instanceof Refused)
            return { ok: false, said: error.message };
        throw error;
    }
}
export { HIGH_NOTE, LOW_NOTE };
