// A disc: an outline with its name over the hub and who it is by under it, in
// katakana. The words turn with it; the lines round it stay put.
package app.lofisons.silk

import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

private val NO_TURN = { 0f }

/** Under 90 dp it is only its lines. `turn` in turns, read only as it is drawn. */
@Composable
fun Disc(title: String, artist: String, modifier: Modifier = Modifier, turn: () -> Float = NO_TURN) {
    val silk = LocalSilk.current
    val context = LocalContext.current
    val kana = remember(artist) { katakana(artist) }
    val faces = remember { context.resources.run { getFont(R.font.silk_mono) to getFont(R.font.silk_display) } }
    Box(modifier.semantics { contentDescription = listOf(title, artist).filter { it.isNotEmpty() }.joinToString(", ") }) {
        Canvas(Modifier.fillMaxSize()) {
            ring(1f, silk.edge, 1.5f)
            for (f in floatArrayOf(0.965f, 0.383f, 0.295f, 0.275f, 0.22f)) ring(f, silk.hair, 1f)
            ring(0.125f, silk.edge, 1.5f)
        }
        Box(Modifier.fillMaxSize().graphicsLayer { rotationZ = turn() * 360f }.drawBehind {
            if (size.width < 90.dp.toPx()) return@drawBehind
            val u = size.width / 100f
            val name = title.uppercase()
            around(name, faces.first, minOf(5.3f, 78f / maxOf(1, name.length)) * u, 31.4f * u, true, silk.ink, 0.08f)
            around(kana, faces.second, minOf(5.3f, 100f / (maxOf(1, kana.length) * 1.15f)) * u, 38.7f * u, false, silk.ink, 0.13f)
        })
    }
}

/** A ring at `f` of the way out. */
internal fun DrawScope.ring(f: Float, color: Color, wide: Float) =
    drawCircle(color, size.width / 2 * f - if (f == 1f) wide.dp.toPx() / 2 else 0f, style = Stroke(wide.dp.toPx()))

/** Words on a circle, in the middle of its top or of its bottom, always the right way up. */
private fun DrawScope.around(words: String, face: Typeface, px: Float, r: Float, top: Boolean, color: Color, open: Float) = drawIntoCanvas {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = face
        if (top) fontVariationSettings = "'wght' 600"
        textSize = px
        letterSpacing = open
        textAlign = Paint.Align.CENTER
        this.color = color.toArgb()
    }
    val box = RectF(center.x - r, center.y - r, center.x + r, center.y + r)
    val path = android.graphics.Path().apply { addArc(box, 180f, if (top) 180f else -180f) }
    it.nativeCanvas.drawTextOnPath(words, path, 0f, 0f, paint)
}
