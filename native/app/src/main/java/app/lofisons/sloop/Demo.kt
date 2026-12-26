// SPDX-License-Identifier: GPL-3.0-only
// An FM-1 that is not there: SLOOP 2.7's protocol as SLOOP Station uses it, a small sequencer and voices that stand in for
// the FM-1's engines (they do not imitate them). It is the demo, and what the tests talk to. As src/protocol/mock.js and
// src/audio/mock-synth.js. Its clock is the sound it has made: `render` moves it on.
package app.lofisons.sloop

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

class Demo(private val scope: CoroutineScope, groove: Boolean = true, val rate: Int = 48000) : Port {
    override val name = "DEMO"
    override var heard: (ByteArray) -> Unit = {}

    class Track(val drum: Boolean, var engine: Int, val p: IntArray, val steps: Array<Step>, val hits: Array<List<Hit>>) {
        fun copy() = Track(drum, engine, p.clone(), steps.clone(), hits.clone())
    }
    private val own = TRACK.size
    private val names = listOf("SHAPE", "TONE", "CUT", "RES", "ENV", "DRIVE", "SUB", "NOISE")
    private fun ownDesc(drum: Boolean, k: Int) = if (drum && k == 0) Desc("", "KIT", Fmt.ENUM, 0, KITS.size - 1, 0, KITS) else Desc("", names[k], Fmt.PCT, 0, 127, 64)
    private fun fresh(i: Int): Track {
        val drum = i == DRUMS
        return Track(drum, if (drum) ENGINES.size else listOf(0, 1, 3)[i], IntArray(own + 8) { if (it < own) TRACK[it].def else ownDesc(drum, it - own).def }, Array(64) { Step() }, Array(64) { List(16) { Hit() } })
    }

    var tracks = List(4, ::fresh); private set
    val g = IntArray(GLOBAL.size) { GLOBAL[it].def }
    private val sections = arrayOfNulls<List<Track>>(4)
    private var watch = 0
    private var sel = 0
    private var solo = 0
    private var rec = 0
    private var section = -1
    private var next = -1
    var playing = false; private set
    private var songMode = false
    private var song: IntArray? = null                  // the entry and the bar of the song that plays
    private var begun = false
    private var settings = Order(false, List(4) { Entry(it, 4) }).into(ByteArray(88) { (it * 37 + 5).toByte() }.also { byteArrayOf(0x33, 0x52, 0x45, 0x50).copyInto(it) })
    val order get() = Order.read(settings)
    private var snap: Map<Int, ByteArray>? = null
    private class Put(val id: Int, val size: Int, val crc: Long) { val buf = java.io.ByteArrayOutputStream() }
    private var put: Put? = null

    init {
        if (groove) {
            fun hit(s: Int, lane: Int, level: Int = 0) { val t = tracks[DRUMS]; t.hits[s] = t.hits[s].mapIndexed { l, h -> if (l == lane) Hit(true, level) else h } }
            listOf(0, 7, 10).forEach { hit(it, 0, if (it == 0) 3 else 0) }
            listOf(4, 12).forEach { hit(it, 2, 3) }
            for (s in 0 until 16 step 2) hit(s, 4, if (s % 4 != 0) 1 else 0)
            hit(14, 5); hit(15, 3, 1)
            listOf(0 to 36, 3 to 36, 7 to 43, 10 to 39, 14 to 41).forEach { (s, n) -> tracks[0].steps[s] = Step(listOf(n), Time.Note, vel = 110) }
            tracks[1].steps[2] = Step(listOf(60, 63, 67), Time.Note, vel = 90)
            tracks[1].steps[9] = Step(listOf(58, 62, 65), Time.Note, vel = 90)
            tracks[1].p[p("REV")] = 50
            tracks[2].p[p("SLEN")] = 32
            tracks[2].p[p("LEVEL")] = 90
            // two sections: A as it is; B without the keys and with the bass an octave up
            sections[0] = tracks.map { it.copy() }
            sections[1] = tracks.map { it.copy() }.also { b -> b[1].p[p("MUTE")] = 1; for (s in b[0].steps.indices) b[0].steps[s] = b[0].steps[s].let { x -> x.copy(notes = x.notes.map { it + 12 }) } }
            section = 0
        }
    }

