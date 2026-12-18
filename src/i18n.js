// SPDX-License-Identifier: GPL-3.0-only
// The interface's language: the device's (navigator.languages), English or Spanish for now. Strings are written in
// English in the code and looked up in a language's table by that English text: t('Connect FM-1') → 'Conectar FM-1'.
// {name} in a string is filled from vars: t('{n} steps', { n: 16 }). A string a table lacks stays in English.
import { ES } from './i18n/es.js';

const TABLES = { es: ES };
export const LANGS = ['en', 'es'];

/** The first of the device's languages SLOOP Station speaks, else English. `?lang=es` in the address forces one. */
export function pickLang(prefs = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []) {
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
  for (const l of [forced, ...prefs]) {
    const base = String(l || '').toLowerCase().split('-')[0];
    if (LANGS.includes(base)) return base;
  }
  return 'en';
}

let lang = pickLang();
let table = TABLES[lang] || null;

export function setLang(l) {
  lang = LANGS.includes(l) ? l : 'en';
  table = TABLES[lang] || null;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
export const getLang = () => lang;

export function t(text, vars) {
  let s = (table && table[text]) || text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Picks the text for the current language from {en, es} (long help texts). */
export const tr = (o) => (o && (o[lang] ?? o.en)) ?? '';

if (typeof document !== 'undefined') document.documentElement.lang = lang;
