// A shelf that is a wheel: the disc is its hub and the titles stand round it.
// It is thrown, it brakes, and it stops on one. The initials turn with it.
package app.lofisons.silk

import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.text.Normalizer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sign
import kotlin.math.sin

/** Between one title and the next, and between initials, in degrees. */
private const val STEP = 12.5f
private const val LETTER = 17f
private const val DEG = (PI / 180).toFloat()

private val MARKS = Regex("\\p{M}+")
private val ARTICLE = Regex("^(el|la|los|las|the)\\s+", RegexOption.IGNORE_CASE)

/** The letter a title is looked for under: with no article and no mark. */
fun initial(title: String): Char {
    val c = Normalizer.normalize(title.trim().replaceFirst(ARTICLE, ""), Normalizer.Form.NFD).replace(MARKS, "").firstOrNull { it.isLetterOrDigit() } ?: '#'
    return if (c.isDigit()) '#' else c.uppercaseChar()
}

/** What stands on a shelf. `under` is what it is sorted by: its initial is the letter. */
data class Shelved(val key: String, val title: String, val artist: String, val under: String = title, val sounded: String = artist)

/** How far round a point is from another, about a middle, in degrees from -180 to 180. */
internal fun turned(from: Offset, to: Offset): Float {
    val by = (atan2(to.y, to.x) - atan2(from.y, from.x)) / DEG
    return by - (by / 360f).roundToInt() * 360f
}

/**
 * `chosen` is the host's: every one that comes to the front is told to `choose`.
 * `playing` is the one that sounds, which may be another; `turn` how far it has
 * gone round and `loud` how loud it is. The one in front, tapped, is opened.
 * One that is not `filed` by its words has no letters to go to.
 */
