// SPDX-License-Identifier: GPL-3.0-only
// The screens with knobs: HOME and its keys, TRACKS, the sound's pages and SAVE.
package app.lofisons.sloop

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import app.lofisons.silk.*

@Composable
fun HomeView(s: Station, d: Device) {
    val silk = LocalSilk.current
    val t = d.sel
    val i = d.info ?: return
    var engines by remember { mutableStateOf(false) }
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 12.dp)) {
        val low = maxHeight < 330.dp
        val across = maxWidth
        val big = if (low) 48.dp else if (maxHeight > 520.dp && !d.drums(t)) 88.dp else 58.dp
        Column(Modifier.fillMaxSize(), Arrangement.spacedBy(if (low) 6.dp else 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Shadowed(d.engine(t), Voices.display(if (low) 18f else 26f), Modifier.weight(1f)) { if (d.now?.playing == true) d.live?.tracks?.getOrNull(t)?.level ?: 0f else 0.2f }
                if (!d.drums(t)) Small(t("engine"), icon = "knob") { engines = true }
            }
            // its four knobs: two and two when there is room for them
            val four = i.home(d.tracks[t].engine, d.drums(t))
            for (row in if (low || across > 560.dp || d.drums(t)) listOf(four) else four.chunked(2)) Row(Modifier.fillMaxWidth().weight(1f), Arrangement.SpaceEvenly, Alignment.CenterVertically) { for (at in row) Dial(s, d, at, big, said = !low) }
            d.quiet(t).firstOrNull()?.let { Words(t(it), Voices.mono(11.5f), silk.tone, lines = 2) }
            if (d.drums(t)) Kit(s, d, Modifier.fillMaxWidth().weight(if (low) 1.1f else 1.9f), low) else Keys(s, d, if (low) 86.dp else 132.dp)
        }
    }
    if (engines) Engines(s, d) { engines = false }
}

/** The sound engine, scrolled to; it changes when it is asked for, for its values change with it. */
@Composable
private fun Engines(s: Station, d: Device, close: () -> Unit) = Sheet(close, t("sound engine")) {
    val all = d.info!!.engines
    var at by remember { mutableIntStateOf(d.tracks[d.sel].engine.coerceIn(all.indices)) }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Wheel(t("sound engine"), all, at, Modifier.weight(1.2f)) { at = it }
        Column(Modifier.weight(1f), Arrangement.spacedBy(12.dp)) {
            Words(t("a new engine starts from its own values"), Voices.read(13f), LocalSilk.current.soft, lines = 4)
            Key(t("use it"), Modifier.fillMaxWidth(), t("use it"), enabled = at != d.tracks[d.sel].engine, tall = 50.dp) { close(); s.act { set("ENGSEL", at); set("ENGGO", 1) } }
        }
    }
}

@Composable
private fun Keys(s: Station, d: Device, tall: Dp) {
    val t = d.sel
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Legend(t("the keys"), Modifier.weight(1f))
            Words(t("octave"), Voices.mono(11.5f), LocalSilk.current.soft)
            Small("", Modifier.width(42.dp), icon = "minus", name = t("octave down"), tall = 36.dp) { s.octave(-1) }
            Words("${s.octave}", Voices.pixel(18f))
            Small("", Modifier.width(42.dp), icon = "plus", name = t("octave up"), tall = 36.dp) { s.octave(1) }
        }
        BoxWithConstraints { Piano((s.octave + 1) * 12, if (maxWidth > 560.dp) 2 else 1, Modifier.fillMaxWidth().height(tall), t("the keys"), d.held[t].toSet(), off = { d.note(t, it, 0) }) { n, v -> d.note(t, n, (v * 126).toInt() + 1) } }
    }
}

/** The sixteen drums, always square, the kick at the lower left. */
@Composable
private fun Kit(s: Station, d: Device, modifier: Modifier, low: Boolean) = BoxWithConstraints(modifier, Alignment.BottomCenter) {
    val across = if (low) 8 else 4
    val gap = 7.dp
    val side = minOf((maxWidth - gap * (across - 1)) / across, (maxHeight - gap * (16 / across - 1)) / (16 / across))
    Column(verticalArrangement = Arrangement.spacedBy(gap)) {
        for (row in LANES.indices.chunked(across).reversed()) Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
            for (l in row) { val (name, n) = LANES[l]; Pad(name.lowercase(), Modifier.size(side), mark = "%02d".format(l + 1), lit = n in d.held[DRUMS], release = { d.note(DRUMS, n, 0) }) { d.note(DRUMS, n, (it * 126).toInt() + 1) } }
        }
    }
}

