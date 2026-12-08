// SPDX-License-Identifier: GPL-3.0-only
// The pure parts of the desktop shell, kept apart so they can be tested without Electron.
const path = require('node:path');

// Only what the web app is made of is served (the same list as tools/serve.mjs).
const PUBLIC = ['index.html', 'manifest.webmanifest', 'assets', 'src', 'vendor'];

/** The file under `root` an app:// path names, or null when it is outside what the app serves. */
function resolveAppPath(root, urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return null; }
  if (rel.endsWith('/')) rel += 'index.html';
  rel = path.posix.normalize(rel.replace(/\\/g, '/')).replace(/^\/+/, '');
  if (!rel || rel.startsWith('..') || rel.includes('\0')) return null;
  if (!PUBLIC.some((p) => rel === p || rel.startsWith(`${p}/`))) return null;
  const file = path.join(root, ...rel.split('/'));
  const base = path.resolve(root) + path.sep;
  return path.resolve(file).startsWith(base) ? file : null;
}

const isProjectPath = (p) => typeof p === 'string' && /\.(mr|mjolnir|mr\.json)$/i.test(p);

// What the page may ask for: MIDI (with SysEx, for SLOOP's editor protocol) and the FM-1's USB audio input.
const ALLOWED_PERMISSIONS = new Set(['midi', 'midiSysex', 'media']);

/** Whether a URL is the app's own page. (Node's URL gives custom schemes the origin "null": compare scheme and host.) */
const APP_HOST = 'm-jolnir';
function isAppUrl(url) {
  try { const u = new URL(url); return u.protocol === 'app:' && u.host === APP_HOST; } catch { return false; }
}

module.exports = { PUBLIC, resolveAppPath, isProjectPath, isAppUrl, ALLOWED_PERMISSIONS };
