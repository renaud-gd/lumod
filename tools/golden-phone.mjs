/*!
 * Lumod — outil de développement (non livré) : réponses de référence des fonctions téléphone d'origine.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Exécute les fonctions d'Appel rapide 2.0.1 et de Fiche appelant 1.6.1 (lues dans les zips d'origine,
// jamais modifiés) sur un corpus déterministe de numéros fictifs, et enregistre leurs réponses dans
// tests/fixtures/golden-phone.json. Le test tests/unit/phone.test.mjs exige que core/phone.js réponde pareil.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ZIPS = path.resolve(ROOT, '..');
const TMP = path.join(ROOT, '.tmp', 'origin');

function extract(zip, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('unzip', ['-q', '-o', path.join(ZIPS, zip), '-d', dir]);
}

export async function loadOriginals() {
  extract('appel-rapide-v2.0.1.zip', path.join(TMP, 'ar'));
  extract('fiche-appelant-v1.6.1.zip', path.join(TMP, 'fa'));
  const bundle = fs.readFileSync(path.join(TMP, 'ar', 'content.js'), 'utf8');
  const a = bundle.indexOf('// src/shared/phone.ts');
  const b = bundle.indexOf('// src/shared/settings.ts');
  if (a < 0 || b < a) throw new Error('section phone introuvable dans Appel rapide');
  const ar = new Function(`${bundle.slice(a, b)}\nreturn { normalize, findAll, findNearMisses, format, fromHref };`)();
  const fa = await import(pathToFileURL(path.join(TMP, 'fa', 'phone.js')).href);
  return { ar, fa };
}

/* ───────────── Corpus déterministe ───────────── */

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function corpus() {
  const r = rng(20261026);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const digits = (n) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
  const seps = [' ', '.', '-', '/', '', ' / ', ' ', ' - '];
  const group = (s, sizes, sep) => { const out = []; let i = 0; for (const n of sizes) { out.push(s.slice(i, i + n)); i += n; } if (i < s.length) out.push(s.slice(i)); return out.filter(Boolean).join(sep); };
  const shapes = [
    () => { const s = '04' + pick('56789') + digits(7); return group(s, pick([[4, 2, 2, 2], [4, 3, 3], [4, 6], [10]]), pick(seps)); },
    () => { const s = '0' + pick('2349') + digits(7); return group(s, pick([[2, 3, 2, 2], [2, 7], [9]]), pick(seps)); },
    () => { const s = '0' + pick('15678') + digits(7); return group(s, pick([[3, 2, 2, 2], [3, 6], [3, 3, 3], [4, 2, 3], [4, 5]]), pick(seps)); },
    () => { const s = '0' + pick('1234567') + digits(8); return group(s, [2, 2, 2, 2, 2], pick(seps)); },
    () => { const s = '08' + digits(8); return group(s, [4, 2, 2, 2], pick(seps)); },
    () => `+32 ${pick(['', '(0)'])}${pick('4')}${pick('56789')}${digits(1)} ${digits(2)} ${digits(2)} ${digits(2)}`,
    () => `+32${pick(seps)}${pick('2349')}${pick(seps)}${digits(3)}${pick(seps)}${digits(2)}${pick(seps)}${digits(2)}`,
    () => `${pick(['+', '00'])}33${pick(seps)}${pick(['', '(0)'])}${pick('1234567')}${pick(seps)}${group(digits(8), [2, 2, 2, 2], pick(seps))}`,
    () => `${pick(['+', '00'])}${pick(['31', '49', '352', '44', '41', '43', '39', '34', '351', '1', '7', '90', '212'])}${pick(seps)}${pick(['', '(0)'])}${digits(6 + Math.floor(r() * 6))}`,
    () => digits(4 + Math.floor(r() * 12)),
    () => `${digits(2)}/${digits(2)}/20${digits(2)} ${digits(2)}:${digits(2)}`,
    () => `BE${digits(2)} ${digits(4)} ${digits(4)} ${digits(4)}`,
    () => `TVA BE 0${digits(3)}.${digits(3)}.${digits(3)}`,
    () => `20${digits(2)}-${digits(2)}-${digits(2)}`,
    () => `0${digits(1)}${pick(seps)}${digits(3)}${pick(seps)}${digits(2)}${pick(seps)}${digits(1 + Math.floor(r() * 3))}`,
  ];
  const words = ['Tél.', 'Appelez le', 'GSM :', 'Fax', 'ou', 'n°', 'Contact', 'RDV', '—', '(bureau)', 'le', 'et'];
  const texts = [
    'Pour un rendez-vous, appelez le 0470 12 34 56 ou le 02 123 45 67.',
    '12:00 - 2026-10-22 13:10', 'IBAN BE71 0961 2345 6769', 'TVA BE 0123.456.789', 'BCE 0123 456 789',
    'Tél. +32 (0)470 12 34 56', '0032 470 12 34 56', '+33 6 12 34 56 78', '06 12 34 56 78', '04 / 123 45 67',
    'tel 0470/12.34.56 fax 02-123-45-67', '0470 12 34 5', '0470 12 34 567', 'Ref 1234567890123',
  ];
  for (let i = 0; i < 4000; i++) {
    const n = 1 + Math.floor(r() * 3);
    const parts = [];
    for (let j = 0; j < n; j++) parts.push(pick(words), pick(shapes)());
    texts.push(parts.join(' '));
  }
  const values = [
    '', ' ', null, undefined, 'anonymous', 'Anonyme', '{number}', 'XXXXXX', '%s', 'unknown', 'restricted',
    'tel:+32470123456;phone-context=example', 'sip:+32470123456@sip.exemple.test', 'sips:0470123456@x',
    ' 32470123456', ' 33612345678', '+0032470123456', '+32 (0)470 12 34 56', '+352 (0)621 123 456',
    '32470123456', '33612345678', '31612345678', '4915123456789', '0470123456', '021234567', '0612345678',
    '0412345678', '+31 (0)6 12345678', '00352621123456', '+1 202 555 0100', '1234', '+32470', '0',
  ];
  const prefixes = ['', '+', '00', ' ', 'tel:', 'sip:', '+0', '0'];
  for (let i = 0; i < 6000; i++) {
    const base = pick(shapes)();
    values.push(r() < 0.25 ? pick(prefixes) + base.replace(/^\+|^00/, '') : base);
  }
  const hrefs = ['tel:+32470123456', 'tel:0470 12 34 56', 'callto:0032470123456', 'tel:+32-470-12-34-56', 'tel:%2B32470123456', 'tel:abc', 'mailto:x@y.z'];
  for (let i = 0; i < 1500; i++) hrefs.push(`${pick(['tel:', 'callto:', 'TEL:', 'tel: '])}${encodeURIComponent(pick(shapes)())}${pick(['', ';ext=12', '?x=1'])}`);
  return { texts, values, hrefs };
}

