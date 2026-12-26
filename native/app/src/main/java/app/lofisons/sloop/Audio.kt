// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's sound in the app: its USB audio, or the demo's, is drawn on HOME, can be heard on the phone and can be
// recorded for the song's export. The FM-1 has no USB audio output: nothing goes back to it.
package app.lofisons.sloop

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.MediaRecorder
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.concurrent.thread
import kotlin.math.abs

/** Two channels one after the other, as they come: l r l r. */
class Take(val sound: FloatArray, val rate: Int) {
    val frames get() = sound.size / 2
    val peak get() = sound.maxOfOrNull { abs(it) } ?: 0f

    /** Without the silence at its ends (below −60 dB), but for a breath of it. */
    fun trimmed(floor: Float = 0.001f, breath: Double = 0.05): Take {
        val first = sound.indexOfFirst { abs(it) > floor }
        if (first < 0) return Take(FloatArray(0), rate)
        val last = sound.indexOfLast { abs(it) > floor }
        val pad = (breath * rate).toInt()
        return Take(sound.copyOfRange((first / 2 - pad).coerceAtLeast(0) * 2, minOf(frames, last / 2 + 1 + pad) * 2), rate)
    }
    /** Turned down if it is over what a file holds. */
    fun levelled(top: Float = 0.98f): Take { val k = peak; return if (k <= top) this else Take(FloatArray(sound.size) { sound[it] * top / k }, rate) }

    private fun shorts(from: Int, n: Int): ByteBuffer = ByteBuffer.allocate(n * 2).order(ByteOrder.LITTLE_ENDIAN).also { b -> for (i in from until from + n) b.putShort((sound[i].coerceIn(-1f, 1f) * 32767).toInt().toShort()); b.flip() }

    fun wav(out: OutputStream) {
        val bytes = sound.size * 2
        out.write(ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN).apply {
            put("RIFF".toByteArray()); putInt(36 + bytes); put("WAVEfmt ".toByteArray()); putInt(16); putShort(1); putShort(2); putInt(rate); putInt(rate * 4); putShort(4); putShort(16); put("data".toByteArray()); putInt(bytes)
        }.array())
        for (i in sound.indices step 8192) out.write(shorts(i, minOf(8192, sound.size - i)).array())
    }

    /** AAC in an .m4a, by the phone's own encoder. */
    fun m4a(file: File) {
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        val mux = MediaMuxer(file.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        try {
            codec.configure(MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, 2).apply {
                setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC); setInteger(MediaFormat.KEY_BIT_RATE, 256_000); setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
            }, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            codec.start()
            val about = MediaCodec.BufferInfo()
            var at = 0; var sent = false; var track = -1
            while (true) {
                if (!sent) codec.dequeueInputBuffer(5000).takeIf { it >= 0 }?.let { i ->
                    val b = codec.getInputBuffer(i)!!
                    val n = minOf(sound.size - at, b.capacity() / 4 * 2)
                    b.clear(); b.put(shorts(at, n))
                    sent = at + n >= sound.size
                    codec.queueInputBuffer(i, 0, n * 2, at / 2 * 1_000_000L / rate, if (sent) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
                    at += n
                }
                val o = codec.dequeueOutputBuffer(about, 5000)
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track = mux.addTrack(codec.outputFormat); mux.start() }
                else if (o >= 0) {
                    if (about.size > 0 && about.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) mux.writeSampleData(track, codec.getOutputBuffer(o)!!, about)
                    codec.releaseOutputBuffer(o, false)
                    if (about.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
                }
            }
            mux.stop()
        } finally { codec.release(); mux.release() }
    }
}

class Audio(app: Context) {
    private val manager = app.getSystemService(AudioManager::class.java)
    /** What is heard: the input's name, or null. */
    var source by mutableStateOf<String?>(null); private set
    /** The FM-1's sound on the phone too. */
    @Volatile var monitor = false
    @Volatile private var going: Any? = null
    private val ring = FloatArray(4096)
    @Volatile private var at = 0
    private val lock = Any()
    private var take: ArrayList<FloatArray>? = null      // under the lock: one thread fills it, another counts and takes it
    private var taken = 0L

