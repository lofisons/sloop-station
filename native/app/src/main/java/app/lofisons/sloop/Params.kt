// SPDX-License-Identifier: GPL-3.0-only
// The FM-1's parameters, their pages of four and how their values are said: SLOOP 2.7's firmware/src/params.c and core.h,
// as src/protocol/param-tables.js and params.js have them. The FM-1's own descriptions win over these where it gives them.
package app.lofisons.sloop

private fun row(s: String) = s.split("|").let { Desc(it[0], it[1], it[2].toInt(), it[3].toInt(), it[4].toInt(), it[5].toInt(), it[6].split(",").filter(String::isNotEmpty)) }

val TRACK: List<Desc> = """
LEVEL|LVL|6|0|127|104|
ATK|ATK|3|0|127|10|
DEC|DEC|3|0|127|70|
SUS|SUS|1|0|127|90|
REL|REL|3|0|127|60|
ED_FLT|FLT|2|-64|63|0|
ED_PIT|PIT|2|-64|63|0|
ED_SHP|SHP|2|-64|63|0|
ED_FX|TRIM|0|-64|63|0|
LRATE|RATE|4|0|127|60|
LWAVE|WAVE|8|0|4|0|SIN,TRI,SAW,SQR,S&H
LPHASE|PHS|0|0|127|0|
LFADE|FADE|3|0|127|0|
LD_PIT|PIT|2|-64|63|0|
LD_FLT|FLT|2|-64|63|0|
LD_SHP|SHP|2|-64|63|0|
LD_AMP|AMP|1|0|127|0|
AMODE|MODE|8|0|14|0|OFF,UP,DN,UPDN,RND,ORD,REPEAT,DNUP,UP+8,CONV,DIVG,PINKY,THUMB,WALK,CHORD
ARATE|RATE|8|0|5|2|1/4,1/8,1/16,1/32,8T,16T
AOCT|OCT|0|1|4|1|
AGATE|GATE|1|1|127|64|
ASWING|SWG|14|0|100|0|
APROB|PROB|1|0|127|127|
AHOLD|HOLD|8|0|1|0|OFF,ON
AORDER|ORD|8|0|1|0|NOTE,PLAY
ROOT|ROOT|10|0|11|0|
SCALE|SCL|8|0|15|0|CHR,MAJ,MIN,DOR,MIX,PEN,MPEN,HARM,PHRY,LYD,LOC,MEL,BLUES,WHOLE,DIMHW,DIMWH
QUANT|QNT|8|0|2|0|OFF,SNAP,WHITE
TRANS|TRN|7|-24|24|0|
SLEN|LEN|13|1|64|16|
SDIV|DIV|8|0|8|2|1/4,1/8,1/16,1/32,8T,16T,1/2,1BAR,2BAR
SSWING|SWG|14|0|100|0|
SGATE|GATE|1|1|127|64|
DIST|DST|1|0|127|0|
CHOR|CHO|1|0|127|0|
DLY|DLY|1|0|127|0|
REV|REV|1|0|127|0|
VOICE|VCE|8|0|3|0|POLY,MONO,LEG,UNI
GLIDE|GLD|3|0|127|0|
PAN|PAN|2|-64|63|0|
MUTE|MUTE|8|0|1|0|OFF,ON
GLMODE|GLMOD|8|0|1|0|RATE,TIME
PRIO|PRIO|8|0|2|0|LAST,LOW,HIGH
ALLOC|ALLOC|8|0|1|0|ROT,REUSE
DETUNE|DTUNE|0|0|127|40|
SLCR|SLCR|8|0|2|0|OFF,GATE,STUT
SLPAT|PAT|0|1|16|1|
SLRATE|RATE|8|0|5|1|1/8,1/16,1/32,8T,16T,32T
SLDEPTH|DEPTH|1|0|127|127|
CHORD|CHORD|8|0|5|0|OFF,TRIAD,7TH,9TH,SUS4,POWER
TFLT|FILT|15|-64|63|0|
STRUM|STRUM|0|-60|60|0|
VLEAD|VLEAD|8|0|1|0|OFF,ON
ITYPE|INSRT|8|0|8|0|OFF,SOFT,HARD,FOLD,FUZZ,CRUSH,PHASR,FLANG,CHOR
IA|INS A|1|0|127|64|
IB|INS B|1|0|127|96|
IC|INS C|1|0|127|96|
IMIX|MIX|1|0|127|127|
FTYPE|TYPE|8|0|2|0|LP,BP,HP
ESYNC|ESYNC|8|0|1|0|OFF,ON
LSYNC|SYNC|8|0|10|0|OFF,4BAR,2BAR,1BAR,1/2,1/4,1/8,8T,1/16,16T,1/32
LTRIG|TRIG|8|0|1|0|NOTE,FREE
LPOL|POL|8|0|1|0|BI,UNI
""".trim().lines().map(::row)

