/*!
 * Lumod — tests unitaires : écriture de config.txt par l'éditeur des options (adresses d'exemple uniquement).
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
import { rawValues, checkDraft, updateConfigText } from '../../extension/core/config-writer.js';
import { parseConfig, collectDeclarations } from '../../extension/core/config.js';
import { MODULES } from '../../extension/core/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TEMPLATE = fs.readFileSync(path.join(ROOT, 'extension', 'config.exemple.txt'), 'utf8');
const A = 'https://exemple-app.orthoadvance.com';
const F1 = 'https://exemple-front1.orthoadvance.com';
const F2 = 'https://exemple-front2.orthoadvance.com';
const parse = (text) => parseConfig(text, collectDeclarations(MODULES));

test('vérification : normalise, ignore les lignes vides, retire les doublons, signale chaque saisie fautive', () => {
  const r = checkDraft({ oa_url: [' HTTPS://Exemple-App.orthoadvance.com/ ', '', A], oa_front_url: ['http://exemple-front1.orthoadvance.com', F1], softphone_variable: ['$CALLINGNUMBER'] });
  assert.deepEqual(r.values.oa_url, [A]);
  assert.deepEqual(r.values.oa_front_url, [F1]);
  assert.deepEqual(r.errors, { oa_front_url: [{ index: 0, code: 'notHttps' }] });
  assert.equal(r.ok, false);
  assert.deepEqual(checkDraft({ oa_url: [''] }).errors.oa_url, [{ index: 0, code: 'empty' }], 'oa_url obligatoire');
  assert.equal(checkDraft({ oa_url: [A], softphone_variable: ['a b'] }).errors.softphone_variable[0].code, 'badVariable');
  assert.equal(checkDraft({ oa_url: [A], oa_callback_url: [`${A}/x`] }).values.oa_callback_url[0], `${A}/x?phone={numero}&internal_number={poste}`);
});

test('écriture : commentaires, ordre et autres lignes conservés ; seules les lignes modifiées changent', () => {
  const original = `# En-tête\n# oa_url : serveur\noa_url = ${A}\n\n# Front\noa_front_url_1 = ${F1}\noa_front_url_2 = https://autre-front1.orthoadvance.com\nreglage_inconnu = 1\nsoftphone_variable = XXXXXX\n`;
  const out = updateConfigText(original, { oa_url: [A], oa_front_url: [F1], oa_front2_url: [], softphone_variable: ['$CALLINGNUMBER'], oa_callback_url: [] });
  assert.equal(out, `# En-tête\n# oa_url : serveur\noa_url = ${A}\n\n# Front\noa_front_url = ${F1}\nreglage_inconnu = 1\nsoftphone_variable = $CALLINGNUMBER\n`);
});

test('écriture : réglage ajouté sous sa ligne d\'exemple en commentaire, sinon en fin de fichier avec un sous-titre', () => {
  const original = `oa_url = ${A}\n# oa_front2_url = https://exemple-front2.orthoadvance.com   (À VÉRIFIER)\nfin = 1\n`;
  const out = updateConfigText(original, { oa_url: [A], oa_front2_url: [F2], softphone_variable: ['$N'] });
  const lines = out.split('\n');
  assert.equal(lines[2], `oa_front2_url = ${F2}`, 'sous la ligne d\'exemple');
  assert.match(out, /#  Variable du softphone \(numéro de l'appelant\)\n# ─+\nsoftphone_variable = \$N\n$/);
});

test('écriture : fins de ligne Windows conservées, plusieurs adresses séparées par des virgules', () => {
  const out = updateConfigText(`# a\r\noa_url = ${A}\r\n`, { oa_url: [A, 'https://second-app.orthoadvance.com'] });
  assert.equal(out, `# a\r\noa_url = ${A}, https://second-app.orthoadvance.com\r\n`);
});

test('aller-retour : le texte écrit est relu à l\'identique par Lumod, sans erreur', () => {
  const draft = { oa_url: [A], oa_front_url: [F1, 'https://autre-front1.orthoadvance.com'], oa_front2_url: [F2], softphone_variable: ['$CALLINGNUMBER'], oa_callback_url: [] };
  const { values } = checkDraft(draft);
  for (const base of [TEMPLATE, '', `oa_url = http://faux\n`]) {
    const p = parse(updateConfigText(base, values));
    assert.deepEqual(p.problems.filter((x) => x.severity === 'error'), [], 'aucune erreur');
    assert.deepEqual(p.values.oa_url, [A]);
    assert.deepEqual(p.values.oa_front_url, draft.oa_front_url);
    assert.deepEqual(p.values.oa_front2_url, [F2]);
    assert.equal(p.values.softphone_variable, '$CALLINGNUMBER');
    assert.ok(p.derived.oa_callback_url, 'rappel retiré du fichier : de nouveau déduit');
  }
});

test('pré-remplissage : valeurs du fichier, fautives comprises, numérotées et répétées réunies', () => {
  const v = rawValues(`oa_url = "${A}"\noa_front_url_1 = ${F1}\noa_front_url = http://faux, ${F2}\n# oa_front2_url = ${F2}\nsoftphone_variable = XXXXXX\nsoftphone_variable = $N\n`);
  assert.deepEqual(v.oa_url, [A]);
  assert.deepEqual(v.oa_front_url, [F1, 'http://faux', F2]);
  assert.deepEqual(v.oa_front2_url, [], 'ligne en commentaire ignorée');
  assert.deepEqual(v.softphone_variable, ['$N'], 'dernière valeur, comme à la lecture');
});

test('sécurité : une saisie avec retour à la ligne ne peut pas ajouter de réglage', () => {
  const r = checkDraft({ oa_url: [`${A}\nsoftphone_variable = pirate`] });
  const out = updateConfigText('', r.values);
  assert.ok(!/softphone_variable/.test(out));
});

test('4.0.0 : détection des adresses à partir des onglets OrthoADVANCE ouverts', async () => {
  const { detectFromUrls } = await import('../../extension/core/config-writer.js');
  assert.equal(detectFromUrls([]), null);
  assert.equal(detectFromUrls(['https://www.orthoadvance.com/', 'http://exemple-front1.orthoadvance.com/', 'pas une adresse']), null);
  const d = detectFromUrls([
    'https://exemple-front1.orthoadvance.com/ang/#!/home', 'https://exemple-front2.orthoadvance.com/users/1/clinique',
    'https://autre-front1.orthoadvance.com/ang/', 'https://exemple-app.orthoadvance.com/users/recherche/;manage_users',
  ]);
  assert.equal(d.prefix, 'exemple');
  assert.deepEqual(d.values, {
    oa_url: ['https://exemple-app.orthoadvance.com'],
    oa_front_url: ['https://exemple-front1.orthoadvance.com'],
    oa_front2_url: ['https://exemple-front2.orthoadvance.com'],
  });
  assert.equal(detectFromUrls(['https://cabinet-du-parc-front1.orthoadvance.com/ang/']).prefix, 'cabinet-du-parc');
});

test('4.0.0 : une seule adresse suffit, les deux interfaces sont déduites', async () => {
  const { detectFromUrls } = await import('../../extension/core/config-writer.js');
  const p = parseConfig(`oa_url = ${A}\n`, collectDeclarations(MODULES));
  assert.deepEqual(p.values.oa_front_url, [F1]);
  assert.deepEqual(p.values.oa_front2_url, [F2]);
  assert.ok(p.derived.oa_front_url && p.derived.oa_front2_url);
  assert.deepEqual(p.hosts.map((x) => x.role).sort(), ['app', 'front1', 'front2']);
  // N'importe quelle page du cabinet suffit aussi (adresse collée dans les options).
  const d = detectFromUrls(['https://exemple-front2.orthoadvance.com/users/12/clinique']);
  assert.deepEqual(d.values, { oa_url: [A], oa_front_url: [F1], oa_front2_url: [F2] });
});
