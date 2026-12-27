// What a page is made of: its ground, a field to write in, a row of a list, a
// slider that lies, a sheet that rises and the colours to choose.
package app.lofisons.silk

import android.graphics.Bitmap
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitHorizontalTouchSlopOrCancellation
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.gestures.horizontalDrag
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlin.random.Random

private val GRAIN: Map<Boolean, ImageBitmap> by lazy { mapOf(true to grain(0xffffff), false to grain(0x000000)) }

/** One tile of paper, the same every time: fine specks, and most of it bare. */
private fun grain(ink: Int): ImageBitmap {
    val side = 192
    val dice = Random(7)
    val px = IntArray(side * side) { val v = dice.nextFloat() * dice.nextFloat(); ((v * 26).toInt() shl 24) or ink }
    return Bitmap.createBitmap(px, side, side, Bitmap.Config.ARGB_8888).asImageBitmap()
}

/** The ground of a view and, for whoever wants it, a faint grain of paper over all of it. */
fun Modifier.paper(silk: Silk): Modifier = drawWithContent {
    drawRect(silk.ground)
    drawContent()
    if (silk.grain) drawRect(ShaderBrush(ImageShader(GRAIN.getValue(silk.dark), TileMode.Repeated, TileMode.Repeated)))
}

/** One line to write in. */
@Composable
fun Field(name: String, value: String, modifier: Modifier = Modifier, hint: String = "", icon: String = "", done: (() -> Unit)? = null, change: (String) -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val on by source.collectIsFocusedAsState()
    BasicTextField(
        value, change, modifier.height(44.dp).semantics { contentDescription = name },
        textStyle = Voices.read(16f, 500).copy(color = silk.ink), cursorBrush = SolidColor(silk.tone), singleLine = true, interactionSource = source,
        keyboardOptions = KeyboardOptions(imeAction = if (done == null) ImeAction.Default else ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { done?.invoke() }),
        decorationBox = { inside ->
            Row(Modifier.background(silk.well).drawBehind { outlined(if (on) silk.ink else silk.edge) }.padding(horizontal = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                if (icon.isNotEmpty()) Glyph(icon, 18.dp, silk.soft)
                Box(Modifier.weight(1f), Alignment.CenterStart) {
                    if (value.isEmpty()) Words(hint, Voices.read(16f), silk.soft)
                    inside()
                }
            }
        },
    )
}

/** A row of a list: what is in it, and what a finger does with it. The one that is on is printed in negative. */
@Composable
fun Line(modifier: Modifier = Modifier, on: Boolean = false, tall: Dp = 56.dp, hold: (() -> Unit)? = null, act: (() -> Unit)?, content: @Composable RowScope.() -> Unit) {
    val silk = LocalSilk.current
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    Row(
        modifier.fillMaxWidth().heightIn(min = tall).ringed(source)
            .drawBehind {
                if (on) drawRect(silk.ink) else {
                    if (down) drawRect(silk.cap)
                    drawRect(silk.hair, Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx()))
                }
            }
            .then(if (act != null) Modifier.combinedClickable(source, null, onLongClick = hold, onClick = act) else Modifier),
        verticalAlignment = Alignment.CenterVertically, content = content,
    )
}

/** A song: its number, its name and who it is by, how long, and its keys. */
@Composable
fun Song(number: Int, name: String, aside: String, seconds: Double, modifier: Modifier = Modifier, on: Boolean = false, playing: Boolean = false, hold: (() -> Unit)? = null, act: () -> Unit, keys: @Composable RowScope.() -> Unit = {}) {
    val silk = LocalSilk.current
    val (fg, soft) = if (on) silk.ground to silk.ground.copy(alpha = 0.75f) else silk.ink to silk.soft
    Line(modifier, on, hold = hold, act = act) {
        Box(Modifier.width(40.dp), Alignment.Center) {
            if (on) Glyph(if (playing) "sound" else "pause", 18.dp, fg) else Words(number.toString().padStart(2, '0'), Voices.mono(12f), soft)
        }
        Column(Modifier.weight(1f).padding(vertical = 7.dp)) {
            Words(name, Voices.read(15.5f, 600), fg)
            if (aside.isNotEmpty()) Words(aside, Voices.read(13f), soft)
        }
        Words(clock(seconds), Voices.mono(12f), soft, Modifier.padding(horizontal = 8.dp))
        keys()
    }
}

