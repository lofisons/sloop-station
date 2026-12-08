// SPDX-License-Identifier: GPL-3.0-only
// What the desktop shell offers the page: the .mr files the user opened from outside the app.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mjolnirHost', {
  kind: 'desktop',
  platform: process.platform,
  /** Calls `cb({ name, data })` for each .mr opened from outside, those already waiting first. */
  async onOpenFile(cb) {
    ipcRenderer.on('open-file', (_e, file) => cb(file));
    for (const file of await ipcRenderer.invoke('host-ready')) cb(file);
  },
  toggleDevTools: () => ipcRenderer.invoke('toggle-devtools'),
});