val GLOBAL: List<Desc> = """
BPM|BPM|9|40|240|90|
SWING|SWING|14|0|100|0|
CLOCK|CLICK|8|0|2|0|OFF,REC,ON
TUNE|TUNE|0|-50|50|0|
DTIME|TIME|8|0|8|1|1/4,1/8,1/16,1/32,8T,16T,1/8D,1/16D,1/4D
DFDBK|FDBK|1|0|120|60|
DCOLOR|COLR|1|0|127|70|
DMIX|MIX|1|0|127|90|
RSIZE|SIZE|1|0|127|90|
RDAMP|DAMP|1|0|127|60|
CRATE|CRT|4|0|127|40|
CDEPTH|CDP|1|0|127|60|
MIDI|OUT|8|0|1|0|KEYS,SEQ
SYNC|SYNC|8|0|2|0|INT,USB,TRS
ROUTE|IN|8|0|17|0|NOTES,CLOCK,CH 1,CH 2,CH 3,CH 4,CH 5,CH 6,CH 7,CH 8,CH 9,CH 10,CH 11,CH 12,CH 13,CH 14,CH 15,CH 16
INFO|CPU|0|0|0|0|
SLOT|SECT|0|1|4|1|A,B,C,D
NAME|NAME|8|0|0|0|--
LOAD|LOAD|8|0|1|0|--,GO
SAVE|SAVE|8|0|1|0|--,GO
ENGSEL|ENG|8|0|11|0|ANALOG,DIGITAL,PHASE,LOFI,SAMPLE,VOICE,TRIO,WHEEL,GRAIN,FM6,PHYS,NOISE
ENGGO|SET|8|0|1|0|--,GO
CLRSEQ|CLRSQ|8|0|1|0|--,GO
INITSND|INIT|8|0|1|0|--,GO
DRCH|CH4|8|0|16|10|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
DRLVL|LVL|0|0|127|100|
DRREV|REV|0|0|127|16|
DUST|DUST|1|0|127|0|
DUCK|DUCK|1|0|127|0|
FILT|FILT|15|-64|63|0|
ROLL|ROLL|8|0|4|1|1/8,1/16,1/32,32T,1/64
NEWPRJ|NEW|8|0|1|0|--,GO
DRDLY|DLY|0|0|127|0|
CH1|CH1|8|0|16|1|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
CH2|CH2|8|0|16|2|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
CH3|CH3|8|0|16|3|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
CHOTH|OTHER|8|0|1|0|SEL,OFF
TXSRC|SRC|8|0|10|0|OFF,VINYL,TAPE,RAIN,WIND,RADIO,ROOM,USR1,USR2,USR3,USR4
TXLVL|LEVEL|1|0|127|64|
TXTONE|TONE|15|-64|63|0|
TXMOVE|MOVE|1|0|127|40|
TXRATE|RATE|8|0|4|2|1BAR,2BAR,4BAR,8BAR,16BAR
TXWHEN|WHEN|8|0|1|0|PLAY,ALWAYS
TXDUCK|DUCK|8|0|1|0|OFF,ON
BEND|BEND|7|1|12|2|
FXCH|FX CH|8|0|16|0|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
DRMAP|DR MAP|8|0|1|0|GM,1-16
RMCH|REMOTE|8|0|16|0|OFF,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16
CLKOUT|CLOCK|8|0|1|0|OFF,OUT
FXFADE|FADE|0|0|15|0|
""".trim().lines().map(::row)