// ---- TRACKS

@Composable
fun TracksView(s: Station, d: Device) {
    LaunchedEffect(d, d.forgotten) { runCatching { for (t in 0 until minOf(4, d.count)) d.pattern(t) } }
    BoxWithConstraints(Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp)) {
        val wide = maxWidth > 560.dp
        val low = maxHeight < 440.dp
        Column(Modifier.fillMaxSize(), Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                Sections(d, Modifier.weight(1f), 44.dp) { k -> s.act { tap(Layer.SAVE, k) } }
                Small("", Modifier.width(42.dp), icon = "undo", name = t("undo"), tall = 44.dp, enabled = d.now?.canUndo == true) { s.act { live(Live.UNDO, 0) } }
                Small("", Modifier.width(42.dp), icon = "redo", name = t("redo"), tall = 44.dp, enabled = d.now?.canRedo == true) { s.act { live(Live.UNDO, 1) } }
            }
            Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) { for (t in 0 until minOf(4, d.count)) StripRow(s, d, t, Modifier.weight(1f)) }
            if (!(low && wide)) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                val lvl = if (d.drums(d.sel)) At(true, g("DRLVL")) else At(false, p("LEVEL"))
                for (at in listOf(At(false, p("SSWING")), lvl, At(false, p("SLEN")), At(false, p("PAN")))) Dial(s, d, at, 42.dp)
            }
        }
    }
}

/** The four sections: the one that plays, the one that comes next and which hold a loop. */
@Composable
fun Sections(d: Device, modifier: Modifier, tall: Dp, act: (Int) -> Unit) {
    val silk = LocalSilk.current
    val now = d.now
    Row(modifier, Arrangement.spacedBy(6.dp)) {
        for (k in 0..3) {
            val on = now?.section == k
            val next = now?.next == k
            val full = now != null && now.stored shr k and 1 != 0
            val state = t(if (on) "playing" else if (next) "next" else if (full) "stored" else "empty")
            val source = remember { MutableInteractionSource() }
            val down by held(source)
            Block(Modifier.weight(1f).height(tall).semantics { selected = on }.tapped("${t("section")} ${SECTIONS[k]}, $state", source) { act(k) }, down, if (on) 1f else 4f, if (on) silk.ink else if (full) silk.cap else silk.well, if (next) silk.tone else if (on) silk.ink else silk.edge) {
                Words(SECTIONS[k], Voices.display(16f), if (on) silk.ground else if (full || next) silk.ink else silk.soft)
                if (full) Box(Modifier.align(Alignment.TopEnd).padding(5.dp).size(4.dp).background(if (on) silk.ground else silk.tone, androidx.compose.foundation.shape.CircleShape))
            }
        }
    }
}