/* ───────────── Génération ───────────── */

async function main() {
  const { ar, fa } = await loadOriginals();
  const { texts, values, hrefs } = corpus();
  const describeFr = (e) => fa.describe(e);
  const e164s = new Set();
  const out = { generatedBy: 'tools/golden-phone.mjs', texts: [], values: [], hrefs: [], formats: [] };
  for (const t of texts) {
    const found = ar.findAll(t);
    found.forEach((f) => e164s.add(f.e164));
    out.texts.push({ t, found, near: ar.findNearMisses(t) });
  }
  for (const v of values) {
    const c = fa.classify(v);
    if (c.e164) e164s.add(c.e164);
    out.values.push({ v: v === undefined ? { undef: true } : v, classify: c, pre: fa.preprocess(v), cands: c.e164 ? fa.searchCandidates(c.e164) : null, describe: c.e164 ? describeFr(c.e164) : null, faFormat: c.e164 ? fa.format(c.e164) : null });
  }
  for (const h of hrefs) {
    let r;
    try { r = ar.fromHref(h); } catch { r = 'throws'; }
    out.hrefs.push({ h, r });
  }
  for (const e of e164s) out.formats.push({ e, f: ar.format(e) });
  const file = path.join(ROOT, 'tests', 'fixtures', 'golden-phone.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`golden-phone.json : ${out.texts.length} textes, ${out.values.length} valeurs, ${out.hrefs.length} liens, ${out.formats.length} mises en forme`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