val ENGINES = listOf("ANALOG", "DIGITAL", "PHASE", "LOFI", "SAMPLE", "VOICE", "TRIO", "WHEEL", "GRAIN", "FM6", "PHYS", "NOISE")
val KITS = listOf("ACOUSTIC", "DEEP", "TIGHT", "BRIGHT", "DUST", "USR1", "USR2", "USR3", "USR4", "SYN1", "SYN2", "SYN3", "SYN4")

/** A parameter of a track, by its key. */
private val P = TRACK.withIndex().associate { it.value.key to it.index }
fun p(key: String) = P.getValue(key)
/** A global one. */
private val G = GLOBAL.withIndex().associate { it.value.key to it.index }
fun g(key: String) = G.getValue(key)

/** Where a parameter is: of a track, or of the whole. */
data class At(val global: Boolean, val id: Int)
class Page(val title: String, val family: String, val knobs: List<At>)

val FAMILIES = listOf("ENV", "LFO", "FX", "SCALE", "EDIT", "ARP")
private val PAGES = """
ENV|ENV|t|ATK,DEC,SUS,REL
ENV DEST|ENV|t|ED_FLT,ED_PIT,ED_SHP,ESYNC
LFO|LFO|t|LRATE,LWAVE,LPHASE,LFADE
LFO 2|LFO|t|LSYNC,LTRIG,LPOL
LFO DEST|LFO|t|LD_PIT,LD_FLT,LD_SHP,LD_AMP
FX|FX|t|DIST,CHOR,DLY,REV
FILTER|FX|t|TFLT
SLICER|FX|t|SLCR,SLPAT,SLRATE,SLDEPTH
INSERT|FX|t|ITYPE,IA,IB,IC
INSERT 2|FX|t|IMIX
DLY|FX|g|DTIME,DFDBK,DCOLOR,DMIX
REV/CHO|FX|g|RSIZE,RDAMP,CRATE,CDEPTH
SEL|SCALE|t|ROOT,SCALE,QUANT,CHORD
SEL 2|SCALE|t|TRANS,STRUM,VLEAD
EDIT 1|EDIT|t|E0,E1,E2,E3
EDIT 2|EDIT|t|E4,E5,E6,E7
VOICE|EDIT|t|VOICE,GLIDE,GLMODE,PRIO
VOICE 2|EDIT|t|ALLOC,DETUNE,PAN,MUTE
GLOBAL|GLO|g|BPM,SWING,CLOCK,TUNE
MASTER|GLO|g|DUST,DUCK,FILT,ROLL
SYSTEM|GLO|g|MIDI,SYNC,ROUTE
DRUMS|GLO|g|DRCH,DRLVL,DRREV,DRDLY
MIDI|GLO|g|CH1,CH2,CH3,DRCH
MIDI 2|GLO|g|ROUTE,CHOTH,MIDI,BEND
MIDI 3|GLO|g|FXCH,DRMAP,RMCH,CLKOUT
TEXTURE|GLO|g|TXSRC,TXLVL,TXTONE,TXMOVE
TEXTURE 2|GLO|g|TXRATE,TXWHEN,TXDUCK
ARP|ARP|t|AMODE,ARATE,AOCT,AGATE
ARP 2|ARP|t|ASWING,APROB,AHOLD,AORDER
PATTERN|SEQ|t|SLEN,SDIV,SSWING,SGATE
""".trim().lines().map { it.split("|") }
private val OF_DRUMS = setOf("FX", "FILTER", "SLICER", "INSERT", "INSERT 2", "PATTERN", "VOICE 2")

