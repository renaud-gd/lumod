/*!
 * Lumod — tests unitaires : logos (Lumod et bouton d'appel), géométrie mesurée et fichiers générés.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readPng } from '../../tools/png.mjs';
import { logoSvg, DISK } from '../../tools/logo.mjs';
import '../../extension/modules/quick-call/content/call-icon.js';

const I = globalThis.__lumodQC.CALL_ICON;
const ext = (p) => new URL(`../../extension/${p}`, import.meta.url);

test('bouton d\'appel : dessin simplifié sous 22 px, complet au-delà', () => {
  assert.equal(I.variantFor(15.3), 'small');
  assert.equal(I.variantFor(21.5), 'small');
  assert.equal(I.variantFor(22), 'full');
  assert.ok(I.GEOMETRY.small.glyph.stroke > I.GEOMETRY.full.glyph.stroke, 'combiné épaissi en petite taille');
});

test('même disque et même pastille que le logo Lumod (géométrie mesurée, copie à jour)', () => {
  assert.deepEqual(I.GEOMETRY.full.disk, DISK);
  execFileSync(process.execPath, [new URL('../../tools/sync-call-geometry.mjs', import.meta.url).pathname, '--check']);
});

test('couleurs fixes des logos fournis (jamais celles de la page) et quatre états', () => {
  assert.deepEqual(Object.keys(I.STATES), ['normal', 'hover', 'disabled', 'calling']);
  assert.equal(I.STATES.normal.disk, '#0f798c');
  assert.equal(I.STATES.normal.dot, '#44d59e');
  assert.equal(I.STATES.calling.disk, '#44d59e');
  assert.ok(!/var\(--lumod-accent/.test(I.CSS));
});

test('fichiers SVG générés à jour, sans fond', () => {
  const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/id="l[cm]\d+"|url\(#l[cm]\d+\w?\)/g, '').trim();
  assert.equal(strip(fs.readFileSync(ext('modules/quick-call/icon.svg'), 'utf8')), strip(I.toSvgString('full', 'normal')), 'node tools/make-call-icons.mjs');
  assert.equal(strip(fs.readFileSync(ext('icons/lumod.svg'), 'utf8')), strip(logoSvg('full', 'on')), 'node tools/make-icons.mjs');
  for (const f of ['icons/lumod.svg', 'icons/lumod-small.svg', 'icons/lumod-mono-white.svg', 'modules/quick-call/icon.svg', 'modules/quick-call/icon-small.svg']) {
    assert.ok(!/<rect(?![^>]*fill="#fff"\/><path[^>]*fill="#000")/.test(fs.readFileSync(ext(f), 'utf8').replace(/<mask[\s\S]*?<\/mask>/, '')), `${f} : aucun fond`);
  }
});

test('icônes PNG : coins transparents (aucun carré blanc), logo opaque au centre', () => {
  const files = [];
  for (const k of ['on', 'off', 'notice']) for (const s of [16, 32, 48, 128]) files.push(`icons/lumod-${k}-${s}.png`);
  for (const st of ['normal', 'hover', 'disabled', 'calling']) for (const s of [16, 20, 24, 32]) files.push(`modules/quick-call/icons/call-${st}-${s}.png`);
  for (const f of files) {
    const im = readPng(ext(f).pathname);
    const W = im.width - 1;
    for (const [x, y] of [[0, 0], [0, W], [W, W]]) assert.equal(im.px(x, y)[3], 0, `${f} : coin (${x},${y}) non transparent`);
    // Juste au-dessus de la pastille, hors du disque : transparent (pas de contour blanc hors du disque).
    assert.equal(im.px(Math.round(im.width * 0.62), 0)[3], 0, `${f} : bord haut non transparent`);
    assert.ok(im.px(Math.round(im.width / 2), Math.round(im.width * 0.72))[3] > 240, `${f} : disque attendu`);
  }
});
