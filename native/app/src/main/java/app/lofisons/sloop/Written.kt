// SPDX-License-Identifier: GPL-3.0-only
// What is written: NOTES (the steps of a track) and SONG (its sections in order), and the recording of the song.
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
fun NotesView(s: Station, d: Device) {
    val silk = LocalSilk.current
    val t = d.sel
    val drum = d.drums(t)
    val n = d.length(t)
    var tie by remember(t) { mutableStateOf(false) }
    var clear by remember { mutableStateOf(false) }
    LaunchedEffect(d, t, n, d.forgotten) { runCatching { d.pattern(t) } }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Small("", Modifier.width(36.dp), icon = "minus", name = t("one step less"), enabled = n > 1) { s.length(t, n - 1) }
            Words("$n", Voices.pixel(18f), modifier = Modifier.semantics { contentDescription = "$n ${t("steps")}" })
            Small("", Modifier.width(36.dp), icon = "plus", name = t("one step more"), enabled = n < d.stepsMost) { s.length(t, n + 1) }
            Small("×2", Modifier.width(44.dp), name = t("twice"), enabled = n * 2 <= d.stepsMost && s.work == null) { s.twice(t) }
            Spacer(Modifier.weight(1f))
            if (!drum) Small(t("tie"), on = tie) { tie = !tie }
            Small("", Modifier.width(40.dp), s.listens, icon = "sound", name = t("listen")) { s.listen(!s.listens) }
            Small("", Modifier.width(40.dp), icon = "bin", name = t("clear"), danger = true, enabled = s.work == null) { clear = true }
        }
        Words(t(if (drum) "tap for a hit · hold for its level" else if (tie) "tap a step to stretch the note before it" else "tap for a note · up to four a step"), Voices.mono(11f), silk.soft, Modifier.padding(start = 14.dp, end = 14.dp, bottom = 6.dp))
        Box(Modifier.fillMaxWidth().height(2.dp).drawBehind { s.work?.let { drawRect(silk.tone, size = Size(size.width * it, size.height)) } })
        if (drum) Beats(s, d, n, Modifier.weight(1f)) else Roll(s, d, t, n, tie, Modifier.weight(1f))
        Row(Modifier.fillMaxWidth().background(silk.ground).padding(horizontal = 12.dp, vertical = 8.dp), Arrangement.SpaceBetween) { for (k in listOf("SLEN", "SDIV", "SSWING", "SGATE")) Dial(s, d, At(false, p(k)), 38.dp) }
    }
    if (clear) Ask(t("clear the pattern?"), t("every step of this track is cleared on the FM-1"), t("clear"), { clear = false }) { s.clear(t) }
}

private val FORCE = floatArrayOf(0.72f, 0.3f, 0.5f, 1f)
private fun DrawScope.here(d: Device, t: Int, w: Float, color: Color) { val now = d.live; if (now?.playing == true) drawRect(color, Offset((now.tracks.getOrNull(t)?.step ?: 0) * w, 0f), Size(w, size.height)) }

