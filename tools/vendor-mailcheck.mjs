/*!
 * Lumod — outil de développement (non livré) : recopie Mailcheck dans l'extension.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Usage : node tools/vendor-mailcheck.mjs
// Copie node_modules/mailcheck/src/mailcheck.js (version figée dans package.json) vers extension/vendor/,
// précédé d'un en-tête de licence. Fichier tiers : ne pas le modifier à la main.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = path.join(ROOT, 'node_modules', 'mailcheck');
const { version } = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
const src = fs.readFileSync(path.join(PKG, 'src', 'mailcheck.js'), 'utf8');
const head = `/*! Mailcheck ${version} — https://github.com/mailcheck/mailcheck — licence MIT, © 2012 Received Inc. Code tiers non modifié (seul cet en-tête diffère), voir THIRD_PARTY_NOTICES.md. */\n`;
const dest = path.join(ROOT, 'extension', 'vendor', 'mailcheck.js');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, head + src);
console.log(`${path.relative(ROOT, dest)} : Mailcheck ${version}, ${Math.round(fs.statSync(dest).size / 1024)} Ko`);
