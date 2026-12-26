// SPDX-License-Identifier: GPL-3.0-only
// SLOOP's editor protocol: its frames (F0 7D 46 4C <cmd> … F7), its encodings and what SLOOP Station reads of it.
// The same as src/protocol/sysex.js. Reference: sloop-fm1 web/EDITOR_PROTOCOL.md.
package app.lofisons.sloop

object Cmd {
    const val INFO = 1; const val GET = 2; const val SET = 3; const val DUMP = 4; const val DESC = 5; const val STEP_GET = 6; const val STEP_SET = 7
    const val WATCH = 22; const val CHANGED = 23; const val RELOAD = 24; const val PING = 25; const val STEP_CHANGED = 26
    const val TRACK = 27; const val TRACK_MIX = 28; const val TRACK_DUMP = 29; const val TRACK_STEP = 30; const val TRACK_PARAM = 31; const val TRACK_CHANGED = 32
    const val DRUM_STEP = 33; const val BK_LIST = 34; const val BK_GET = 35; const val BK_PUT = 36; const val LIVE = 77
    /** What the FM-1 says on its own, never as an answer. */
    val PUSHED = setOf(CHANGED, RELOAD, STEP_CHANGED, TRACK_CHANGED)
}

object Fmt {
    const val INT = 0; const val PCT = 1; const val BIPCT = 2; const val DB = 6; const val SEMI = 7; const val ENUM = 8; const val NOTE = 10
    const val ONOFF = 11; const val OCT = 12; const val SWING = 14; const val FILT = 15
}

object Live { const val STATE = 0; const val PLAY = 1; const val KEY = 2; const val REC = 4; const val UNDO = 5; const val MASTER = 11 }
object Layer { const val GLO = 6; const val SAVE = 7 }

/** Drum lanes (drums.c LANE_NOTE): name and GM note. */
val LANES = listOf(
    "KICK" to 36, "KICK 2" to 35, "SNARE" to 38, "CLAP" to 39, "HAT" to 42, "OPEN HAT" to 46, "PEDAL" to 44, "RIM" to 37,
    "SNARE 2" to 40, "LOW TOM" to 43, "HI TOM" to 48, "CRASH" to 49, "RIDE" to 51, "SHAKER" to 70, "CONGA" to 63, "COWBELL" to 56,
)
val LEVELS = listOf("NORM", "GHOST", "SOFT", "HARD")

// ---- encodings

/** v14: value + 8192 as two 7-bit bytes, the low one first. */
fun v14(value: Int): List<Int> { val x = value.coerceIn(-8192, 8191) + 8192; return listOf(x and 0x7f, x shr 7 and 0x7f) }
fun v14(lo: Int, hi: Int) = (lo and 0x7f or (hi and 0x7f shl 7)) - 8192
/** n × 7 bits, the low ones first. */
fun u7(value: Long, n: Int): List<Int> = List(n) { (value shr 7 * it and 0x7f).toInt() }
/** Groups of up to 7 bytes, each after a byte with their top bits. */
fun pack7(data: ByteArray): List<Int> = data.toList().chunked(7).flatMap { g ->
    listOf(g.foldIndexed(0) { j, top, b -> if (b < 0) top or (1 shl j) else top }) + g.map { it.toInt() and 0x7f }
}
fun unpack7(data: List<Int>): ByteArray = data.chunked(8).flatMap { g -> g.drop(1).mapIndexed { j, b -> (b and 0x7f or ((g[0] shr j and 1) shl 7)).toByte() } }.toByteArray()
fun text(s: String): List<Int> = s.map { if (it.code in 32..126) it.code else 0x3f } + 0

fun frame(cmd: Int, args: List<Int> = emptyList()): ByteArray {
    require(args.all { it in 0..127 }) { "SysEx data byte out of range" }
    return ByteArray(args.size + 6) { i -> when (i) { 0 -> 0xf0; 1 -> 0x7d; 2 -> 0x46; 3 -> 0x4c; 4 -> cmd and 0x7f; args.size + 5 -> 0xf7; else -> args[i - 5] }.toByte() }
}

/** The command and its bytes, or null for anything that is not SLOOP's. */
fun parse(data: ByteArray): Pair<Int, List<Int>>? {
    if (data.size < 6 || data.last() != 0xf7.toByte() || data[0] != 0xf0.toByte() || data[1].toInt() != 0x7d || data[2].toInt() != 0x46 || data[3].toInt() != 0x4c) return null
    return data[4].toInt() to List(data.size - 6) { data[it + 5].toInt() and 0xff }
}

