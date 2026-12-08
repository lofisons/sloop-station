// SPDX-License-Identifier: GPL-3.0-only
// m-jolnir for the desktop (Linux, Windows): the same app as the web version, in its own window. The files are
// served from inside the app over an app:// scheme (a secure context, as Web MIDI and the microphone need, with
// no local server); the window may use MIDI with SysEx and audio input, nothing else. A .mr file opened from
// the file manager (or given on the command line) is handed to the page.
const { app, BrowserWindow, protocol, net, session, shell, ipcMain, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { resolveAppPath, isProjectPath, isAppUrl, ALLOWED_PERMISSIONS } = require('./paths.cjs');

const ROOT = path.join(__dirname, '..');
const SCHEME = 'app';
const ORIGIN = `${SCHEME}://m-jolnir`;

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// one window: a second launch (double-clicking another .mr) goes to the running app
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();

let win = null;
let pageReady = false;
const pending = [];            // .mr files opened before the page could take them

async function openProject(file) {
  if (!isProjectPath(file)) return;
  try {
    const data = await fs.readFile(file);
    const msg = { name: path.basename(file), data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
    if (pageReady && win) win.webContents.send('open-file', msg);
    else pending.push(msg);
  } catch (e) {
    console.error(`m-jolnir: cannot open ${file}: ${e.message}`);
  }
}

const filesIn = (argv) => argv.slice(app.isPackaged ? 1 : 2).filter((a) => !a.startsWith('-') && isProjectPath(a));

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 360, minHeight: 520,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0a0a0a' : '#ffffff', // the theme's ground, before the page paints title: 'm-jolnir', autoHideMenuBar: true,
    icon: path.join(ROOT, 'assets', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      backgroundThrottling: false,         // keeps capturing and playing in time when the window is hidden
    },
  });
  win.webContents.on('did-start-loading', () => { pageReady = false; });
  // links to the outside open in the browser; the app never navigates away from itself
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!isAppUrl(url)) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
  win.loadURL(`${ORIGIN}/index.html`);
}

app.on('second-instance', (_e, argv) => {
  filesIn(argv).forEach(openProject);
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});
app.on('open-file', (e, file) => { e.preventDefault(); openProject(file); });   // macOS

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
  // the page asks for the queued .mr files once it is listening
  ipcMain.handle('host-ready', () => { pageReady = true; return pending.splice(0); });
  createWindow();
  filesIn(process.argv).forEach(openProject);
});

app.on('window-all-closed', () => app.quit());