    // ---- the cable

    private fun say(d: ByteArray) { scope.launch { heard(d) } }
    override fun send(data: ByteArray) {
        val answer = synchronized(this) {
            val s = data[0].toInt() and 0xff
            if (s != 0xf0) {
                if (data.size >= 3 && s and 0xe0 == 0x80) (0..3).firstOrNull { channel(it) == (s and 15) + 1 }?.let { t -> if (s and 0xf0 == 0x90 && data[2] > 0) strike(t, data[1].toInt(), 0.3, data[2] / 127f) }
                return
            }
            val (cmd, a) = parse(data) ?: return
            runCatching { handle(cmd, a) }.getOrNull()?.let { frame(cmd, it) }
        } ?: return
        say(answer)
    }
    private fun channel(t: Int) = g[g(if (t == DRUMS) "DRCH" else "CH${t + 1}")]

    // ---- the hand on it (the tests')

    fun turn(global: Boolean, id: Int, v: Int) = synchronized(this) { if (global) g[id] = v else tracks[sel].p[id] = v; if (watch and 1 != 0) say(frame(Cmd.CHANGED, listOf(if (global) 1 else 0, id) + v14(v))) }
    fun pick(t: Int) = synchronized(this) { sel = t; if (watch and 1 != 0) say(frame(Cmd.RELOAD, listOf(tracks[t].engine, 0, t))) }
    fun press(note: Int, down: Boolean) = say(byteArrayOf(((if (down) 0x90 else 0x80) or (channel(sel) - 1)).toByte(), note.toByte(), if (down) 100 else 0))
    fun edit(i: Int, s: Step) = synchronized(this) { tracks[sel].steps[i] = s; if (watch and 1 != 0) say(frame(Cmd.STEP_CHANGED, listOf(i, sel))) }

    // ---- the sequencer

    private var at = 0L                                 // frames made
    private val pos = IntArray(4)
    private val due = DoubleArray(4)
    private var barDue = 0.0
    private val bpm get() = g[g("BPM")]
    private fun length(t: Int) = tracks[t].p[p("SLEN")].coerceIn(1, 64)
    private fun lasts(t: Int) = 60.0 / bpm / 4 * sixteenths(tracks[t].p[p("SDIV")]) * rate
    private fun audible(t: Int) = if (solo != 0) solo shr t and 1 != 0 else tracks[t].p[p("MUTE")] == 0

    private fun start() { if (playing) return; playing = true; begun = false; if (songMode) song = intArrayOf(0, 0); pos.fill(0); due.fill(at.toDouble()); barDue = at.toDouble() }
    private fun stop() { playing = false; song = null }

    private fun bar(): Boolean {
        val s = song ?: return true
        val o = order
        if (!begun) begun = true
        else {
            if (++s[1] < o.entries[s[0]].bars) return true
            s[1] = 0
            if (++s[0] >= o.entries.size) { if (!o.loop) return false; s[0] = 0 }
        }
        next = o.entries[s[0]].section
        return true
    }
    private fun load(k: Int) {
        next = -1
        tracks = (sections[k] ?: return).map { it.copy() }
        section = k
        if (watch and 1 != 0) say(frame(Cmd.RELOAD, listOf(tracks[sel].engine, 0, sel)))
    }

