// A name in katakana, for a disc: `core/kana.ts` in Kotlin. It is an ornament,
// not a translation: Latin words are sounded out, anything else is kept.
package app.lofisons.silk

import java.text.Normalizer

private const val VOWELS = "aiueo"

/** A consonant's row: its kana before a, i, u, e, o, and alone. */
private val ROWS: Map<String, List<String>> = mapOf(
    "k" to listOf("カ", "キ", "ク", "ケ", "コ", "ク"),
    "g" to listOf("ガ", "ギ", "グ", "ゲ", "ゴ", "グ"),
    "s" to listOf("サ", "シ", "ス", "セ", "ソ", "ス"),
    "z" to listOf("ザ", "ジ", "ズ", "ゼ", "ゾ", "ズ"),
    "t" to listOf("タ", "ティ", "トゥ", "テ", "ト", "ト"),
    "d" to listOf("ダ", "ディ", "ドゥ", "デ", "ド", "ド"),
    "n" to listOf("ナ", "ニ", "ヌ", "ネ", "ノ", "ン"),
    "h" to listOf("ハ", "ヒ", "フ", "ヘ", "ホ", ""),
    "b" to listOf("バ", "ビ", "ブ", "ベ", "ボ", "ブ"),
    "p" to listOf("パ", "ピ", "プ", "ペ", "ポ", "プ"),
    "m" to listOf("マ", "ミ", "ム", "メ", "モ", "ム"),
    "y" to listOf("ヤ", "イ", "ユ", "イェ", "ヨ", "イ"),
    "r" to listOf("ラ", "リ", "ル", "レ", "ロ", "ル"),
    "l" to listOf("ラ", "リ", "ル", "レ", "ロ", "ル"),
    "w" to listOf("ワ", "ウィ", "ウ", "ウェ", "ウォ", "ウ"),
    "f" to listOf("ファ", "フィ", "フ", "フェ", "フォ", "フ"),
    "v" to listOf("ヴァ", "ヴィ", "ヴ", "ヴェ", "ヴォ", "ヴ"),
    "j" to listOf("ジャ", "ジ", "ジュ", "ジェ", "ジョ", "ジ"),
    "sh" to listOf("シャ", "シ", "シュ", "シェ", "ショ", "シュ"),
    "ch" to listOf("チャ", "チ", "チュ", "チェ", "チョ", "チ"),
    "th" to listOf("サ", "シ", "ス", "セ", "ソ", "ス"),
    "ph" to listOf("ファ", "フィ", "フ", "フェ", "フォ", "フ"),
    "x" to listOf("クサ", "クシ", "クス", "クセ", "クソ", "クス"),
    "q" to listOf("クア", "キ", "ク", "ケ", "コ", "ク"),
)
private val ALONE = mapOf('a' to "ア", 'i' to "イ", 'u' to "ウ", 'e' to "エ", 'o' to "オ")

/** A name in katakana: Latin words sounded out, anything else kept. */
fun katakana(name: String): String {
    val plain = Normalizer.normalize(name, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "")
    if (plain.any { it.isLetter() && it.code > 0x24F }) return name
    return plain.split(Regex("[\\s\\-_/&+.,]+")).filter { it.isNotEmpty() }.joinToString("・") { word(it.lowercase()) }
}

private fun word(raw: String): String {
    var w = raw.filter { it in 'a'..'z' || it.isDigit() }
    if (w.none { it in 'a'..'z' }) return raw
    // a final e after a consonant is not sounded (make, smile), save in short words (the, me)
    if (w.length > 3 && w.endsWith("e") && w[w.length - 2] !in VOWELS) w = w.dropLast(1)
    val s = StringBuilder()
    fun at(k: Int) = w.getOrNull(k)
    fun isVowel(k: Int) = at(k)?.let { it in VOWELS } == true
    var i = 0
    while (i < w.length) {
        val c = w[i]
        if (c.isDigit()) {
            s.append(c); i++; continue
        }
        val two = w.substring(i, minOf(w.length, i + 2))
        // long vowels and diphthongs
        val long = when (two) {
            "ee", "ea", "ie" -> "イー"
            "oo" -> "ウー"
            "oa" -> "オー"
            "ai", "ay", "ei", "ey" -> "エイ"
            "ou" -> "アウ"
            "ow" -> if (i + 2 >= w.length) "オウ" else "アウ"
            "au", "aw" -> "オー"
            "er", "ir", "ur" -> if (!isVowel(i + 2)) "アー" else null
            "ar" -> if (!isVowel(i + 2)) "アー" else null
            "or" -> if (!isVowel(i + 2)) "オー" else null
            else -> null
        }
        if (long != null) {
            s.append(long); i += 2; continue
        }
        if (c in VOWELS) {
            s.append(ALONE[c]); i++; continue
        }
        // y not before a vowel is one
        if (c == 'y' && !isVowel(i + 1)) {
            s.append("イ"); i++; continue
        }
        // the consonant: two letters (sh, ch, th, ph, ck) or one; c sounds s before e, i and y
        val (key, next) = when {
            two == "ck" -> "k" to i + 2
            two in ROWS -> two to i + 2
            c == 'c' -> (if (at(i + 1) == 'e' || at(i + 1) == 'i' || at(i + 1) == 'y') "s" else "k") to i + 1
            else -> c.toString() to i + 1
        }
        val row = ROWS[key] ?: ROWS.getValue("k")
        // a doubled consonant before a vowel is held: ッ
        if (at(next) == c && c !in "nlrmh" && isVowel(next + 1)) {
            s.append("ッ"); i = next; continue
        }
        val v = at(next)
        when {
            v != null && v in VOWELS -> {
                // the vowel may be long, or a diphthong: me-a-dow is メー, ta-ke is テイ
                val after = at(next + 1)
                val pair = "$v${after ?: ' '}"
                val rest = isVowel(next + 2)
                val (kana, took) = when {
                    pair == "ea" -> (if (next + 2 >= w.length) row[3] + "ア" else row[3] + "ー") to 2
                    pair == "ee" || pair == "ie" -> row[1] + "ー" to 2
                    pair == "oo" -> row[2] + "ー" to 2
                    pair == "oa" -> row[4] + "ー" to 2
                    pair == "ai" || pair == "ay" || pair == "ei" || pair == "ey" -> row[3] + "イ" to 2
                    pair == "ou" -> row[0] + "ウ" to 2
                    pair == "ow" -> (if (next + 2 >= w.length) row[4] + "ウ" else row[0] + "ウ") to 2
                    pair == "au" || pair == "aw" -> row[4] + "ー" to 2
                    (pair == "er" || pair == "ar" || pair == "ir" || pair == "ur") && !rest -> row[0] + "ー" to 2
                    pair == "or" && !rest -> row[4] + "ー" to 2
                    else -> row[VOWELS.indexOf(v)] to 1
                }
                s.append(kana); i = next + took
            }
            v == 'y' && !isVowel(next + 1) -> {
                s.append(row[1]); i = next + 1
            }
            else -> {
                // a short vowel before a closing k, t or p is held: ック, ット, ップ
                if ((two == "ck" || (next >= w.length && key in setOf("k", "t", "p"))) && i > 0 && w[i - 1] in VOWELS) s.append("ッ")
                s.append(row[5]); i = next
            }
        }
    }
    return s.toString()
}