/** The drums: sixteen lanes, all in sight; a square fills as hard as it is hit. */
@Composable
private fun Beats(s: Station, d: Device, n: Int, modifier: Modifier) {
    val silk = LocalSilk.current
    BoxWithConstraints(modifier.fillMaxWidth().background(silk.well)) {
        val names = 66.dp
        val row = maxOf(18.dp, (maxHeight - 1.dp) / 16)
        val cell = maxOf((maxWidth - names) / n, 17.dp)
        Row(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            Column(Modifier.width(names)) {
                for ((name, note) in LANES) Box(Modifier.fillMaxWidth().height(row).background(silk.ground).touched(name, {}) { s.hear(DRUMS, note) }.padding(start = 10.dp), Alignment.CenterStart) { Words(name.lowercase(), Voices.mono(10.5f, 600), if (note in d.held[DRUMS]) silk.tone else silk.soft) }
            }
            Box(Modifier.weight(1f).horizontalScroll(rememberScrollState())) {
                Box(Modifier.size(cell * n, row * 16).semantics { contentDescription = "$n ${t("steps")}" }.pointerInput(d, n, cell, row) {
                    val at = { p: Offset -> (p.x / cell.toPx()).toInt().coerceIn(0, n - 1) to (p.y / row.toPx()).toInt().coerceIn(0, 15) }
                    val write = { i: Int, l: Int, to: (Hit) -> Hit -> d.drums[i]?.let { all -> val h = to(all[l]); if (h.on) s.hear(DRUMS, LANES[l].second, listOf(100, 40, 70, 127)[h.level]); s.act { write(i, all.mapIndexed { k, x -> if (k == l) h else x }) } } }
                    detectTapGestures(
                        onLongPress = { p -> val (i, l) = at(p); write(i, l) { if (it.on) it.copy(level = (it.level + 1) % 4) else Hit(true, 3) }; d.drums[i]?.let { s.say("${LANES[l].first.lowercase()} ${i + 1} · ${LEVELS[it[l].level].lowercase()}") } },
                        onTap = { p -> val (i, l) = at(p); write(i, l) { if (it.on) Hit() else Hit(true) } },
                    )
                }.drawBehind {
                    val w = cell.toPx(); val h = row.toPx(); val one = 1.dp.toPx()
                    here(d, DRUMS, w, silk.cap)
                    for (l in 0..16) drawRect(silk.hair, Offset(0f, l * h - one), Size(size.width, one))
                    for (i in 0..n) drawRect(if (i % 16 == 0) silk.edge else if (i % 4 == 0) silk.side else silk.hair, Offset(i * w, 0f), Size(one, size.height))
                    for (i in 0 until n) d.drums[i]?.forEachIndexed { l, x -> if (x.on) {
                        val box = Size(w - 4 * one, h - 4 * one)
                        val tall = box.height * FORCE[x.level]
                        val o = Offset(i * w + 2.5f * one, l * h + 1.5f * one)
                        drawRect(silk.channels[DRUMS], o + Offset(0f, box.height - tall), Size(box.width, tall))
                        // rolled: as many cuts as hits
                        for (r in 1..x.ratchet) drawRect(silk.well, o + Offset(box.width * r / (x.ratchet + 1), 0f), Size(one, box.height))
                    } }
                })
            }
        }
    }
}

/** The notes: a square a step, up to four on each; what is tied goes on. */
@Composable
private fun Roll(s: Station, d: Device, t: Int, n: Int, tie: Boolean, modifier: Modifier) {
    val silk = LocalSilk.current
    val hue = silk.channels[t]
    val steps = d.steps[t]
    val ties by rememberUpdatedState(tie)
    // C1 to C7, and whatever is beyond
    val written by remember(d, t, n) { derivedStateOf { (0 until n).flatMap { steps[it]?.notes.orEmpty() } } }
    val top = maxOf(96, written.maxOrNull() ?: 0)
    val foot = minOf(24, written.minOrNull() ?: 24)
    val row = 26.dp
    BoxWithConstraints(modifier.fillMaxWidth().background(silk.well)) {
        val names = 38.dp
        val cell = maxOf((maxWidth - names) / n, 17.dp)
        val up = rememberScrollState()
        val dense = androidx.compose.ui.platform.LocalDensity.current
        // it opens where its notes are, once they are read
        val read by remember(d, t, n) { derivedStateOf { (0 until n).all { it in steps } } }
        LaunchedEffect(t, read) { val mid = if (written.isEmpty()) 60 else (written.min() + written.max()) / 2; with(dense) { up.scrollTo(((top - mid + 0.5f) * row.toPx() - maxHeight.toPx() / 2).toInt().coerceAtLeast(0)) } }
        fun tied(i: Int): List<Int> { for (k in 1 until n) { val x = steps[(i - k + n) % n] ?: return emptyList(); if (x.time == Time.Note) return x.notes; if (x.time != Time.Tie) return emptyList() }; return emptyList() }
        Row(Modifier.fillMaxSize().verticalScroll(up)) {
            Column(Modifier.width(names)) {
                for (k in top downTo foot) Box(Modifier.fillMaxWidth().height(row).background(silk.ground).drawBehind { drawRect(silk.hair, Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx())) }.touched(noteName(k), {}) { s.hear(t, k) }, Alignment.Center) {
                    Words(noteName(k).lowercase(), Voices.mono(10.5f, 600), if (k in d.held[t]) silk.tone else if (k % 12 == 0) silk.ink else if (black(k)) silk.edge else silk.soft)
                }
            }
            Box(Modifier.weight(1f).horizontalScroll(rememberScrollState())) {
                Box(Modifier.size(cell * n, row * (top - foot + 1)).semantics { contentDescription = "$n ${t("steps")}" }.pointerInput(d, t, n, cell, top) {
                    detectTapGestures { p ->
                        val i = (p.x / cell.toPx()).toInt().coerceIn(0, n - 1)
                        val note = top - (p.y / row.toPx()).toInt()
                        val x = steps[i] ?: return@detectTapGestures
                        if (ties) {
                            if (x.time != Time.Tie && tied(i).isEmpty()) return@detectTapGestures s.say("there is no note before it to stretch")
                            s.act { write(t, i, x.copy(notes = emptyList(), time = if (x.time == Time.Tie) Time.Rest else Time.Tie)) }
                        } else {
                            val was = if (x.time == Time.Note) x.notes else emptyList()
                            val now = if (note in was) was - note else was.takeLast(3) + note
                            if (note in now) s.hear(t, note, x.vel.coerceAtLeast(1))
                            s.act { write(t, i, x.copy(notes = now, time = if (now.isEmpty()) Time.Rest else Time.Note, vel = if (x.vel == 0) 100 else x.vel)) }
                        }
                    }
                }.drawBehind {
                    val w = cell.toPx(); val h = row.toPx(); val one = 1.dp.toPx()
                    for (k in top downTo foot) { val y = (top - k) * h; if (black(k)) drawRect(silk.ground, Offset(0f, y), Size(size.width, h)); drawRect(if (k % 12 == 0) silk.side else silk.hair, Offset(0f, y + h - one), Size(size.width, one)) }
                    here(d, t, w, silk.cap)
                    for (i in 0..n) drawRect(if (i % 16 == 0) silk.edge else if (i % 4 == 0) silk.side else silk.hair, Offset(i * w, 0f), Size(one, size.height))
                    for (i in 0 until n) {
                        val x = steps[i] ?: continue
                        val on = if (x.time == Time.Note) x.notes else if (x.time == Time.Tie) tied(i) else continue
                        val held = steps[(i + 1) % n]?.time == Time.Tie && i + 1 < n
                        for (k in on) {
                            val from = if (x.time == Time.Tie && i > 0) i * w else i * w + 2.5f * one
                            val to = (i + 1) * w - if (held) 0f else 1.5f * one
                            drawRect(hue, Offset(from, (top - k) * h + 2 * one), Size(to - from, h - 5 * one))
                        }
                    }
                })
            }
        }
    }
}