/** A track as TRACKS shows it: its name, its sixteen squares, its level, and what silences it. */
@Composable
private fun StripRow(s: Station, d: Device, t: Int, modifier: Modifier) {
    val silk = LocalSilk.current
    val hue = silk.channels[t]
    val on = d.sel == t
    val tr = d.tracks[t]
    val page by remember(d, t) { derivedStateOf { val n = d.live; if (n?.playing == true) (n.tracks.getOrNull(t)?.step ?: 0) / 16 else 0 } }
    Row(modifier.fillMaxWidth().background(silk.plate).drawBehind { outlined(if (on) silk.soft else silk.hair); drawRect(hue, size = Size(4.dp.toPx(), size.height)) }.padding(start = 14.dp, end = 8.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.SpaceBetween) {
            Row(Modifier.fillMaxWidth().touched("${TRACKS[t]} ${d.engine(t)}", { s.select(t); s.screen = "HOME" }) { s.select(t) }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Words(TRACKS[t], Voices.display(14f), if (tr.mute) silk.soft else silk.ink)
                Words(if (d.drums(t)) "" else d.engine(t).lowercase(), Voices.mono(11.5f), silk.soft, Modifier.weight(1f))
                if (d.length(t) > 16) Words("${page + 1}/${(d.length(t) + 15) / 16}", Voices.mono(11f), silk.soft)
            }
            // its steps, in fours
            Row(Modifier.fillMaxWidth().touched("${TRACKS[t]} ${t("steps")}", {}) { s.select(t); s.screen = "NOTES" }, Arrangement.spacedBy(6.dp)) {
                for (q in 0..3) Row(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                    for (x in 0..3) { val i = page * 16 + q * 4 + x; Box(Modifier.weight(1f).aspectRatio(1f).drawBehind {
                        if (i < d.length(t)) {
                            val v = d.lit(t, i)
                            if (v == 1) drawRect(if (tr.mute) silk.edge else hue) else if (v == 2) drawRect(hue.copy(alpha = 0.35f)) else drawRect(silk.well)
                            val n = d.live
                            val here = n?.playing == true && n.tracks.getOrNull(t)?.step == i
                            outlined(if (here) silk.ink else if (v == 1) hue else silk.hair, wide = 1.5f)
                        }
                    }) }
                }
            }
            Fader(d, t, hue, Modifier.fillMaxWidth().height(22.dp)) { s.act { level(t, it) } }
        }
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Small("m", Modifier.width(38.dp), tr.mute, name = "${t("mute")} ${TRACKS[t]}", tall = 34.dp) { s.act { mute(t) } }
            Small("s", Modifier.width(38.dp), d.solo shr t and 1 != 0, name = "${t("solo")} ${TRACKS[t]}", tall = 34.dp) { s.act { tap(Layer.GLO, 4 + t) } }
        }
    }
}

/** The level: a line, how loud it is within, and a flat hand. */
@Composable
private fun Fader(d: Device, t: Int, hue: Color, modifier: Modifier, set: (Int) -> Unit) {
    val silk = LocalSilk.current
    val v = d.tracks[t].level
    val tell by rememberUpdatedState(set)
    Box(modifier.semantics { contentDescription = "${t("level")} ${TRACKS[t]}"; progressBarRangeInfo = androidx.compose.ui.semantics.ProgressBarRangeInfo(v.toFloat(), 0f..127f); setProgress { tell(it.toInt()); true } }
        .pointerInput(Unit) { detectHorizontalDragGestures { c, _ -> c.consume(); tell((c.position.x / size.width * 127).toInt().coerceIn(0, 127)) } }
        .drawBehind {
            val mid = size.height / 2
            val x = v / 127f * size.width
            drawRect(silk.well, Offset(0f, mid - 3.dp.toPx()), Size(size.width, 6.dp.toPx()))
            outlined(silk.hair, Offset(0f, mid - 3.dp.toPx()), Size(size.width, 6.dp.toPx()), 1f)
            drawRect(silk.tone, Offset(0f, mid - 1.dp.toPx()), Size(x, 2.dp.toPx()))
            val l = d.live?.takeIf { it.playing }?.tracks?.getOrNull(t)?.level ?: 0f
            drawRect(hue, Offset(0f, mid + 5.dp.toPx()), Size(size.width * l, 2.dp.toPx()))
            drawRect(silk.ink, Offset((x - 3.dp.toPx()).coerceIn(0f, size.width - 6.dp.toPx()), mid - 8.dp.toPx()), Size(6.dp.toPx(), 16.dp.toPx()))
        })
}

// ---- the sound's pages, and GLO's

