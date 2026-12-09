// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.mjolnir;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.view.View;
import android.view.Window;

import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The status bar and the navigation bar in the app's theme: painted with its paper, their icons in its ink (dark on
 * the light paper, light on the dark one). set({ dark }) follows the page's theme; the last one is kept, so the bars
 * start right at the next launch, before the page is drawn.
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {
    private static final int PAPER_LIGHT = Color.parseColor("#f7ead7");
    private static final int PAPER_DARK = Color.parseColor("#2119c4");
    private static final String PREFS = "system-bars";

    @Override
    public void load() {
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        boolean systemDark = (getContext().getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        boolean dark = p.contains("dark") ? p.getBoolean("dark", false) : systemDark;
        getActivity().runOnUiThread(() -> paint(dark));
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("dark", dark).apply();
        getActivity().runOnUiThread(() -> {
            paint(dark);
            call.resolve();
        });
    }

    @SuppressWarnings("deprecation")
    private void paint(boolean dark) {
        Window window = getActivity().getWindow();
        View decor = window.getDecorView();
        int paper = dark ? PAPER_DARK : PAPER_LIGHT;
        // before Android 15 the bars take a colour; from 15 on they are transparent and show what is behind them
        window.setStatusBarColor(paper);
        window.setNavigationBarColor(paper);
        decor.setBackgroundColor(paper);
        WindowInsetsControllerCompat bars = new WindowInsetsControllerCompat(window, decor);
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
    }
}