    private fun advance(until: Long) {
        while (playing && barDue < until) {
            if (!bar()) return stop()
            if (next >= 0) load(next)
            barDue += 240.0 / bpm * rate
        }
        if (!playing) return
        for (t in 0..3) while (due[t] < until) {
            val i = pos[t] % length(t)
            val wait = (due[t] - at).coerceAtLeast(0.0) / rate
            if (audible(t)) step(t, i, wait)
            pos[t] = (i + 1) % length(t)
            due[t] += lasts(t)
        }
    }
    private fun step(t: Int, i: Int, wait: Double) {
        val tr = tracks[t]
        val dur = lasts(t) / rate
        val sent = mutableListOf<Int>()
        if (tr.drum) tr.hits[i].forEachIndexed { lane, h -> if (h.on) { sent += LANES[lane].second; for (k in 0..h.ratchet) strike(t, LANES[lane].second, 0.0, GAIN[h.level], wait + k * dur / (h.ratchet + 1)) } }
        else tr.steps[i].let { s ->
            if (s.time != Time.Note || s.notes.isEmpty()) return
            // the ties after it hold it
            var ties = 0
            while (ties < length(t) - 1 && tr.steps[(i + ties + 1) % length(t)].time == Time.Tie) ties++
            val gate = if (ties > 0) dur * (ties + 0.9) else dur * maxOf(0.1, tr.p[p("SGATE")] / 64.0) * 0.9
            s.notes.forEachIndexed { k, n -> strike(t, n, gate, s.vel / 127f * GAIN[s.lvl shr 2 * k and 3], wait) }
            sent += s.notes
        }
        if (g[g("MIDI")] == 1 && channel(t) > 0) scope.launch {
            kotlinx.coroutines.delay((wait * 1000).toLong())
            sent.forEach { heard(byteArrayOf((0x90 or (channel(t) - 1)).toByte(), it.toByte(), 100)) }
            kotlinx.coroutines.delay((dur * 800).toLong())
            sent.forEach { heard(byteArrayOf((0x80 or (channel(t) - 1)).toByte(), it.toByte(), 0)) }
        }
    }

    // ---- the sound

    private inner class Voice(val track: Int, val note: Int, val gate: Double, val vel: Float, wait: Double) {
        val drum = track == DRUMS
        val lane = LANES.indexOfFirst { it.second == note }
        val tr = tracks[track]
        var n = -(wait * rate).toInt()
        val f = 440 * 2.0.pow((note - 69) / 12.0)
        val attack = 0.002 + (tr.p[p("ATK")] / 127.0).pow(2) * 1.5
        val release = 0.03 + (tr.p[p("REL")] / 127.0).pow(2) * 1.5
        val sustain = tr.p[p("SUS")] / 127.0
        val cut = 150 * 2.0.pow(tr.p[own + 2] / 127.0 * 6)
        val end = if (drum) 1.5 else maxOf(gate, attack) + release * 1.5
        var low = 0.0; var band = 0.0; var phase = 0.0; var second = 0.0; var past = 0.0; var hiss = 0.0
        val over get() = n > end * rate

        fun next(): Double {
            if (n++ < 0) return 0.0
            val t = n / rate.toDouble()
            return if (drum) strike(t) * vel else tone(t) * vel
        }
        private fun wave(kind: Int, ph: Double) = when (kind % 4) { 0 -> 2 * ph - 1; 1 -> if (ph < 0.5) 1.0 else -1.0; 2 -> sin(2 * PI * ph); else -> 1 - 4 * abs(ph - 0.5) }
        private fun tone(t: Double): Double {
            phase = (phase + f / rate) % 1.0
            second = (second + f * 1.003 / rate) % 1.0
            val x = 0.5 * (wave(tr.engine, phase) + wave(tr.engine + 1, second))
            // a low-pass that closes as the note speaks
            val fc = minOf(cut * (1 + 2 * exp(-t / 0.06)), rate / 6.0)
            val k = 2 * sin(PI * fc / rate)
            low += k * band
            band += k * (x - low - band * (1.2 - tr.p[own + 3] / 127.0))
            val held = if (t < attack) t / attack else sustain + (1 - sustain) * exp(-(t - attack) / 0.08)
            return low * 0.5 * held * if (t > gate) exp(-(t - gate) / (release * 0.35)) else 1.0
        }
        private fun sweep(f0: Double, f1: Double, glide: Double, decay: Double, t: Double): Double { phase += (f1 + (f0 - f1) * exp(-t / glide)) / rate; return sin(2 * PI * phase) * exp(-t / decay) }
        private fun strike(t: Double): Double {
            val white = Random.nextDouble() * 2 - 1
            val high = white - past; past = white                      // bright noise
            hiss += 0.25 * (white - hiss)                              // and a duller one
            return when (lane) {
                0 -> sweep(150.0, 45.0, 0.03, 0.14, t); 1 -> sweep(110.0, 38.0, 0.04, 0.2, t)
                2, 8 -> 0.4 * sweep(if (lane == 2) 190.0 else 230.0, 160.0, 0.02, 0.04, t) + 0.9 * hiss * exp(-t / 0.06)
                3 -> 1.1 * hiss * (exp(-t / 0.06) * if (t > 0.03) 1.0 else if (t % 0.012 < 0.006) 0.8 else 0.1)
                4 -> 0.2 * high * exp(-t / 0.014); 5 -> 0.17 * high * exp(-t / 0.1); 6 -> 0.15 * high * exp(-t / 0.025)
                7 -> 0.2 * sweep(1700.0, 1700.0, 1.0, 0.01, t); 9 -> 0.8 * sweep(120.0, 85.0, 0.06, 0.12, t); 10 -> 0.7 * sweep(200.0, 140.0, 0.05, 0.1, t)
                11 -> 0.18 * high * exp(-t / 0.4); 12 -> 0.09 * high * exp(-t / 0.2) + 0.05 * sweep(620.0, 620.0, 1.0, 0.18, t)
                13 -> 0.15 * high * exp(-t / 0.022); 14 -> 0.6 * sweep(330.0, 290.0, 0.02, 0.07, t); else -> 0.2 * sweep(540.0, 540.0, 1.0, 0.08, t)
            }
        }
    }
    private val voices = ArrayList<Voice>()
    private fun strike(t: Int, note: Int, gate: Double, vel: Float, wait: Double = 0.0) { if (voices.size < 48) voices += Voice(t, note, gate, vel, wait) }

