// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.sloopstation;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Files out of the app (a song's export).
 * saveBegin({ name, mime }) opens the system's "save as" picker and gives a token (null when cancelled);
 * saveAppend({ token, data: base64 }) writes, saveFinish({ token }) closes, saveAbort({ token }) deletes.
 */
@CapacitorPlugin(name = "HostFiles")
public class HostFilesPlugin extends Plugin {

    private static final class Save {
        final Uri uri;
        final OutputStream out;
        Save(Uri uri, OutputStream out) { this.uri = uri; this.out = out; }
    }

    private final Map<String, Save> saves = new HashMap<>();

    // ---- saving -----------------------------------------------------------------------------------------
    @PluginMethod
    public void saveBegin(PluginCall call) {
        String name = call.getString("name", "sloop-station");
        String mime = call.getString("mime", "application/octet-stream");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        JSObject res = new JSObject();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) { res.put("token", (Object) null); call.resolve(res); return; }
        try {
            OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (out == null) throw new IOException("no stream");
            String token = UUID.randomUUID().toString();
            synchronized (saves) { saves.put(token, new Save(uri, out)); }
            res.put("token", token);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("No se pudo escribir el archivo: " + e.getMessage());
        }
    }

    private Save save(PluginCall call) {
        synchronized (saves) { return saves.get(call.getString("token", "")); }
    }

    @PluginMethod
    public void saveAppend(PluginCall call) {
        Save s = save(call);
        if (s == null) { call.reject("Guardado desconocido"); return; }
        try {
            s.out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            discard(call.getString("token", ""));             // a half-written file is no use
            call.reject("No se pudo escribir el archivo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveFinish(PluginCall call) {
        Save s;
        synchronized (saves) { s = saves.remove(call.getString("token", "")); }
        if (s == null) { call.reject("Guardado desconocido"); return; }
        try {
            s.out.close();
            call.resolve();
        } catch (IOException e) {
            call.reject("No se pudo cerrar el archivo: " + e.getMessage());
        }
    }

    @PluginMethod
    public void saveAbort(PluginCall call) {
        discard(call.getString("token", ""));
        call.resolve();
    }

    private void discard(String token) {
        Save s;
        synchronized (saves) { s = saves.remove(token); }
        if (s == null) return;
        try { s.out.close(); } catch (IOException ignored) { }
        try { DocumentsContract.deleteDocument(getContext().getContentResolver(), s.uri); } catch (Exception ignored) { }
    }
}
