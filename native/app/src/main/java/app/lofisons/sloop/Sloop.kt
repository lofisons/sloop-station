// SPDX-License-Identifier: GPL-3.0-only
// The app: its screens along the top, what sounds, the screen that is open, the four tracks and the keys that play.
package app.lofisons.sloop

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.bringIntoViewRequester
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
fun Sloop() {
    val s: Station = androidx.lifecycle.viewmodel.compose.viewModel()
    val d = s.fm1
    var settings by remember { mutableStateOf(false) }
    var tempo by remember { mutableStateOf(false) }
    // its sound: the phone asks once, when an FM-1 is there
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { s.allowed = it }
    LaunchedEffect(d, s.demo) { if (d != null && !s.demo) ask.launch(android.Manifest.permission.RECORD_AUDIO) }
    BackHandler(d != null && s.screen != "HOME") { s.screen = "HOME" }
    BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
        val high = maxHeight
        val across = maxWidth
        val wide = across > 640.dp && across > high
        if (d == null) Welcome(s) { settings = true }
        else if (wide) Row(Modifier.fillMaxSize()) {
            Column(Modifier.width(maxOf(268.dp, across * 0.3f)).fillMaxHeight().padding(horizontal = 12.dp)) {
                Screen(s, d, Modifier.weight(1f)) { tempo = true }
                Picker(d, s::select, Modifier.padding(top = 8.dp))
                Foot(s, d)
            }
            Hair(Modifier.width(1.dp).fillMaxHeight(), LocalSilk.current.edge)
            Column(Modifier.weight(1f)) { Bar(s) { settings = true }; Hair(Modifier.fillMaxWidth().height(1.dp), LocalSilk.current.edge); Open(s, d, Modifier.weight(1f)); Told(d) }
        } else Column(Modifier.fillMaxSize()) {
            Bar(s, Modifier.padding(start = 6.dp)) { settings = true }
            Hair(Modifier.fillMaxWidth().height(1.dp), LocalSilk.current.edge)
            Screen(s, d, Modifier.height(if (high < 660.dp) 64.dp else 88.dp)) { tempo = true }
            Hair(Modifier.fillMaxWidth().height(1.dp), LocalSilk.current.edge)
            Open(s, d, Modifier.weight(1f))
            Told(d)
            Hair(Modifier.fillMaxWidth().height(1.dp), LocalSilk.current.edge)
            Picker(d, s::select, Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp))
            Foot(s, d, Modifier.padding(horizontal = 12.dp))
        }
        if (settings) Settings(s) { settings = false }
        if (tempo && d != null) Tempo(s, d) { tempo = false }
        s.export?.let { Exporting(s, it) }
    }
}

@Composable
private fun Open(s: Station, d: Device, modifier: Modifier) = Box(modifier.fillMaxWidth()) {
    when (s.screen) {
        "HOME" -> HomeView(s, d)
        "TRACKS" -> TracksView(s, d)
        "NOTES" -> NotesView(s, d)
        "SONG" -> SongView(s, d)
        "SAVE" -> SaveView(s, d)
        else -> Pages(s, d, s.screen)
    }
}

@Composable
private fun Welcome(s: Station, settings: () -> Unit) {
    val silk = LocalSilk.current
    Column(Modifier.fillMaxSize().padding(horizontal = 22.dp, vertical = 14.dp), Arrangement.spacedBy(16.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.End) { SignKey("gear", t("settings"), act = settings) }
        Spacer(Modifier.weight(1f))
        Shadowed("SLOOP\nSTATION", Voices.display(44f), lines = 2) { 0.35f }
        Words(t("Plug the M-VAVE FM-1 running SLOOP in over USB. Its screens, knobs, tracks and notes show up here and move both ways."), Voices.read(15f), silk.soft, lines = 6)
        Spacer(Modifier.weight(1f))
        Words(t(s.note.ifEmpty { if (s.busy) "connecting" else if (s.ports.isEmpty()) "nothing plugged in yet" else "connect your fm-1" }), Voices.mono(12.5f), if (s.note.isEmpty()) silk.soft else silk.ink, lines = 3)
        for ((id, name) in s.ports) Key(name, Modifier.fillMaxWidth(), name, "midi", tall = 52.dp) { s.connect(id) }
        Key(t("try the demo"), Modifier.fillMaxWidth(), t("try the demo"), "play", tall = 52.dp) { s.startDemo() }
    }
}

@Composable
private fun Bar(s: Station, modifier: Modifier = Modifier, settings: () -> Unit) = Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
    Row(Modifier.weight(1f).horizontalScroll(rememberScrollState())) {
        for (x in SCREENS) {
            // the one that is open is always in sight
            val sight = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
            LaunchedEffect(s.screen) { if (s.screen == x) sight.bringIntoView() }
            Tab(x, s.screen == x, Modifier.bringIntoViewRequester(sight)) { s.screen = x }
        }
    }
    SignKey("gear", t("settings"), act = settings)
}

