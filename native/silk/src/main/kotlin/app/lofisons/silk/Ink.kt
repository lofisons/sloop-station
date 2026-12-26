// What everything is printed with: a palette's colours, the faces and the signs.
package app.lofisons.silk

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/** One of the accents a person can choose, and the two that step aside for it. */
@Immutable
data class Accent(val id: String, val name: String, val tone: Int, val live: Int, val drift: Int)

/** A palette as it was worked out by `core/palettes.ts`. */
@Immutable
data class Palette(
    val id: String, val name: String, val dark: Boolean,
    val ground: Int, val plate: Int, val well: Int, val cap: Int, val ink: Int, val soft: Int,
    val side: Int, val edge: Int, val hair: Int, val stop: Int,
    val channels: List<Int>, val accents: List<Accent>,
)

/** A colour written 0xrrggbb. */
fun rgb(c: Int) = Color(c or (0xff shl 24))

/** The inks of a view, and whether what it draws may move. */
@Immutable
data class Silk(val palette: Palette, val accent: Accent, val still: Boolean = false, val grain: Boolean = false) {
    /** Behind everything. */
    val ground = rgb(palette.ground)
    /** What the parts stand on. */
    val plate = rgb(palette.plate)
    /** Sunk: a groove, a window, a field. */
    val well = rgb(palette.well)
    /** The top of what is pressed or turned. */
    val cap = rgb(palette.cap)
    val ink = rgb(palette.ink)
    val soft = rgb(palette.soft)
    /** The side of a thing that stands. */
    val side = rgb(palette.side)
    /** An outline at rest. Where the hand is, it is the ink. */
    val edge = rgb(palette.edge)
    val hair = rgb(palette.hair)
    /** What the hand sets; what sounds; what something else moves; what is in danger. */
    val tone = rgb(accent.tone)
    val live = rgb(accent.live)
    val drift = rgb(accent.drift)
    val stop = rgb(palette.stop)
    val channels = palette.channels.map(::rgb)
    val dark get() = palette.dark

    companion object {
        /** A palette or an accent nobody knows is the first: Plata, and orange. */
        fun of(palette: String, accent: String, still: Boolean = false, grain: Boolean = false): Silk =
            of(PALETTES.firstOrNull { it.id == palette } ?: PALETTES[0], accent, still, grain)

        fun of(palette: Palette, accent: String, still: Boolean = false, grain: Boolean = false) =
            Silk(palette, palette.accents.firstOrNull { it.id == accent } ?: palette.accents[0], still, grain)
    }
}

val LocalSilk = staticCompositionLocalOf { Silk.of("plata", "naranja") }

@Composable
fun Printed(silk: Silk, content: @Composable () -> Unit) = CompositionLocalProvider(LocalSilk provides silk, content = content)

object Face {
    @OptIn(ExperimentalTextApi::class)
    private fun of(res: Int, vararg weights: Int) =
        FontFamily(weights.map { Font(res, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it))) })

    /** The interface's voice: figures of one width. */
    val mono = of(R.font.silk_mono, 400, 500, 600)
    val read = of(R.font.silk_read, 400, 500, 600)

    /** A view's one loud word. */
    val display = FontFamily(Font(R.font.silk_display))

    /** A figure that is read at a glance. */
    val pixel = FontFamily(Font(R.font.silk_pixel))
}

/** The voices of the words, by their size. */
object Voices {
    fun mono(size: Float, weight: Int = 500) = TextStyle(fontFamily = Face.mono, fontSize = size.sp, lineHeight = 1.3.em, fontWeight = FontWeight(weight))
    fun caps(size: Float = 12f) = mono(size, 600).copy(letterSpacing = 0.06.em)
    fun read(size: Float, weight: Int = 400) = TextStyle(fontFamily = Face.read, fontSize = size.sp, lineHeight = 1.35.em, fontWeight = FontWeight(weight))
    fun display(size: Float) = TextStyle(fontFamily = Face.display, fontSize = size.sp, lineHeight = 1.2.em)
    fun pixel(size: Float) = TextStyle(fontFamily = Face.pixel, fontSize = size.sp, lineHeight = 1.15.em)
}

@Composable
fun Words(text: String, style: TextStyle, color: Color = LocalSilk.current.ink, modifier: Modifier = Modifier, lines: Int = 1) =
    BasicText(text, modifier, style.copy(color = color), overflow = TextOverflow.Ellipsis, maxLines = lines)

/** The word over a control. */
@Composable
fun Legend(word: String, modifier: Modifier = Modifier, color: Color = LocalSilk.current.soft) = Words(word.uppercase(), Voices.caps(11f), color, modifier)

/** A sign on its 20 by 20 grid: an outline for the shape and a hairline for its detail. */
@Immutable
class Sign(line: String? = null, fine: String? = null, solid: String? = null) {
    private val drawn by lazy { listOf(line, fine, solid).map { d -> d?.let { PathParser().parsePathString(it).toPath() } } }
    val line: Path? get() = drawn[0]
    val fine: Path? get() = drawn[1]
    val solid: Path? get() = drawn[2]
}

/** A sign, for the eye alone: what it is a sign of says what it does. */
@Composable
fun Glyph(name: String, size: Dp = 18.dp, color: Color = LocalSilk.current.ink, modifier: Modifier = Modifier) {
    val sign = requireNotNull(SIGNS[name]) { "no sign is called $name" }
    Box(modifier.size(size).drawBehind {
        scale(this.size.width / 20f, androidx.compose.ui.geometry.Offset.Zero) {
            sign.line?.let { drawPath(it, color, style = Stroke(1.6f, 3.2f, join = StrokeJoin.Miter)) }
            sign.fine?.let { drawPath(it, color, style = Stroke(1.15f, 3.2f, join = StrokeJoin.Miter)) }
            sign.solid?.let { drawPath(it, color) }
        }
    })
}

/** A line between two things. */
@Composable
fun Hair(modifier: Modifier = Modifier, color: Color = LocalSilk.current.hair) = Box(modifier.background(color))
