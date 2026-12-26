// SPDX-License-Identifier: GPL-3.0-only
// SLOOP Station: what is plugged in, what is open and what the hand asks of the FM-1.
package app.lofisons.sloop

import android.app.Application
import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

val SCREENS = listOf("HOME", "TRACKS", "NOTES", "SONG") + FAMILIES + listOf("GLO", "SAVE")

class Station(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("station", Context.MODE_PRIVATE)
    val audio = Audio(app)
    var fm1 by mutableStateOf<Device?>(null); private set
    var demo by mutableStateOf(false); private set
    var busy by mutableStateOf(false); private set
    /** What is plugged in and could be the FM-1. */
    var ports by mutableStateOf<List<Pair<Int, String>>>(emptyList()); private set
    var screen by mutableStateOf("HOME")
    var octave by mutableIntStateOf(prefs.getInt("octave", 3)); private set
    /** A word to the hand, for a while. */
    var note by mutableStateOf(""); private set
    var listens by mutableStateOf(prefs.getBoolean("listens", true)); private set
    private var plugged = -1
    private var hush: Job? = null

    private val usb = Usb(app, ::look) { id -> if (id == plugged) { drop(); say("the FM-1 was unplugged") } }

    init { usb.watch(); look() }

    private fun look() { ports = usb.all().map { it.id to usb.called(it) }; if (fm1 == null && !busy) usb.all().firstOrNull(usb::likely)?.let { connect(it.id) } }

    fun say(word: String) { note = word; hush?.cancel(); hush = viewModelScope.launch { delay(6000); note = "" } }
    /** Does it, and says what did not go. */
    fun act(what: suspend Device.() -> Unit) { val d = fm1 ?: return; viewModelScope.launch { try { d.what() } catch (e: CancellationException) { if (!isActive()) throw e } catch (e: Exception) { say(e.message ?: "$e") } } }
    private fun isActive() = viewModelScope.coroutineContext[Job]?.isActive == true

    fun connect(id: Int) = viewModelScope.launch {
        if (busy) return@launch
        busy = true
        try {
            val info = usb.all().firstOrNull { it.id == id } ?: return@launch
            val port = usb.open(info) ?: return@launch say("another app has the FM-1: close it and try again")
            if (attach(port)) { plugged = id; hear() }
        } finally { busy = false }
    }

    fun startDemo() = viewModelScope.launch {
        if (busy) return@launch
        busy = true
        val d = Demo(viewModelScope)
        if (attach(d)) { demo = true; audio.play(d) }
        busy = false
    }

    private suspend fun attach(port: Port): Boolean {
        drop()
        val d = Device(port, viewModelScope)
        try { d.connect() } catch (e: Exception) { d.close(); say("the FM-1 does not answer: does it run SLOOP?"); return false }
        fm1 = d
        if (!d.hasLive) say("this SLOOP is older than 2.7: no transport and no sections")
        viewModelScope.launch { while (fm1 === d) { if (d.lost) { drop(); say("lost contact with the FM-1") }; delay(500) } }
        return true
    }

    fun drop() { audio.stop(); fm1?.close(); fm1 = null; demo = false; plugged = -1; export = null }

    /** The FM-1's sound, if the phone lets it be heard. */
    fun hear() { if (!demo && fm1 != null && audio.source == null && allowed) { audio.monitor = monitor; audio.listen() } }
    var allowed = false
        set(on) { field = on; if (on) hear() }
    var monitor by mutableStateOf(false); private set
    fun monitor(on: Boolean) { monitor = on; audio.monitor = on }

    fun octave(by: Int) { octave = (octave + by).coerceIn(0, 7); prefs.edit().putInt("octave", octave).apply() }
    fun listen(on: Boolean) { listens = on; prefs.edit().putBoolean("listens", on).apply() }

    /** A note heard as it is written. */
    fun hear(track: Int, note: Int, vel: Int = 100) { val d = fm1 ?: return; if (listens) viewModelScope.launch { d.note(track, note, vel); delay(180); d.note(track, note, 0) } }

    fun select(t: Int) = act { select(t) }

    // ---- a drag of a knob says many values: the last one that waits is the one that goes
    fun turn(at: At, track: Int, v: Int) = act { set(at, track, v) }

    // ---- the pattern as a whole

    /** How much of a long work is done, or null. */
    var work by mutableStateOf<Float?>(null); private set
    private fun whole(what: suspend Device.(suspend (Float) -> Unit) -> Unit) { if (work != null) return; work = 0f; act { try { what { work = it } } finally { work = null } } }

    fun length(t: Int, n: Int) = act { set(At(false, p("SLEN")), t, n.coerceIn(1, stepsMost)); pattern(t) }
    /** The pattern after itself, once more. */
    fun twice(t: Int) = whole { did ->
        val n = length(t)
        if (n * 2 > stepsMost) return@whole
        pattern(t)
        for (i in 0 until n) { if (drums(t)) write(n + i, drums.getValue(i)) else write(t, n + i, steps[t].getValue(i)); did((i + 1f) / n) }
        set(At(false, p("SLEN")), t, n * 2)
    }
    fun clear(t: Int) = whole { did -> val n = length(t); for (i in 0 until n) { if (drums(t)) write(i, List(16) { Hit() }) else write(t, i, Step()); did((i + 1f) / n) } }

    // ---- the song

    var song by mutableStateOf<Order?>(null); private set
    var stored by mutableStateOf(List(4) { false }); private set
    /** loading, saved, waits (for a stop), saving, or what went wrong. */
    var songState by mutableStateOf("loading"); private set
    private var writing: Job? = null

    fun readSong() { songState = "loading"; song = null; val d = fm1 ?: return
        if (!d.hasSong) { songState = "this SLOOP has no song order over USB: it needs 2.5 or newer"; return }
        viewModelScope.launch { try { val (o, s) = d.readSong(); song = o; stored = s; songState = "saved" } catch (e: Exception) { songState = e.message ?: "$e" } }
    }
    fun song(o: Order) {
        if (!o.valid) return
        song = o; songState = "waits"
        writing?.cancel()
        writing = viewModelScope.launch {
            delay(350)
            val d = fm1 ?: return@launch
            while (d.now?.playing == true) delay(200)
            songState = "saving"
            songState = try { if (d.writeSong(o)) "saved" else "waits" } catch (e: CancellationException) { throw e } catch (e: Exception) { e.message ?: "$e" }
            if (songState == "waits") song(o)
        }
    }

    // ---- the export: the FM-1 plays its song from the start, once, and its sound is recorded

    class Export(val seconds: Double) { var share by mutableFloatStateOf(0f); var take by mutableStateOf<Take?>(null) }
    var export by mutableStateOf<Export?>(null); private set
    private var recording: Job? = null

    fun record() {
        val d = fm1 ?: return; val o = song ?: return
        if (audio.source == null) return say("the FM-1’s audio is not heard: allow the microphone and plug it in again")
        if (o.entries.any { !stored[it.section] }) return say("some sections of the song hold no loop")
        val e = Export(o.bars * 240.0 / d.global("BPM", 120))
        export = e
        recording = viewModelScope.launch {
            try {
                if (d.now?.playing == true) { d.play(0); delay(400) }
                if (d.now?.songMode != true) d.tap(Layer.SAVE, 12)
                audio.record()
                d.play(1)
                while (audio.recorded < e.seconds + 0.6) { e.share = (audio.recorded / e.seconds).toFloat().coerceAtMost(1f); delay(60) }
                d.play(0)
                // its tail
                delay(1500)
                val t = withContext(Dispatchers.Default) { audio.recorded().trimmed().let { x -> if (x.frames == 0) x else x.levelled() } }
                if (t.frames == 0) { export = null; say("nothing was heard: is the FM-1’s audio the input?") } else e.take = t
            } catch (x: CancellationException) { throw x } catch (x: Exception) { export = null; say(x.message ?: "$x") }
        }
    }
    fun cancel() { recording?.cancel(); if (export?.take == null && export != null) { audio.recorded(); act { play(0) } }; export = null }

    fun save(to: Uri, aac: Boolean) = viewModelScope.launch {
        val t = export?.take ?: return@launch
        val app = getApplication<Application>()
        val ok = withContext(Dispatchers.IO) {
            runCatching {
                app.contentResolver.openOutputStream(to, "wt")!!.use { out ->
                    if (aac) { val f = File(app.cacheDir, "song.m4a"); try { t.m4a(f); f.inputStream().use { it.copyTo(out) } } finally { f.delete() } } else (out.buffered().also { b -> t.wav(b); b.flush() })
                }
            }.isSuccess
        }
        say(if (ok) kept(to) else "the file could not be saved")
        if (ok) export = null
    }

    override fun onCleared() { drop(); usb.close() }
}
