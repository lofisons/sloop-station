#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Copies what the interface takes from Silk (lofisons/lofisounds, folder silk; MIT) as plain modules, with no types: its
// palettes, its signs, a knob's drawing and the springs. The parts themselves are drawn in src/design/silk.css.
//   node tools/silk.mjs [checkout of lofisons/lofisounds, by default ../lofisounds]      (Node 22.13 or later)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(process.argv[2] ?? join(root, '..', 'lofisounds'));
const to = join(root, 'src/design/silk');
mkdirSync(to, { recursive: true });
const NOTE = '// Written by tools/silk.mjs from lofisons/lofisounds (MIT, see LICENSE.txt here). Do not edit.\n';
for (const [name, at] of [['schemes', 'lofisounds/core'], ['palettes', 'silk/core'], ['glyphs', 'silk/core'], ['caps', 'silk/core'], ['body', 'silk/core'], ['spring', 'silk/core'], ['clock', 'silk/core'], ['paper', 'silk/film']]) {
  const js = stripTypeScriptTypes(readFileSync(join(from, at, `${name}.ts`), 'utf8'), { mode: 'strip' })
    .replace(/(from\s+["'])(?:[^"']*\/)?([a-z]+)\.ts(["'])/g, '$1./$2.js$3').replace(/[ \t]+$/gm, '');
  writeFileSync(join(to, `${name}.js`), NOTE + js);
}
writeFileSync(join(to, 'LICENSE.txt'), `${readFileSync(join(from, 'LICENSE'), 'utf8')}\n---\nspring.js:\n\n${readFileSync(join(from, 'silk/LICENSE-opencode.txt'), 'utf8')}`);
console.log(`Silk is in ${to}`);
// Plata, in the sheet: what the page wears before anybody picks, between its two marks
const { PALETTES } = await import(join(to, 'palettes.js'));
const sheet = join(root, 'src/design/silk.css'), p = PALETTES[0];
const vars = [...Object.entries(p.tokens), ...p.channels.map((c, i) => [`ch${i}`, c])].map(([k, v]) => `  --${k}: ${v};`).join('\n');
writeFileSync(sheet, readFileSync(sheet, 'utf8').replace(/( {2}\/\* Plata \*\/\n)[\s\S]*?( {2}\/\* - \*\/)/, `$1${vars}\n$2`));
