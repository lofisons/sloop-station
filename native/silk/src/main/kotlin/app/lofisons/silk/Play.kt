// What a hand plays and turns: a knob, a pad, a step, a piano's keys and a level. The host's
// value is heard at once; only the ink takes its time to arrive.
package app.lofisons.silk

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.changedToDown
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** A knob's turn, from the foot on the left to the foot on the right. */
private const val FROM = 135f
private const val TURN = 270f

private fun DrawScope.ray(c: Offset, degrees: Float, inner: Float, outer: Float, color: Color, wide: Float) {
    val a = degrees * PI.toFloat() / 180
    drawLine(color, c + Offset(cos(a) * inner, sin(a) * inner), c + Offset(cos(a) * outer, sin(a) * outer), wide)
}

/**
 * A knob: up is more, two taps take it back to `rest`. `value` from 0 to 1; the colour runs from `anchor`.
 * `figure` is what it says while it is turned, in place of its word.
 */
@Composable
fun Knob(
    name: String, value: Float, modifier: Modifier = Modifier, size: Dp = 48.dp, rest: Float? = null, anchor: Float = 0f, figure: String? = null, word: Boolean = true,
    begin: () -> Unit = {}, end: () -> Unit = {}, change: (Float) -> Unit,
) {
    val silk = LocalSilk.current
    val now by rememberUpdatedState(value)
    val tell by rememberUpdatedState(change)
    val first by rememberUpdatedState(begin)
    val last by rememberUpdatedState(end)
    var down by remember { mutableStateOf(false) }
    val at = androidx.compose.animation.core.animateFloatAsState(value, if (down) androidx.compose.animation.core.snap() else silk.go(Feel.travel()), label = "knob")
    val ink = follow(value, Feel.register())
    val z = stand(down, 3f)
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier.size(size + 12.dp).semantics {
                contentDescription = name
                if (figure != null) stateDescription = figure
                progressBarRangeInfo = ProgressBarRangeInfo(value.coerceIn(0f, 1f), 0f..1f)
                setProgress { first(); tell(it.coerceIn(0f, 1f)); last(); true }
            }.pointerInput(Unit) {
                var before = 0L
                awaitEachGesture {
                    val touch = awaitFirstDown()
                    touch.consume()
                    val twice = rest != null && touch.uptimeMillis - before < 300
                    before = if (twice) 0 else touch.uptimeMillis
                    first()
                    if (twice) tell(rest!!) else down = true
                    var to = now
                    while (true) {
                        val c = awaitPointerEvent().changes.firstOrNull { it.id == touch.id } ?: break
                        if (!c.pressed) { c.consume(); break }
                        val d = c.positionChange()
                        c.consume()
                        if (twice || d == Offset.Zero) continue
                        before = 0
                        to = (to + (d.x * 0.25f - d.y) / 180.dp.toPx()).coerceIn(0f, 1f)
                        tell(to)
                    }
                    down = false
                    last()
                }
            }.drawBehind {
                val one = 1.dp.toPx()
                val c = Offset(this.size.width / 2, this.size.height / 2)
                val out = this.size.minDimension / 2
                val r = out - 9 * one
                for (i in 0..10) ray(c, FROM + TURN * i / 10, out - 3 * one, out, if (i % 5 == 0) silk.soft else silk.edge, one)
                val groove = Offset(c.x - out + 5.5f * one, c.y - out + 5.5f * one)
                val round = Size((out - 5.5f * one) * 2, (out - 5.5f * one) * 2)
                drawArc(silk.hair, FROM, TURN, false, groove, round, style = Stroke(3 * one))
                drawArc(silk.tone, FROM + TURN * anchor, TURN * (ink.value.coerceIn(0f, 1f) - anchor), false, groove, round, style = Stroke(3 * one))
                val line = if (down) silk.ink else silk.edge
                val foot = c + Offset(0f, 1.5f * one)
                val top = foot - Offset(0f, z.value * one)
                drawCircle(silk.side, r, foot)
                drawCircle(line, r - one * 0.75f, foot, style = Stroke(1.5f * one))
                drawCircle(silk.cap, r, top)
                drawCircle(line, r - one * 0.75f, top, style = Stroke(1.5f * one))
                val turn = FROM + TURN * at.value
                for (i in 0 until 28) ray(top, turn + i * 360f / 28, r - 3.5f * one, r - 1.5f * one, line, one)
                ray(top, FROM + TURN * ink.value, r * 0.34f, r * 0.8f, silk.tone, 3 * one)
                ray(top, turn, r * 0.34f, r * 0.8f, silk.ink, 3 * one)
            },
        )
        if (word) Words((if (down && figure != null) figure else name).lowercase(), Voices.mono(11f, 500), if (down) silk.ink else silk.soft, Modifier.widthIn(max = size + 32.dp))
    }
}

