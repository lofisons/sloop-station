// A wheel: one of many, chosen by scrolling. What is between the two lines is chosen.
package app.lofisons.silk

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/** `shown` rows are seen, an odd number of them. `choose` hears each one that passes between the lines under a hand. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Wheel(name: String, words: List<String>, chosen: Int, modifier: Modifier = Modifier, shown: Int = 5, tall: Dp = 38.dp, voice: TextStyle = Voices.mono(17f, 600), choose: (Int) -> Unit) {
    val silk = LocalSilk.current
    val feel = LocalHapticFeedback.current
    val tell by rememberUpdatedState(choose)
    val list = rememberLazyListState(chosen.coerceAtLeast(0))
    val go = rememberCoroutineScope()
    // (what is seen above it lies in the padding, and is not counted: the first is the one between the lines)
    val half = with(LocalDensity.current) { tall.toPx() / 2 }
    val at by remember(half) { derivedStateOf { list.firstVisibleItemIndex + if (list.firstVisibleItemScrollOffset > half) 1 else 0 } }
    // told from outside it goes there; under a hand it says where it is
    LaunchedEffect(chosen) { if (!list.isScrollInProgress && chosen != at && chosen in words.indices) list.scrollToItem(chosen) }
    LaunchedEffect(list) {
        snapshotFlow { at }.distinctUntilChanged().drop(1).collect {
            if (list.isScrollInProgress && it in words.indices) { feel.performHapticFeedback(HapticFeedbackType.SegmentTick); tell(it) }
        }
    }
    Box(
        modifier.height(tall * shown).clearAndSetSemantics {
            contentDescription = name
            stateDescription = words.getOrElse(chosen) { "" }
            progressBarRangeInfo = ProgressBarRangeInfo(chosen.toFloat(), 0f..words.lastIndex.toFloat().coerceAtLeast(1f), words.size)
            setProgress { v -> val i = Math.round(v).coerceIn(words.indices); tell(i); go.launch { list.scrollToItem(i) }; true }
        }.drawBehind {
            val h = tall.toPx()
            val y = (size.height - h) / 2
            drawRect(silk.well)
            drawRect(silk.cap, Offset(0f, y), Size(size.width, h))
            for (line in floatArrayOf(y, y + h - 2.dp.toPx())) drawRect(silk.tone, Offset(0f, line), Size(size.width, 2.dp.toPx()))
            outlined(silk.edge)
        },
    ) {
        LazyColumn(Modifier.fillMaxWidth().height(tall * shown), list, PaddingValues(vertical = tall * (shown / 2)), flingBehavior = rememberSnapFlingBehavior(list)) {
            items(words.size) { i -> Box(Modifier.fillMaxWidth().height(tall), Alignment.Center) { Words(words[i], voice, if (i == at) silk.ink else silk.soft) } }
        }
    }
}
