// SPDX-License-Identifier: GPL-3.0-only
// An FM-1 running SLOOP, over a pair of MIDI ports: it is asked one thing at a time, its state is kept here and what
// changes on it (knobs, tracks, steps) comes in on its own. The same as src/protocol/device.js.
// All of it lives on one thread, the one of `scope`.
package app.lofisons.sloop

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** The cable: what is sent, and who hears what arrives (whole messages, on the device's thread). */
interface Port {
    val name: String
    fun send(data: ByteArray)
    var heard: (ByteArray) -> Unit
    fun close() {}
}

class NoAnswer(cmd: Int) : Exception("no reply to cmd $cmd")

/** A track as the FM-1 has it: each value is seen on its own, so that a knob that moves moves alone. */
class Strip {
    var engine by mutableIntStateOf(0)
    var preset by mutableIntStateOf(0)
    var level by mutableIntStateOf(0)
    var mute by mutableStateOf(false)
    val values = mutableStateMapOf<Int, Int>()
}

class Device(private val port: Port, private val scope: CoroutineScope) {
    var info by mutableStateOf<Info?>(null); private set
    /** The FM-1 stopped answering. */
    var lost by mutableStateOf(false); private set
    var sel by mutableIntStateOf(0); private set
    var solo by mutableIntStateOf(0); private set
    val tracks = List(4) { Strip() }
    val globals = mutableStateMapOf<Int, Int>()
    /** What it is doing: `now` for what is composed, `live` for what is drawn. */
    var now by mutableStateOf<Now?>(null); private set
    var beat by mutableLongStateOf(0); private set
    val live get() = beat.let { last }
    private var last: Now? = null
    /** The last control moved on the FM-1, and how many have moved. */
    var touched by mutableStateOf<Pair<Int?, At>?>(null); private set
    var touches by mutableIntStateOf(0); private set
    /** The notes held on each track: by its keys, or by its sequencer. */
    val held = List(4) { mutableStateListOf<Int>() }
    /** The steps that are known, by track: a pattern is read once and then kept by each write and each change. */
    val steps = List(4) { mutableStateMapOf<Int, Step>() }
    val drums = mutableStateMapOf<Int, List<Hit>>()

    val open get() = info != null && !lost
    val hasLive get() = (info?.proto ?: 0) >= 12
    val hasSong get() = (info?.proto ?: 0) >= 6
    val stepsMost get() = info?.steps ?: 64
    val count get() = info?.tracks ?: 1
    fun drums(t: Int) = count > DRUMS && t == DRUMS

    // ---- one question at a time

    private class Ask(val cmd: Int, var args: List<Int>, val key: String?, val wait: Long, var again: Int) { val answer = CompletableDeferred<List<Int>>() }
    private val queue = ArrayDeque<Ask>()
    private var current: Ask? = null
    private var silent = 0
    private val jobs = Job(scope.coroutineContext[Job])
    private val mine = CoroutineScope(scope.coroutineContext + jobs)

    init { port.heard = ::hear }

    /** Asks and waits. With a `key`, a question still in the queue takes the newer value (a knob that is turning). */
    private suspend fun ask(cmd: Int, args: List<Int> = emptyList(), key: String? = null, wait: Long = 400, again: Int = 0): List<Int> {
        val waiting = key?.let { k -> queue.firstOrNull { it.key == k } }
        if (waiting != null) { waiting.args = args; return waiting.answer.await() }
        val a = Ask(cmd, args, key, wait, again)
        queue.addLast(a)
        pump()
        return a.answer.await()
    }
    /** Asked only when nothing else is: the looks at what it is doing. */
    private suspend fun peek(cmd: Int, args: List<Int> = emptyList()): List<Int>? =
        if (queue.isNotEmpty() || current != null) null else runCatching { ask(cmd, args) }.getOrNull()

    private fun pump() {
        if (current != null) return
        val a = queue.removeFirstOrNull() ?: return
        current = a
        try { port.send(frame(a.cmd, a.args)) } catch (e: Exception) { current = null; a.answer.completeExceptionally(e); return pump() }
        mine.launch {
            delay(a.wait)
            if (current !== a) return@launch
            current = null
            if (a.again-- > 0) queue.addFirst(a)
            else { silent++; a.answer.completeExceptionally(NoAnswer(a.cmd)); if (info != null && silent >= 4) lost = true }
            pump()
        }
    }

    private fun hear(data: ByteArray) {
        if (data.isEmpty()) return
        val s = data[0].toInt() and 0xff
        if (s == 0xf0) {
            val (cmd, args) = parse(data) ?: return
            if (cmd in Cmd.PUSHED) return runCatching { pushed(cmd, args) }.let {}
            val a = current ?: return
            if (a.cmd == cmd) { current = null; silent = 0; a.answer.complete(args); pump() }
        } else if ((s and 0xf0 == 0x90 || s and 0xf0 == 0x80) && data.size >= 3) {
            val t = ofChannel((s and 15) + 1)
            if (t < 0) return
            val n = data[1].toInt()
            held[t].remove(n)
            if (s and 0xf0 == 0x90 && data[2] > 0) held[t].add(n)
        }
    }

    // ---- coming and going

    suspend fun connect() {
        val i = info(ask(Cmd.INFO, wait = 800, again = 2))
        runCatching { ask(Cmd.WATCH, listOf(3), wait = 600, again = 1) }
        found = i
        refresh(i)
        info = i
        mine.launch { while (open) { delay(1000); peek(Cmd.PING) } }
        mine.launch { while (open) { delay(if (hasLive) 125 else 600); if (hasLive) peek(Cmd.LIVE, listOf(Live.STATE))?.let(::doing) else peek(Cmd.TRACK)?.let(::mix) } }
    }
    private var found: Info? = null

    fun close() {
        if (open) runCatching { port.send(frame(Cmd.WATCH, listOf(0))) }
        jobs.cancelChildren()
        queue.forEach { it.answer.cancel() }
        queue.clear()
        current?.answer?.cancel()
        current = null
        port.close()
    }

    // ---- what it holds

    private val own = mutableMapOf<String, List<Desc>>()       // what each engine calls its eight parameters
    private val told = mutableStateMapOf<Pair<Boolean, Int>, Desc>()
    private var owns by mutableIntStateOf(0)
    private fun kind(t: Int) = if (drums(t) || (found?.tracks ?: 1) > DRUMS && t == DRUMS) "drums" else "${tracks[t].engine}"

    private suspend fun describe(global: Boolean, id: Int): Desc = runCatching { desc(ask(Cmd.DESC, listOf(if (global) 1 else 0, id), again = 1)) }.getOrElse { general(global, id) }
    private fun general(global: Boolean, id: Int): Desc =
        (if (global) GLOBAL.getOrNull(id) else if (id >= (found?.own ?: TRACK.size)) Desc("E${id - (found?.own ?: 0)}", "E${id - (found?.own ?: 0) + 1}", Fmt.INT, 0, 127, 64) else TRACK.getOrNull(id)) ?: Desc("", "#$id", Fmt.INT, 0, 127, 0)

    fun desc(at: At, track: Int = sel): Desc {
        val i = info ?: return general(at.global, at.id)
        if (!at.global && at.id >= i.own) { owns; return own[kind(track)]?.getOrNull(at.id - i.own) ?: general(false, at.id) }
        return told[at.global to at.id] ?: general(at.global, at.id)
    }
    fun value(at: At, track: Int = sel): Int = (if (at.global) globals[at.id] else tracks[track].values[at.id]) ?: desc(at, track).def
    fun global(key: String, or: Int = 0) = globals[g(key)] ?: or
    fun engine(t: Int) = if (drums(t)) "DRUMS" else info?.engines?.getOrNull(tracks[t].engine) ?: "ENG ${tracks[t].engine}"
    fun length(t: Int) = (tracks[t].values[p("SLEN")] ?: 16).coerceIn(1, stepsMost)

    private suspend fun refresh(i: Info) {
        // a firmware with another layout says itself what its parameters are
        if (!i.known()) {
            for (id in 0 until minOf(i.own, i.params)) told[false to id] = describe(false, id)
            for (id in 0 until i.globals) told[true to id] = describe(true, id)
        }
        if (i.proto >= 3) {
            mix(ask(Cmd.TRACK))
            for (t in 0 until minOf(4, i.tracks)) dump(t, ask(Cmd.TRACK_DUMP, listOf(t)), i, 1)
        }
        selected(i)
    }
    private fun dump(t: Int, args: List<Int>, i: Info, skip: Int) {
        val r = Reader(args)
        repeat(skip) { r.b() }
        val s = tracks[t]
        s.engine = r.b(); s.preset = r.b()
        for (id in 0 until i.params) s.values[id] = r.v()
        if (skip == 0) { var id = 0; while (id < i.globals && r.left >= 2) globals[id++] = r.v() }
        if (t != DRUMS || i.tracks <= DRUMS) s.level = s.values[p("LEVEL")] ?: s.level
        s.mute = (s.values[p("MUTE")] ?: 0) != 0
    }
    private suspend fun selected(i: Info) {
        dump(sel, ask(Cmd.DUMP), i, 0)
        val k = kind(sel)
        if (k !in own) { own[k] = List(minOf(8, i.params - i.own)) { describe(false, i.own + it) }; owns++ }
    }
    private fun mix(args: List<Int>) {
        val r = Reader(args)
        val was = sel
        sel = r.b().coerceIn(0, 3)
        for (t in 0 until minOf(4, r.b())) tracks[t].run { engine = r.b(); preset = r.b(); level = r.v(); mute = r.b() != 0; r.b() }
        if (r.left > 0) solo = r.b()
        if (info != null && was != sel) reload()
    }
    private fun reload() { info?.let { i -> mine.launch { runCatching { selected(i) } } } }

    private fun doing(args: List<Int>) {
        val s = runCatching { now(args, count) }.getOrNull() ?: return
        // another section is another pattern: its steps are read again
        if (last != null && last!!.section != s.section) forget()
        last = s
        beat++
        tracks.forEachIndexed { t, x -> x.mute = s.mutes shr t and 1 != 0 }
        solo = s.solos
        globals[g("BPM")] = s.bpm
        val w = now
        if (w == null || w.playing != s.playing || w.section != s.section || w.next != s.next || w.stored != s.stored || w.songMode != s.songMode || w.songPlays != s.songPlays || w.entry != s.entry ||
            w.bar != s.bar || w.canUndo != s.canUndo || w.canRedo != s.canRedo || w.rec != s.rec || w.entries != s.entries) now = s
    }

    private fun pushed(cmd: Int, args: List<Int>) {
        val r = Reader(args)
        when (cmd) {
            Cmd.CHANGED -> { val at = At(r.b() == 1, r.b()); keep(at, sel, r.v()); touched = (if (at.global) null else sel) to at; touches++ }
            Cmd.TRACK_CHANGED -> { val t = r.b(); val at = At(false, r.b()); keep(at, t, r.v()); touched = t to at; touches++ }
            Cmd.RELOAD -> { val e = r.b(); val pre = r.b(); if (r.left > 0) sel = r.b().coerceIn(0, 3); tracks[sel].engine = e; tracks[sel].preset = pre; reload() }
            Cmd.STEP_CHANGED -> { val i = r.b(); val t = if (r.left > 0) r.b() else sel; if (i in (if (drums(t)) drums else steps[t])) mine.launch { runCatching { if (drums(t)) readDrums(i) else readStep(t, i) } } }
        }
    }
    private fun keep(at: At, t: Int, v: Int) {
        if (at.global) { globals[at.id] = v; if (at.id == g("DRLVL")) tracks[DRUMS].level = v; return }
        val s = tracks.getOrNull(t) ?: return
        s.values[at.id] = v
        if (at.id == p("LEVEL") && !drums(t)) s.level = v
        if (at.id == p("MUTE")) s.mute = v != 0
    }

    // ---- writing

    /** Sets a parameter; the FM-1 answers with what it took. */
    suspend fun set(at: At, track: Int, value: Int) {
        keep(at, track, value)
        val v = v14(value)
        val key = "${if (at.global) "g" else track}:${at.id}"
        val a = if (at.global || track == sel || (info?.proto ?: 0) < 4) ask(Cmd.SET, listOf(if (at.global) 1 else 0, at.id) + v, key) else ask(Cmd.TRACK_PARAM, listOf(track, at.id) + v, key)
        if (queue.none { it.key == key }) keep(at, track, v14(a[2], a[3]))
    }
    suspend fun set(key: String, value: Int) = set(At(true, g(key)), sel, value)

    suspend fun level(track: Int, value: Int, mute: Boolean = tracks[track].mute) {
        tracks[track].level = value; tracks[track].mute = mute
        ask(Cmd.TRACK_MIX, listOf(track) + v14(value) + (if (mute) 1 else 0), "mix:$track")
        keep(if (drums(track)) At(true, g("DRLVL")) else At(false, p("LEVEL")), track, tracks[track].level)
    }

    suspend fun select(track: Int) {
        val i = info ?: return
        if (i.proto < 3 || track == sel) return
        val r = Reader(ask(Cmd.TRACK, listOf(track)))
        sel = r.b().coerceIn(0, 3)
        selected(i)
    }

    suspend fun live(op: Int, vararg args: Int) { check(hasLive) { "LIVE needs SLOOP 2.7 or newer" }; doing(ask(Cmd.LIVE, listOf(op) + args.toList())) }
    suspend fun play(mode: Int = 2) = live(Live.PLAY, mode)
    /** A key of a layer: GLO 0 to 3 mute, 4 to 7 solo, 8 fill, 15 tap; SAVE 0 to 3 a section, 4 to 7 store it, 12 the song. */
    suspend fun key(layer: Int, key: Int, down: Boolean) = live(Live.KEY, layer, key, if (down) 1 else 0)
    suspend fun tap(layer: Int, key: Int) { key(layer, key, true); key(layer, key, false) }
    suspend fun mute(track: Int) = if (hasLive) tap(Layer.GLO, track) else level(track, tracks[track].level, !tracks[track].mute)

    // ---- steps

    suspend fun readStep(t: Int, i: Int) { val r = Reader(ask(Cmd.TRACK_STEP, listOf(t, i), again = 1)); r.b(); r.b(); steps[t][i] = Step.read(r) }
    suspend fun readDrums(i: Int) { val r = Reader(ask(Cmd.DRUM_STEP, listOf(i), again = 1)); r.b(); drums[i] = hits(r) }
    /** Written at once here; if the FM-1 does not take it, it goes back. */
    suspend fun write(t: Int, i: Int, step: Step) {
        val was = steps[t][i]
        steps[t][i] = step
        try {
            val r = Reader(ask(Cmd.TRACK_STEP, listOf(t, i) + step.bytes(), again = 1)); r.b(); r.b()
            val got = Step.read(r)
            if (steps[t][i] == step) steps[t][i] = got
        } catch (e: Exception) { if (steps[t][i] == step && was != null) steps[t][i] = was; throw e }
    }
    suspend fun write(i: Int, lanes: List<Hit>) {
        val was = drums[i]
        drums[i] = lanes
        try {
            val r = Reader(ask(Cmd.DRUM_STEP, hitBytes(i, lanes), again = 1)); r.b()
            val got = hits(r)
            if (drums[i] == lanes) drums[i] = got
        } catch (e: Exception) { if (drums[i] == lanes && was != null) drums[i] = was; throw e }
    }
    /** The steps of a track that are not known yet. */
    suspend fun pattern(t: Int) { for (i in 0 until length(t)) if (drums(t)) { if (i !in drums) readDrums(i) } else if (i !in steps[t]) readStep(t, i) }
    fun forget() { steps.forEach { it.clear() }; drums.clear(); forgotten++ }
    /** Goes up when the patterns changed as a whole. */
    var forgotten by mutableIntStateOf(0); private set
    /** 0 nothing, 1 a note or a hit, 2 a tie, null not known. */
    fun lit(t: Int, i: Int): Int? = if (drums(t)) drums[i]?.let { l -> if (l.any { it.on }) 1 else 0 } else steps[t][i]?.let { if (it.time == Time.Note && it.notes.isNotEmpty()) 1 else if (it.time == Time.Tie) 2 else 0 }

    // ---- the song

    private var settings: ByteArray? = null

    private suspend fun fetch(k: Kept): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        while (out.size() < k.size) {
            val off = out.size(); val n = minOf(256, k.size - off)
            val r = Reader(ask(Cmd.BK_GET, listOf(k.id) + u7(off.toLong(), 5) + u7(n.toLong(), 2), wait = 1500, again = 2))
            r.b(); val rc = r.b(); r.u(5); r.u(2)
            val d = if (rc == 0) unpack7(r.rest()) else ByteArray(0)
            check(rc == 0 && d.size == n) { "backup read ${k.id}+$off: rc $rc" }
            out.write(d)
        }
        return out.toByteArray().also { check(crc32(it) == k.crc) { "backup read ${k.id}: CRC" } }
    }
    private suspend fun put(args: List<Int>, wait: Long = 1500): Int { val r = Reader(ask(Cmd.BK_PUT, args, wait = wait, again = if (wait > 2000) 0 else 1)); r.b(); r.b(); return r.b() }

    /** The song's order, and which sections hold a loop. */
    suspend fun readSong(): Pair<Order, List<Boolean>> {
        val all = kept(ask(Cmd.BK_LIST, wait = 5000))
        val data = fetch(all.first { it.id == Bk.SETTINGS })
        check(Order.isIn(data)) { "settings without a song order" }
        settings = data
        return Order.read(data) to Bk.SECTIONS.map { id -> all.any { it.id == id && it.size > 0 } }
    }
    /** Writes it. False: the FM-1 is playing, and takes it only when stopped. */
    suspend fun writeSong(o: Order): Boolean {
        require(o.valid) { "invalid song order" }
        if (settings == null) readSong()
        val d = o.into(settings!!)
        val id = Bk.SETTINGS
        var rc = put(listOf(0, id) + u7(d.size.toLong(), 5) + u7(crc32(d), 5)); check(rc == 0) { "backup write: begin rc $rc" }
        for (off in d.indices step 256) { rc = put(listOf(1, id) + u7(off.toLong(), 5) + pack7(d.copyOfRange(off, minOf(d.size, off + 256)))); check(rc == 0) { "backup write +$off: rc $rc" } }
        rc = put(listOf(2, id), 5000)
        if (rc == 3) return false
        check(rc == 0) { "song order not taken (rc $rc)" }
        settings = d
        return true
    }

    // ---- notes

    /** The MIDI channel a track listens on, 0 for none (GLO › MIDI). */
    fun channel(t: Int) = if (drums(t)) globals[g("DRCH")] ?: 10 else globals[g(listOf("CH1", "CH2", "CH3")[t.coerceAtMost(2)])] ?: (t + 1)
    private fun ofChannel(c: Int) = (0 until minOf(4, count)).firstOrNull { channel(it) == c } ?: -1
    fun note(t: Int, note: Int, vel: Int) { val c = channel(t); if (c > 0) runCatching { port.send(byteArrayOf(((if (vel > 0) 0x90 else 0x80) or (c - 1)).toByte(), note.toByte(), vel.toByte())) } }

    /** Why what the app plays on a track may not sound on the FM-1. Empty: nothing is in the way. */
    fun quiet(t: Int): List<String> = buildList {
        val route = global("ROUTE")
        if (channel(t) == 0) add("the track’s MIDI channel is OFF (GLO › MIDI)")
        else if (route == 1) add("MIDI IN is set to CLOCK (GLO › MIDI 2 › IN)")
        else if (route >= 2 && route - 1 != channel(t)) add("MIDI IN takes another channel (GLO › MIDI 2 › IN)")
        if (tracks[t].mute) add("the track is muted")
        if (tracks[t].level == 0) add("the track’s level is at 0")
        if (solo != 0 && solo shr t and 1 == 0) add("another track is soloed")
        if (global("SYNC") != 0) add("it waits for an external clock (GLO › SYSTEM › SYNC)")
    }
}
