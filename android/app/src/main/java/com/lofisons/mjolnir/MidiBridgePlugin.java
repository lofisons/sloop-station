// SPDX-License-Identifier: GPL-3.0-only
package com.lofisons.mjolnir;

import android.content.Context;
import android.content.pm.PackageManager;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiInputPort;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * USB MIDI for the page (Android's WebView has no Web MIDI): the MIDI devices plugged in, their ports, bytes
 * out and bytes in. A device's output port (it sends) is a Web MIDI input on the page and the other way round.
 * The page (src/platform/android-midi.js) frames the bytes into messages.
 *
 * list() -> { ports: [{ id, name, manufacturer, type: "input" | "output" }] }
 * send({ id, data: number[] })
 * events: "midi" { id, data: number[], age: ms since it arrived }, "devices" {} when one is plugged or unplugged
 */
@CapacitorPlugin(name = "MidiBridge")
public class MidiBridgePlugin extends Plugin {
    private static final String TAG = "MidiBridge";
    private static final int MAX_SEND = 512;            // bytes per MidiInputPort.send (its packets hold 1015)

    private MidiManager manager;
    private HandlerThread thread;
    private Handler handler;
    private final Map<Integer, Opened> devices = new HashMap<>();
    private MidiManager.DeviceCallback callback;

    /** A device that is open, with the ports opened on it. */
    private static final class Opened {
        final MidiDeviceInfo info;
        final MidiDevice device;
        final Map<Integer, MidiInputPort> inputs = new HashMap<>();     // host -> device
        final List<MidiOutputPort> outputs = new ArrayList<>();        // device -> host
        Opened(MidiDeviceInfo info, MidiDevice device) { this.info = info; this.device = device; }
    }

    @Override
    public void load() {
        Context ctx = getContext();
        if (!ctx.getPackageManager().hasSystemFeature(PackageManager.FEATURE_MIDI)) return;
        manager = (MidiManager) ctx.getSystemService(Context.MIDI_SERVICE);
        if (manager == null) return;
        thread = new HandlerThread("midi-bridge");
        thread.start();
        handler = new Handler(thread.getLooper());
        callback = new MidiManager.DeviceCallback() {
            @Override public void onDeviceAdded(MidiDeviceInfo info) { open(info, null); }
            @Override public void onDeviceRemoved(MidiDeviceInfo info) { close(info.getId()); notifyListeners("devices", new JSObject()); }
        };
        registerCallback();
    }

    @SuppressWarnings("deprecation")
    private void registerCallback() {
        if (Build.VERSION.SDK_INT >= 33) {
            manager.registerDeviceCallback(MidiManager.TRANSPORT_MIDI_BYTE_STREAM, handler::post, callback);
        } else {
            manager.registerDeviceCallback(callback, handler);
        }
    }

    @SuppressWarnings("deprecation")
    private MidiDeviceInfo[] currentDevices() {
        if (Build.VERSION.SDK_INT >= 33) {
            return manager.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM).toArray(new MidiDeviceInfo[0]);
        }
        return manager.getDevices();
    }

    /** Opens a device and all its ports (once); counts `done` down when finished, either way. */
    private void open(MidiDeviceInfo info, CountDownLatch done) {
        synchronized (devices) {
            if (devices.containsKey(info.getId())) { if (done != null) done.countDown(); return; }
        }
        manager.openDevice(info, device -> {
            try {
                if (device == null) { Log.w(TAG, "could not open device " + info.getId()); return; }
                Opened o = new Opened(info, device);
                for (MidiDeviceInfo.PortInfo p : info.getPorts()) {
                    if (p.getType() == MidiDeviceInfo.PortInfo.TYPE_INPUT) {
                        MidiInputPort in = device.openInputPort(p.getPortNumber());
                        if (in != null) o.inputs.put(p.getPortNumber(), in);
                    } else {
                        MidiOutputPort out = device.openOutputPort(p.getPortNumber());
                        if (out == null) continue;
                        out.connect(new Receiver(portId(info.getId(), p.getPortNumber(), "in")));
                        o.outputs.add(out);
                    }
                }
                synchronized (devices) { devices.put(info.getId(), o); }
                if (done == null) notifyListeners("devices", new JSObject());
            } finally {
                if (done != null) done.countDown();
            }
        }, handler);
    }

    private void close(int id) {
        Opened o;
        synchronized (devices) { o = devices.remove(id); }
        if (o == null) return;
        for (MidiOutputPort p : o.outputs) closeQuietly(p);
        for (MidiInputPort p : o.inputs.values()) closeQuietly(p);
        closeQuietly(o.device);
    }

    private static void closeQuietly(java.io.Closeable c) {
        try { c.close(); } catch (IOException ignored) { }
    }

    private static String portId(int device, int port, String dir) { return device + ":" + port + ":" + dir; }

    /** Bytes from the device, straight to the page with how long ago they came. */
    private final class Receiver extends MidiReceiver {
        private final String id;
        Receiver(String id) { this.id = id; }
        @Override
        public void onSend(byte[] msg, int offset, int count, long timestamp) {
            JSONArray data = new JSONArray();
            for (int i = 0; i < count; i++) data.put(msg[offset + i] & 0xff);
            JSObject ev = new JSObject();
            ev.put("id", id);
            ev.put("data", data);
            ev.put("age", Math.max(0, (System.nanoTime() - timestamp) / 1_000_000.0));
            notifyListeners("midi", ev);
        }
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (manager == null) { call.resolve(portsResult(new MidiDeviceInfo[0])); return; }
        MidiDeviceInfo[] infos = currentDevices();
        CountDownLatch done = new CountDownLatch(infos.length);
        for (MidiDeviceInfo info : infos) open(info, done);
        new Thread(() -> {
            try { done.await(3, TimeUnit.SECONDS); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
            call.resolve(portsResult(infos));
        }, "midi-list").start();
    }

    private JSObject portsResult(MidiDeviceInfo[] infos) {
        JSArray ports = new JSArray();
        for (MidiDeviceInfo info : infos) {
            Opened o;
            synchronized (devices) { o = devices.get(info.getId()); }
            if (o == null) continue;
            Bundle props = info.getProperties();
            String name = firstNonEmpty(props.getString(MidiDeviceInfo.PROPERTY_NAME), props.getString(MidiDeviceInfo.PROPERTY_PRODUCT), "MIDI " + info.getId());
            String maker = firstNonEmpty(props.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER), "", "");
            boolean several = info.getInputPortCount() > 1 || info.getOutputPortCount() > 1;
            for (MidiDeviceInfo.PortInfo p : info.getPorts()) {
                boolean hostSends = p.getType() == MidiDeviceInfo.PortInfo.TYPE_INPUT;
                String portName = several ? name + " " + firstNonEmpty(p.getName(), String.valueOf(p.getPortNumber() + 1), "") : name;
                JSObject port = new JSObject();
                port.put("id", portId(info.getId(), p.getPortNumber(), hostSends ? "out" : "in"));
                port.put("name", portName);
                port.put("manufacturer", maker);
                port.put("type", hostSends ? "output" : "input");
                ports.put(port);
            }
        }
        JSObject res = new JSObject();
        res.put("ports", ports);
        return res;
    }

    private static String firstNonEmpty(String a, String b, String c) {
        if (a != null && !a.isEmpty()) return a;
        if (b != null && !b.isEmpty()) return b;
        return c;
    }

    @PluginMethod
    public void send(PluginCall call) {
        String id = call.getString("id", "");
        JSArray data = call.getArray("data", new JSArray());
        String[] parts = id.split(":");
        if (parts.length != 3 || !"out".equals(parts[2])) { call.reject("not an output port: " + id); return; }
        MidiInputPort port;
        try {
            int dev = Integer.parseInt(parts[0]), num = Integer.parseInt(parts[1]);
            Opened o;
            synchronized (devices) { o = devices.get(dev); }
            port = o == null ? null : o.inputs.get(num);
        } catch (NumberFormatException e) {
            port = null;
        }
        if (port == null) { call.reject("port closed: " + id); return; }
        try {
            byte[] bytes = new byte[data.length()];
            for (int i = 0; i < bytes.length; i++) bytes[i] = (byte) data.getInt(i);
            for (int i = 0; i < bytes.length; i += MAX_SEND) port.send(bytes, i, Math.min(MAX_SEND, bytes.length - i));
            call.resolve();
        } catch (Exception e) {
            call.reject("send failed: " + e.getMessage());
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (manager != null && callback != null) manager.unregisterDeviceCallback(callback);
        List<Integer> ids;
        synchronized (devices) { ids = new ArrayList<>(devices.keySet()); }
        for (int id : ids) close(id);
        if (thread != null) thread.quitSafely();
    }
}