    private val echo = Array(2) { FloatArray(rate) }        // the delay, and a small room of four combs
    private val combs = List(4) { FloatArray(listOf(1687, 1931, 2053, 2251)[it]) }
    private val peaks = FloatArray(4)

    /** Makes `frames` of stereo sound into `out`, and moves the clock by as much. */
    fun render(out: FloatArray, frames: Int) = synchronized(this) {
        advance(at + frames)
        val level = FloatArray(4) { t -> val l = if (t == DRUMS) g[g("DRLVL")] else tracks[t].p[p("LEVEL")]; (l / 104f).pow(2) * if (t == DRUMS) 1f else 0.6f }
        val pan = FloatArray(4) { ((tracks[it].p[p("PAN")] + 64) / 127f).coerceIn(0f, 1f) }
        val wet = FloatArray(4) { tracks[it].p[p("REV")] / 127f * 0.4f }
        val far = FloatArray(4) { tracks[it].p[p("DLY")] / 127f * 0.6f }
        val back = (45.0 / bpm * rate).toInt().coerceIn(1, rate - 1)
        for (t in 0..3) peaks[t] *= 0.7f
        for (i in 0 until frames) {
            var l = 0f; var r = 0f; var room = 0f; var send = 0f
            for (v in voices) {
                val x = v.next().toFloat() * level[v.track]
                val t = v.track
                if (abs(x) > peaks[t]) peaks[t] = abs(x)
                l += x * (1 - pan[t]) * 1.4f; r += x * pan[t] * 1.4f
                room += x * wet[t]; send += x * far[t]
            }
            val k = (at % rate).toInt()
            val e = echo[0][(k - back + rate) % rate]
            echo[0][k] = send + e * 0.35f
            var tail = 0f
            combs.forEachIndexed { c, b -> val j = (at % b.size).toInt(); val y = b[j]; b[j] = room + y * 0.8f; tail += if (c % 2 == 0) y else -y }
            out[i * 2] = kotlin.math.tanh((l + e + tail * 0.4f) * 1.8f); out[i * 2 + 1] = kotlin.math.tanh((r + e - tail * 0.4f) * 1.8f)
            at++
        }
        voices.removeAll { it.over }
        Unit
    }

    // ---- what it answers