/** What sounds, on which track, in which section or place of the song, and how fast: the tempo is a key. */
@Composable
private fun Screen(s: Station, d: Device, modifier: Modifier, tempo: () -> Unit) {
    val silk = LocalSilk.current
    val now = d.now
    val hue = silk.channels[d.sel]
    val hearing = rememberHearing(s.audio.source != null) { s.audio.read(it) }
    Box(modifier.fillMaxWidth().clipToBounds()) {
        Scope(hearing, d.engine(d.sel), Modifier.fillMaxSize())
        Row(Modifier.align(Alignment.TopStart).padding(start = 14.dp, top = 6.dp, end = 104.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Box(Modifier.size(8.dp).background(hue))
            if (!d.drums(d.sel)) Words(TRACKS[d.sel], Voices.mono(11f), silk.soft)
            Shadowed(d.engine(d.sel), Voices.display(16f)) { 0f }
        }
        Row(Modifier.align(Alignment.TopEnd).padding(end = 14.dp, top = 6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            if (now != null && now.songPlays) { Words(t("song"), Voices.mono(11f), silk.soft); Words("${now.entry + 1}/${now.entries}", Voices.pixel(17f)) }
            else if (now != null && now.section >= 0) { Words(t("section"), Voices.mono(11f), silk.soft); Words(SECTIONS[now.section], Voices.pixel(17f)) }
        }
        Row(Modifier.align(Alignment.BottomStart).padding(start = 14.dp, bottom = 6.dp, end = 104.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            val on = now?.playing == true
            Box(Modifier.size(8.dp).drawBehind { drawCircle(if (now != null && now.rec != 0) silk.stop else if (on) silk.live else silk.edge) })
            Words(t(s.note.ifEmpty { if (now != null && now.rec != 0) "recording" else if (on) "playing" else "stopped" }) + if (s.note.isEmpty() && s.demo) " · demo" else "", Voices.mono(11.5f), if (s.note.isEmpty()) silk.soft else silk.ink, lines = 2)
        }
        val source = remember { MutableInteractionSource() }
        Row(Modifier.align(Alignment.BottomEnd).tapped("${t("tempo")} ${d.global("BPM", 120)}", source, act = tempo).padding(start = 12.dp, end = 14.dp, bottom = 6.dp, top = 6.dp), Arrangement.spacedBy(6.dp), Alignment.Bottom) {
            Words("${d.global("BPM", 120)}", Voices.pixel(23f))
            Words("bpm", Voices.mono(11f), silk.soft, Modifier.padding(bottom = 3.dp))
        }
    }
}

/** With the learning on: what the control that was moved last does. */
@Composable
private fun Told(d: Device) {
    if (!Look.learn) return
    val silk = LocalSilk.current
    val word = Look.asked?.let(Help::of)
    Column(Modifier.fillMaxWidth().drawBehind { drawRect(silk.edge, size = Size(size.width, 1.dp.toPx())) }.background(silk.plate).padding(horizontal = 14.dp, vertical = 8.dp), Arrangement.spacedBy(3.dp)) {
        Words(word?.first ?: t("move a control and it is explained here"), Voices.mono(12f, 600))
        if (word != null) Words(word.second, Voices.read(12.5f), silk.soft, lines = 3)
    }
}

/** The four tracks: the one in hand, and which of them sound. */
@Composable
private fun Picker(d: Device, pick: (Int) -> Unit, modifier: Modifier = Modifier) {
    val silk = LocalSilk.current
    Row(modifier.fillMaxWidth().height(38.dp).drawBehind { outlined(silk.edge) }) {
        for (t in 0 until minOf(4, d.count)) {
            val on = d.sel == t
            val source = remember { MutableInteractionSource() }
            Box(Modifier.weight(if (t == DRUMS) 1.35f else 1f).fillMaxHeight().background(if (on) silk.ink else Color.Transparent).semantics { selected = on }.tapped("${TRACKS[t]} ${d.engine(t)}", source, role = Role.Tab) { pick(t) }.drawBehind {
                // how loud it is, along its foot
                d.beat
                val l = d.live?.takeIf { it.playing }?.tracks?.getOrNull(t)?.level ?: 0f
                drawRect(silk.channels[t], Offset(4.dp.toPx(), size.height - 6.dp.toPx()), Size((size.width - 8.dp.toPx()) * l, 3.dp.toPx()))
            }, Alignment.Center) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(7.dp).background(silk.channels[t]))
                    Words(TRACKS[t], Voices.caps(11.5f), if (on) silk.ground else if (d.tracks[t].mute) silk.edge else silk.ink)
                }
            }
        }
    }
}