fun Info.known() = params == TRACK.size + 8 && own == TRACK.size

private fun Info.at(key: String) = At(false, if (key.length == 2 && key[0] == 'E' && key[1].isDigit()) own + key[1].digitToInt() else p(key))

/** The FM-1's pages. An older firmware's track parameters come by four, in their order. */
fun Info.pages(drums: Boolean): List<Page> = buildList {
    if (known() && drums) add(Page("KIT", "EDIT", listOf(At(false, own))))
    for ((title, family, of, keys) in PAGES) {
        val ks = keys.split(",")
        if (of == "g") ks.map(::g).filter { it < globals }.takeIf { it.isNotEmpty() }?.let { l -> add(Page(title, family, l.map { At(true, it) })) }
        else if (known() && (!drums || title in OF_DRUMS)) add(Page(title, family, ks.map { at(it) }))
    }
    if (!known()) (0 until params).chunked(4).forEach { add(Page(if (it[0] >= own) "EDIT ${1 + (it[0] - own) / 4}" else "P ${it[0] + 1}-${it.last() + 1}", "EDIT", it.map { id -> At(false, id) })) }
}

private val MACROS = listOf("E4 E5 ATK REL", "E4 E5 E6 REL", "E2 E3 E4 REL", "E1 E2 E3 REL", "E0 E4 ATK REL", "E0 E4 E5 E2", "E5 E6 E7 E1", "E0 E4 E6 E7", "E1 E2 E3 E5", "E2 E3 E4 E7", "E1 E2 E3 E4", "E2 E3 E1 REL", "E0 E1 E3 E6")
/** HOME's four knobs: the engine's own (engines.c); on the drums their level, reverb, pan and length. */
fun Info.home(engine: Int, drums: Boolean): List<At> =
    if (drums) listOf(At(true, g("DRLVL")), At(true, g("DRREV")), At(false, p("PAN")), At(false, p("SLEN")))
    else MACROS.getOrElse(engine) { MACROS[0] }.split(" ").map { at(it) }

private val NOTES = listOf("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
fun noteName(n: Int) = "${NOTES[n.mod(12)]}${n.floorDiv(12) - 1}"
private fun signed(v: Int) = if (v > 0) "+$v" else "$v"

/** A value, close to how the FM-1 shows it. */
fun Desc.say(v: Int): String {
    names.getOrNull(v - min)?.let { return if (unit.isEmpty()) it else "$it $unit" }
    val span = maxOf(1, max)
    return when (fmt) {
        Fmt.PCT -> "${Math.round(v * 100f / span)}%"
        Fmt.BIPCT -> "${signed(Math.round(v * 100f / 64))}%"
        Fmt.SEMI -> "${signed(v)} st"
        Fmt.NOTE -> NOTES[v.mod(12)]
        Fmt.ONOFF -> if (v != 0) "ON" else "OFF"
        Fmt.OCT -> "${signed(v)} oct"
        Fmt.SWING -> "${Math.round(50 + v / 4f)}%"
        Fmt.FILT -> if (v == 0) "OFF" else if (v < 0) "LP ${Math.round(-v * 100f / 64)}%" else "HP ${Math.round(v * 100f / 63)}%"
        Fmt.DB -> if (v <= 0) "-inf" else { val db = 40 * kotlin.math.log10(v / 104.0); (if (db > 0.05) "+" else "") + "%.1f".format(java.util.Locale.US, db) + " dB" }
        else -> if (unit.isEmpty()) "$v" else "$v $unit"
    }
}

/** How many sixteenths a step of a pattern lasts (core.h div_units). */
fun sixteenths(div: Int) = listOf(4.0, 2.0, 1.0, 0.5, 4 / 3.0, 2 / 3.0, 8.0, 16.0, 32.0).getOrElse(div) { 1.0 }

val TRACKS = listOf("T1", "T2", "T3", "DRUMS")
val SECTIONS = listOf("A", "B", "C", "D")
const val DRUMS = 3
