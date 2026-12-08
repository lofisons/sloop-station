// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.mjolnir;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import androidx.core.content.IntentCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Files in and out of the app.
 * Saving: saveBegin({ name, mime }) opens the system's "save as" picker and gives a token (null when cancelled);
 * saveAppend({ token, data: base64 }) writes, saveFinish({ token }) closes, saveAbort({ token }) deletes.
 * Opening: a file opened with the app (a .mr from a file manager, or shared to it) goes to the page as an
 * "openFile" event { name, data: base64 }; pending() gives those that came before the page was listening.
 */
@CapacitorPlugin(name = "HostFiles")
public class HostFilesPlugin extends Plugin {
    private static final String TAG = "HostFiles";
    private static final int MAX_OPEN = 64 * 1024 * 1024;
    private static final String HANDLED = "com.lofisons.mjolnir.HANDLED";

    private static final class Save {
        final Uri uri;
        final OutputStream out;
        Save(Uri uri, OutputStream out) { this.uri = uri; this.out = out; }
    }

    private final Map<String, Save> saves = new HashMap<>();
    private final List<JSObject> pending = new ArrayList<>();
    private boolean pageListening = false;

    @Override
    public void load() {
        handleIntent(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        handleIntent(intent);
    }

    // ---- opening ----------------------------------------------------------------------------------------
    private void handleIntent(Intent intent) {
        if (intent == null || intent.getBooleanExtra(HANDLED, false)) return;
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(intent.getAction())) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(intent.getAction())) uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        if (uri == null) return;
        intent.putExtra(HANDLED, true);              // not again when the activity is recreated
        final Uri from = uri;
        new Thread(() -> {
            try {
                JSObject file = new JSObject();
                file.put("name", displayName(from));
                file.put("data", Base64.encodeToString(readAll(from), Base64.NO_WRAP));
                synchronized (pending) {
                    // retained until a listener takes it: after a reload the page's listeners are gone for a moment
                    if (pageListening) notifyListeners("openFile", file, true);
                    else pending.add(file);
                }
            } catch (Exception e) {
                Log.w(TAG, "could not open " + from + ": " + e.getMessage());
            }
        }, "open-file").start();
    }

    private String displayName(Uri uri) {
        String name = null;
        if (ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception ignored) { }
        }
        if (name == null) name = uri.getLastPathSegment();
        return name == null || name.isEmpty() ? "proyecto.mr" : name;
    }

    private byte[] readAll(Uri uri) throws IOException {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("no stream");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > MAX_OPEN) throw new IOException("file too large");
            }
            return out.toByteArray();
        }
    }

    @PluginMethod
    public void pending(PluginCall call) {
        JSArray files = new JSArray();
        synchronized (pending) {
            for (JSObject f : pending) files.put(f);
            pending.clear();
            pageListening = true;
        }
        JSObject res = new JSObject();
        res.put("files", files);
        call.resolve(res);
    }

    // ---- saving -----------------------------------------------------------------------------------------
    @PluginMethod
    public void saveBegin(PluginCall call) {
        String name = call.getString("name", "m-jolnir");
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