@Composable
fun Pages(s: Station, d: Device, family: String) {
    val i = d.info ?: return
    val all = remember(i, family, d.drums(d.sel)) { i.pages(d.drums(d.sel)).filter { it.family == family } }
    // the root, the scale and the chord are chosen by scrolling
    val scrolled = all.firstOrNull { it.title == "SEL" }
    val pages = all - setOfNotNull(scrolled)
    if (pages.isEmpty()) return Box(Modifier.fillMaxSize().padding(24.dp), Alignment.Center) { Words(t("the drums have no pages here: they have no engine of their own"), Voices.read(14f), LocalSilk.current.soft, lines = 4) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        // as tall as there is room for, and scrolled only when there is not
        val two = maxWidth > 560.dp
        // two pages of one knob share a row
        val rows = if (two) pages.chunked(2) else pages.filter { it.knobs.size > 1 }.map(::listOf) + pages.filter { it.knobs.size == 1 }.chunked(2)
        val tall = maxOf(126.dp, minOf(168.dp, (maxHeight - 20.dp - 8.dp * (rows.size - 1)) / rows.size))
        val knob = if (tall > 140.dp) 60.dp else 46.dp
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 10.dp), Arrangement.spacedBy(8.dp)) {
            scrolled?.let { Scrolled(s, d, it) }
            for (row in rows) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (x in row) PageOf(s, d, x, knob, Modifier.weight(1f).height(tall))
                if (two && row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** Four choices, each a wheel. */
@Composable
private fun Scrolled(s: Station, d: Device, x: Page) {
    val silk = LocalSilk.current
    Column(Modifier.fillMaxWidth().background(silk.plate).drawBehind { outlined(silk.hair) }.padding(horizontal = 12.dp, vertical = 8.dp), Arrangement.spacedBy(8.dp)) {
        for (two in x.knobs.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            for (at in two) {
                val of = d.desc(at)
                Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                    Legend(of.label)
                    Wheel(of.label, remember(of) { (of.min..of.max).map(of::say) }, d.value(at) - of.min, Modifier.fillMaxWidth(), shown = 3, tall = 34.dp) { if (it + of.min != d.value(at)) { Look.asked = at; s.turn(at, d.sel, it + of.min) } }
                }
            }
        }
    }
}

@Composable
private fun PageOf(s: Station, d: Device, x: Page, knob: Dp, modifier: Modifier) {
    val silk = LocalSilk.current
    Column(modifier.background(silk.plate).drawBehind { outlined(silk.hair) }.padding(horizontal = 12.dp, vertical = 8.dp)) {
        Words(x.title, Voices.display(13f), silk.ink)
        Row(Modifier.fillMaxWidth().weight(1f), verticalAlignment = Alignment.CenterVertically) { for (k in 0 until if (x.knobs.size == 1) 1 else 4) Box(Modifier.weight(1f), Alignment.Center) { x.knobs.getOrNull(k)?.let { Dial(s, d, it, knob, said = true) } } }
    }
}

// ---- SAVE

private class Asked(val title: String, val what: String, val yes: String, val act: () -> Unit)

@Composable
fun SaveView(s: Station, d: Device) {
    val silk = LocalSilk.current
    var asked by remember { mutableStateOf<Asked?>(null) }
    val store = { k: Int -> s.act { tap(Layer.SAVE, 4 + k); s.say("saved") } }
    val tool = { key: String -> s.act { set(key, 1); forget(); s.say("done on the FM-1") } }
    Column(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 12.dp), Arrangement.spacedBy(12.dp)) {
        Shadowed(t("store the loop"), Voices.display(22f)) { 0.2f }
        Words(t("tap a section to keep in it the loop that plays now"), Voices.read(14f), silk.soft, lines = 3)
        Sections(d, Modifier.fillMaxWidth(), 76.dp) { k ->
            if ((d.now?.stored ?: 0) shr k and 1 != 0) asked = Asked("${SECTIONS[k]} · ${t("store over it?")}", "the loop there now is lost", "store") { store(k) } else store(k)
        }
        Spacer(Modifier.weight(1f))
        Head(t("the tools"))
        for ((key, word, what) in listOf(Triple("CLRSEQ", "clear the pattern", "every step of this track is cleared on the FM-1"), Triple("INITSND", "initialise the sound", "the selected track’s sound goes back to its engine’s own values"), Triple("NEWPRJ", "new project", "clears every track, sound and pattern being worked on; the stored sections stay")))
            Small(t(word), Modifier.fillMaxWidth(), tall = 46.dp, danger = key == "NEWPRJ") { asked = Asked(t(word), what, "do it") { tool(key) } }
    }
    asked?.let { a -> Ask(a.title, t(a.what), t(a.yes), { asked = null }) { a.act() } }
}

/** Asked before what cannot be taken back. */
@Composable
fun Ask(title: String, what: String, yes: String, close: () -> Unit, act: () -> Unit) = Sheet(close, title) {
    Words(what, Voices.read(15f), LocalSilk.current.soft, lines = 5)
    Row(Modifier.fillMaxWidth().padding(top = 14.dp), Arrangement.spacedBy(10.dp)) {
        Small(t("cancel"), Modifier.weight(1f), tall = 50.dp, act = close)
        Small(yes, Modifier.weight(1f), tall = 50.dp, danger = true) { close(); act() }
    }
}
