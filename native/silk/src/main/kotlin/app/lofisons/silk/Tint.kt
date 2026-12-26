// A palette made by a person: three colours, and the rest is worked out, as
// `core/palettes.ts` and `core/tint.ts` do. They are used as they were chosen.
package app.lofisons.silk

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cbrt
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/** Paper, ink and accent, each 0xrrggbb. */
data class Tint(val paper: Int, val ink: Int, val tone: Int)

private fun parts(c: Int) = intArrayOf(c shr 16 and 255, c shr 8 and 255, c and 255)
private fun join(r: Int, g: Int, b: Int) = (r shl 16) or (g shl 8) or b
private fun open(x: Int) = (x / 255.0).let { if (it <= 0.04045) it / 12.92 else ((it + 0.055) / 1.055).pow(2.4) }
private fun shut(x: Double) = ((if (x <= 0.0031308) 12.92 * x else 1.055 * x.pow(1 / 2.4) - 0.055).coerceIn(0.0, 1.0) * 255).roundToInt()

/** `a` moved `k` of the way towards `b`. */
fun mix(a: Int, b: Int, k: Double): Int {
    val (p, q) = parts(a) to parts(b)
    return join((p[0] + (q[0] - p[0]) * k).roundToInt(), (p[1] + (q[1] - p[1]) * k).roundToInt(), (p[2] + (q[2] - p[2]) * k).roundToInt())
}

private fun light(c: Int) = parts(c).let { 0.2126 * open(it[0]) + 0.7152 * open(it[1]) + 0.0722 * open(it[2]) }

/** WCAG's, from 1 to 21. */
fun contrast(a: Int, b: Int): Double = (light(a) to light(b)).let { (x, y) -> (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05) }

