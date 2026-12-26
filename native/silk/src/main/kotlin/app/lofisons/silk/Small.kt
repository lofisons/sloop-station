// The small parts of an instrument's view: a key where there is little room, a tab, a name that is written, a head.
package app.lofisons.silk

import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** A key where there is little room: its word small, and as wide as whoever lays it out says. */
@Composable
fun Small(word: String, modifier: Modifier = Modifier, on: Boolean = false, enabled: Boolean = true, tall: Dp = 38.dp, icon: String = "", name: String = word, danger: Boolean = false, act: () -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    val fg = if (on) silk.ground else if (danger) silk.stop else silk.ink
    Block(modifier.height(tall).alpha(if (enabled) 1f else 0.4f).semantics { selected = on }.tapped(name, source, enabled, act = act), down, if (on) 1f else 3f, if (on) silk.ink else silk.cap, if (on) silk.ink else silk.edge) {
        Row(Modifier.padding(horizontal = 9.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            if (icon.isNotEmpty()) Glyph(icon, 16.dp, fg)
            if (word.isNotEmpty()) Words(word.lowercase(), Voices.mono(12f, 600), fg)
        }
    }
}

/** A tab: its word, and a line under the one that is open. */
@Composable
fun RowScope.Tab(word: String, on: Boolean, modifier: Modifier = Modifier, act: () -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    Box(
        modifier.height(44.dp).semantics { selected = on }.tapped(word, source, role = Role.Tab, act = act)
            .drawBehind { if (on) drawRect(silk.tone, Offset(0f, size.height - 3.dp.toPx()), Size(size.width, 3.dp.toPx())) }.padding(horizontal = 8.dp),
        Alignment.Center,
    ) { Words(word.uppercase(), Voices.caps(12f), if (on) silk.ink else silk.soft) }
}

/** Tapped, or held for more. */
@Composable
fun Modifier.touched(name: String, hold: () -> Unit, act: () -> Unit): Modifier {
    val tap by rememberUpdatedState(act)
    val long by rememberUpdatedState(hold)
    return semantics { role = Role.Button; contentDescription = name; onClick { tap(); true }; onLongClick { long(); true } }
        .pointerInput(Unit) { detectTapGestures(onLongPress = { long() }, onTap = { tap() }) }
}

/** A name that is written: it is told when it is done, not at each letter. */
@Composable
fun Named(label: String, value: String, modifier: Modifier = Modifier, done: (String) -> Unit) {
    var text by remember(value) { mutableStateOf(value) }
    val focus = androidx.compose.ui.platform.LocalFocusManager.current
    Field(label, text, modifier, done = { focus.clearFocus(); if (text.isNotBlank() && text != value) done(text.trim()) else text = value }) { text = it }
}

/** A head over a group. */
@Composable
fun Head(word: String, modifier: Modifier = Modifier) {
    val silk = LocalSilk.current
    Box(modifier.fillMaxWidth().drawBehind { drawRect(silk.hair, Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx())) }.padding(bottom = 6.dp)) { Legend(word) }
}