    fun input(): AudioDeviceInfo? = manager.getDevices(AudioManager.GET_DEVICES_INPUTS).filter { it.type == AudioDeviceInfo.TYPE_USB_DEVICE || it.type == AudioDeviceInfo.TYPE_USB_HEADSET || it.type == AudioDeviceInfo.TYPE_USB_ACCESSORY }
        .minByOrNull { d -> listOf("felucca", "sloop", "fm-1", "fm1").indexOfFirst { it in d.productName.toString().lowercase() }.let { if (it < 0) 9 else it } }

    private fun came(b: FloatArray, n: Int) {
        var i = at
        for (k in 0 until n / 2) ring[i++ and 4095] = (b[k * 2] + b[k * 2 + 1]) * 0.5f
        at = i
        synchronized(lock) { take?.let { it.add(b.copyOf(n)); taken += n } }
    }
    /** The last of what sounded, the oldest first. */
    fun read(into: FloatArray) { val end = at; for (i in into.indices) into[i] = ring[end - into.size + i and 4095] }

    private fun speaker(frames: Int): AudioTrack {
        val format = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build()
        val least = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_FLOAT)
        return AudioTrack.Builder().setAudioFormat(format).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).setBufferSizeInBytes(maxOf(least, frames * 16)).build()
    }

    /** The demo's sound: made here, and it is what moves its clock. */
    fun play(demo: Demo) {
        stop()
        val me = Any(); going = me; source = "DEMO"
        thread(name = "sloop-demo", priority = Thread.MAX_PRIORITY) {
            val out = speaker(256)
            val b = FloatArray(512)
            out.play()
            while (going === me) { demo.render(b, 256); came(b, b.size); out.write(b, 0, b.size, AudioTrack.WRITE_BLOCKING) }
            out.release()
        }
    }

    /** The FM-1's USB audio. False: there is none. */
    @SuppressLint("MissingPermission")
    fun listen(): Boolean {
        val from = input() ?: return false
        stop()
        val least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_FLOAT)
        val rec = AudioRecord(MediaRecorder.AudioSource.UNPROCESSED, RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_FLOAT, maxOf(least, 16384))
        if (rec.state != AudioRecord.STATE_INITIALIZED) { rec.release(); return false }
        rec.preferredDevice = from
        rec.startRecording()
        val me = Any(); going = me; source = from.productName.toString()
        thread(name = "sloop-listen", priority = Thread.MAX_PRIORITY) {
            val b = FloatArray(512)
            var out: AudioTrack? = null
            while (going === me) {
                val n = rec.read(b, 0, b.size, AudioRecord.READ_BLOCKING)
                if (n <= 0) break
                came(b, n)
                if (monitor) { val o = out ?: speaker(256).also { it.play(); out = it }; o.write(b, 0, n, AudioTrack.WRITE_NON_BLOCKING) } else out?.let { it.release(); out = null }
            }
            rec.release(); out?.release()
            if (going === me) { going = null; source = null }
        }
        return true
    }

    fun stop() { going = null; source = null; synchronized(lock) { take = null }; ring.fill(0f) }

    fun record() = synchronized(lock) { take = ArrayList(4096); taken = 0 }
    val recorded get() = synchronized(lock) { taken } / 2.0 / RATE
    fun recorded(): Take {
        val all = synchronized(lock) { take.also { take = null } } ?: return Take(FloatArray(0), RATE)
        val out = FloatArray(all.sumOf { it.size })
        var i = 0
        for (b in all) { b.copyInto(out, i); i += b.size }
        return Take(out, RATE)
    }
    private companion object { const val RATE = 48000 }
}
