// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's MIDI port on this phone (SLOOP keeps Felucca's name for it, "Felucca").
package app.lofisons.sloop

import android.content.Context
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiManager
import android.media.midi.MidiReceiver
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

class Usb(app: Context, private val changed: () -> Unit, private val gone: (Int) -> Unit) {
    private val manager = app.getSystemService(MidiManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private val watch = object : MidiManager.DeviceCallback() {
        override fun onDeviceAdded(d: MidiDeviceInfo) = changed()
        override fun onDeviceRemoved(d: MidiDeviceInfo) { gone(d.id); changed() }
    }
    @Suppress("DEPRECATION")
    fun watch() { manager?.registerDeviceCallback(watch, main) }
    fun close() { manager?.unregisterDeviceCallback(watch) }

    /** What is plugged in and speaks both ways, the likely FM-1 first. */
    @Suppress("DEPRECATION")
    fun all(): List<MidiDeviceInfo> = manager?.devices.orEmpty().filter { it.inputPortCount > 0 && it.outputPortCount > 0 }.sortedBy { rank(called(it)) }
    fun likely(d: MidiDeviceInfo) = rank(called(d)) < NAMES.size
    fun called(d: MidiDeviceInfo) = d.properties.getString(MidiDeviceInfo.PROPERTY_NAME) ?: d.properties.getString(MidiDeviceInfo.PROPERTY_PRODUCT) ?: "MIDI"
    private fun rank(name: String) = NAMES.indexOfFirst { it.containsMatchIn(name) }.let { if (it < 0) NAMES.size else it }

    /** Opens it, or null when another app has it. */
    suspend fun open(d: MidiDeviceInfo): Port? = suspendCancellableCoroutine { c -> manager!!.openDevice(d, { x -> c.resume(x?.let { runCatching { Cable(called(d), it) }.getOrElse { _ -> x.close(); null } }) }, main) }

    private inner class Cable(override val name: String, private val device: MidiDevice) : Port {
        override var heard: (ByteArray) -> Unit = {}
        private val into = checkNotNull(device.openInputPort(0))
        private val from = checkNotNull(device.openOutputPort(0)).also {
            // whole messages, and on the thread the app lives on
            val cut = Framer { m -> main.post { heard(m) } }
            it.connect(object : MidiReceiver() { override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) = cut.feed(msg, offset, count) })
        }
        override fun send(data: ByteArray) { for (i in data.indices step MOST) into.send(data, i, minOf(MOST, data.size - i)) }
        override fun close() { runCatching { into.close() }; runCatching { from.close() }; runCatching { device.close() } }
    }
    private companion object {
        const val MOST = 1000      // what a MIDI port takes at once
        val NAMES = listOf("felucca", "sloop", "fm-?1", "m-?vave").map { Regex(it, RegexOption.IGNORE_CASE) }
    }
}
