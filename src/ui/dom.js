// SPDX-License-Identifier: GPL-3.0-only
// A tiny DOM toolkit: h() builds elements, toast() and dialog() talk to the user, icon() draws lofisounds' icons.
import { t } from '../i18n.js';
import { ICONS } from '../lofisounds/core/icons.js';

export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val);
        else el.style[prop] = val;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  if (el.localName === 'button') skinKey(el);
  return el;
}

/**
 * lofisounds' keys (ui.css): a button is drawn by its data-slot, data-variant and data-size. The app's own
 * classes say which: .btn (a key; .primary, .danger, .small, .big), .mini (a dense key). A key that stays on is
 * .on (styles.css draws it inverted, as ui.css draws a pressed key).
 */
function skinKey(el) {
  const c = el.classList;
  if (el.dataset.slot || !(c.contains('btn') || c.contains('mini'))) return;
  el.dataset.slot = 'button';
  el.dataset.variant = c.contains('primary') ? 'primary' : c.contains('danger') ? 'destructive' : 'default';
  if (c.contains('mini') || c.contains('small')) el.dataset.size = 'sm';
  else if (c.contains('big')) el.dataset.size = 'lg';
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el, ...children) { el.replaceChildren(); append(el, children); return el; }

export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  children.flat().forEach((c) => c && el.append(c));
  return el;
}

// lofisounds' message (ui.css): a hairline box, its LED the only colour
const TOAST_TYPE = { ok: 'success', warn: 'warning', error: 'error', info: 'info', busy: 'loading' };
let toastBox = null;
function dismiss(t) {
  if (!t.isConnected || t.classList.contains('out')) return;
  t.classList.add('out');
  setTimeout(() => t.remove(), 300);
}

export function toast(msg, { kind = 'info', ms = 3200 } = {}) {
  if (!toastBox) { toastBox = h('div.toasts', { role: 'status', 'aria-live': 'polite', 'data-slot': 'toast-list' }); document.body.append(toastBox); }
  const t = h(`div.toast.${kind}`, { 'data-slot': 'toast', 'data-type': TOAST_TYPE[kind] || 'info' }, h('span', { 'data-slot': 'toast-title' }, msg));
  toastBox.append(t);
  setTimeout(() => dismiss(t), ms);
  // what it says can change while it shows (a percentage): say it, and its title stays the one lofisounds draws
  t.say = (text) => { t.firstChild.textContent = text; };
  t.dismiss = () => dismiss(t);
  return t;
}

/**
 * A modal dialog. body: a node; buttons: [{label, value, primary, danger}]. Resolves with the button's value
 * (undefined when closed with Esc or the backdrop).
 */
let dialogs = 0;
export function dialog(title, body, buttons = [{ label: t('Close'), value: true, primary: true }], { wide = false } = {}) {
  return new Promise((resolve) => {
    // body may be a function of close(value), for dialogs whose own content answers them (a list to pick from)
    const content = typeof body === 'function' ? body((v) => close(v)) : body;
    // lofisounds' dialog (ui.css): a hairline box, its title in Geist, its keys at its foot, the safe one first
    const id = `dlg-${++dialogs}`;
    const dlg = h(`dialog.modal${wide ? '.wide' : ''}`, { 'data-slot': 'dialog-content', 'aria-labelledby': id },
      h('div', { 'data-slot': 'dialog-header' }, h('h2', { id, 'data-slot': 'dialog-title' }, title)),
      h('div.modal-body', { 'data-slot': 'dialog-body' }, content),
      h('div.modal-actions', { 'data-slot': 'dialog-footer' }, buttons.map((b) => h(`button.btn${b.primary ? '.primary' : ''}${b.danger ? '.danger' : ''}`, {
        type: 'button', onclick: () => close(b.value),
      }, b.label))));
    const close = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function fmtTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(1).padStart(4, '0')}`;
}

/** Long press (touch and mouse) and plain click on one element. */
export function pressable(el, { onClick, onLong, ms = 550 }) {
  let timer = null, long = false;
  el.addEventListener('pointerdown', () => {
    long = false;
    timer = setTimeout(() => { long = true; onLong?.(); }, ms);
  });
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('click', (e) => { if (long) { e.preventDefault(); return; } onClick?.(e); });
  el.addEventListener('contextmenu', (e) => { if (onLong) { e.preventDefault(); } });
}

// ---- icons: lofisounds' (Remix paths on a 24 grid, named by what they do), in currentColor -------------------
/** An icon by what it does (`play`, `stop`, `record`, `settings`…): 16 px, 12 in a dense row. */
export function icon(name, size = 16) {
  return svg('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true', 'data-icon': name },
    svg('path', { d: ICONS[name] || ICONS.more }));
}

/** A key's face: its icon and, if any, its word. An icon alone keeps its name for screen readers (aria-label). */
export function setKey(el, name, word = '') {
  clear(el, icon(name, el.dataset.size === 'sm' ? 12 : 16), word ? h('span', {}, word) : null);
  if (word && el.hasAttribute('aria-label')) el.setAttribute('aria-label', word);
  return el;
}
