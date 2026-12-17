/*!
 * Lumod — outil de développement (non livré) : fichiers des logos de modules et planches de comparaison.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Source unique : tools/module-logos.mjs (et tools/logo.mjs pour le logo Lumod). Écrit :
//  - extension/modules/caller-file/icon.svg, icon-small.svg ;
//  - extension/modules/patient-copy/icon.svg et copy-icon.js (icône du bouton Copier, monochrome) ;
//  - extension/modules/clinical-alerts/icon.svg, icon-small.svg ;
//  - ../Logos/originaux/ (copie intacte des PNG d'origine, jamais réécrite si déjà présente) ;
//  - ../Logos/svg/ (toutes les variantes) et ../Logos/apercus/ (original et SVG côte à côte, 16/32/48/128 px).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRenderer } from './render-png.mjs';
import { LOGOS, MONO } from './module-logos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT = path.join(ROOT, 'extension');
const LOGOS_DIR = path.resolve(ROOT, '..', 'Logos');
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

// 1. Extension
write(path.join(EXT, 'modules/caller-file/icon.svg'), `${LOGOS.appelant.color()}\n`);
write(path.join(EXT, 'modules/caller-file/icon-small.svg'), `${LOGOS.appelant.small()}\n`);
write(path.join(EXT, 'modules/clinical-alerts/icon.svg'), `${LOGOS.vigilance.color()}\n`);
write(path.join(EXT, 'modules/clinical-alerts/icon-small.svg'), `${LOGOS.vigilance.small()}\n`);
write(path.join(EXT, 'modules/patient-copy/icon.svg'), `${LOGOS.copier.color()}\n`);
write(path.join(EXT, 'modules/patient-copy/copy-icon.js'), `/*!
 * Lumod — icône du bouton Copier (logo Copier, monochrome). FICHIER GÉNÉRÉ par tools/make-module-logos.mjs : ne pas modifier.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Dessin fixe, livré avec l'extension (aucune ressource extérieure). Lu par copy-button.js ; sans lui, icône de repli.
globalThis.LumodCopyIcon = ${JSON.stringify(MONO.copier())};
`);

// 2. Dossier Logos
const ORIG = ['logo-appel', 'logo-appelant', 'logo-copier', 'logo-source', 'logo-vigilance'];
for (const n of ORIG) {
  const src = path.join(LOGOS_DIR, `${n}.png`); const dst = path.join(LOGOS_DIR, 'originaux', `${n}.png`);
  if (fs.existsSync(src) && !fs.existsSync(dst)) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
}
const SVG = path.join(LOGOS_DIR, 'svg');
const variants = {
  'logo-appelant.svg': LOGOS.appelant.color(), 'logo-appelant-petit.svg': LOGOS.appelant.small(), 'logo-appelant-mono.svg': MONO.appelant(),
  'logo-copier.svg': LOGOS.copier.color(), 'logo-copier-mono.svg': MONO.copier(),
  'logo-vigilance.svg': LOGOS.vigilance.color(), 'logo-vigilance-petit.svg': LOGOS.vigilance.small(), 'logo-vigilance-mono.svg': MONO.vigilance(),
  'logo-appel-mono.svg': MONO.appel(),
};
for (const [f, s] of Object.entries(variants)) write(path.join(SVG, f), `${s}\n`);
// Logos déjà vectorisés (logo Lumod, bouton d'appel) : copiés depuis l'extension, source unique.
const copies = { 'logo-source.svg': 'icons/lumod.svg', 'logo-source-petit.svg': 'icons/lumod-small.svg', 'logo-source-mono-blanc.svg': 'icons/lumod-mono-white.svg', 'logo-appel.svg': 'modules/quick-call/icon.svg', 'logo-appel-petit.svg': 'modules/quick-call/icon-small.svg' };
for (const [f, src] of Object.entries(copies)) fs.copyFileSync(path.join(EXT, src), path.join(SVG, f));

// 3. Planches de comparaison : original (réduit par le navigateur) | SVG, à 16, 32, 48 et 128 px, fonds clair et sombre.
const PAIRS = [['logo-appelant', 'logo-appelant.svg', 'logo-appelant-petit.svg'], ['logo-copier', 'logo-copier.svg', 'logo-copier-mono.svg'],
  ['logo-vigilance', 'logo-vigilance.svg', 'logo-vigilance-petit.svg'], ['logo-appel', 'logo-appel.svg', 'logo-appel-petit.svg'], ['logo-source', 'logo-source.svg', 'logo-source-petit.svg']];
const SIZES = [16, 32, 48, 128];
await withRenderer(async (render) => {
  for (const [name, full, small] of PAIRS) {
    const orig = fs.readFileSync(path.join(LOGOS_DIR, 'originaux', `${name}.png`)).toString('base64');
    const cells = [];
    let y = 20;
    for (const [bg, fg] of [['#ffffff', '#1d2a30'], ['#13242b', '#e6f0f2']]) {
      let x = 20;
      for (const s of SIZES) {
        const vec = fs.readFileSync(path.join(SVG, s <= 32 && small ? small : full), 'utf8').replace(/currentColor/g, fg);
        const png = (await render(vec, s)).toString('base64');
        const box = Math.max(s, 48) + 16;
        cells.push(`<rect x="${x}" y="${y}" width="${box * 2 + 10}" height="${box}" fill="${bg}"/>`
          + `<image x="${x + 8}" y="${y + 8}" width="${s}" height="${s}" href="data:image/png;base64,${orig}"/>`
          + `<image x="${x + box + 18}" y="${y + 8}" width="${s}" height="${s}" href="data:image/png;base64,${png}"/>`);
        x += box * 2 + 30;
      }
      y += 128 + 16 + 30;
    }
    const W = 1000; const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="#d9dee0"/>`
      + `<text x="20" y="${y + 20}" font-family="Arial" font-size="18" fill="#13242b">${name} — à gauche de chaque paire : original PNG ; à droite : SVG (variante réduite à 16 et 32 px)</text>${cells.join('')}</svg>`;
    write(path.join(LOGOS_DIR, 'apercus', `comparaison-${name}.png`), await render(sheet, W));
  }
});
console.log('Logos de modules écrits (extension, Logos/svg, Logos/apercus) ; originaux copiés dans Logos/originaux');
