/*!
 * Lumod — outil de développement (non livré) : icônes du logo Lumod (SVG et PNG de la barre d'outils).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Source unique : tools/logo.mjs. Écrit dans extension/icons/ :
//  - lumod.svg (logo complet), lumod-small.svg (petites tailles), lumod-mono-white.svg (blanc, fond foncé) ;
//  - lumod-{on,off,notice}-{16,32,48,128}.png, fond transparent (16 et 32 px : dessin simplifié).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRenderer } from './render-png.mjs';
import { logoSvg, variantFor } from './logo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'extension', 'icons');
fs.mkdirSync(OUT, { recursive: true });

fs.writeFileSync(path.join(OUT, 'lumod.svg'), `${logoSvg('full', 'on')}\n`);
fs.writeFileSync(path.join(OUT, 'lumod-small.svg'), `${logoSvg('small', 'on')}\n`);
fs.writeFileSync(path.join(OUT, 'lumod-mono-white.svg'), `${logoSvg('full', 'mono')}\n`);

let n = 0;
await withRenderer(async (render) => {
  for (const kind of ['on', 'off', 'notice']) {
    for (const size of [16, 32, 48, 128]) {
      fs.writeFileSync(path.join(OUT, `lumod-${kind}-${size}.png`), await render(logoSvg(variantFor(size), kind, { size, comment: false }), size));
      n++;
    }
  }
});
console.log(`3 SVG et ${n} PNG transparents écrits dans extension/icons`);
