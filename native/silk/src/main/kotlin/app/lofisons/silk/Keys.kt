// What is pressed: a key, one of a few, and what is on or off. A block's foot
// stays on the plate and its face stands over it; what is on rests lower.
package app.lofisons.silk

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** `Primary` one to a view, `Neutral` the usual one, `Quiet` to leave or skip, `Danger` deletes. */
enum class Voice { Primary, Neutral, Quiet, Danger }

/** A face over its foot. Whatever is on it moves with it. `stands` in dp. */
@Composable
fun Block(modifier: Modifier, down: Boolean, stands: Float, fill: Color, line: Color, content: @Composable BoxScope.() -> Unit) {
    val silk = LocalSilk.current
    val z = stand(down, stands)
    Box(modifier.drawBehind { drawRect(silk.side); outlined(if (down) silk.ink else silk.edge) }, propagateMinConstraints = true) {
        Box(
            Modifier.graphicsLayer { translationY = -z.value.dp.toPx() }.drawBehind { drawRect(fill); outlined(if (down) silk.ink else line) },
            contentAlignment = Alignment.Center,
            content = content,
        )
    }
}

/** `name` is what a screen reader says. With no `word` it is as wide as it is tall. */
@Composable
fun Key(
    name: String, modifier: Modifier = Modifier, word: String = "", icon: String = "", voice: Voice = Voice.Neutral,
    on: Boolean = false, enabled: Boolean = true, tall: Dp = 44.dp, act: () -> Unit,
) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    val solid = voice == Voice.Primary || on
    val fg = when {
        solid -> silk.ground
        voice == Voice.Danger -> silk.stop
        voice == Voice.Quiet && !down -> silk.soft
        else -> silk.ink
    }
    val box = modifier.alpha(if (enabled) 1f else 0.45f).height(tall)
        .then(if (word.isEmpty()) Modifier.width(tall) else Modifier)
        .semantics { selected = on }.tapped(name, source, enabled, act = act)
    val inside: @Composable BoxScope.() -> Unit = {
        Row(Modifier.padding(horizontal = if (word.isEmpty()) 0.dp else 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (icon.isNotEmpty()) Glyph(icon, 18.dp, fg)
            if (word.isNotEmpty()) Words(word.uppercase(), Voices.caps(), fg)
        }
    }
    if (voice == Voice.Quiet && !on) {
        val z = stand(down, 1f)
        Box(box.then(if (down) Modifier.background(silk.cap) else Modifier), Alignment.Center, propagateMinConstraints = false) {
            Box(Modifier.graphicsLayer { translationY = (1 - z.value).dp.toPx() }, content = inside)
        }
    } else Block(box, down, if (on) 1f else 4f, if (solid) silk.ink else silk.cap, if (solid) silk.ink else silk.edge, inside)
}

/** Up to four choices seen at once: one block that slides to the chosen. */
@Composable
fun Segment(label: String, words: List<String>, chosen: Int, modifier: Modifier = Modifier, tall: Dp = 40.dp, choose: (Int) -> Unit) {
    val silk = LocalSilk.current
    val some = chosen in words.indices
    val at = follow(chosen.toFloat(), Feel.travel())
    val slip = follow(chosen.toFloat(), Feel.register())
    Row(
        modifier.height(tall).semantics { contentDescription = label }.selectableGroup().drawBehind {
            drawRect(silk.well)
            outlined(silk.edge)
            if (!some) return@drawBehind
            val each = Size(size.width / words.size, size.height)
            drawRect(silk.tone, Offset(slip.value * each.width, 0f), each)
            val x = at.value * each.width
            drawRect(silk.side, Offset(x, 0f), each)
            outlined(silk.edge, Offset(x, 0f), each)
            drawRect(silk.ink, Offset(x, -3.dp.toPx()), each)
        },
    ) {
        words.forEachIndexed { i, word ->
            val source = remember { MutableInteractionSource() }
            val on = i == chosen
            Box(
                Modifier.weight(1f).fillMaxHeight().ringed(source).selectable(on, source, null, role = Role.RadioButton) { choose(i) }
                    .graphicsLayer { translationY = if (on) -3.dp.toPx() else 0f },
                Alignment.Center,
            ) { Words(word.uppercase(), Voices.caps(if (words.size > 3) 11f else 12f), if (on) silk.ground else silk.soft) }
        }
    }
}

/** What is on or off, with its word. Its place says it, not only its colour. */
@Composable
fun Toggle(label: String, on: Boolean, modifier: Modifier = Modifier, act: (Boolean) -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    val to = if (on) 1f else 0f
    val at = follow(to, Feel.travel())
    val ink = follow(to, Feel.register())
    val z = stand(down, 3f)
    Row(
        modifier.fillMaxWidth().heightIn(min = 56.dp).ringed(source).toggleable(on, source, null, role = Role.Switch, onValueChange = act),
        Arrangement.SpaceBetween, Alignment.CenterVertically,
    ) {
        Words(label, Voices.read(16f, 500), modifier = Modifier.weight(1f), lines = 2)
        Box(Modifier.size(56.dp, 28.dp).drawBehind {
            val cap = Size(size.height, size.height)
            val x = (size.width - cap.width) * at.value
            val edge = if (down) silk.ink else silk.edge
            drawRect(silk.well)
            drawRect(silk.live, size = Size((size.width - cap.width) * ink.value.coerceAtLeast(0f), size.height))
            outlined(edge)
            drawRect(silk.side, Offset(x, 0f), cap)
            outlined(edge, Offset(x, 0f), cap)
            val y = -z.value.dp.toPx()
            drawRect(silk.cap, Offset(x, y), cap)
            outlined(edge, Offset(x, y), cap)
            for (i in -1..1) drawRect(edge, Offset(x + cap.width / 2 + i * 4.dp.toPx(), y + cap.height * 0.28f), Size(1.dp.toPx(), cap.height * 0.44f))
        })
    }
}

/** A round key seen from above: it goes in towards its middle. `on` null: it is not one that stays. */
@Composable
fun Round(icon: String, name: String, size: Dp, modifier: Modifier = Modifier, on: Boolean? = null, enabled: Boolean = true, act: () -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    val z = stand(down, 1f)
    Box(
        modifier.size(size).semantics { if (on != null) selected = on; contentDescription = name }
            .ringed(source, round = true)
            .clickable(source, null, enabled, role = Role.Button, onClick = act)
            .drawBehind {
                val r = this.size.minDimension / 2
                val line = Stroke(1.5.dp.toPx())
                drawCircle(if (down) silk.ink else silk.edge, r - 0.75.dp.toPx(), style = line)
                if (on == true) drawCircle(silk.soft, r * 0.89f - 0.5.dp.toPx(), style = Stroke(1.dp.toPx()))
            },
        Alignment.Center,
    ) {
        Box(Modifier.graphicsLayer { val s = 0.82f + 0.18f * z.value; scaleX = s; scaleY = s }) {
            Glyph(icon, size * 0.46f, if (on == true) silk.tone else silk.ink)
        }
    }
}
