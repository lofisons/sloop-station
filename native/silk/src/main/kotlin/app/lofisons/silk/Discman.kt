// The Discman: a view that is the machine itself, in line; what moves in it is
// where the song is. Everything it has is in sight, standing up or lying down:
// nothing in it is ever scrolled to.
package app.lofisons.silk

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/** 4:05, and 1:02:09 when it is that long. */
fun clock(seconds: Double): String {
    val s = seconds.coerceAtLeast(0.0).toLong()
    val (h, m, r) = Triple(s / 3600, s / 60 % 60, (s % 60).toString().padStart(2, '0'))
    return if (h > 0) "$h:${m.toString().padStart(2, '0')}:$r" else "$m:$r"
}

/** What is in the machine. Nothing here is kept. `repeat`: 0 no, 1 all, 2 this one. */
data class Playing(
    val number: Int, val song: String, val artist: String, val album: String, val seconds: Double,
    val playing: Boolean, val volume: Float, val shuffle: Boolean, val repeat: Int, val liked: Boolean,
)

interface Machine {
    fun toggle()
    fun stop()
    fun previous()
    fun next()
    fun seek(seconds: Double)
    fun volume(to: Float)
    fun shuffle()
    fun repeat()
    fun like()
}

/** What its keys are called, for whoever does not see them. */
data class MachineWords(
    val play: String = "Tocar", val pause: String = "Pausar", val stop: String = "Parar", val previous: String = "Anterior", val next: String = "Siguiente",
    val shuffle: String = "Mezclar", val repeat: String = "Repetir", val like: String = "Me gusta", val place: String = "Lugar en la canción",
    val volume: String = "Volumen", val hold: String = "Hold: bloquear las teclas", val screen: String = "Pantalla",
)

/**
 * `position`, `turn` and `loud` are read as they are drawn, not before. `show`
 * draws what the screen shows: one of `screens`. The lock on its edge is its own.
 */
