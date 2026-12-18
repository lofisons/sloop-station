#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// Builds SLOOP Station's Windows installer (dist/sloop-station-<version>-windows-x64-setup.exe) on Linux, with no Wine:
// packages the app for Windows (dist/win-unpacked, icon and version put in by packaging/after-pack.cjs), then
// compiles packaging/installer.nsi with NSIS' makensis for Linux, which electron-builder keeps in its cache.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });

if (!process.argv.includes('--no-pack')) run('npx', ['electron-builder', '--win', 'dir', '--x64']);

// electron-builder downloads NSIS the first time it builds an NSIS target; take its makensis
function findNsis() {
  const cache = process.env.ELECTRON_BUILDER_CACHE || join(homedir(), '.cache', 'electron-builder');
  const base = join(cache, 'nsis');
  for (const dir of existsSync(cache) ? readdirSync(cache).filter((d) => /^nsis-\d/.test(d)) : []) {
    for (const sub of readdirSync(join(cache, dir))) {
      const home = join(cache, dir, sub);
      if (existsSync(join(home, 'linux', 'makensis'))) return home;
    }
  }
  if (existsSync(join(base, 'linux', 'makensis'))) return base;
  return null;
}
let nsis = findNsis();
if (!nsis) {
  // one throwaway NSIS build fetches it (that build stops at Wine, which is why this script exists)
  try { run('npx', ['electron-builder', '--win', 'nsis', '--x64', '--prepackaged', 'dist/win-unpacked']); } catch { /* expected */ }
  nsis = findNsis();
}
if (!nsis) { console.error('makensis not found: run `npx electron-builder --win nsis` once'); process.exit(1); }

const out = join(ROOT, 'dist', `sloop-station-${version}-windows-x64-setup.exe`);
run(join(nsis, 'linux', 'makensis'), ['-V2', `-DVERSION=${version}`, `-DSRC=${join(ROOT, 'dist', 'win-unpacked')}`,
  `-DOUT=${out}`, `-DROOT=${ROOT}`, join(ROOT, 'packaging', 'installer.nsi')], { NSISDIR: nsis });
console.log(`built ${out}`);
