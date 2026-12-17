/*!
 * Lumod — outil de développement (non livré) : crée le paquet du Chrome Web Store et la version de test locale.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Crée, dans livraison/ (à côté du dossier projet/) :
//  - Lumod-<version>-chrome-web-store.zip : le seul paquet de production, à téléverser sur le Store ;
//    manifest.json à la racine du zip, sans champ « key » ;
//  - Lumod-<version>-test-local/ : le même contenu, à charger avec « Charger l'extension non empaquetée »
//    pour tester avant publication (désactiver la version du Store pendant le test, puis la réactiver).
// Contenu : extension/ + documentation. Jamais config.txt, fichiers cachés, tests ni outils.
// Puis lance check-store sur le zip créé (les arguments sont transmis, par exemple --comparer).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
const LIVRAISON = path.resolve(ROOT, '..', 'livraison');
const ZIP = path.join(LIVRAISON, `Lumod-${version}-chrome-web-store.zip`);
const TEST_DIR = path.join(LIVRAISON, `Lumod-${version}-test-local`);
const EXCLUDE = new Set(['config.txt', 'Thumbs.db', 'desktop.ini']);
const DOCS = ['README.md', 'PRIVACY.md', 'THIRD_PARTY_NOTICES.md', 'LICENSE', 'NOTICE.md', 'TRADEMARKS.md', 'AUTHORS'];

/** Copie le contenu livré (extension/ + documentation) dans dest. */
function stageInto(dest) {
  fs.cpSync(path.join(ROOT, 'extension'), dest, {
    recursive: true,
    filter: (src) => { const b = path.basename(src); return !EXCLUDE.has(b) && !b.startsWith('.'); },
  });
  for (const d of DOCS) fs.copyFileSync(path.join(ROOT, d), path.join(dest, d));
  const manifest = JSON.parse(fs.readFileSync(path.join(dest, 'manifest.json'), 'utf8'));
  if ('key' in manifest) throw new Error('le manifeste ne doit pas contenir de champ « key »');
}

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-'));
stageInto(stage);
fs.mkdirSync(LIVRAISON, { recursive: true });
fs.rmSync(ZIP, { force: true });
execFileSync('zip', ['-r', '-X', '-q', ZIP, '.'], { cwd: stage });
fs.rmSync(stage, { recursive: true, force: true });

fs.rmSync(TEST_DIR, { recursive: true, force: true });
fs.mkdirSync(TEST_DIR, { recursive: true });
stageInto(TEST_DIR);

console.log(`${path.relative(path.dirname(ROOT), ZIP)} et ${path.relative(path.dirname(ROOT), TEST_DIR)}/ créés.`);
execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check-store.mjs'), ZIP, ...process.argv.slice(2)], { stdio: 'inherit' });
