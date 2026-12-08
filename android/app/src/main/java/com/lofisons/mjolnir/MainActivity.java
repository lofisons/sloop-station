// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.mjolnir;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MidiBridgePlugin.class);
        registerPlugin(HostFilesPlugin.class);
        super.onCreate(savedInstanceState);
        // a session with the FM-1 (capturing, playing back) should not be cut by the screen going to sleep
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