@Composable
fun Shelf(
    name: String, discs: List<Shelved>, chosen: Int, playing: Int?, turn: () -> Float, loud: () -> Float,
    choose: (Int) -> Unit, modifier: Modifier = Modifier, filed: Boolean = true, open: (Int) -> Unit,
) {
    val silk = LocalSilk.current
    val scope = rememberCoroutineScope()
    val touch = LocalHapticFeedback.current
    val last = discs.lastIndex
    if (last < 0) return
    val here = chosen.coerceIn(0, last)
    val at = remember(discs) { Animatable(here.toFloat()) }
    // each initial, and the first that is under it
    val letters = remember(discs, filed) { if (!filed) emptyList() else discs.withIndex().groupBy({ initial(it.value.under) }, { it.index }).map { (c, i) -> c to i.first() } }
    val letter = follow(letters.indexOfLast { it.second <= here }.coerceAtLeast(0).toFloat(), Feel.travel())
    val now by rememberUpdatedState(here)
    val tell by rememberUpdatedState(choose)
    val enter by rememberUpdatedState(open)
    // where the hand has it, so that the host's answer does not pull
    val hand = remember(discs) { BooleanArray(1) }

    fun pick(i: Int) {
        if (i == now) return
        touch.performHapticFeedback(HapticFeedbackType.SegmentTick)
        tell(i)
    }
    LaunchedEffect(here, discs) {
        if (!hand[0] && at.targetValue != here.toFloat()) at.animateTo(here.toFloat(), silk.go(if (abs(at.value - here) > 6) feel(14f, 1f) else Feel.travel()))
    }
    fun rest(i: Int) {
        val to = i.coerceIn(0, last)
        hand[0] = false
        pick(to)
        scope.launch { at.animateTo(to.toFloat(), silk.go(if (abs(at.value - to) > 6) feel(14f, 1f) else Feel.travel())) }
    }

    BoxWithConstraints(
        modifier.clipToBounds().testTag("shelf").clearAndSetSemantics {
            val d = discs[here]
            contentDescription = "$name: ${d.title}, ${d.artist}"
            progressBarRangeInfo = ProgressBarRangeInfo(here.toFloat(), 0f..maxOf(1, last).toFloat(), maxOf(0, last - 1))
            setProgress { rest(it.roundToInt()); true }
            onClick { enter(here); true }
        },
    ) {
        val (w, h) = maxWidth to maxHeight
        // on a phone the hub leaves by the edge, and the names have the room
        val phone = w < 600.dp
        val hub = if (phone) minOf(w * 0.68f, h * 0.7f) else minOf(h * 0.84f, w * 0.44f)
        val middle = if (phone) hub * 0.1f else hub / 2 + 2.dp
        val inner = hub / 2 + if (phone) 10.dp else 30.dp
        val reach = hub / 2 + if (phone) 42.dp else 72.dp
        val wide = w - middle - reach - 12.dp
        val big = if (phone) 27f else (38f * (hub / 380.dp)).coerceIn(26f, 40f)
        // a long word is set smaller, never cut, while it can be read
        fun letter(i: Int) = minOf(big, (wide.value - if (i == playing) 34 else 0) / discs[i].title.split(' ').maxOf { it.length }.coerceAtLeast(1)).coerceAtLeast(14f)
        fun lines(i: Int): Int {
            val fits = ((wide.value - if (i == playing) 34 else 0) / (letter(i) * 0.95f)).toInt()
            var (n, x) = 1 to 0
            for (word in discs[i].title.split(' ')) if (x > 0 && x + 1 + word.length > fits) { n++; x = word.length } else x += word.length + 1
            return n.coerceAtMost(3)
        }
        // on a phone the names wrap: each has the arc its lines take, and the one in front its own
        val step = if (phone) maxOf(STEP, (2.2f * big + 22) * 0.62f / reach.value / DEG) else STEP
        val room by follow(if (phone) maxOf(5f, ((lines(here) * 1.1f * letter(here) + 26) / 2 + (2.2f * big + 22) * 0.28f) / reach.value / DEG - step) else 5f, Feel.travel())
        // a chosen one stands apart from its neighbours
        fun angle(d: Float) = d * step + d.coerceIn(-1f, 1f) * room

        Box(
            Modifier.matchParentSize().pointerInput(discs, letters, hub, middle) {
                val c = Offset(middle.toPx(), size.height / 2f)
                awaitEachGesture {
                    val down = awaitFirstDown()
                    var was = down.position - c
                    var time = down.uptimeMillis
                    var speed = 0f
                    var far = false
                    val from = now
                    var place = at.value
                    scope.launch { at.stop() }
                    while (true) {
                        val e = awaitPointerEvent()
                        val p = e.changes.firstOrNull { it.id == down.id }
                        if (p == null || p.isConsumed) { rest(from); break }
                        if (p.changedToUp()) {
                            p.consume()
                            if (far) {
                                rest((place + if (p.uptimeMillis - time < 90) (speed * 260f).coerceIn(-9f, 9f) else 0f).roundToInt())
                                break
                            }
                            // tapped: the disc, an initial or a name
                            val q = down.position - c
                            val r = q.getDistance()
                            val a = atan2(q.y, q.x) / DEG
                            val to = when {
                                r < hub.toPx() / 2 -> null
                                letters.isNotEmpty() && r < (inner + reach).toPx() / 2 -> letters.getOrNull((letter.value + a / LETTER).roundToInt())?.second
                                else -> (at.value + (abs(a) - room).coerceAtLeast(0f) * sign(a) / step).roundToInt().takeIf { it in 0..last }
                            }
                            if (to == null || to == now) { rest(now); enter(now) } else rest(to)
                            break
                        }
                        val to = p.position - c
                        if (!far && (p.position - down.position).getDistance() < viewConfiguration.touchSlop) continue
                        if (!far) { far = true; hand[0] = true; was = to; time = p.uptimeMillis }
                        val by = -turned(was, to) / step
                        val dt = (p.uptimeMillis - time).coerceAtLeast(4)
                        speed = speed * 0.4f + by / dt * 0.6f
                        was = to
                        time = p.uptimeMillis
                        place = (place + by).coerceIn(-0.4f, last + 0.4f)
                        val held = place
                        scope.launch { at.snapTo(held) }
                        pick(place.roundToInt().coerceIn(0, last))
                        p.consume()
                    }
                }
            },
        ) {
            val front = discs[here]
            Disc(front.title, front.sounded, Modifier.offset(middle - hub / 2, (h - hub) / 2).size(hub), if (playing == here) turn else ({ 0f }))
            letters.forEachIndexed { i, (c, _) ->
                if (abs(i - letters.indexOfLast { it.second <= here }) > 5) return@forEachIndexed
                key(c) {
                    BasicText(
                        c.toString(), Modifier.width(28.dp).graphicsLayer {
                            val d = i - letter.value
                            val a = d * LETTER
                            transformOrigin = TransformOrigin(0f, 0.5f)
                            translationX = middle.toPx() + inner.toPx() * cos(a * DEG)
                            translationY = h.toPx() / 2 + inner.toPx() * sin(a * DEG) - size.height / 2
                            rotationZ = a
                            alpha = (3.4f - abs(d)).coerceIn(0f, 1f)
                        },
                        Voices.mono(13f, 600), color = ColorProducer { if (abs(i - letter.value) < 0.5f) silk.tone else silk.soft },
                    )
                }
            }
            val seen by remember(discs) { derivedStateOf { (at.value - 3.7f).roundToInt().coerceAtLeast(0)..(at.value + 3.7f).roundToInt().coerceAtMost(last) } }
            for (i in seen) key(discs[i].key) {
                val d = discs[i]
                val near = { (1f - abs(i - at.value)).coerceIn(0f, 1f) }
                val fore = { abs(i - at.value) < 0.5f }
                val px = letter(i)
                Row(
                    Modifier.width(wide).graphicsLayer {
                        val off = i - at.value
                        val a = angle(off)
                        val s = 0.56f + 0.44f * near()
                        transformOrigin = TransformOrigin(0f, 0.5f)
                        translationX = middle.toPx() + reach.toPx() * cos(a * DEG)
                        translationY = h.toPx() / 2 + reach.toPx() * sin(a * DEG) - size.height / 2
                        rotationZ = a
                        scaleX = s
                        scaleY = s
                        alpha = (3.7f - abs(off)).coerceIn(0f, 1f)
                    },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f, fill = false)) {
                        Shadowed(d.title.uppercase(), Voices.display(px), lines = if (phone && i != here) 2 else 3, color = { if (fore()) silk.ink else silk.soft }) { if (fore()) (if (i == playing) loud() else 0f) else null }
                        BasicText(d.artist, Modifier.padding(top = 3.dp), Voices.read(16f), color = ColorProducer { if (fore()) silk.ink else silk.soft }, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                    }
                    if (i == playing) Glyph("sound", 20.dp, silk.tone, Modifier.padding(start = 8.dp))
                }
            }
            Words("${here + 1} / ${discs.size}", Voices.mono(12f), silk.soft, Modifier.align(Alignment.BottomEnd).padding(end = 14.dp, bottom = 10.dp))
        }
    }
}