/** A key in a row: only its sign, over a row in negative or not. */
@Composable
fun SignKey(icon: String, name: String, modifier: Modifier = Modifier, color: androidx.compose.ui.graphics.Color = LocalSilk.current.soft, act: () -> Unit) {
    val source = remember { MutableInteractionSource() }
    val down by held(source)
    val z = stand(down, 1f)
    Box(modifier.size(44.dp).tapped(name, source, act = act), Alignment.Center) {
        Glyph(icon, 18.dp, color, Modifier.graphicsLayer { translationY = (1 - z.value) * 2.dp.toPx(); val s = 0.88f + 0.12f * z.value; scaleX = s; scaleY = s })
    }
}

/** A slider that lies: its cap stands over its groove. `value` from 0 to 1; the page under it still scrolls. */
@Composable
fun Slide(name: String, value: Float, modifier: Modifier = Modifier, change: (Float) -> Unit) {
    val silk = LocalSilk.current
    val now by rememberUpdatedState(value)
    val tell by rememberUpdatedState(change)
    var down by remember { mutableStateOf(false) }
    // under a hand it is where the hand is
    val at = androidx.compose.animation.core.animateFloatAsState(value, if (down) androidx.compose.animation.core.snap() else silk.go(Feel.travel()), label = "slide")
    val ink = follow(value, Feel.register())
    val z = stand(down, 4f)
    Box(
        modifier.fillMaxWidth().height(44.dp).semantics {
            contentDescription = name
            progressBarRangeInfo = ProgressBarRangeInfo(value.coerceIn(0f, 1f), 0f..1f)
            setProgress { tell(it.coerceIn(0f, 1f)); true }
        }.pointerInput(Unit) {
            val cap = 24.dp.toPx()
            fun share(x: Float) = ((x - cap / 2) / (size.width - cap)).coerceIn(0f, 1f)
            awaitEachGesture {
                val first = awaitFirstDown()
                val x = first.position.x
                val from = now
                val on = kotlin.math.abs(x - (cap / 2 + from * (size.width - cap))) < cap
                val start = awaitHorizontalTouchSlopOrCancellation(first.id) { c, _ -> c.consume() }
                if (start == null) {
                    // tapped on the groove, it goes there
                    if (!on && currentEvent.changes.none { it.isConsumed || it.pressed }) tell(share(x))
                    return@awaitEachGesture
                }
                down = true
                val grip = if (on) x - (cap / 2 + from * (size.width - cap)) else 0f
                tell(share(start.position.x - grip))
                horizontalDrag(start.id) { tell(share(it.position.x - grip)); it.consume() }
                down = false
            }
        }.drawBehind {
            val cap = Size(24.dp.toPx(), 34.dp.toPx())
            val way = size.width - cap.width
            val y = (size.height - cap.height) / 2
            val one = 1.dp.toPx()
            val mid = size.height / 2
            drawRect(silk.edge, Offset(cap.width / 2, mid - 4 * one), Size(way, 8 * one))
            drawRect(silk.well, Offset(cap.width / 2 + one, mid - 3 * one), Size(way - 2 * one, 6 * one))
            drawRect(silk.tone, Offset(cap.width / 2 + one, mid - one), Size((way * ink.value).coerceAtLeast(0f), 2 * one))
            drawRect(silk.tone, Offset(way * ink.value, y), Size(4 * one, cap.height))
            val x = way * at.value
            val line = if (down) silk.ink else silk.edge
            drawRect(silk.side, Offset(x, y), cap)
            outlined(line, Offset(x, y), cap)
            val up = y - z.value * one
            drawRect(silk.cap, Offset(x, up), cap)
            outlined(line, Offset(x, up), cap)
            for (i in floatArrayOf(5f, 7f, 16f, 18f)) drawRect(silk.edge, Offset(x + i * one, up + 2 * one), Size(one, cap.height - 4 * one))
            drawRect(silk.ink, Offset(x + 10.5f * one, up + 2 * one), Size(3 * one, cap.height - 4 * one))
        },
    )
}

