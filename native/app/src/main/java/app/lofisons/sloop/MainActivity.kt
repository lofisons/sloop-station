// SPDX-License-Identifier: GPL-3.0-only
package app.lofisons.sloop

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import app.lofisons.silk.Printed
import app.lofisons.silk.paper

class MainActivity : ComponentActivity() {
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        Look.wake(this)
        Help.wake(this)
        setContent {
            val silk = Look.silk
            LaunchedEffect(silk.dark) {
                val bars = if (silk.dark) SystemBarStyle.dark(0) else SystemBarStyle.light(0, 0)
                enableEdgeToEdge(bars, bars)
            }
            Printed(silk) { Box(Modifier.fillMaxSize().paper(silk)) { Sloop() } }
        }
    }
}
