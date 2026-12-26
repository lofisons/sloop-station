// SPDX-License-Identifier: GPL-3.0-only
// A tiny DOM toolkit: h() builds elements, toast() and dialog() talk to the user, icon() draws the icons.
import { t } from '../i18n.js';
import { GLYPHS } from '../design/silk/glyphs.js';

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
  else if (el.localName === 'select' || el.localName === 'input') skinField(el);
  return el;
}

/**
 * Keys (src/design/silk.css): a button is drawn by its data-slot, data-variant and data-size. The app's own classes say
 * which: .btn (a key; .primary, the loud one of a view; .danger; .big; .icon, square; .quiet, flat), .mini (a square
 * key for a letter: M, S). A key that stays on is .on: it rests lower, in ink.
 */
function skinKey(el) {
  const c = el.classList;
  if (el.dataset.slot || !(c.contains('btn') || c.contains('mini'))) return;
  el.dataset.slot = 'button';
  el.dataset.variant = c.contains('primary') ? 'primary' : c.contains('danger') ? 'destructive' : c.contains('quiet') ? 'ghost' : 'default';
  if (c.contains('big')) el.dataset.size = c.contains('icon') ? 'icon-lg' : 'lg';
  else if (c.contains('mini') || c.contains('icon')) el.dataset.size = 'icon';
}

/** Fields (silk.css): a field, a list and a checkbox are drawn by their data-slot too. */
function skinField(el) {
  if (el.dataset.slot) return;
  if (el.localName === 'select') el.dataset.slot = 'select-trigger';
  else if (el.type === 'checkbox') el.dataset.slot = 'checkbox';
  else if (el.type === 'text' || el.type === 'number') el.dataset.slot = 'input';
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

// A message (silk.css): a plate that floats (outlined, lifted), its LED the only colour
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
  // what it says can change while it shows (a percentage): say it, and its title stays the one silk.css draws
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
    // A dialog (silk.css): a plate that floats, its question in the display face, its keys (the big
    // ones) at its foot, the safe one first. A dialog may open sub-menus inside itself (nav.push: another title and
    // body, a back key in its head; Escape or back returns one level); its keys close it from any of them.
    const id = `dlg-${++dialogs}`;
    const heading = h('h2', { id, 'data-slot': 'dialog-title' }, title);
    const back = h('button.btn.icon.quiet.dialog-back', { type: 'button', 'aria-label': t('Back'), title: t('Back'), hidden: true, onclick: () => nav.back() }, icon('back'));
    const main = h('div.modal-body', { 'data-slot': 'dialog-body' });
    const stack = [];
    const nav = {
      /** Open a sub-menu: its title and its content in place of the dialog's. */
      push(subTitle, content) {
        stack.push({ title: heading.textContent, nodes: [...main.childNodes], scroll: main.scrollTop });
        heading.textContent = subTitle;
        main.replaceChildren(content);
        main.scrollTop = 0;
        back.hidden = false;
        back.focus();
      },
      /** Back one level. */
      back() {
        const was = stack.pop();
        if (!was) return;
        heading.textContent = was.title;
        main.replaceChildren(...was.nodes);
        main.scrollTop = was.scroll;
        back.hidden = !stack.length;
        dlg.dispatchEvent(new Event('navback'));
      },
      get depth() { return stack.length; },
    };
    // body may be a function of close(value) and nav, for dialogs whose own content answers them (a list to pick
    // from) or opens sub-menus
    const content = typeof body === 'function' ? body((v) => close(v), nav) : body;
    main.append(content);
    const dlg = h(`dialog.modal${wide ? '.wide' : ''}`, { 'data-slot': 'dialog-content', 'aria-labelledby': id },
      h('div', { 'data-slot': 'dialog-header' }, back, heading),
      main,
      h('div.modal-actions', { 'data-slot': 'dialog-footer' }, buttons.map((b) => h(`button.btn.big${b.primary ? '.primary' : ''}${b.danger ? '.danger' : ''}`, {
        type: 'button', onclick: () => close(b.value),
      }, b.label))));
    const close = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (stack.length) nav.back(); else close(undefined); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(undefined); });
    document.body.append(dlg);
    dlg.showModal();
    document.dispatchEvent(new Event('dialogopen'));   // the paper goes back on top (src/ui/paper.js)
    // the dialog itself holds the focus at first, so no control rings before a key is pressed (Tab goes on into it)
    dlg.tabIndex = -1;
    dlg.focus();
  });
}

/** A switch (silk.css): a key that is on or off, said by aria-checked. onChange(on) when it is turned. */
export function toggleSwitch({ on = false, label, onChange }) {
  const el = h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, 'data-slot': 'switch' },
    h('span', { 'data-slot': 'switch-way' }, h('i'), h('span', { 'data-slot': 'switch-thumb' })));
  el.addEventListener('click', () => {
    const now = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(now));
    onChange?.(now);
  });
  return el;
}

/** Keys of one choice (silk.css's toggle group): options [{ value, label }]; onChange(value) when another is chosen. */
export function segmented({ options, value, label, onChange }) {
  const keys = options.map((o) => h('button', {
    type: 'button', 'data-slot': 'toggle-group-item', 'data-value': o.value, 'aria-pressed': String(o.value === value),
    onclick: () => {
      for (const k of keys) k.setAttribute('aria-pressed', String(k === keyOf(o.value)));
      onChange?.(o.value);
    },
  }, o.label));
  const keyOf = (v) => keys.find((k) => k.dataset.value === String(v));
  return h('div', { 'data-slot': 'toggle-group', role: 'group', 'aria-label': label }, keys);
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

// ---- icons: Silk's signs, by what they do here ---------------------------------------------------
const SIGN = {
  add: 'plus', delete: 'bin', down: 'open', up: 'shut', left: 'back', right: 'next', record: 'rec', refresh: 'again', settings: 'gear',
  draw: 'pen', cut: 'link', volume: 'sound', headphone: 'phones',
};
/** An icon by what it does (`play`, `stop`, `record`, `settings`…), in the colour of the words round it. */
export function icon(name, size = 17, signal = null) {
  const g = GLYPHS[SIGN[name] ?? name] ?? GLYPHS.dots;
  return svg('svg', { width: size, height: size, viewBox: '0 0 20 20', class: 'sign', 'aria-hidden': 'true', 'data-icon': name, ...(signal ? { 'data-signal': signal } : {}) },
    ['line', 'fine', 'solid'].filter((k) => g[k]).map((k) => svg('path', { class: k, d: g[k] })));
}

/** A key's face: its icon and, if any, its word. An icon alone keeps its name for screen readers (aria-label). */
export function setKey(el, name, word = '') {
  clear(el, icon(name), word ? h('span', {}, word) : null);
  if (word && el.hasAttribute('aria-label')) el.setAttribute('aria-label', word);
  return el;
}
