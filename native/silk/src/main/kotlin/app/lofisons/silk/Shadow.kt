// Words that stand on a shadow of the accent. It is always a little below them;
// it swells with what sounds, and never so much that it shows over the letters:
// it is a shadow, not an outline.
package app.lofisons.silk

import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.style.TextOverflow
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin

/** Where the shadow of letters `px` tall is printed, for how loud it is. */
fun shadow(px: Float, loud: Float): List<Offset> {
    val rest = Offset(px * 0.08f, px * 0.08f)
    val swell = px * 0.075f * loud.coerceIn(0f, 1f).pow(1.4f)
    if (swell < 0.3f) return listOf(rest)
    return List(12) { val a = it * PI.toFloat() / 6; rest + Offset(cos(a), sin(a)) * swell } + rest
}

/** `loud` null: no shadow now. Both are read only as it is drawn. */
@Composable
fun Shadowed(text: String, style: TextStyle, modifier: Modifier = Modifier, lines: Int = 1, color: ColorProducer? = null, loud: () -> Float?) {
    val silk = LocalSilk.current
    var laid by remember { mutableStateOf<TextLayoutResult?>(null) }
    BasicText(
        text,
        modifier.graphicsLayer().drawBehind {
            val at = loud() ?: return@drawBehind
            val words = laid ?: return@drawBehind
            for (off in shadow(style.fontSize.toPx(), at)) drawText(words, silk.tone, off)
        },
        style, onTextLayout = { laid = it }, overflow = TextOverflow.Ellipsis, maxLines = lines, color = color ?: ColorProducer { silk.ink },
    )
}
