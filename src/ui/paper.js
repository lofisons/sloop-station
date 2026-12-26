// SPDX-License-Identifier: GPL-3.0-only
// The page on paper: a way of seeing the whole app, for whoever turns it on in Settings. One faint sheet of grain over
// everything (Silk's, in the palette's own ink and ground), that no hand and no reader ever meets.
import { h } from './dom.js';
import { paperTile, TILE } from '../design/silk/paper.js';

let sheet = null, url = '';
async function lay() {
  if (!sheet) return;
  const c = getComputedStyle(document.documentElement), get = (k) => c.getPropertyValue(`--${k}`).trim();
  const tile = paperTile({ ink: get('ink'), ground: get('ground'), dark: window.sloopTheme?.isDark() ?? true });
  const blob = tile.convertToBlob ? await tile.convertToBlob() : await new Promise((done) => tile.toBlob(done));
  if (!sheet || !blob) return;
  const old = url;
  url = URL.createObjectURL(blob);
  sheet.style.backgroundImage = `url(${url})`;
  sheet.style.backgroundSize = `${TILE * Math.max(0.5, 1 / (devicePixelRatio || 1))}px`;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 500);
}
/** A dialog opens in the browser's top layer: the sheet goes back on top of it. */
function paperOnTop() {
  if (!sheet?.showPopover) return;
  if (sheet.matches(':popover-open')) sheet.hidePopover();
  sheet.showPopover();
}
export function setPaper(on) {
  if (!on) { sheet?.remove(); sheet = null; return; }
  if (sheet) return;
  sheet = h('div.paper-sheet', { popover: 'manual', 'aria-hidden': 'true' });
  document.body.append(sheet);
  paperOnTop();
  lay();
}
document.addEventListener('themechange', lay);
document.addEventListener('dialogopen', paperOnTop);