/**
 * A pad: struck near its top it is loud, near its foot soft. Each one hears its own finger, so several sound together.
 * It is as wide as it is tall wherever it is put: whoever lays them out gives them a square.
 */
@Composable
fun Pad(name: String, modifier: Modifier = Modifier, mark: String = "", chosen: Boolean = false, lit: Boolean = false, full: Boolean = false, release: () -> Unit = {}, strike: (Float) -> Unit) {
    val silk = LocalSilk.current
    val hit by rememberUpdatedState(strike)
    val leave by rememberUpdatedState(release)
    var down by remember { mutableStateOf(false) }
    val glow = follow(if (down || lit) 1f else 0f, if (down || lit) Feel.press() else Feel.register())
    Block(
        modifier.semantics { role = Role.Button; contentDescription = name; selected = chosen; onClick { hit(0.84f); leave(); true } }.pointerInput(Unit) {
            awaitEachGesture {
                val touch = awaitFirstDown()
                touch.consume()
                down = true
                hit(0.5f + 0.5f * (1 - touch.position.y / size.height).coerceIn(0f, 1f))
                while (true) {
                    val c = awaitPointerEvent().changes.firstOrNull { it.id == touch.id } ?: break
                    c.consume()
                    if (!c.pressed) break
                }
                down = false
                leave()
            }
        },
        down, 5f, silk.cap, if (chosen) silk.tone else silk.edge,
    ) {
        Box(Modifier.fillMaxSize().drawBehind {
            val wide = 3.dp.toPx()
            val c = if (down) silk.tone else silk.live
            if (glow.value > 0.02f) drawRect(c.copy(alpha = glow.value.coerceIn(0f, 1f)), Offset(2.dp.toPx(), 2.dp.toPx()), Size(size.width - 4.dp.toPx(), wide))
            if (full) drawCircle(silk.tone, 2.dp.toPx(), Offset(size.width - 9.dp.toPx(), 11.dp.toPx()))
        }.padding(5.dp), Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                if (mark.isNotEmpty()) Words(mark, Voices.mono(10f), silk.soft)
                Words(name.lowercase(), Voices.mono(11.5f, 600).copy(textAlign = androidx.compose.ui.text.style.TextAlign.Center), lines = 2)
            }
        }
    }
}

/** One of sixteen. `force` 0: empty; full, its ink is as strong as it strikes. `now`: it sounds. */
@Composable
fun Step(number: Int, force: Float, modifier: Modifier = Modifier, now: Boolean = false, picked: Boolean = false, hold: () -> Unit = {}, act: () -> Unit) {
    val silk = LocalSilk.current
    val tap by rememberUpdatedState(act)
    val long by rememberUpdatedState(hold)
    var down by remember { mutableStateOf(false) }
    val on = force > 0
    val ink = follow(if (on) 1f else 0f, if (on) Feel.press() else Feel.travel())
    val beat = number % 4 == 1
    Block(
        modifier.semantics { role = Role.Checkbox; contentDescription = "$number"; selected = on; onClick { tap(); true } }.pointerInput(Unit) {
            detectTapGestures(onPress = { down = true; tryAwaitRelease(); down = false }, onLongPress = { long() }, onTap = { tap() })
        },
        down, if (on) 1f else 3f, silk.cap, if (picked || now) silk.ink else if (beat) silk.soft else silk.edge,
    ) {
        Box(Modifier.fillMaxSize().drawBehind {
            val k = ink.value.coerceIn(0f, 1f)
            if (k > 0.01f) {
                val w = 2.dp.toPx()
                val tall = (size.height - 2 * w) * (0.35f + 0.65f * (if (on) force else 0.8f)) * k
                drawRect(silk.tone, Offset(w, size.height - w - tall), Size(size.width - 2 * w, tall))
            }
            if (now) drawRect(silk.live, Offset(2.dp.toPx(), 2.dp.toPx()), Size(size.width - 4.dp.toPx(), 4.dp.toPx()))
        }.padding(start = 5.dp, top = 5.dp)) { Words("$number", Voices.mono(10f, 600), if (on) silk.ground else silk.soft) }
    }
}

private val BLACK = setOf(1, 3, 6, 8, 10)

/** Whether a note is one of the piano's black keys. */
fun black(pitch: Int) = Math.floorMod(pitch, 12) in BLACK

