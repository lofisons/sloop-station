// SPDX-License-Identifier: GPL-3.0-only
// lofisons' theme follows the system, light or dark, from the first paint (a classic script in <head>, before
// the page is drawn). theme.css's media query paints the tokens; the class is for what selects on it (the
// bands' lightness in colors.css). A change of the system's setting is followed at once.
(function () {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark.matches);
    root.classList.toggle('light', !dark.matches);
    document.dispatchEvent(new CustomEvent('themechange', { detail: { dark: dark.matches } }));
  };
  apply();
  dark.addEventListener('change', apply);
})();
