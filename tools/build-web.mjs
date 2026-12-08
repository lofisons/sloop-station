#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Copies the web app (only what it is made of: the list the desktop app serves, desktop/paths.cjs) into build/www, the folder the
// Android app (Capacitor) packs. No bundling: the app is plain ES modules. Usage: node tools/build-web.mjs
import { cp, rm, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'build', 'www');
const { PUBLIC } = createRequire(import.meta.url)('../desktop/paths.cjs');

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const p of PUBLIC) await cp(join(ROOT, p), join(OUT, p), { recursive: true });
console.log(`web app copied to ${OUT}`);