// ---- SONG

@Composable
fun SongView(s: Station, d: Device) {
    val silk = LocalSilk.current
    LaunchedEffect(d) { s.readSong() }
    val o = s.song
    var pick by remember { mutableIntStateOf(0) }
    if (o == null) return Column(Modifier.fillMaxSize().padding(24.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Words(t(s.songState), Voices.read(14f), silk.soft, lines = 4)
        if (s.songState != "loading") Small(t("read again")) { s.readSong() }
    }
    val at = pick.coerceIn(o.entries.indices)
    val e = o.entries[at]
    val put = { l: List<Entry>, k: Int -> pick = k; s.song(o.copy(entries = l)) }
    Column(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 10.dp), Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val secs = (o.bars * 240.0 / d.global("BPM", 120)).toInt()
            Words("${o.bars} ${t("bars")} · ${secs / 60}:${"%02d".format(secs % 60)}", Voices.mono(12.5f, 600), modifier = Modifier.weight(1f))
            Words(t(s.songState), Voices.mono(11.5f), if (s.songState == "saved") silk.soft else silk.tone, lines = 2)
        }
        // the order: blocks, four across, each with how long it plays
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 4.dp), Arrangement.spacedBy(8.dp)) {
            for (four in (o.entries.indices + if (o.entries.size < Order.MOST) listOf(-1) else emptyList()).chunked(4)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (i in four) {
                    if (i < 0) { Small("", Modifier.weight(1f), icon = "plus", name = t("add"), tall = 72.dp) { put(o.entries + e, o.entries.size) }; continue }
                    val x = o.entries[i]
                    val on = i == at
                    val source = remember { MutableInteractionSource() }
                    val down by held(source)
                    val plays = d.now?.let { it.songPlays && it.entry == i } == true
                    Block(Modifier.weight(1f).height(72.dp).semantics { selected = on }.tapped("${i + 1}: ${t("section")} ${SECTIONS[x.section]}, ${x.bars} ${t("bars")}", source) { pick = i }, down, if (on) 1f else 4f, if (on) silk.ink else silk.cap, if (on) silk.ink else silk.edge) {
                        Box(Modifier.fillMaxSize().drawBehind { drawRect(silk.channels[x.section], Offset(0f, size.height - 4.dp.toPx()), Size(size.width * if (plays) ((d.now!!.bar + 1f) / x.bars).coerceAtMost(1f) else 1f, 4.dp.toPx())) }.padding(8.dp)) {
                            Words(SECTIONS[x.section], Voices.display(22f), if (!s.stored[x.section]) silk.stop else if (on) silk.ground else silk.ink)
                            Words("${x.bars}", Voices.pixel(17f), if (on) silk.ground else silk.soft, Modifier.align(Alignment.TopEnd))
                        }
                    }
                }
                repeat(4 - four.size) { Spacer(Modifier.weight(1f)) }
            }
        }
        if (o.entries.any { !s.stored[it.section] }) Words(t("a section here holds no loop: store one in save"), Voices.mono(11.5f), silk.tone, lines = 2)
        // the one in hand
        val set = { x: Entry -> put(o.entries.mapIndexed { i, y -> if (i == at) x else y }, at) }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
                Segment(t("section"), SECTIONS, e.section, Modifier.fillMaxWidth()) { set(e.copy(section = it)) }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Small("", Modifier.weight(1f), icon = "back", name = t("earlier"), enabled = at > 0) { put(o.entries.toMutableList().also { it.add(at - 1, it.removeAt(at)) }, at - 1) }
                    Small("", Modifier.weight(1f), icon = "next", name = t("later"), enabled = at < o.entries.size - 1) { put(o.entries.toMutableList().also { it.add(at + 1, it.removeAt(at)) }, at + 1) }
                    Small("", Modifier.weight(1f), icon = "copy", name = t("copy"), enabled = o.entries.size < Order.MOST) { put(o.entries.toMutableList().also { it.add(at + 1, e) }, at + 1) }
                    Small("", Modifier.weight(1f), icon = "bin", name = t("remove"), enabled = o.entries.size > 1, danger = true) { put(o.entries.filterIndexed { i, _ -> i != at }, maxOf(0, at - 1)) }
                }
            }
            Wheel(t("bars"), remember { (1..Order.BARS).map(Int::toString) }, e.bars - 1, Modifier.width(76.dp), shown = 3, tall = 30.dp, voice = Voices.pixel(20f)) { if (it != e.bars - 1) set(e.copy(bars = it + 1)) }
        }
        Hair(Modifier.fillMaxWidth().height(1.dp))
        val mode = d.now?.songMode == true
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Segment(t(if (mode) "play plays this order" else "play loops this section"), listOf(t("loop mode"), t("song mode")), if (mode) 1 else 0, Modifier.weight(1f)) { if ((it == 1) != mode) s.act { tap(Layer.SAVE, 12) } }
            Small("", Modifier.width(42.dp), o.loop, icon = "loop", name = t("loop"), tall = 40.dp) { s.song(o.copy(loop = !o.loop)) }
            Small("", Modifier.width(42.dp), icon = "out", name = t("record the song"), tall = 40.dp) { s.record() }
        }
    }
}