private fun lab(c: Int): DoubleArray {
    val (r, g, b) = parts(c).map(::open)
    val l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    val m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    val s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return doubleArrayOf(0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s)
}
private fun linear(light: Double, a: Double, b: Double): DoubleArray {
    val l = (light + 0.3963377774 * a + 0.2158037573 * b).pow(3)
    val m = (light - 0.1055613458 * a - 0.0638541728 * b).pow(3)
    val s = (light - 0.0894841775 * a - 1.291485548 * b).pow(3)
    return doubleArrayOf(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
}
private fun unlab(l: Double, a: Double, b: Double) = linear(l, a, b).let { join(shut(it[0]), shut(it[1]), shut(it[2])) }

/** How light a colour is, how strong and which (OKLCH). */
data class Lch(val light: Double, val strong: Double, val hue: Double)

fun lch(c: Int): Lch {
    val (l, a, b) = lab(c)
    val strong = hypot(a, b)
    return if (strong < 0.0005) Lch(l, 0.0, 0.0) else Lch(l, strong, (atan2(b, a) * 180 / PI + 360) % 360)
}

private fun at(c: Lch) = linear(c.light, c.strong * cos(c.hue * PI / 180), c.strong * sin(c.hue * PI / 180))
private fun shown(c: Lch) = at(c).all { it >= -0.0001 && it <= 1.0001 }

/** The strongest a hue can be at that light, on a screen. */
fun within(light: Double, hue: Double): Double {
    var (a, b) = 0.0 to 0.4
    repeat(18) { val m = (a + b) / 2; if (shown(Lch(light, m, hue))) a = m else b = m }
    return a
}
fun colour(c: Lch): Int = at(if (shown(c)) c else c.copy(strong = min(c.strong, within(c.light, c.hue)))).let { join(shut(it[0]), shut(it[1]), shut(it[2])) }

/** What somebody types as a colour: "#f60", "FF6D1F". Null when it is none. */
fun colourOf(text: String): Int? {
    val t = text.trim().removePrefix("#").lowercase()
    if (!t.matches(Regex("[0-9a-f]{3}|[0-9a-f]{6}"))) return null
    return (if (t.length == 3) t.map { "$it$it" }.joinToString("") else t).toInt(16)
}
fun written(c: Int) = "#" + c.toString(16).padStart(6, '0')

/** From `a` towards `b`, the first step that is seen against all of `over`. */
private fun reach(a: Int, b: Int, over: List<Int>, ratio: Double): Int {
    var k = 0.0
    while (k <= 1) {
        val c = mix(a, b, k)
        if (over.all { contrast(c, it) >= ratio }) return c
        k += 0.02
    }
    return b
}

/** The same colour, as light or as dark as it takes to be seen on `plate` (3 : 1). */
private fun seen(c: Int, plate: Int): Int {
    val (light, a, b) = lab(c)
    val way = if (lab(plate)[0] > 0.5) -0.01 else 0.01
    var (out, l) = c to light
    while (l > 0 && l < 1 && contrast(out, plate) < 3) { out = unlab(l, a, b); l += way }
    return out
}
private fun differ(a: Int, b: Int): Double { val (p, q) = lab(a) to lab(b); return sqrt((0..2).sumOf { (p[it] - q[it]).pow(2) }) }

/** One could be taken for the other: they look alike, or are the same hue. */
private fun alike(a: Int, b: Int): Boolean {
    val (p, q) = lab(a) to lab(b)
    val turn = abs(atan2(p[2], p[1]) - atan2(q[2], q[1]))
    return differ(a, b) < 0.075 || (hypot(p[1], p[2]) > 0.05 && hypot(q[1], q[2]) > 0.05 && min(turn, 2 * PI - turn) < 0.35)
}

private const val MINT = 0x97dbab
private const val OBSIDIAN = 0x8e76ec
private const val HONEY = 0xe9d487
private const val SKY = 0x7bc5ef
private const val ROSE = 0xee9abf
private const val ORANGE = 0xf6af7e
private val FAMILY = listOf(ORANGE, MINT, OBSIDIAN, HONEY, SKY, ROSE, 0xcc96e1, 0x77cfd1)

/** The whole palette three colours make. Its id is `propia` and its first accent `propio`. */
fun tinted(t: Tint, name: String = "La tuya"): Palette {
    val dark = lab(t.paper)[0] < lab(t.ink)[0]
    val plate = if (dark) mix(t.paper, t.ink, 0.035) else t.paper
    val cap = if (dark) mix(t.paper, t.ink, 0.1) else mix(t.paper, 0xffffff, 0.4)
    val over = listOf(t.paper, plate, cap)
    val named = PALETTES[0].accents.map { Triple(it.id, it.name, if (it.id == "plata") mix(t.ink, plate, 0.22) else seen(it.tone, plate)) }
    val accents = (listOf(Triple("propio", "El tuyo", t.tone)) + named).map { (id, word, tone) ->
        fun free(from: List<Int>, but: List<Int>) = (listOf(from[0]) + from.drop(1).map { seen(it, plate) }).firstOrNull { c -> but.none { alike(c, it) } } ?: from[0]
        val live = free(listOf(seen(MINT, plate), MINT, SKY, HONEY), listOf(tone))
        Accent(id, word, tone, live, free(listOf(seen(OBSIDIAN, plate), OBSIDIAN, ROSE, SKY, ORANGE), listOf(tone, live)))
    }
    return Palette(
        "propia", name, dark, t.paper, plate,
        well = if (dark) mix(t.paper, 0, 0.22) else mix(t.paper, t.ink, 0.07), cap = cap, ink = t.ink,
        soft = reach(mix(t.ink, t.paper, 0.24), t.ink, over, 4.5), side = if (dark) mix(t.paper, 0, 0.5) else mix(t.ink, t.paper, 0.12),
        edge = reach(mix(cap, t.ink, 0.2), t.ink, over, 3.0), hair = mix(plate, t.ink, 0.16), stop = seen(0xe58c95, plate),
        channels = FAMILY.map { seen(it, plate) }, accents = accents,
    )
}
