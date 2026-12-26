// SPDX-License-Identifier: GPL-3.0-only
package app.lofisons.sloop

import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class SloopTest {
    // ---- the wire: the same examples as tests/protocol.test.mjs

    @Test fun numbersGoAndComeBack() {
        for (v in listOf(-8192, -64, -1, 0, 1, 90, 127, 8191)) assertEquals(v, v14(v)[0].let { v14(it, v14(v)[1]) })
        assertEquals(listOf(0, 64), v14(0))
        val d = ByteArray(300) { (it * 91).toByte() }
        assertArrayEquals(d, unpack7(pack7(d)))
        assertTrue(pack7(d).all { it in 0..127 })
        assertEquals(0xcbf43926L, crc32("123456789".toByteArray()))
        assertEquals(0xffffffffL, Reader(u7(0xffffffffL, 5)).u(5))
    }

    @Test fun aFrameIsSloopsOrNothing() {
        assertEquals("f07d464c0107f7", frame(1, listOf(7)).joinToString("") { "%02x".format(it) })
        assertEquals(1 to listOf(7), parse(frame(1, listOf(7))))
        assertEquals(null, parse(byteArrayOf(0xf0.toByte(), 1, 2, 3, 4, 5, 0xf7.toByte())))
        assertTrue(runCatching { frame(1, listOf(128)) }.isFailure)
    }

    @Test fun stepsGoAndComeBack() {
        for (s in listOf(Step(listOf(60, 63, 67), Time.Note, 5, 90, 0xe4, 0x9b), Step(time = Time.Tie), Step())) assertEquals(s, Step.read(Reader(s.bytes())))
        val l = List(16) { if (it % 3 == 0) Hit(true, it % 4, (it + 1) % 4) else Hit() }
        assertEquals(l, hits(Reader(hitBytes(9, l).drop(1))))
    }

    @Test fun theSongLivesInTheSettings() {
        val b = ByteArray(120) { it.toByte() }.also { byteArrayOf(0x33, 0x52, 0x45, 0x50).copyInto(it) }
        val o = Order(true, listOf(Entry(0, 4), Entry(2, 64), Entry(3, 1)))
        val w = o.into(b)
        assertTrue(Order.isIn(w))
        assertEquals(o, Order.read(w))
        assertArrayEquals(b.copyOfRange(0, 48), w.copyOfRange(0, 48))
        assertArrayEquals(b.copyOfRange(84, 120), w.copyOfRange(84, 120))
        assertFalse(Order(false, emptyList()).valid)
        assertFalse(Order(false, listOf(Entry(0, 65))).valid)
    }

    @Test fun anAnswerInPiecesIsOneMessage() {
        val got = mutableListOf<String>()
        val f = Framer { m -> got += m.joinToString("") { "%02x".format(it) } }
        fun feed(vararg b: Int) = f.feed(ByteArray(b.size) { b[it].toByte() })
        feed(0xf0, 0x7d, 0x46); feed(0x4c, 1, 0xf8, 2); feed(3, 0xf7, 0x90, 60, 100, 62, 90)
        feed(0xf0, 1, 2, 0x80, 60, 0) // cut short: dropped
        feed(0xc0, 5, 0xfe)
        assertEquals(listOf("f8", "f07d464c010203f7", "903c64", "903e5a", "803c00", "c005", "fe"), got)
    }

    @Test fun valuesAreSaidAsTheFm1Says() {
        assertEquals("0.0 dB", TRACK[p("LEVEL")].say(104)); assertEquals("-inf", TRACK[p("LEVEL")].say(0))
        assertEquals("LP 50%", TRACK[p("TFLT")].say(-32)); assertEquals("OFF", TRACK[p("TFLT")].say(0))
        assertEquals("1/16", TRACK[p("SDIV")].say(2)); assertEquals("C4", noteName(60))
        assertEquals(63, TRACK.size); assertEquals(30, INFO.pages(false).size)
        assertEquals("KIT", INFO.pages(true).first().title)
    }
    private val INFO = Info("", ENGINES, TRACK.size + 8, GLOBAL.size, 64, TRACK.size, 4, 12)

    // ---- the FM-1 of the demo, as tests/device.test.mjs

    private fun with(fm1: (TestScope) -> Demo = { Demo(it) }, body: suspend TestScope.(Device, Demo) -> Unit) = runTest {
        val demo = fm1(this)
        val d = Device(demo, this)
        d.connect()
        try { body(d, demo) } finally { d.close(); coroutineContext.cancelChildren() }
    }

    @Test fun itConnectsAndKnowsWhatThereIs() = with { d, _ ->
        assertEquals("FELUCCA SLOOP 2.7 (DEMO)", d.info!!.version)
        assertEquals("ANALOG", d.engine(0)); assertEquals("DRUMS", d.engine(3))
        assertEquals("CUT", d.desc(At(false, TRACK.size + 2)).label)
        d.select(3)
        assertEquals("KIT", d.desc(At(false, TRACK.size)).label)
        assertEquals("ACOUSTIC", d.desc(At(false, TRACK.size)).let { it.say(d.value(At(false, TRACK.size))) })
    }

    @Test fun aKnobGoesBothWays() = with { d, fm1 ->
        d.set(At(false, p("REV")), 0, 77); assertEquals(77, fm1.tracks[0].p[p("REV")])
        d.set(At(false, p("REV")), 1, 400); assertEquals(127, fm1.tracks[1].p[p("REV")]); assertEquals(127, d.tracks[1].values[p("REV")])
        d.set("BPM", 120); assertEquals(120, fm1.g[g("BPM")])
        fm1.turn(false, p("ATK"), 33); delay(20)
        assertEquals(33, d.value(At(false, p("ATK")))); assertEquals(0 to At(false, p("ATK")), d.touched)
        fm1.pick(2); delay(50); assertEquals(2, d.sel)
    }

    @Test fun stepsAreWrittenAndHeardOf() = with { d, fm1 ->
        d.pattern(0); assertEquals(1, d.lit(0, 0)); assertEquals(0, d.lit(0, 1))
        d.write(0, 1, Step(listOf(48), Time.Note)); assertEquals(listOf(48), fm1.tracks[0].steps[1].notes)
        d.pattern(3); d.write(1, List(16) { Hit(it == 2, 3) }); assertEquals(3, fm1.tracks[3].hits[1][2].level)
        fm1.edit(2, Step(time = Time.Tie)); delay(50); assertEquals(2, d.lit(0, 2))
        fm1.press(60, true); delay(5); assertEquals(listOf(60), d.held[0].toList())
        fm1.press(60, false); delay(5); assertTrue(d.held[0].isEmpty())
    }

    @Test fun theSongIsReadAndWrittenOnlyWhenStopped() = with { d, fm1 ->
        val (o, stored) = d.readSong()
        assertEquals(4, o.entries.size); assertEquals(listOf(true, true, false, false), stored)
        val n = Order(true, listOf(Entry(0, 2), Entry(1, 1)))
        d.play(1); assertFalse(d.writeSong(n))
        d.play(0); assertTrue(d.writeSong(n)); assertEquals(n, fm1.order)
    }

    @Test fun theSongPlaysItsSectionsAndEnds() = with { d, fm1 ->
        d.writeSong(Order(false, listOf(Entry(0, 1), Entry(1, 1))))
        d.tap(Layer.SAVE, 12); assertTrue(d.now!!.songMode)
        d.play(1)
        val out = FloatArray(960)
        var peak = 0f; var seen = setOf<Int>()
        repeat(100 * 12) { fm1.render(out, 480); peak = maxOf(peak, out.maxOf { abs(it) }); if (it % 25 == 0) { advanceTimeBy(130); seen = seen + d.now!!.section } }
        assertEquals(setOf(0, 1), seen)
        assertFalse(d.now!!.playing)
        assertTrue("peak $peak", peak in 0.2f..1f)
    }

    @Test fun mutesAndSolosSayWhyItIsQuiet() = with { d, _ ->
        assertEquals(emptyList<String>(), d.quiet(0))
        d.mute(0); assertTrue(d.tracks[0].mute); assertEquals(1, d.quiet(0).size)
        d.tap(Layer.GLO, 5); assertEquals(2, d.solo); assertEquals(2, d.quiet(0).size)
    }

    @Test fun aTakeIsTrimmedLevelledAndWritten() {
        val x = FloatArray(48000 * 2 * 2) { if (it in 96000 until 120000) 1.5f else 0f }     // a quarter of a second, a second in
        val t = Take(x, 48000).trimmed().levelled()
        assertEquals(12000 + 2 * 2400, t.frames); assertEquals(0.98f, t.peak, 1e-6f)
        val out = java.io.ByteArrayOutputStream().also(t::wav).toByteArray()
        assertEquals(44 + t.frames * 4, out.size); assertEquals("RIFF", String(out, 0, 4)); assertEquals("WAVE", String(out, 8, 4))
        assertEquals(0, Take(FloatArray(100), 48000).trimmed().frames)
    }

    @Test fun theDemoIsLightEnough() {
        val d = Demo(kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default))
        d.send(frame(Cmd.LIVE, listOf(Live.PLAY, 1)))
        val b = FloatArray(512)
        val from = System.nanoTime()
        repeat(48000 * 20 / 256) { d.render(b, 256) }
        val secs = (System.nanoTime() - from) / 1e9
        println("20 s of the demo in $secs s")
        assertTrue("$secs s", secs < 10)
    }

    /** A cable that can be pulled. */
    private class Cable(val to: Port) : Port { var cut = false; override val name = ""; override var heard by to::heard; override fun send(data: ByteArray) { if (!cut) to.send(data) } }

    @Test fun anFm1ThatStopsAnsweringIsLost() = runTest {
        val cable = Cable(Demo(this))
        val d = Device(cable, this)
        d.connect()
        advanceTimeBy(5000); assertTrue(d.open)
        cable.cut = true
        advanceTimeBy(5000); assertTrue(d.lost)
        d.close(); coroutineContext.cancelChildren()
    }
}
