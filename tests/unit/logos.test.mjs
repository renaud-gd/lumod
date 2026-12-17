/*!
 * Lumod — tests unitaires : logos vectoriels (aucun bitmap, cadrage carré, fond transparent, fichiers à jour).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { LOGOS, MONO } from '../../tools/module-logos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXT = path.join(ROOT, 'extension');
const LOGOS_DIR = path.resolve(ROOT, '..', 'Logos');

const all = [
  ...Object.entries(LOGOS).flatMap(([k, L]) => [[`${k} couleur`, L.color()], ...(L.small ? [[`${k} réduit`, L.small()]] : [])]),
  ...Object.entries(MONO).map(([k, f]) => [`${k} mono`, f()]),
];

test('logos : vectoriels purs (aucune image, aucun base64, aucun lien externe), cadrage carré', () => {
  for (const [name, svg] of all) {
    assert.ok(!/<image|base64|href="http|xlink:href|<script|<foreignObject/i.test(svg), `${name} : contenu interdit`);
    const [, , , w, h] = svg.match(/viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/);
    assert.equal(w, h, `${name} : viewBox carrée`);
    assert.match(svg, /© 2026 Renaud Godefroid/);
  }
});

test('logos : fond transparent (aucun rectangle de fond peint) ; mono = currentColor uniquement', () => {
  for (const [name, svg] of all) {
    const painted = svg.replace(/<(mask|clipPath)[\s\S]*?<\/\1>/g, '');
    assert.ok(!/<rect[^>]*width="(1024|24)"[^>]*fill="#(fff|ffffff)"/i.test(painted), `${name} : fond peint`);
    if (name.endsWith('mono')) assert.ok(!/fill="#[0-9a-f]{3,6}"/i.test(painted.replace(/<defs>[\s\S]*<\/defs>/, '')), `${name} : couleur fixe`);
  }
});

test('extension : icônes de modules et icône Copier à jour avec la source', () => {
  const read = (f) => fs.readFileSync(path.join(EXT, f), 'utf8').trim();
  assert.equal(read('modules/caller-file/icon.svg'), LOGOS.appelant.color());
  assert.equal(read('modules/caller-file/icon-small.svg'), LOGOS.appelant.small());
  assert.equal(read('modules/clinical-alerts/icon.svg'), LOGOS.vigilance.color());
  assert.equal(read('modules/patient-copy/icon.svg'), LOGOS.copier.color());
  assert.equal(read('modules/clinical-alerts/icon-small.svg'), LOGOS.vigilance.small());
  assert.ok(read('modules/patient-copy/copy-icon.js').includes(JSON.stringify(MONO.copier())), 'copy-icon.js régénéré (npm run logos)');
});

test('Logos/originaux : copies intactes des PNG d\'origine', { skip: !fs.existsSync(path.join(LOGOS_DIR, 'originaux')) }, () => {
  const sum = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  for (const n of ['logo-appel', 'logo-appelant', 'logo-copier', 'logo-source', 'logo-vigilance']) {
    const src = path.join(LOGOS_DIR, `${n}.png`);
    if (fs.existsSync(src)) assert.equal(sum(path.join(LOGOS_DIR, 'originaux', `${n}.png`)), sum(src), n);
  }
});
