/*!
 * Lumod — outil de développement (non livré) : fichiers de l'icône du bouton d'appel (module Appel rapide).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Source unique : extension/modules/quick-call/content/call-icon.js. Écrit icon.svg (dessin complet),
// icon-small.svg (dessin simplifié < 22 px) et des PNG transparents 16/20/24/32 px pour chaque état.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRenderer } from './render-png.mjs';
import '../extension/modules/quick-call/content/call-icon.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'extension', 'modules', 'quick-call');
const I = globalThis.__lumodQC.CALL_ICON;
const header = '<!-- Lumod — icône du bouton d\'appel (Appel rapide). Combiné : Material Symbols (Apache 2.0). © 2026 Renaud Godefroid. Tous droits réservés. -->';
const withHeader = (svg) => svg.replace('>', `>${header}`);

fs.writeFileSync(path.join(DIR, 'icon.svg'), `${withHeader(I.toSvgString('full', 'normal'))}\n`);
fs.writeFileSync(path.join(DIR, 'icon-small.svg'), `${withHeader(I.toSvgString('small', 'normal'))}\n`);

const out = path.join(DIR, 'icons');
fs.mkdirSync(out, { recursive: true });
let n = 0;
await withRenderer(async (render) => {
  for (const state of Object.keys(I.STATES)) {
    for (const size of [16, 20, 24, 32]) {
      fs.writeFileSync(path.join(out, `call-${state}-${size}.png`), await render(I.toSvgString(I.variantFor(size), state, { size }), size));
      n++;
    }
  }
});
console.log(`icon.svg, icon-small.svg et ${n} PNG écrits dans modules/quick-call/`);