/** The song as it is recorded, and where its file goes. */
@Composable
fun Exporting(s: Station, e: Station.Export) {
    val wav = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("audio/wav")) { u -> u?.let { s.save(it, false) } }
    val m4a = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("audio/mp4")) { u -> u?.let { s.save(it, true) } }
    val silk = LocalSilk.current
    Sheet(s::cancel, t("record the song")) {
        val k = e.take
        val name = remember { "sloop-" + java.time.LocalDateTime.now().format(java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd-HHmm")) }
        Words(if (k == null) t("The FM-1 plays the song from its start, once, and its USB audio is recorded.") else "${t("it is ready")} · ${k.frames / k.rate / 60}:${"%02d".format(k.frames / k.rate % 60)}", Voices.read(15f), silk.soft, lines = 4)
        Box(Modifier.fillMaxWidth().padding(vertical = 16.dp).height(6.dp).drawBehind { drawRect(silk.well); drawRect(silk.tone, size = Size(size.width * if (e.take != null) 1f else e.share, size.height)); outlined(silk.hair, wide = 1f) })
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
            if (k == null) Small(t("cancel"), Modifier.weight(1f), tall = 50.dp, act = s::cancel)
            else { Small(t("save as wav"), Modifier.weight(1f), tall = 50.dp) { wav.launch("$name.wav") }; Small(t("save as m4a"), Modifier.weight(1f), tall = 50.dp) { m4a.launch("$name.m4a") } }
        }
    }
}
