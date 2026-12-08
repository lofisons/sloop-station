// SPDX-License-Identifier: GPL-3.0-only
// What the desktop shell tells the page: that it runs in the desktop app, and on which system.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('mjolnirHost', {
  kind: 'desktop',
  platform: process.platform,
});