@Composable
fun Discman(
    p: Playing, machine: Machine, position: () -> Double, turn: () -> Float, loud: () -> Float,
    screens: List<String>, screen: Int, choose: (Int) -> Unit, modifier: Modifier = Modifier,
    words: MachineWords = MachineWords(), show: @Composable (Int) -> Unit,
) {
    val silk = LocalSilk.current
    var hold by rememberSaveable { mutableStateOf(false) }
    // where a hand is taking the song, before it lets go
    var hand by remember { mutableStateOf<Double?>(null) }
    // what its screen says a moment: HOLD, VOL 60
    var says by remember { mutableStateOf("") }
    LaunchedEffect(says) { if (says.isNotEmpty()) { delay(1100); says = "" } }
    val at = { hand ?: position() }
    // a key that is locked says so and does nothing else
    fun free(act: () -> Unit): () -> Unit = { if (hold) says = "HOLD" else act() }

    val lid: @Composable (Dp) -> Unit = { side ->
        Lid(p, side, at, turn, words, { hand = it }, free(machine::toggle)) { to -> if (hold) says = "HOLD" else machine.seek(to); hand = null }
    }
    val lcd: @Composable (Modifier, Boolean) -> Unit = { m, low ->
        Lcd(p, at, loud, says, low, m) { show(screen) }
    }
    val tabs: @Composable () -> Unit = {
        Segment(words.screen, screens, screen, Modifier.fillMaxWidth().alpha(if (hold) 0.45f else 1f), 38.dp) { free { choose(it) }() }
    }
    val faded = Modifier.alpha(if (hold) 0.45f else 1f)
    val key: @Composable (String, String, Dp, Boolean?, () -> Unit) -> Unit = { icon, name, size, on, act -> Round(icon, name, size, faded, on, act = free(act)) }
    val edge: @Composable (Modifier) -> Unit = { m ->
        Column(m, Arrangement.spacedBy(12.dp)) {
            Rim(p.volume, words.volume, { says = "VOL ${(it * 100).roundToInt()}"; machine.volume(it) })
            Lock(hold, words.hold) { hold = it; says = if (it) "HOLD" else "" }
        }
    }

    BoxWithConstraints(modifier) {
        val (w, h) = maxWidth to maxHeight
        if (h >= w) {
            // standing up: the lid takes what the screen and the keys leave
            val lidSide = minOf(w - 50.dp, h - 330.dp, 560.dp).coerceAtLeast(150.dp)
            Box(Modifier.fillMaxSize().padding(start = 6.dp, end = 14.dp, top = 11.dp, bottom = 6.dp).drawBehind { body(silk, 56.dp) }) {
                Column(Modifier.fillMaxSize().padding(horizontal = 16.dp).padding(top = 15.dp, bottom = 16.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                    Box(Modifier.fillMaxWidth().height(lidSide), Alignment.Center) {
                        lid(lidSide)
                        // two keys go in the corners the lid leaves
                        Box(Modifier.align(Alignment.BottomStart)) { key("heart", words.like, 42.dp, p.liked, machine::like) }
                        Box(Modifier.align(Alignment.BottomEnd)) { key("stop", words.stop, 42.dp, null, machine::stop) }
                    }
                    lcd(Modifier.weight(1f).fillMaxWidth().padding(end = 8.dp), h < 620.dp)
                    Box(Modifier.padding(end = 8.dp)) { tabs() }
                    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                        key("shuffle", words.shuffle, 46.dp, p.shuffle, machine::shuffle)
                        key("start", words.previous, 50.dp, null, machine::previous)
                        key(if (p.playing) "pause" else "play", if (p.playing) words.pause else words.play, 66.dp, null, machine::toggle)
                        key("skip", words.next, 50.dp, null, machine::next)
                        key("loop", words.repeat, 46.dp, p.repeat > 0, machine::repeat)
                    }
                }
            }
            edge(Modifier.align(Alignment.BottomEnd).padding(bottom = 128.dp))
        } else {
            // lying down: the lid at one side, its screen and its keys at the other
            val lidSide = minOf(h - 46.dp, w * 0.46f)
            val small = w < 760.dp
            Box(Modifier.fillMaxSize().padding(start = 6.dp, end = 14.dp, top = 11.dp, bottom = 6.dp).drawBehind { body(silk, 60.dp) }) {
                Row(Modifier.fillMaxSize().padding(start = 18.dp, end = 34.dp, top = 14.dp, bottom = 14.dp), Arrangement.spacedBy(20.dp), Alignment.CenterVertically) {
                    lid(lidSide)
                    Column(Modifier.weight(1f), Arrangement.spacedBy(10.dp)) {
                        lcd(Modifier.weight(1f).fillMaxWidth(), h < 460.dp)
                        tabs()
                        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                            val (side, few) = if (small) 40.dp to 52.dp else 46.dp to 62.dp
                            key("start", words.previous, side, null, machine::previous)
                            key(if (p.playing) "pause" else "play", if (p.playing) words.pause else words.play, few, null, machine::toggle)
                            key("skip", words.next, side, null, machine::next)
                            key("stop", words.stop, side, null, machine::stop)
                            key("shuffle", words.shuffle, side, p.shuffle, machine::shuffle)
                            key("loop", words.repeat, side, p.repeat > 0, machine::repeat)
                            key("heart", words.like, side, p.liked, machine::like)
                        }
                    }
                }
            }
            edge(Modifier.align(Alignment.CenterEnd))
        }
    }
}

/** The case, in line: its two hinges, its edge and a hairline inside it. */
private fun DrawScope.body(silk: Silk, round: Dp) {
    val thick = Stroke(2.dp.toPx())
    val r = round.toPx()
    val hinge = Size(minOf(72.dp.toPx(), size.width / 5), 12.dp.toPx())
    for (x in floatArrayOf(0.24f, 0.76f)) drawRoundRect(silk.edge, Offset(size.width * x - hinge.width / 2, -9.dp.toPx()), hinge, CornerRadius(3.dp.toPx()), thick)
    drawRoundRect(silk.ground, cornerRadius = CornerRadius(r))
    drawRoundRect(silk.edge, Offset(1.dp.toPx(), 1.dp.toPx()), Size(size.width - 2.dp.toPx(), size.height - 2.dp.toPx()), CornerRadius(r), thick)
    val q = 7.dp.toPx()
    drawRoundRect(silk.hair, Offset(q, q), Size(size.width - q * 2, size.height - q * 2), CornerRadius(r - q), Stroke(1.dp.toPx()))
}

/** The lid: the disc in its well, and round it where the song is. Its rim is
 * taken by a hand to go somewhere else; the disc, tapped, plays or waits. */
