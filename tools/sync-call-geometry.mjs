/*!
 * Lumod — outil de développement (non livré) : recopie la géométrie mesurée (tools/logo.mjs) dans call-icon.js.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// call-icon.js est un script de page « classique » (sans import) : sa géométrie est recopiée entre deux
// repères. Le test tests/unit/call-icon.test.mjs vérifie que la copie est à jour. « --check » n'écrit rien.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geometry, HANDSET } from './logo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'extension', 'modules', 'quick-call', 'content', 'call-icon.js');

export function block() {
  const out = {};
  for (const v of ['full', 'small']) {
    const g = geometry(v);
    out[v] = { disk: g.disk, ring: g.ring, dot: g.dot, glyph: HANDSET[v] };
  }
  return `  // <géométrie> (générée par tools/sync-call-geometry.mjs depuis tools/logo.mjs — ne pas modifier à la main)\n  const GEOMETRY = ${JSON.stringify(out)};\n  // </géométrie>`;
}

export function current() {
  const s = fs.readFileSync(FILE, 'utf8');
  const m = /  \/\/ <géométrie>[\s\S]*?\/\/ <\/géométrie>/.exec(s);
  return { s, found: m?.[0] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { s, found } = current();
  if (!found) throw new Error('repères <géométrie> introuvables');
  if (process.argv.includes('--check')) process.exit(found === block() ? 0 : 1);
  fs.writeFileSync(FILE, s.replace(found, block()));
  console.log('call-icon.js : géométrie mise à jour');
}