/** A panel that rises from the foot of the window, where the thumb is. */
@Composable
fun Sheet(close: () -> Unit, title: String = "", content: @Composable ColumnScope.() -> Unit) {
    val silk = LocalSilk.current
    Dialog(close, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val up = remember { Animatable(if (silk.still) 0f else 1f) }
        LaunchedEffect(Unit) { up.animateTo(0f, silk.go(Feel.travel())) }
        Box(Modifier.fillMaxSize().drawBehind { drawRect(silk.ground.copy(alpha = 0.72f * (1 - up.value).coerceIn(0f, 1f))) }.clickable(null, null, onClick = close).statusBarsPadding().imePadding(), Alignment.BottomCenter) {
            Panel(title, Modifier.graphicsLayer { translationY = up.value * size.height }, content)
        }
    }
}

/** A sheet's inside, on its own. */
@Composable
fun Panel(title: String, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val silk = LocalSilk.current
    Column(
        // a hair past its place, it still stands on the foot of the window
        modifier.widthIn(max = 560.dp).fillMaxWidth().drawBehind {
            drawRect(silk.plate, size = Size(size.width, size.height + 60.dp.toPx()))
            drawRect(silk.edge, size = Size(size.width, 2.dp.toPx()))
        }.clickable(null, null) {}.navigationBarsPadding().padding(horizontal = 16.dp).padding(top = 18.dp, bottom = 12.dp),
    ) {
        if (title.isNotEmpty()) Words(title, Voices.display(21f), modifier = Modifier.padding(bottom = 10.dp), lines = 2)
        content()
    }
}

/** Something that can be done, in a sheet. */
data class Deed(val icon: String, val word: String, val danger: Boolean = false, val act: () -> Unit)

@Composable
fun Deeds(close: () -> Unit, title: String, deeds: List<Deed>) = Sheet(close, title) {
    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) {
        for (d in deeds) Line(act = { close(); d.act() }, tall = 52.dp) {
            val color = if (d.danger) LocalSilk.current.stop else LocalSilk.current.ink
            Box(Modifier.width(40.dp), Alignment.CenterStart) { Glyph(d.icon, 20.dp, color) }
            Words(d.word, Voices.read(16f, 500), color, Modifier.weight(1f), lines = 2)
        }
    }
}

/** Every palette, each printed in its own inks, and the accents of the one there
 * is. `own` is the person's, when there is one. `choose` hears the ids of both. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Colours(modifier: Modifier = Modifier, accent: String = "Acento", palette: String = "Paleta", own: Palette? = null, choose: (palette: String, accent: String) -> Unit) {
    val silk = LocalSilk.current
    Column(modifier, Arrangement.spacedBy(12.dp)) {
        Legend(accent)
        FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(6.dp)) {
            for (a in silk.palette.accents) {
                val source = remember(a.id) { MutableInteractionSource() }
                val on = a.id == silk.accent.id
                Box(
                    Modifier.size(44.dp).ringed(source).semantics { contentDescription = said(a.name) }.selectable(on, source, null, role = Role.RadioButton) { choose(silk.palette.id, a.id) }
                        .drawBehind { if (on) outlined(silk.ink) },
                    Alignment.Center,
                ) { Box(Modifier.size(30.dp).background(rgb(a.tone))) }
            }
        }
        Legend(palette, Modifier.padding(top = 8.dp))
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val across = ((maxWidth + 12.dp) / 160.dp).toInt().coerceAtLeast(2)
            Column(Modifier.selectableGroup(), Arrangement.spacedBy(14.dp)) {
                for (few in (listOfNotNull(own) + PALETTES).chunked(across)) Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    for (p in few) Card(p, p.id == silk.palette.id, Modifier.weight(1f)) { choose(p.id, if (p.id == "propia") "propio" else silk.accent.id) }
                    repeat(across - few.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun Card(p: Palette, on: Boolean, modifier: Modifier, act: () -> Unit) {
    val silk = LocalSilk.current
    val source = remember(p.id) { MutableInteractionSource() }
    val down by held(source)
    Block(
        modifier.height(72.dp).ringed(source).semantics { contentDescription = said(p.name) }.selectable(on, source, null, role = Role.RadioButton, onClick = act),
        down, if (on) 1f else 4f, rgb(p.ground), if (on) silk.ink else rgb(p.edge),
    ) {
        Column(Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 11.dp), Arrangement.SpaceBetween) {
            Words(said(p.name), Voices.read(14f, 600), rgb(p.ink))
            Row(Modifier.fillMaxWidth().height(10.dp)) { for (c in (listOf(p.accents[0].tone) + p.channels).take(8)) Box(Modifier.weight(1f).fillMaxSize().background(rgb(c))) }
        }
    }
}