@Composable
private fun Lid(p: Playing, side: Dp, at: () -> Double, turn: () -> Float, words: MachineWords, hand: (Double?) -> Unit, toggle: () -> Unit, seek: (Double) -> Unit) {
    val silk = LocalSilk.current
    val play by rememberUpdatedState(toggle)
    val go by rememberUpdatedState(seek)
    val take by rememberUpdatedState(hand)
    val seconds = p.seconds.coerceAtLeast(0.01)
    val read by rememberUpdatedState(at)
    val whole by remember { derivedStateOf { read().toInt() } }
    Box(
        Modifier.size(side).semantics {
            contentDescription = words.place
            stateDescription = "${clock(whole.toDouble())} / ${clock(p.seconds)}"
            progressBarRangeInfo = ProgressBarRangeInfo(whole.toFloat(), 0f..seconds.toFloat())
            setProgress { go(it.toDouble().coerceIn(0.0, seconds)); true }
            onClick(if (p.playing) words.pause else words.play) { play(); true }
        }.pointerInput(seconds) {
            val c = Offset(size.width / 2f, size.height / 2f)
            fun share(o: Offset) = ((atan2(o.y - c.y, o.x - c.x) / (2 * PI) + 1.25) % 1.0)
            awaitEachGesture {
                val down = awaitFirstDown()
                val r = (down.position - c).getDistance() / c.x
                if (r > 1.02f) return@awaitEachGesture
                val rim = r > 0.82f
                var to = if (rim) share(down.position) else 0.0
                if (rim) { take(to * seconds); down.consume() }
                while (true) {
                    val m = awaitPointerEvent().changes.firstOrNull { it.id == down.id }
                    if (m == null || (!rim && m.isConsumed)) { take(null); break }
                    if (m.changedToUp()) {
                        m.consume()
                        if (rim) go(to * seconds) else if ((m.position - down.position).getDistance() < viewConfiguration.touchSlop) play()
                        break
                    }
                    if (!rim) continue
                    // it does not go from the end to the beginning by going on
                    val next = share(m.position)
                    to = if (abs(next - to) > 0.5) (if (to > 0.5) 1.0 else 0.0) else next
                    take(to * seconds)
                    m.consume()
                }
            }
        },
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val u = size.width / 408f
            ring(1f, silk.edge, 1.8f)
            val fine = silk.soft.copy(alpha = 0.55f)
            for (q in floatArrayOf(193f, 178f)) ring(q / 204f, fine, 1f)
            for (i in 0 until 48) {
                val (a, b) = if (i % 12 == 0) 180f to 191f else 185f to 190f
                drawLine(fine, on(i / 48f, a * u), on(i / 48f, b * u), 1.dp.toPx())
            }
        }
        Canvas(Modifier.fillMaxSize()) {
            val u = size.width / 408f
            val share = (at() / seconds).toFloat().coerceIn(0f, 1f)
            val r = 199f * u
            if (share > 0.0005f) drawArc(silk.tone, -90f, share * 360f, false, center - Offset(r, r), Size(r * 2, r * 2), style = Stroke(4.dp.toPx()))
            drawLine(silk.ink, on(share, 184f * u), on(share, 203f * u), 5.dp.toPx())
        }
        Disc(p.album.ifEmpty { p.song }, p.artist, Modifier.align(Alignment.Center).size(side * (344f / 408f)), turn)
        // the spindle, with its three balls
        Canvas(Modifier.align(Alignment.Center).size(side * 0.09f)) {
            val r = size.width / 2
            drawCircle(silk.edge, r * 0.5f, style = Stroke(1.5.dp.toPx()))
            for (i in 0 until 3) drawCircle(silk.edge, r * 0.11f, on(i / 3f, r * 0.72f), style = Stroke(1.5.dp.toPx()))
        }
    }
}

/** A point `r` from the middle, at a share of the way round from the top. */
private fun DrawScope.on(share: Float, r: Float): Offset {
    val a = (share * 2 * PI - PI / 2).toFloat()
    return center + Offset(cos(a), sin(a)) * r
}

