// The names of palettes and accents, in Spanish as they are written, and in English when the app speaks it.
package app.lofisons.silk

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** The app sets it with its own language. */
var silkInEnglish by mutableStateOf(false)

private val WORDS = mapOf(
    "Naranja" to "Orange", "Menta" to "Mint", "Obsidiana" to "Obsidian", "Miel" to "Honey", "Cielo" to "Sky",
    "Rosa" to "Rose", "El de la paleta" to "The palette's own", "La tuya" to "Yours", "El tuyo" to "Yours",
)
fun said(word: String): String =
    if (!silkInEnglish) word else WORDS[word] ?: word.replace(" claro", " light").replace(" oscuro", " dark")
