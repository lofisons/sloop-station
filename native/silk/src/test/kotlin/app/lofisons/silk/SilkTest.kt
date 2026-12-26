package app.lofisons.silk

import androidx.compose.ui.geometry.Offset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class SilkTest {
    @Test fun thirtySixPalettesAndPlataFirst() {
        assertEquals(36, PALETTES.size)
        assertEquals("plata" to "naranja", Silk.of("nobody", "nothing").let { it.palette.id to it.accent.id })
        for (p in PALETTES) {
            assertEquals(p.id, 8, p.channels.size)
            assertTrue("${p.id}: its words are read", contrast(p.soft, p.ground) >= 4.45 && contrast(p.ink, p.ground) >= 4.45)
        }
    }

    // the values core/palettes.ts gives for the same three colours
    @Test fun aPersonsPaletteIsWorkedOutAsTheWebDoes() {
        val p = tinted(Tint(0x101820, 0xf2aa4c, 0xe94b3c))
        assertTrue(p.dark)
        assertEquals(listOf(0x181d22, 0x0c1319, 0x272724, 0xbc8741, 0x080c10, 0x8e6938, 0x3b3429, 0xe58c95), listOf(p.plate, p.well, p.cap, p.soft, p.side, p.edge, p.hair, p.stop))
        assertEquals(Accent("propio", "El tuyo", 0xe94b3c, 0x97dbab, 0x8e76ec), p.accents[0])
        assertEquals(0xc28b43, p.accents.first { it.id == "plata" }.tone)
        val q = tinted(Tint(0xf4ecd8, 0x1d3557, 0xe63946))
        assertTrue(!q.dark)
        assertEquals(listOf(0xf4ecd8, 0xe5dfcf, 0xf8f4e8, 0x516176, 0x374b66, 0x7b8896, 0xd2cfc3, 0xc36e77), listOf(q.plate, q.well, q.cap, q.soft, q.side, q.edge, q.hair, q.stop))
        assertEquals(0x539568 to 0x8b73e9, q.accents[0].live to q.accents[0].drift)
    }

    @Test fun aColourGoesAndComesBack() {
        for (c in intArrayOf(0xff6d1f, 0x97dbab, 0x8e76ec, 0x0e0e0e, 0xf6f6f6)) assertEquals(written(c), written(colour(lch(c))))
        assertEquals(listOf(0xff6600, 0xff6d1f, null, null), listOf("#f60", "FF6D1F", "#12", "naranja").map(::colourOf))
    }

    @Test fun titlesAreUnderTheirLetter() {
        val all = listOf("El faro" to 'F', "Ánimo" to 'A', "The Wall" to 'W', "99 noches" to '#', "宇宙" to '宇', "Laberinto" to 'L', "" to '#')
        for ((t, c) in all) assertEquals(t, c, initial(t))
    }

    @Test fun aHandGoesRoundTheShortWay() {
        assertEquals(90f, turned(Offset(1f, 0f), Offset(0f, 1f)), 1e-3f)
        assertEquals(20f, turned(Offset(-1f, 0.17632698f), Offset(-1f, -0.17632698f)), 1e-3f)
    }

    @Test fun theShadowNeverShowsOverItsWords() {
        for (loud in listOf(0f, 0.3f, 1f, 9f)) for (o in shadow(40f, loud)) assertTrue("$loud $o", o.x > 0 && o.y > 0)
        assertEquals(1, shadow(40f, 0f).size)
    }

    @Test fun theScreenHoldsTheSignalStill() {
        val wave = FloatArray(2048) { sin(it / 64f * 2 * PI.toFloat() + 1f) * 0.5f }
        val at = crossing(wave, 1024)
        assertTrue(wave[at - 1] < 0 && wave[at] >= 0 && at in 960..1024)
        assertEquals(0, crossing(FloatArray(64), 64))
        assertEquals(0f, loudness(FloatArray(64)), 0f)
        assertTrue(loudness(wave) in 0.7f..0.85f)
    }

    @Test fun clocks() = assertEquals(listOf("0:00", "4:05", "1:02:09"), listOf(-3.0, 245.9, 3729.0).map(::clock))

    @Test fun namesAreSounded() {
        assertEquals("マレア・バジャ", katakana("Marea Baja"))
        assertEquals("宇多田", katakana("宇多田"))
        assertNull(katakana("Fen").firstOrNull { it in 'a'..'z' })
    }
}
