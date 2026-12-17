/*!
 * Lumod — outil de développement (non livré) : recopie dans manifest.json ce que déclarent les modules.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Chrome lit host_permissions, web_accessible_resources et commands uniquement dans le manifest.
// Ce script les recalcule à partir du registre (core/links.js → manifestSections) ; le test d'audit
// échoue si le manifest et les modules ne correspondent plus. « node tools/sync-manifest.mjs --check » ne modifie rien.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = path.join(ROOT, 'extension', 'manifest.json');

export async function expectedManifest() {
  const { MODULES } = await import(pathToFileURL(path.join(ROOT, 'extension', 'core', 'registry.js')).href);
  const { manifestSections } = await import(pathToFileURL(path.join(ROOT, 'extension', 'core', 'links.js')).href);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  return { ...manifest, ...manifestSections(MODULES) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const next = await expectedManifest();
  const text = `${JSON.stringify(next, null, 2)}\n`;
  if (process.argv.includes('--check')) {
    const same = fs.readFileSync(MANIFEST, 'utf8') === text;
    console.log(same ? 'manifest.json à jour' : 'manifest.json à resynchroniser : npm run sync-manifest');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(MANIFEST, text);
  console.log('manifest.json mis à jour');
}
