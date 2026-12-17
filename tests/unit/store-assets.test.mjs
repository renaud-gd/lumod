/*!
 * Lumod — tests unitaires : images de la fiche du Chrome Web Store (formats exigés par le Store).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngInfo } from '../../tools/png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STORE = path.join(ROOT, 'store');

test('captures : 1 à 5, 1280 × 800, PNG 24 bits sans transparence', () => {
  const caps = fs.readdirSync(path.join(STORE, 'captures')).filter((f) => f.endsWith('.png')).sort();
  assert.ok(caps.length >= 1 && caps.length <= 5, caps.join());
  for (const f of caps) assert.deepEqual(pngInfo(path.join(STORE, 'captures', f)), { width: 1280, height: 800, bitDepth: 8, colorType: 2 }, f);
});

test('vignette 440 × 280 en PNG 24 bits ; icône 128 = icône de l\'extension', () => {
  assert.deepEqual(pngInfo(path.join(STORE, 'vignette-440x280.png')), { width: 440, height: 280, bitDepth: 8, colorType: 2 });
  assert.ok(fs.readFileSync(path.join(STORE, 'icone-128.png')).equals(fs.readFileSync(path.join(ROOT, 'extension', 'icons', 'lumod-on-128.png'))),
    'icône de la fiche différente de celle de l\'extension : npm run store-images -- --remplacer');
});

test('politique de confidentialité : même version que l\'extension', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(STORE, 'politique-de-confidentialite.html'), 'utf8');
  assert.match(html, new RegExp(`Version ${version.replace(/\./g, '\\.')}\\b`));
});