    private fun state(): List<Int> {
        val b = { x: Int -> x.coerceIn(0, 127) }
        return listOf((if (playing) 3 else 0) or (if (songMode) 4 else 0) or (if (song != null) 8 else 0), 0) + v14(bpm) +
            listOf(section + 1, next + 1, 0, 0, tracks.foldIndexed(0) { i, m, t -> if (t.p[p("MUTE")] != 0) m or (1 shl i) else m }, solo, rec, sel, 0, if (playing) 21 else 9,
                song?.get(0) ?: 0, order.entries.size, song?.get(1) ?: 0, song?.let { order.entries[it[0]].bars } ?: 0, sections.foldIndexed(0) { i, m, s -> if (s != null) m or (1 shl i) else m }).map(b) +
            (0..3).flatMap { t -> listOf(if (playing) (pos[t] + length(t) - 1) % length(t) else 0, length(t), if (playing && peaks[t] > 0.001f) b((128 + 8 * kotlin.math.log2(peaks[t])).toInt()) else 0) } + listOf(0, 0)
    }

    private fun live(a: List<Int>): List<Int> {
        when (a[0]) {
            Live.PLAY -> if (if (a[1] == 2) !playing else a[1] != 0) start() else stop()
            Live.KEY -> if (a.size >= 4 && a[3] != 0) {
                val k = a[2]
                if (a[1] == Layer.GLO) { if (k < 4) tracks[k].p[p("MUTE")] = tracks[k].p[p("MUTE")] xor 1 else if (k < 8) solo = solo xor (1 shl k - 4) }
                else if (a[1] == Layer.SAVE) { if (k < 4) { if (playing) next = k else load(k) } else if (k < 8) sections[k - 4] = tracks.map { it.copy() } else if (k == 12 && !playing) songMode = !songMode }
            }
            Live.REC -> rec = if (rec != 0) 0 else 1 shl sel
        }
        return listOf(a[0]) + state()
    }

    private fun clamp(t: Int, id: Int, v: Int): Int { val d = if (id >= own) ownDesc(t == DRUMS, id - own) else TRACK[id]; return if (d.max > d.min) v.coerceIn(d.min, d.max) else tracks[t].p[id] }

