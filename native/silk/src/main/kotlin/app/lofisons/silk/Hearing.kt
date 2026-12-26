// What sounds, a moment at a time: the screen with the signal and how loud it
// is read the same moment. It asks for frames only while something sounds.
package app.lofisons.silk

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlin.math.exp
import kotlin.math.sqrt

@Stable
class Hearing internal constructor(size: Int) {
    val samples = FloatArray(size)

    /** Counts moments: whoever draws `samples` reads it to be drawn again. */
    var moment by mutableLongStateOf(0L)
        internal set

    /** From 0 to 1: up at once with the sound, and down in a tenth of a second. */
    var loud by mutableFloatStateOf(0f)
        internal set

    internal fun heard(seconds: Float) {
        val now = loudness(samples)
        loud = if (now > loud) now else now + (loud - now) * exp(-seconds * 10f)
        moment++
    }
}

/** How loud a stretch is, from 0 to 1. */
fun loudness(s: FloatArray): Float {
    var sum = 0f
    for (v in s) sum += v * v
    return (sqrt(sum / maxOf(1, s.size)) * 2.2f).coerceIn(0f, 1f)
}

/** `read` fills what it is given with the latest that has sounded. */
@Composable
fun rememberHearing(sounding: Boolean, size: Int = 2048, read: (FloatArray) -> Unit): Hearing {
    val hearing = remember(size) { Hearing(size) }
    val latest by rememberUpdatedState(read)
    LaunchedEffect(sounding, hearing) {
        if (!sounding) {
            hearing.samples.fill(0f)
            hearing.loud = 0f
            hearing.moment++
            return@LaunchedEffect
        }
        var last = 0L
        while (true) withFrameNanos {
            latest(hearing.samples)
            hearing.heard(if (last == 0L) 0f else (it - last) / 1e9f)
            last = it
        }
    }
    return hearing
}

/** The last crossing upwards before `to`, or 0. */
fun crossing(s: FloatArray, to: Int): Int {
    for (i in minOf(to, s.size) - 1 downTo 1) if (s[i - 1] < 0f && s[i] >= 0f) return i
    return 0
}

/** The signal, still where it crosses the middle, and what it was a moment ago in the second ink. */
@Composable
fun Scope(hearing: Hearing, name: String, modifier: Modifier = Modifier) {
    val silk = LocalSilk.current
    val path = remember { Path() }
    Canvas(modifier.semantics { contentDescription = name }.clipToBounds()) {
        hearing.moment
        val s = hearing.samples
        val dot = Size(1.5.dp.toPx(), 1.5.dp.toPx())
        val gap = 22.dp.toPx()
        var y = (size.height / 2) % gap
        while (y < size.height) {
            var x = (size.width / 2) % gap
            while (x < size.width) { drawRect(silk.hair, Offset(x, y), dot); x += gap }
            y += gap
        }
        val n = (s.size / 2 - 1).coerceAtMost((size.width / 2.dp.toPx()).toInt() * 2)
        if (n < 2) return@Canvas
        // the last crossing that leaves a whole screen after it, and one before it
        val now = crossing(s, s.size - n)
        val before = crossing(s, now - n / 3)
        for (second in booleanArrayOf(true, false)) {
            val from = if (second) before else now
            path.rewind()
            for (i in 0..n) {
                val x = i / n.toFloat() * size.width
                val v = size.height / 2 + (if (second) 4.dp.toPx() else 0f) - s.getOrElse(from + i) { 0f }.coerceIn(-1f, 1f) * size.height * 0.42f
                if (i == 0) path.moveTo(x, v) else path.lineTo(x, v)
            }
            drawPath(path, if (second) silk.tone.copy(alpha = 0.8f) else silk.ink, style = Stroke((if (second) 1.3f else 2f).dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}
