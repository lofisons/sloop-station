// SPDX-License-Identifier: GPL-3.0-only
// Imported first by app.js: in the Android app (Capacitor), puts Web MIDI on navigator and the file bridge on
// window.mjolnirHost before anything asks for them. Elsewhere it does nothing.
import { installAndroidMidi } from './android-midi.js';
import { installAndroidHost } from './android-host.js';

installAndroidMidi();
installAndroidHost();
