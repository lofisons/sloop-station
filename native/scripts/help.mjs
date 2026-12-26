// SPDX-License-Identifier: GPL-3.0-only
// The learning mode's words for the native app, out of the web app's: node scripts/help.mjs
import { writeFileSync } from 'node:fs';
import { HELP_EN } from '../../src/ui/help-texts.js';
import { HELP_ES } from '../../src/i18n/help-es.js';
const keep = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith('ui:')));
writeFileSync(new URL('../app/src/main/assets/help.json', import.meta.url), JSON.stringify({ en: keep(HELP_EN), es: keep(HELP_ES) }));
