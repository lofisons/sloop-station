// SPDX-License-Identifier: GPL-3.0-only
// SLOOP Station for the desktop (Linux, Windows): the same app as the web version, in its own window. The files are
// served from inside the app over an app:// scheme (a secure context, as Web MIDI and the microphone need, with
// no local server); the window may use MIDI with SysEx, audio input and the choice of an audio output, nothing else.
const { app, BrowserWindow, protocol, net, session, shell, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveAppPath, isAppUrl, ALLOWED_PERMISSIONS } = require('./paths.cjs');

const ROOT = path.join(__dirname, '..');
const SCHEME = 'app';
const ORIGIN = `${SCHEME}://sloop-station`;

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// one window: a second launch focuses the running app
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 360, minHeight: 520,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#2119c4' : '#f7ead7', // the theme's ground (ultramarine, paper), before the page paints
    title: 'SLOOP Station', autoHideMenuBar: true,
    icon: path.join(ROOT, 'assets', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      backgroundThrottling: false,         // keeps the scope and a song's export in time when the window is hidden
    },
  });
  // links to the outside open in the browser; the app never navigates away from itself
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!isAppUrl(url)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
  win.loadURL(`${ORIGIN}/index.html`);
}

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

if (primary) app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle(SCHEME, (req) => {
    const file = resolveAppPath(ROOT, new URL(req.url).pathname);
    if (!file) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const ses = session.defaultSession;
  // media: audio only. A request names its media types; a check names one (and "unknown" for a plain query)
  const audioOnly = (details) => !(details?.mediaTypes || []).includes('video') && details?.mediaType !== 'video';
  const allowed = (wc, permission, details) => ALLOWED_PERMISSIONS.has(permission)
    && (permission !== 'media' || audioOnly(details))
    && !!wc && isAppUrl(wc.getURL());
  ses.setPermissionRequestHandler((wc, permission, cb, details) => cb(allowed(wc, permission, details)));
  ses.setPermissionCheckHandler((wc, permission, _origin, details) => allowed(wc, permission, details));
  createWindow();
});

app.on('window-all-closed', () => app.quit());