/** Reads an answer in order. Past its end it throws. */
class Reader(private val a: List<Int>) {
    private var i = 0
    val left get() = a.size - i
    fun b() = if (i < a.size) a[i++] else throw IllegalStateException("short frame")
    fun v(): Int { val lo = b(); return v14(lo, b()) }
    fun s() = buildString { while (true) { val c = b(); if (c == 0) break; append(c.toChar()) } }
    fun u(n: Int): Long { var v = 0L; for (k in 0 until n) v = v or ((b() and 0x7f).toLong() shl 7 * k); return v }
    fun rest(): List<Int> = a.subList(i, a.size).also { i = a.size }
}

// ---- what is read

class Info(val version: String, val engines: List<String>, val params: Int, val globals: Int, val steps: Int, val own: Int, val tracks: Int, val proto: Int)

fun info(args: List<Int>): Info {
    val r = Reader(args)
    val version = r.s()
    val n = r.b(); val p = r.b(); val g = r.b(); val steps = r.b(); val own = r.b()
    val engines = List(n) { r.s() }
    var tracks = 1; var proto = 2
    if (r.left > 0) { tracks = r.b(); proto = 3 }
    if (r.left > 0) proto = r.b()
    return Info(version, engines, p, g, steps, own, tracks, proto)
}

/** What a parameter is: its name, its range and how it is said. */
data class Desc(val key: String, val label: String, val fmt: Int, val min: Int, val max: Int, val def: Int, val names: List<String> = emptyList(), val unit: String = "")

fun desc(args: List<Int>): Desc {
    val r = Reader(args)
    r.b(); r.b()
    val fmt = r.b(); val min = r.v(); val max = r.v(); val def = r.v(); val label = r.s(); val unit = r.s()
    val names = buildList { if (fmt == Fmt.ENUM) while (r.left > 0) add(r.s()) }
    return Desc("", label, fmt, min, max, def, names, unit)
}

enum class Time { Note, Tie, Rest }

/** A step of a part: up to four notes, or a tie, or nothing. */
data class Step(val notes: List<Int> = emptyList(), val time: Time = Time.Rest, val flags: Int = 0, val vel: Int = 100, val lvl: Int = 0, val rat: Int = 0) {
    fun bytes(): List<Int> {
        val n = if (time == Time.Note) notes.take(4) else emptyList()
        return listOf(n.size) + List(4) { n.getOrElse(it) { 0 } } + listOf(if (n.isNotEmpty()) 0 else if (time == Time.Tie) 1 else 2, flags and 0x7f, vel.coerceIn(1, 127), lvl and 0x7f, rat and 0x7f, (lvl shr 7 and 1) or ((rat shr 7 and 1) shl 1))
    }
    companion object {
        fun read(r: Reader): Step {
            val n = r.b(); val all = List(4) { r.b() }
            val time = Time.entries.getOrElse(r.b()) { Time.Rest }; val flags = r.b(); val vel = r.b()
            var lvl = 0; var rat = 0
            if (r.left >= 3) { lvl = r.b(); rat = r.b(); val hi = r.b(); lvl = lvl or ((hi and 1) shl 7); rat = rat or ((hi and 2) shl 6) }
            return Step(all.take(n), time, flags, vel, lvl, rat)
        }
    }
}

/** A lane of a drum step. */
data class Hit(val on: Boolean = false, val level: Int = 0, val ratchet: Int = 0)

fun hits(r: Reader): List<Hit> {
    val on = r.u(3); val lvl = r.u(5); val rat = r.u(5)
    return List(16) { l -> Hit(on shr l and 1 == 1L, (lvl shr 2 * l and 3).toInt(), (rat shr 2 * l and 3).toInt()) }
}
fun hitBytes(index: Int, lanes: List<Hit>): List<Int> {
    var on = 0L; var lvl = 0L; var rat = 0L
    lanes.forEachIndexed { l, h -> if (h.on) { on = on or (1L shl l); lvl = lvl or ((h.level and 3).toLong() shl 2 * l); rat = rat or ((h.ratchet and 3).toLong() shl 2 * l) } }
    return listOf(index) + u7(on, 3) + u7(lvl, 5) + u7(rat, 5)
}

class Meter(val step: Int, val length: Int, val meter: Int) {
    /** How loud it is, 0 to 1. */
    val level get() = if (meter == 0) 0f else ((meter - 48) / 80f).coerceIn(0f, 1f)
}

/** What the FM-1 is doing now (LIVE, v12). */
class Now(
    val playing: Boolean, val songMode: Boolean, val songPlays: Boolean, val canUndo: Boolean, val canRedo: Boolean, val bpm: Int, val section: Int, val next: Int,
    val mutes: Int, val solos: Int, val rec: Int, val sel: Int, val entry: Int, val entries: Int, val bar: Int, val entryBars: Int, val stored: Int, val tracks: List<Meter>,
)