/**
 * A piano from the C `from` on, `octaves` of it. A finger that slides plays what it goes over; several play together.
 * `sounds` is what else is heard; the notes in `scale` (0..11) carry a mark, or all of them when it is null.
 */
@Composable
fun Piano(from: Int, octaves: Int, modifier: Modifier = Modifier, name: String = "Piano", sounds: Set<Int> = emptySet(), scale: Set<Int>? = null, root: Int = 0, off: (Int) -> Unit, on: (Int, Float) -> Unit) {
    val silk = LocalSilk.current
    val strike by rememberUpdatedState(on)
    val leave by rememberUpdatedState(off)
    val held = remember(from, octaves) { mutableStateMapOf<PointerId, Int>() }
    val white = remember(from, octaves) { (from until from + 12 * octaves + 1).filterNot(::black) }
    fun at(p: Offset, w: Float, h: Float): Int {
        val one = w / white.size
        if (p.y < h * 0.6f) for ((i, n) in white.withIndex()) if (black(n + 1) && n + 1 < from + 12 * octaves && p.x in (i + 1 - 0.32f) * one..(i + 1 + 0.32f) * one) return n + 1
        return white[(p.x / one).toInt().coerceIn(0, white.lastIndex)]
    }
    androidx.compose.runtime.DisposableEffect(from, octaves) { onDispose { held.values.toSet().forEach { leave(it) } } }
    Box(modifier.semantics { contentDescription = name }.pointerInput(from, octaves) {
        awaitPointerEventScope {
            while (true) for (c in awaitPointerEvent().changes) {
                val was = held[c.id]
                val inside = c.position.x in 0f..size.width.toFloat() && c.position.y in -40.dp.toPx()..size.height + 40.dp.toPx()
                val n = if (c.pressed && inside && (was != null || c.changedToDown())) at(c.position, size.width.toFloat(), size.height.toFloat()) else null
                if (was != null || n != null || c.changedToUp()) c.consume()
                if (n == was) continue
                if (was != null) { held.remove(c.id); if (was !in held.values) leave(was) }
                if (n != null) { val again = n in held.values; held[c.id] = n; if (!again) strike(n, 0.5f + 0.45f * (c.position.y / size.height).coerceIn(0f, 1f)) }
            }
        }
    }.drawBehind {
        val one = size.width / white.size
        val line = 1.5.dp.toPx()
        val down = held.values.toSet()
        drawRect(silk.edge)
        for ((i, n) in white.withIndex()) {
            val hand = n in down
            val c = if (hand) silk.tone else if (n in sounds) silk.live else silk.ink
            val tall = size.height - (if (hand) line else 6.dp.toPx())
            drawRect(silk.side, Offset(i * one + line / 2, 0f), Size(one - line, size.height - line))
            drawRect(c, Offset(i * one + line / 2, line), Size(one - line, tall - line))
            if (scale != null && Math.floorMod(n, 12) in scale) drawCircle(if (Math.floorMod(n, 12) == root) silk.tone else silk.edge, 3.dp.toPx(), Offset((i + 0.5f) * one, tall - 12.dp.toPx()))
        }
        for ((i, n) in white.withIndex()) if (black(n + 1) && n + 1 < from + 12 * octaves) {
            val k = n + 1
            val hand = k in down
            val w = one * 0.64f
            val x = (i + 1) * one - w / 2
            val h = size.height * 0.6f
            drawRect(silk.side, Offset(x, 0f), Size(w, h))
            outlined(silk.edge, Offset(x, 0f), Size(w, h), 1.5f)
            val up = if (hand) 0f else 5.dp.toPx()
            drawRect(if (hand) silk.tone else if (k in sounds) silk.live else silk.cap, Offset(x, 0f), Size(w, h - up))
            outlined(silk.edge, Offset(x, 0f), Size(w, h - up), 1.5f)
            if (scale != null && Math.floorMod(k, 12) in scale) drawCircle(if (Math.floorMod(k, 12) == root) silk.tone else silk.soft, 2.5.dp.toPx(), Offset(x + w / 2, h - up - 9.dp.toPx()))
        }
    })
}

/** How loud it is, as it is: it never waits. Read only as it is drawn. */
@Composable
fun Gauge(modifier: Modifier = Modifier, color: Color = LocalSilk.current.live, loud: () -> Float) {
    val silk = LocalSilk.current
    Box(modifier.background(silk.well).drawBehind { drawRect(color, size = Size(size.width * loud().coerceIn(0f, 1f), size.height)) })
}
