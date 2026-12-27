// SPDX-License-Identifier: GPL-3.0-only
// How the whole app is dressed, and in which language: kept on the phone.
package app.lofisons.sloop

import android.content.Context
import android.content.SharedPreferences
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.lofisons.silk.Palette
import app.lofisons.silk.Silk
import app.lofisons.silk.silkInEnglish
import java.util.Locale

object Look {
    private lateinit var kept: SharedPreferences
    var spanish by mutableStateOf(false)
        private set
    var silk by mutableStateOf(Silk.of("plata", "naranja"))
        private set

    /** The learning: what a control does is told as it is moved. */
    var learn by mutableStateOf(false)
        private set
    var asked by mutableStateOf<At?>(null)

    fun wake(app: Context) {
        kept = app.getSharedPreferences("look", Context.MODE_PRIVATE)
        spanish = (kept.getString("lang", null) ?: Locale.getDefault().language) == "es"
        silkInEnglish = !spanish
        learn = kept.getBoolean("learn", false)
        // a phone that asks for no animations gets none
        val still = Settings.Global.getFloat(app.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        silk = Silk.of(kept.getString("palette", "plata")!!, kept.getString("accent", "naranja")!!, still, kept.getBoolean("grain", false))
    }

    fun learn(on: Boolean) { learn = on; kept.edit().putBoolean("learn", on).apply() }
    fun speak(es: Boolean) { spanish = es; silkInEnglish = !es; kept.edit().putString("lang", if (es) "es" else "en").apply() }
    fun wear(palette: String, accent: String) { silk = Silk.of(palette, accent, silk.still, silk.grain); keep() }
    fun paper(on: Boolean) { silk = silk.copy(grain = on); keep() }
    private fun keep() = kept.edit().putString("palette", silk.palette.id).putString("accent", silk.accent.id).putBoolean("grain", silk.grain).apply()
}