fun now(args: List<Int>, tracks: Int): Now {
    val r = Reader(args)
    r.b()
    val f = r.b(); val f2 = r.b(); val bpm = r.v(); val section = r.b() - 1; val next = r.b() - 1
    r.b(); r.b()
    val mutes = r.b(); val solos = r.b(); val rec = r.b(); val sel = r.b()
    r.b(); r.b()
    val entry = r.b(); val entries = r.b(); val bar = r.b(); val entryBars = r.b(); val stored = r.b()
    val meters = buildList { while (size < tracks && r.left >= 3) add(Meter(r.b(), r.b(), r.b())) }
    return Now(f and 1 != 0, f and 4 != 0, f and 8 != 0, f2 and 2 != 0, f2 and 4 != 0, bpm, section, next, mutes, solos, rec, sel, entry, entries, bar, entryBars, stored, meters)
}

// ---- the backup's objects and the song's order (SLOOP 2.5)

object Bk { const val SETTINGS = 1; val SECTIONS = listOf(2, 3, 4, 5) }
class Kept(val id: Int, val size: Int, val crc: Long)

fun kept(args: List<Int>): List<Kept> {
    val r = Reader(args)
    val rc = r.b(); check(rc == 0) { "backup list rc $rc" }
    val n = r.b()
    return buildList { while (size < n && r.left >= 11) add(Kept(r.b(), r.u(5).toInt(), r.u(5) and 0xffffffffL)) }
}
fun crc32(d: ByteArray): Long = java.util.zip.CRC32().apply { update(d) }.value

data class Entry(val section: Int, val bars: Int)

/** The song: up to 16 entries, each a section A to D for 1 to 64 bars. It lives in bytes 48 to 83 of the settings. */
data class Order(val loop: Boolean, val entries: List<Entry>) {
    val valid get() = entries.size in 1..MOST && entries.all { it.section in 0..3 && it.bars in 1..BARS }
    val bars get() = entries.sumOf { it.bars }
    /** The settings with this order, and all the rest as it was. */
    fun into(b: ByteArray): ByteArray = b.copyOf().also { o ->
        o[OFF] = entries.size.toByte(); o[OFF + 1] = if (loop) 1 else 0; o[OFF + 2] = 0; o[OFF + 3] = 0
        for (i in 0 until MOST) { val e = entries.getOrElse(i) { Entry(i % 4, 4) }; o[OFF + 4 + 2 * i] = e.section.toByte(); o[OFF + 5 + 2 * i] = e.bars.toByte() }
    }
    companion object {
        const val MOST = 16; const val BARS = 64; const val OFF = 48; const val SIZE = 36
        fun isIn(b: ByteArray) = b.size >= OFF + SIZE && b[0].toInt() == 0x33 && b[1].toInt() == 0x52 && b[2].toInt() == 0x45 && b[3].toInt() == 0x50
        fun read(b: ByteArray) = Order(b[OFF + 1].toInt() == 1, List(minOf(b[OFF].toInt(), MOST)) { Entry(b[OFF + 4 + 2 * it].toInt(), b[OFF + 5 + 2 * it].toInt()) })
    }
}

/** Cuts what arrives over USB into whole messages: an answer can come in many pieces, with the clock in between. */
class Framer(private val whole: (ByteArray) -> Unit) {
    private var long: java.io.ByteArrayOutputStream? = null
    private var head = 0
    private val rest = mutableListOf<Int>()
    private fun more(s: Int) = when { s < 0xf0 -> if (s shr 4 == 0xc || s shr 4 == 0xd) 1 else 2; s == 0xf1 || s == 0xf3 -> 1; s == 0xf2 -> 2; else -> 0 }
    fun feed(d: ByteArray, from: Int = 0, n: Int = d.size) { for (i in from until from + n) one(d[i].toInt() and 0xff) }
    private fun one(b: Int) {
        if (b >= 0xf8) return whole(byteArrayOf(b.toByte()))
        long?.let { l ->
            if (b < 0x80) { if (l.size() < MOST) l.write(b); return }
            long = null
            if (b == 0xf7) { if (l.size() < MOST) { l.write(b); whole(l.toByteArray()) }; return }
        }
        if (b == 0xf0) { long = java.io.ByteArrayOutputStream().apply { write(b) }; head = 0; rest.clear(); return }
        if (b >= 0x80) { head = if (more(b) > 0) b else 0; rest.clear(); if (b == 0xf6) whole(byteArrayOf(b.toByte())); return }
        if (head == 0) return
        rest += b
        if (rest.size == more(head)) { whole(byteArrayOf(head.toByte(), *ByteArray(rest.size) { rest[it].toByte() })); rest.clear(); if (head >= 0xf0) head = 0 }
    }
    private companion object { const val MOST = 65536 }
}
