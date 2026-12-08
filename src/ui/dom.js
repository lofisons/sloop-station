// SPDX-License-Identifier: GPL-3.0-only
// A tiny DOM toolkit: h() builds elements, toast() and dialog() talk to the user.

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
  return el;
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

let toastBox = null;
export function toast(msg, { kind = 'info', ms = 3200 } = {}) {
  if (!toastBox) { toastBox = h('div.toasts', { role: 'status', 'aria-live': 'polite' }); document.body.append(toastBox); }
  const t = h(`div.toast.${kind}`, {}, msg);
  toastBox.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
  return t;
}

/**
 * A modal dialog. body: a node; buttons: [{label, value, primary, danger}]. Resolves with the button's value
 * (undefined when closed with Esc or the backdrop).
 */
export function dialog(title, body, buttons = [{ label: 'Cerrar', value: true, primary: true }], { wide = false } = {}) {
  return new Promise((resolve) => {
    // body may be a function of close(value), for dialogs whose own content answers them (a list to pick from)
    const content = typeof body === 'function' ? body((v) => close(v)) : body;
    const dlg = h(`dialog.modal${wide ? '.wide' : ''}`, {},
      h('h2', {}, title),
      h('div.modal-body', {}, content),
      h('div.modal-actions', {}, buttons.map((b) => h(`button.btn${b.primary ? '.primary' : ''}${b.danger ? '.danger' : ''}`, {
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
