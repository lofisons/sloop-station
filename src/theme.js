// SPDX-License-Identifier: GPL-3.0-only
// The interface's colours from the first paint (a classic script in <head>, before the page is drawn; it loads no
// module). The user's choice is lofisounds' scheme choice: a scheme (lofisons, the default, or another) and its mode
// (system, light, dark, amoled), with your own colours or a picture's palette when those were chosen. It is chosen
// in Settings and kept in localStorage under lofisounds' key with its paint in either light (src/design/core/
// schemes.js keepChoice), so this script paints it without the schemes' table: as lofisounds' FIRST_PAINT does, then
// again whenever the system changes its light or dark. lofisons is the theme sheet itself (the class alone); another
// scheme sets its tokens on the root. The theme before schemes ("sloop-station-theme": system, light or dark) is read as
// lofisons in that mode, and is still written while the scheme is lofisons. window.sloopTheme gets the choice and
// keeps a new one; each paint says 'themechange' with its paper (the browser's bar, Android's bars).
(function () {
  const KEY = 'lofisons-scheme';
  const OLD = 'sloop-station-theme';
  const CHOICES = ['system', 'light', 'dark'];
  // lofisons' paper, as the browser's and the system's bars paint it (a scheme's is its background token)
  const PAPER = { light: '#f7ead7', dark: '#2119c4' };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;

  // lofisons in a mode: the theme sheet's own light or dark, no tokens
  const lofisons = (mode) => {
    const m = CHOICES.includes(mode) ? mode : 'system';
    return { scheme: 'lofisons', mode: m, light: { dark: m === 'dark', tokens: null }, dark: { dark: m !== 'light', tokens: null } };
  };
  const sound = (k) => k && typeof k === 'object' && typeof k.scheme === 'string' && typeof k.mode === 'string'
    && k.light && typeof k.light === 'object' && k.dark && typeof k.dark === 'object';
  const get = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const read = () => {
    let k = null;
    try { k = JSON.parse(get(KEY) || 'null'); } catch { /* not what was kept: the old key, or the default */ }
    return sound(k) ? k : lofisons(get(OLD));
  };

  let kept = read();
  let painted = [];
  const current = () => kept[system.matches ? 'dark' : 'light'] || { dark: system.matches, tokens: null };

  const apply = () => {
    const p = current();
    const dark = !!p.dark;
    for (const name of painted) root.style.removeProperty(name);
    painted = [];
    const tokens = p.tokens && typeof p.tokens === 'object' ? p.tokens : null;
    if (tokens) {
      for (const [n, v] of Object.entries(tokens)) {
        const name = n === 'color-scheme' ? n : `--${n}`;
        root.style.setProperty(name, String(v));
        painted.push(name);
      }
    } else {
      root.style.setProperty('color-scheme', dark ? 'dark' : 'light');
      painted.push('color-scheme');
    }
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    const paper = (tokens && tokens.background) || PAPER[dark ? 'dark' : 'light'];
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = paper;
    document.dispatchEvent(new CustomEvent('themechange', { detail: { dark, choice: kept.mode, scheme: kept.scheme, paper } }));
  };

  window.sloopTheme = {
    KEY,
    /** The mode: system, light, dark or amoled. */
    get: () => kept.mode,
    /** The choice: { scheme, mode }, with your own colours and the picture's palette when they were kept. */
    choice: () => {
      const { light, dark, ...choice } = kept;
      return JSON.parse(JSON.stringify(choice));
    },
    isDark: () => !!current().dark,
    /** The paper painted now, as #rrggbb. */
    paper: () => (current().tokens && current().tokens.background) || PAPER[current().dark ? 'dark' : 'light'],
    /** Keep and paint a choice with its two paints, as keepChoice gives it. */
    keep(next) {
      if (!sound(next)) return;
      kept = next;
      try {
        localStorage.setItem(KEY, JSON.stringify(kept));
        // the theme before schemes, for an older SLOOP Station: lofisons' mode, or none
        if (kept.scheme === 'lofisons' && CHOICES.includes(kept.mode)) localStorage.setItem(OLD, kept.mode);
        else localStorage.removeItem(OLD);
      } catch { /* private mode: for this visit only */ }
      apply();
    },
  };
  apply();
  system.addEventListener('change', apply);
})();
