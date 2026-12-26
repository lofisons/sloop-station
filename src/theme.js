// SPDX-License-Identifier: GPL-3.0-only
// The interface's colours from the first paint (a classic script in <head>, before the page is drawn; it loads no
// module). What the person picked in Settings is kept in localStorage under the key every lofisons page reads, with
// its paint: { palette, accent, dark, tokens, channels, tint? }. With nothing kept the sheet paints Plata
// (src/design/silk.css). window.sloopTheme keeps a new one; each paint says 'themechange' with its ground (the
// browser's bar, Android's bars).
(function () {
  const KEY = 'lofisons-silk';
  const GROUND = '#0e0e0e';                    // Plata's
  const root = document.documentElement;
  const hex = (v) => /^#[0-9a-f]{6}$/i.test(v);
  const sound = (k) => !!k && typeof k === 'object' && typeof k.palette === 'string' && !!k.tokens && typeof k.tokens === 'object' && hex(k.tokens.ground);
  const read = () => {
    try { const k = JSON.parse(localStorage.getItem(KEY) || 'null'); return sound(k) ? k : null; } catch { return null; }
  };
  let kept = read();

  const apply = () => {
    const dark = kept ? !!kept.dark : true;
    if (kept) {
      for (const [n, v] of Object.entries(kept.tokens)) if (hex(v)) root.style.setProperty(`--${n}`, v);
      (Array.isArray(kept.channels) ? kept.channels : []).slice(0, 8).forEach((v, i) => { if (hex(v)) root.style.setProperty(`--ch${i}`, v); });
    }
    root.style.setProperty('color-scheme', dark ? 'dark' : 'light');
    const paper = kept ? kept.tokens.ground : GROUND;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = paper;
    document.dispatchEvent(new CustomEvent('themechange', { detail: { dark, paper } }));
  };

  window.sloopTheme = {
    KEY,
    /** What is kept, or null while nobody has picked. */
    kept: () => (kept ? JSON.parse(JSON.stringify(kept)) : null),
    isDark: () => (kept ? !!kept.dark : true),
    /** The ground painted now, as #rrggbb. */
    paper: () => (kept ? kept.tokens.ground : GROUND),
    /** Keep and paint a choice, as src/model/colours.js gives it. */
    keep(next) {
      if (!sound(next)) return;
      kept = next;
      try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode: for this visit only */ }
      apply();
    },
  };
  apply();
  // another page of the same place picked other colours
  addEventListener('storage', (e) => { if (e.key === KEY) { const k = read(); if (k) { kept = k; apply(); } } });
})();