    private fun handle(cmd: Int, a: List<Int>): List<Int>? {
        val s = tracks[sel]
        return when (cmd) {
            Cmd.INFO -> text("FELUCCA SLOOP 2.7 (DEMO)") + listOf(ENGINES.size, own + 8, GLOBAL.size, 64, own) + ENGINES.flatMap(::text) + listOf(4, 12)
            Cmd.WATCH -> { watch = a[0] and 3; listOf(watch) }
            Cmd.PING -> listOf(0)
            Cmd.DESC -> {
                val d = if (a[0] == 1) GLOBAL.getOrNull(a[1]) else if (a[1] >= own) ownDesc(s.drum, a[1] - own) else TRACK.getOrNull(a[1])
                d?.let { listOf(a[0], a[1], it.fmt) + v14(it.min) + v14(it.max) + v14(it.def) + text(it.label) + text(it.unit) + if (it.fmt == Fmt.ENUM) it.names.flatMap(::text) else emptyList() }
            }
            Cmd.GET, Cmd.SET -> {
                val id = a[1]
                val of = if (a[0] == 1) g else s.p
                if (id >= of.size) return null
                if (cmd == Cmd.SET && a.size >= 4) {
                    val v = v14(a[2], a[3])
                    if (a[0] == 1 && id == g("ENGSEL")) { if (!s.drum) { s.engine = v.coerceIn(ENGINES.indices); g[id] = s.engine; for (k in 0..7) s.p[own + k] = 64; if (watch and 1 != 0) say(frame(Cmd.RELOAD, listOf(s.engine, 0, sel))) } }
                    else if (a[0] == 1 && id == g("CLRSEQ") && v == 1) { s.steps.fill(Step()); s.hits.fill(List(16) { Hit() }) }
                    else if (a[0] == 1 && id == g("INITSND") && v == 1) { val f = fresh(sel); f.p.copyInto(s.p); say(frame(Cmd.RELOAD, listOf(s.engine, 0, sel))) }
                    else if (a[0] == 1 && id == g("NEWPRJ") && v == 1) { tracks = List(4, ::fresh); section = -1; say(frame(Cmd.RELOAD, listOf(tracks[sel].engine, 0, sel))) }
                    else if (a[0] == 1) { val d = GLOBAL[id]; if (d.max > d.min) g[id] = v.coerceIn(d.min, d.max) }
                    else s.p[id] = clamp(sel, id, v)
                }
                a.take(2) + v14(of[id])
            }
            Cmd.DUMP -> listOf(s.engine, 0) + s.p.flatMap { v14(it) } + g.flatMap { v14(it) }
            Cmd.TRACK -> {
                if (a.isNotEmpty() && a[0] < 4) sel = a[0]
                listOf(sel, 4) + tracks.flatMapIndexed { i, t -> listOf(t.engine, 0) + v14(if (t.drum) g[g("DRLVL")] else t.p[p("LEVEL")]) + listOf(t.p[p("MUTE")], rec shr i and 1) } + solo
            }
            Cmd.TRACK_MIX -> {
                val t = tracks.getOrNull(a[0]) ?: return null
                if (a.size >= 4) { val v = v14(a[1], a[2]).coerceIn(0, 127); if (t.drum) g[g("DRLVL")] = v else t.p[p("LEVEL")] = v; t.p[p("MUTE")] = a[3] and 1 }
                listOf(a[0]) + v14(if (t.drum) g[g("DRLVL")] else t.p[p("LEVEL")]) + t.p[p("MUTE")]
            }
            Cmd.TRACK_DUMP -> tracks.getOrNull(a[0])?.let { listOf(a[0], it.engine, 0) + it.p.flatMap { v -> v14(v) } }
            Cmd.TRACK_PARAM -> { val t = tracks.getOrNull(a[0]) ?: return null; if (a.size >= 4) t.p[a[1]] = clamp(a[0], a[1], v14(a[2], a[3])); a.take(2) + v14(t.p[a[1]]) }
            Cmd.TRACK_STEP -> { val t = tracks.getOrNull(a[0]) ?: return null; if (a.size >= 10 && !t.drum) t.steps[a[1]] = Step.read(Reader(a.drop(2))); a.take(2) + t.steps[a[1]].bytes() }
            Cmd.DRUM_STEP -> { val t = tracks[DRUMS]; if (a.size >= 14) t.hits[a[0]] = hits(Reader(a.drop(1))).map { if (it.on) it else Hit() }; hitBytes(a[0], t.hits[a[0]]) }
            Cmd.LIVE -> live(a)
            Cmd.BK_LIST -> {
                snap = mapOf(Bk.SETTINGS to settings.clone()) + Bk.SECTIONS.mapIndexed { k, id -> id to if (sections[k] == null) ByteArray(0) else ByteArray(8) { (it + k).toByte() } }
                listOf(0, snap!!.size) + snap!!.flatMap { (id, d) -> listOf(id) + u7(d.size.toLong(), 5) + u7(crc32(d), 5) }
            }
            Cmd.BK_GET -> {
                val r = Reader(a); val id = r.b(); val off = r.u(5).toInt(); val n = r.u(2).toInt()
                val d = snap?.get(id)
                val rc = if (snap == null) 5 else if (d == null || n !in 1..256 || off + n > d.size) 1 else 0
                listOf(id, rc) + u7(off.toLong(), 5) + u7(n.toLong(), 2) + if (rc == 0) pack7(d!!.copyOfRange(off, off + n)) else emptyList()
            }
            Cmd.BK_PUT -> {
                val r = Reader(a); val op = r.b(); val id = r.b()
                var rc = 1
                val w = put
                if (op == 0) { val n = r.u(5).toInt(); val crc = r.u(5) and 0xffffffffL; if (id == Bk.SETTINGS) { put = Put(id, n, crc); snap = null; rc = 0 } }
                else if (w == null || w.id != id) rc = 5
                else if (op == 1) { val off = r.u(5).toInt(); val d = unpack7(r.rest()); if (off == w.buf.size() && off + d.size <= w.size) { w.buf.write(d); rc = 0 } }
                else if (op == 2) {
                    put = null
                    val b = w.buf.toByteArray()
                    val o = if (b.size == w.size && crc32(b) == w.crc && Order.isIn(b)) Order.read(b) else null
                    rc = if (o == null || !o.valid) 2 else if (playing && o != order) 3 else { settings = b; 0 }
                } else if (op == 3) { put = null; rc = 0 }
                listOf(op, id, rc)
            }
            else -> null
        }
    }
    private companion object { val GAIN = floatArrayOf(0.8f, 0.3f, 0.55f, 1f) }
}
