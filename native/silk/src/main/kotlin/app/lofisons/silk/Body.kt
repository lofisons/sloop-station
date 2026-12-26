// The physics, with the web's own numbers (`core/body.ts`): how a part goes down
// and comes back, and how the second ink finds its place again.
package app.lofisons.silk

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

/** Springs by how quick they are and how much they ring. */
fun <T> feel(omega: Float, zeta: Float): SpringSpec<T> = spring(zeta, omega * omega)

object Feel {
    /** Down under a finger: about 65 ms and no ringing. */
    fun <T> press(): SpringSpec<T> = feel(62f, 1f)
    /** Back up, a hair past. */
    fun <T> release(): SpringSpec<T> = feel(30f, 0.62f)
    /** To a value nobody is dragging. */
    fun <T> travel(): SpringSpec<T> = feel(30f, 0.72f)
    /** The second ink, finding its place again. */
    fun <T> register(): SpringSpec<T> = feel(17f, 0.78f)
}

/** A spring, or in place at once for whoever asked for no movement. */
fun <T> Silk.go(spring: SpringSpec<T>): FiniteAnimationSpec<T> = if (still) snap() else spring

/** Where the ink is on its way to `to`. The host's value never waits for this. */
@Composable
fun follow(to: Float, spring: SpringSpec<Float>): State<Float> = animateFloatAsState(to, LocalSilk.current.go(spring), 0.001f, "ink")

/** Whether it is under a finger; a tap too quick to be seen is held a moment. */
@Composable
fun held(source: InteractionSource): State<Boolean> {
    val down = remember { mutableStateOf(false) }
    LaunchedEffect(source) {
        var since = 0L
        source.interactions.collect {
            when (it) {
                is PressInteraction.Press -> { since = System.nanoTime(); down.value = true }
                is PressInteraction.Release, is PressInteraction.Cancel -> {
                    delay(75 - (System.nanoTime() - since) / 1_000_000)
                    down.value = false
                }
            }
        }
    }
    return down
}

/** How far a face stands over its foot: `stands` at rest, 0 under a finger. */
@Composable
fun stand(down: Boolean, stands: Float): State<Float> = follow(if (down) 0f else stands, if (down) Feel.press() else Feel.release())

/** What a finger does something with, saying what it is. */
@Composable
fun Modifier.tapped(name: String, source: MutableInteractionSource, enabled: Boolean = true, role: Role? = Role.Button, act: () -> Unit): Modifier =
    semantics { contentDescription = name }.ringed(source).clickable(source, null, enabled, role = role, onClick = act)

/** The ring of the one the keyboard is on. */
@Composable
fun Modifier.ringed(source: InteractionSource, round: Boolean = false): Modifier {
    val on by source.collectIsFocusedAsState()
    val ink = LocalSilk.current.ink
    return if (!on) this else drawWithContent {
        drawContent()
        val out = 5.dp.toPx()
        val line = Stroke(2.dp.toPx())
        if (round) drawCircle(ink, size.minDimension / 2 + out, style = line)
        else drawRect(ink, Offset(-out, -out), Size(size.width + out * 2, size.height + out * 2), style = line)
    }
}

/** An outline drawn inside its box, `wide` dp. */
fun DrawScope.outlined(color: Color, at: Offset = Offset.Zero, box: Size = size, wide: Float = 2f) {
    val w = wide.dp.toPx()
    drawRect(color, at + Offset(w / 2, w / 2), Size(box.width - w, box.height - w), style = Stroke(w))
}

/** How far something has gone round, in turns, while it `goes`: once every `seconds`. */
@Composable
fun rememberTurn(goes: Boolean, seconds: Float): () -> Float {
    val turn = remember { mutableFloatStateOf(0f) }
    val moves = goes && seconds > 0 && !LocalSilk.current.still
    LaunchedEffect(moves, seconds) {
        if (!moves) return@LaunchedEffect
        var last = withFrameNanos { it }
        while (true) withFrameNanos {
            turn.floatValue = (turn.floatValue + (it - last) / 1e9f / seconds) % 1f
            last = it
        }
    }
    return remember { { turn.floatValue } }
}
