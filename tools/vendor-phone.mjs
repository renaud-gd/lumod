/*!
 * Lumod — outil de développement (non livré) : recopie la base de numéros libphonenumber-js dans l'extension.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Usage : node tools/vendor-phone.mjs
// Copie node_modules/libphonenumber-js/bundle/libphonenumber-max.js (version figée dans package.json) vers
// extension/vendor/, sans la ligne sourceMappingURL (la carte n'est pas livrée), précédée d'un en-tête de licence.
// Version « max » : la seule qui sache dire si un numéro est fixe ou portable. Fichier tiers : ne pas le modifier à la main.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = path.join(ROOT, 'node_modules', 'libphonenumber-js');
const { version } = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
const src = fs.readFileSync(path.join(PKG, 'bundle', 'libphonenumber-max.js'), 'utf8').replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
const head = `/*! libphonenumber-js ${version} (bundle « max ») — https://gitlab.com/catamphetamine/libphonenumber-js — licence MIT, © 2016 @catamphetamine. Métadonnées issues de libphonenumber de Google (licence Apache 2.0). Code tiers non modifié (seuls cet en-tête et le commentaire sourceMappingURL diffèrent), voir THIRD_PARTY_NOTICES.md. */\n`;
const dest = path.join(ROOT, 'extension', 'vendor', 'libphonenumber-max.js');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, head + src);
console.log(`${path.relative(ROOT, dest)} : libphonenumber-js ${version}, ${Math.round(fs.statSync(dest).size / 1024)} Ko`);