/** The screen: the song's number and its time, its name, and what it shows. */
@Composable
private fun Lcd(p: Playing, at: () -> Double, loud: () -> Float, says: String, low: Boolean, modifier: Modifier, show: @Composable () -> Unit) {
    val silk = LocalSilk.current
    val time by remember(at) { derivedStateOf { clock(at()) } }
    Column(modifier.clip(RoundedCornerShape(14.dp)).border(2.dp, silk.edge, RoundedCornerShape(14.dp))) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = if (low) 8.dp else 11.dp), Arrangement.SpaceBetween) {
            val digits = Voices.pixel(if (low) 19f else 24f)
            Words(p.number.toString().padStart(2, '0'), digits)
            Words(says, digits, silk.tone)
            Words(time, digits)
        }
        val px = if (low) 17f else (300f / (maxOf(1, p.song.length) * 0.86f)).coerceIn(17f, 24f)
        Shadowed(p.song.uppercase(), Voices.display(px), Modifier.padding(start = 16.dp, end = 16.dp, top = if (low) 2.dp else 5.dp)) { if (p.playing) loud() else 0f }
        Words(listOf(p.artist, p.album).filter { it.isNotEmpty() }.joinToString(", "), Voices.read(if (low) 13f else 15f), silk.soft, Modifier.padding(start = 16.dp, end = 16.dp, top = 1.dp, bottom = if (low) 6.dp else 9.dp))
        Hair(Modifier.fillMaxWidth().height(1.dp))
        Box(Modifier.weight(1f).fillMaxWidth().clipToBounds()) { show() }
    }
}

/** The volume, a wheel on its edge: its ridges go with the finger. */
@Composable
private fun Rim(volume: Float, name: String, act: (Float) -> Unit) {
    val silk = LocalSilk.current
    val tell by rememberUpdatedState(act)
    val now by rememberUpdatedState(volume)
    val touch = LocalHapticFeedback.current
    var down by remember { mutableStateOf(false) }
    val roll = follow(volume, Feel.travel())
    Box(
        Modifier.size(34.dp, 112.dp).semantics {
            contentDescription = name
            progressBarRangeInfo = ProgressBarRangeInfo(volume, 0f..1f)
            setProgress { tell(it.coerceIn(0f, 1f)); true }
        }.pointerInput(Unit) {
            awaitEachGesture {
                val first = awaitFirstDown().also { it.consume() }
                val from = now
                down = true
                while (true) {
                    val m = awaitPointerEvent().changes.firstOrNull { it.id == first.id }
                    if (m == null || m.changedToUp()) break
                    val to = (from - (m.position.y - first.position.y) / 220.dp.toPx()).coerceIn(0f, 1f)
                    if ((to * 20).toInt() != (now * 20).toInt()) touch.performHapticFeedback(HapticFeedbackType.SegmentTick)
                    if (to != now) tell(to)
                    m.consume()
                }
                down = false
            }
        }.drawBehind {
            // it is seen narrower than it is taken
            val box = Size(18.dp.toPx(), size.height)
            val x = size.width - box.width
            drawRoundRect(silk.ground, Offset(x, 0f), box, CornerRadius(4.dp.toPx()))
            val gap = 7.dp.toPx()
            var y = (roll.value * -130.dp.toPx()).mod(gap) + 2.dp.toPx()
            while (y < size.height - 2.dp.toPx()) {
                drawRect(silk.soft, Offset(x + 2.dp.toPx(), y), Size(box.width - 4.dp.toPx(), 1.dp.toPx()))
                y += gap
            }
            drawRoundRect(if (down) silk.ink else silk.edge, Offset(x + 1.dp.toPx(), 1.dp.toPx()), Size(box.width - 2.dp.toPx(), box.height - 2.dp.toPx()), CornerRadius(4.dp.toPx()), Stroke(2.dp.toPx()))
        },
    )
}

@Composable
private fun Lock(on: Boolean, name: String, act: (Boolean) -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val at = follow(if (on) 0f else 1f, Feel.press())
    Box(
        Modifier.size(34.dp, 60.dp).ringed(source).semantics { contentDescription = name }.toggleable(on, source, null, role = Role.Switch, onValueChange = act).drawBehind {
            val box = Size(18.dp.toPx(), size.height)
            val x = size.width - box.width
            drawRoundRect(silk.ground, Offset(x, 0f), box, CornerRadius(4.dp.toPx()))
            drawRoundRect(silk.edge, Offset(x + 1.dp.toPx(), 1.dp.toPx()), Size(box.width - 2.dp.toPx(), box.height - 2.dp.toPx()), CornerRadius(4.dp.toPx()), Stroke(2.dp.toPx()))
            val q = 4.dp.toPx()
            val tall = 24.dp.toPx()
            drawRect(if (on) silk.tone else silk.ink, Offset(x + q, q + (size.height - q * 2 - tall) * at.value), Size(box.width - q * 2, tall))
        },
    )
}
