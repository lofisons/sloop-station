// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.sloopstation;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MidiBridgePlugin.class);
        registerPlugin(HostFilesPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        super.onCreate(savedInstanceState);
        // playing the FM-1 from the app, or exporting a song, should not be cut by the screen going to sleep
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
