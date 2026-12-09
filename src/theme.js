// SPDX-License-Identifier: GPL-3.0-only
// The theme, light or dark, from the first paint (a classic script in <head>, before the page is drawn). It follows
// the system unless the user chose one in Settings (kept in localStorage, which is there at once, unlike IndexedDB).
// The class on the root (light or dark) is what the tokens select on (theme.css, scale.css, colors.css); a change of
// the system's setting is followed at once while the choice is "system". window.mjolnirTheme gets and sets it.
(function () {
  const KEY = 'm-jolnir-theme';
  const CHOICES = ['system', 'light', 'dark'];
  // the paper, as the browser's and the system's bars paint it
  const PAPER = { light: '#f7ead7', dark: '#2119c4' };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const read = () => { try { const v = localStorage.getItem(KEY); return CHOICES.includes(v) ? v : 'system'; } catch { return 'system'; } };
  let choice = read();
  const isDark = () => (choice === 'system' ? system.matches : choice === 'dark');
  const apply = () => {
    const root = document.documentElement;
    const dark = isDark();
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.content = PAPER[dark ? 'dark' : 'light'];
    document.dispatchEvent(new CustomEvent('themechange', { detail: { dark, choice } }));
  };
  window.mjolnirTheme = {
    CHOICES,
    get: () => choice,
    isDark,
    set(v) {
      choice = CHOICES.includes(v) ? v : 'system';
      try { localStorage.setItem(KEY, choice); } catch { /* private mode: for this visit only */ }
      apply();
    },
  };
  apply();
  system.addEventListener('change', () => { if (choice === 'system') apply(); });
})();