@Composable
private fun Foot(s: Station, d: Device, modifier: Modifier = Modifier) {
    val silk = LocalSilk.current
    Row(modifier.fillMaxWidth().padding(vertical = 10.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        // the fill sounds while it is held
        var fill by remember { mutableStateOf(false) }
        Block(Modifier.weight(1f).height(48.dp).semantics { role = Role.Button; contentDescription = "FILL" }.pointerInput(d) {
            awaitEachGesture {
                val f = awaitFirstDown(); f.consume(); fill = true
                s.act { key(Layer.GLO, 8, true) }
                while (true) { val c = awaitPointerEvent().changes.firstOrNull { it.id == f.id } ?: break; c.consume(); if (!c.pressed) break }
                fill = false
                s.act { key(Layer.GLO, 8, false) }
            }
        }, fill, 4f, if (fill) silk.tone else silk.cap, silk.edge) { Words("FILL", Voices.caps(), if (fill) silk.ground else silk.ink) }
        val rec = (d.now?.rec ?: 0) != 0
        val source = remember { MutableInteractionSource() }
        val down by held(source)
        Block(Modifier.weight(1f).height(48.dp).semantics { selected = rec }.tapped(t("recording"), source) { s.act { live(Live.REC) } }, down, if (rec) 1f else 4f, if (rec) silk.stop else silk.cap, if (rec) silk.stop else silk.edge) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) { Glyph("rec", 16.dp, if (rec) silk.ground else silk.stop); Words("REC", Voices.caps(), if (rec) silk.ground else silk.ink) }
        }
        val go = remember { MutableInteractionSource() }
        val press by held(go)
        val on = d.now?.playing == true
        Block(Modifier.weight(1.6f).height(48.dp).semantics { selected = on }.tapped(if (on) t("stop") else t("play"), go) { s.act { play() } }, press, if (on) 1f else 4f, if (on) silk.live else silk.ink, if (on) silk.live else silk.ink) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) { Glyph(if (on) "stop" else "play", 18.dp, silk.ground); Words((if (on) t("stop") else t("play")).uppercase(), Voices.caps(), silk.ground) }
        }
    }
}

@Composable
private fun Settings(s: Station, close: () -> Unit) = Sheet(close, t("settings")) {
    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp)) {
        s.fm1?.let { d ->
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Words(d.info?.version ?: "", Voices.mono(12f), LocalSilk.current.soft, Modifier.weight(1f), lines = 2)
                Small(t("disconnect"), danger = true) { close(); s.drop() }
            }
            if (!s.demo) Toggle(t("hear the FM-1 on the phone"), s.monitor) { s.monitor(it) }
        }
        Toggle(t("explain each control"), Look.learn) { Look.learn(it) }
        Segment(t("language"), listOf("Español", "English"), if (Look.spanish) 0 else 1, Modifier.fillMaxWidth()) { Look.speak(it == 0) }
        Toggle(t("paper grain"), LocalSilk.current.grain) { Look.paper(it) }
        Colours(accent = t("accent"), palette = t("palette")) { p, a -> Look.wear(p, a) }
    }
}

/** How fast: scrolled, or tapped in. */
@Composable
private fun Tempo(s: Station, d: Device, close: () -> Unit) = Sheet(close, t("tempo")) {
    val at = At(true, g("BPM"))
    val of = d.desc(at)
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Wheel(t("tempo"), remember(of) { (of.min..of.max).map(Int::toString) }, d.value(at) - of.min, Modifier.weight(1f), voice = Voices.pixel(24f)) { s.turn(at, d.sel, it + of.min) }
        Column(Modifier.weight(1f), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            Key(t("tap"), Modifier.fillMaxWidth(), t("tap"), tall = 72.dp) { s.act { tap(Layer.GLO, 15) } }
            Dial(s, d, At(true, g("SWING")), 56.dp)
        }
    }
}

/** A knob of the FM-1. */
@Composable
fun Dial(s: Station, d: Device, at: At, size: Dp = 52.dp, modifier: Modifier = Modifier, track: Int = d.sel, said: Boolean = false) {
    val of = d.desc(at, track)
    val v = d.value(at, track)
    val span = (of.max - of.min).coerceAtLeast(1).toFloat()
    val was = d.touched
    // the one that was moved on the FM-1 is marked
    val mark = was != null && was.second == at && (at.global || was.first == track)
    val silk = LocalSilk.current
    var turned by remember(at, track) { mutableStateOf<Float?>(null) }
    Column(modifier.drawBehind { if (mark) drawRect(silk.tone, Offset(this.size.width / 2 - 9.dp.toPx(), this.size.height + 3.dp.toPx()), Size(18.dp.toPx(), 2.dp.toPx())) }, horizontalAlignment = Alignment.CenterHorizontally) {
        Knob(of.label, turned ?: ((v - of.min) / span), size = size, rest = (of.def - of.min) / span, anchor = if (of.min < 0) -of.min / span else 0f, figure = of.say(v), begin = { Look.asked = at }, end = { turned = null }) {
            turned = it
            val n = of.min + Math.round(it * span)
            if (n != d.value(at, track)) s.turn(at, track, n)
        }
        if (said) Words(of.say(v).lowercase(), Voices.mono(10.5f), silk.soft)
    }
}
