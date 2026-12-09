#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Copies lofisounds (lofisons' audio and interface parts, https://github.com/lofisons/lofisounds) into the app,
// where it becomes ours: the theme, the scale and the colours, the two sheets (ui.css: keys, switches, fields,
// tabs, dialogs, toasts; lofisounds.css: the audio parts), and the geometry and icons the parts are drawn from
// (core/*.ts, its types stripped, as lofisounds' own showcase does: m-jolnir is plain ES modules, no bundler).
// The fonts come from npm into vendor/fonts (Geist and Geist Mono from @fontsource-variable/*, Dela Gothic One, the
// display face, from @fontsource/dela-gothic-one: latin, latin-ext and its kana) and Geist Pixel from lofisounds
// itself (src/lofisounds/fonts, where theme.css looks for it), so the app opens with no network.
//
// Usage: node tools/lofisounds.mjs ../lofisounds      then look at the difference: git diff src/lofisounds
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const from = process.argv[2] && resolve(process.argv[2]);
if (!from || !existsSync(join(from, 'lofisounds', 'core', 'geometry.ts'))) {
  console.error('usage: node tools/lofisounds.mjs <a lofisounds checkout>');
  process.exit(1);
}
const OUT = join(ROOT, 'src', 'lofisounds');
// the copy is whole each time: a module lofisounds no longer has does not stay behind
rmSync(join(OUT, 'core'), { recursive: true, force: true });
mkdirSync(join(OUT, 'core'), { recursive: true });
mkdirSync(join(OUT, 'fonts'), { recursive: true });

const head = (what) => `/* lofisounds ${version()} · ${what} · copied by tools/lofisounds.mjs: ours to edit, anything not m-jolnir's alone goes back to lofisounds first */\n`;
function version() {
  const log = readFileSync(join(from, 'CHANGELOG.md'), 'utf8').match(/^##\s+([0-9][^\s]*)/m);
  return log ? log[1] : '';
}

// the sheets, in the order index.html loads them
const sheets = {
  'theme.css': 'templates/shared/theme-plain.css',
  'scale.css': 'templates/shared/scale.css',
  'colors.css': 'templates/shared/colors.css',
  'ui.css': 'lofisounds/ui.css',
  'lofisounds.css': 'lofisounds/lofisounds.css',
};
for (const [name, src] of Object.entries(sheets)) {
  writeFileSync(join(OUT, name), head(src) + readFileSync(join(from, src), 'utf8'));
}

// the geometry and the icons, as modules
const ts = (src) => stripTypeScriptTypes(readFileSync(join(from, src), 'utf8'))
  .replace(/^\s*export\s+type\b[^\n]*$/gm, '')
  .replace(/(from\s+["']\.[^"']*)\.ts(["'])/g, '$1.js$2');
for (const f of readdirSync(join(from, 'lofisounds', 'core'))) {
  if (!f.endsWith('.ts')) continue;
  writeFileSync(join(OUT, 'core', f.replace(/\.ts$/, '.js')), head(`lofisounds/core/${f}`) + ts(join('lofisounds', 'core', f)));
}
// Geist Pixel (a screen's numerals), with its licence, beside the theme that names it
copyFileSync(join(from, 'templates', 'shared', 'fonts', 'GeistPixel.woff2'), join(OUT, 'fonts', 'GeistPixel.woff2'));
copyFileSync(join(from, 'templates', 'shared', 'fonts', 'LICENSE-geist.txt'), join(OUT, 'fonts', 'LICENSE-geist.txt'));
// (the bands are the app's own: src/model/bands.js, from templates/shared/bands.ts with m-jolnir's palette)

// the fonts, bundled: latin and latin-ext, normal (the app writes Spanish)
const FONTS = join(ROOT, 'vendor', 'fonts');
mkdirSync(FONTS, { recursive: true });
let css = '/* Geist and Geist Mono (SIL OFL 1.1, vercel/geist-font) from @fontsource-variable, Dela Gothic One (SIL OFL 1.1) from @fontsource, copied by tools/lofisounds.mjs */\n';
for (const [pkg, family, stem] of [['geist-mono', 'Geist Mono Variable', 'geist-mono'], ['geist', 'Geist Variable', 'geist']]) {
  const dir = join(ROOT, 'node_modules', '@fontsource-variable', pkg);
  if (!existsSync(dir)) { console.error(`npm i -D @fontsource-variable/${pkg} first`); process.exit(1); }
  for (const [sub, range] of [['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
    ['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF']]) {
    const file = `${stem}-${sub}-wght-normal.woff2`;
    copyFileSync(join(dir, 'files', file), join(FONTS, file));
    css += `@font-face { font-family: '${family}'; font-style: normal; font-display: swap; font-weight: 100 900; src: url(./${file}) format('woff2-variations'); unicode-range: ${range}; }\n`;
  }
  copyFileSync(join(dir, 'LICENSE'), join(FONTS, `${stem}.LICENSE.txt`));
}
// the display face: one loud word a view and its katakana (the chunk of the Japanese set that holds the kana)
{
  const dir = join(ROOT, 'node_modules', '@fontsource', 'dela-gothic-one');
  if (!existsSync(dir)) { console.error('npm i -D @fontsource/dela-gothic-one first'); process.exit(1); }
  const index = readFileSync(join(dir, 'index.css'), 'utf8');
  for (const [sub, as] of [['latin', 'latin'], ['latin-ext', 'latin-ext'], ['119', 'kana']]) {
    const face = index.match(new RegExp(`dela-gothic-one-${sub}-400-normal\\.woff2\\)[^}]*unicode-range:\\s*([^;]+);`));
    if (!face) { console.error(`@fontsource/dela-gothic-one has no ${sub} set`); process.exit(1); }
    const file = `dela-gothic-one-${as}-400-normal.woff2`;
    copyFileSync(join(dir, 'files', `dela-gothic-one-${sub}-400-normal.woff2`), join(FONTS, file));
    css += `@font-face { font-family: 'Dela Gothic One'; font-style: normal; font-display: swap; font-weight: 400; src: url(./${file}) format('woff2'); unicode-range: ${face[1].trim()}; }\n`;
  }
  copyFileSync(join(dir, 'LICENSE'), join(FONTS, 'dela-gothic-one.LICENSE.txt'));
}
writeFileSync(join(FONTS, 'fonts.css'), css);
console.log(`lofisounds ${version()} copied into src/lofisounds, fonts into vendor/fonts`);
