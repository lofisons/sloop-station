// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.sloopstation;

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
 * The status bar and the navigation bar in the app's colours: painted with its paper, their icons dark on a light
 * paper and light on a dark one. set({ dark, paper }) follows the page (paper is the scheme's, "#rrggbb"; without it,
 * lofisons' own); the last one is kept, so the bars start right at the next launch, before the page is drawn.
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
        Integer paper = p.contains("paper") ? colour(p.getString("paper", null)) : null;
        getActivity().runOnUiThread(() -> paint(dark, paper));
    }

    @PluginMethod
    public void set(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        String given = call.getString("paper");
        Integer paper = colour(given);
        SharedPreferences.Editor kept = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("dark", dark);
        if (paper != null) kept.putString("paper", given);
        else kept.remove("paper");
        kept.apply();
        getActivity().runOnUiThread(() -> {
            paint(dark, paper);
            call.resolve();
        });
    }

    /** A paper as "#rrggbb", or null. */
    private static Integer colour(String hex) {
        if (hex == null || !hex.matches("#[0-9a-fA-F]{6}")) return null;
        try {
            return Color.parseColor(hex);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private void paint(boolean dark, Integer given) {
        Window window = getActivity().getWindow();
        View decor = window.getDecorView();
        int paper = given != null ? given : dark ? PAPER_DARK : PAPER_LIGHT;
        // before Android 15 the bars take a colour; from 15 on they are transparent and show what is behind them
        window.setStatusBarColor(paper);
        window.setNavigationBarColor(paper);
        decor.setBackgroundColor(paper);
        WindowInsetsControllerCompat bars = new WindowInsetsControllerCompat(window, decor);
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
    }
}
