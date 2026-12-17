/*!
 * Lumod — outil de développement (non livré) : génère _locales/{fr,en,nl}/messages.json.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Sources : tools/i18n/*.mjs (une par zone : socle, chaque module, textes légaux), clé → [fr, en, nl].
// « --check » vérifie sans écrire (utilisé par les tests).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LANGS = ['fr', 'en', 'nl'];

export async function loadTable() {
  const dir = path.join(ROOT, 'tools', 'i18n');
  const table = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mjs')).sort()) {
    const part = (await import(pathToFileURL(path.join(dir, f)).href)).default;
    for (const [k, v] of Object.entries(part)) {
      if (table[k]) throw new Error(`clé en double : ${k} (${f})`);
      if (!/^[A-Za-z0-9_@]+$/.test(k)) throw new Error(`clé invalide : ${k}`);
      if (!Array.isArray(v) || v.length !== 3 || v.some((s) => typeof s !== 'string' || !s.trim())) throw new Error(`traduction incomplète : ${k}`);
      table[k] = v;
    }
  }
  return table;
}

export function render(table, lang) {
  const i = LANGS.indexOf(lang);
  const out = {};
  for (const k of Object.keys(table).sort()) out[k] = { message: table[k][i] };
  return `${JSON.stringify(out, null, 2)}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const table = await loadTable();
  let ok = true;
  for (const lang of LANGS) {
    const file = path.join(ROOT, 'extension', '_locales', lang, 'messages.json');
    const text = render(table, lang);
    if (process.argv.includes('--check')) ok &&= fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text;
    else { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); }
  }
  console.log(process.argv.includes('--check') ? (ok ? '_locales à jour' : '_locales à régénérer : npm run locales') : `_locales générés (${Object.keys(table).length} clés × 3 langues)`);
  process.exit(ok ? 0 : 1);
}
