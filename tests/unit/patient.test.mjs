/*!
 * Lumod — tests unitaires : lecture du nom et de la date de naissance du bandeau patient (données fictives).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/core/content/oa-page.js';
import '../../extension/modules/patient-copy/copy-button.js';

const OA = globalThis.LumodOA;
const COPY = globalThis.LumodCopy;

test('date de naissance : seulement entre parenthèses, toujours JJ/MM/AAAA, jamais l\'âge', () => {
  const cases = {
    '39 ans et 9 mois (9 Janvier 1985)': '09/01/1985',
    '53 ans (12 Novembre 1972)': '12/11/1972',
    '8 mois (1er Août 2026)': '01/08/2026',
    '12 jours (3 aout 2026)': '03/08/2026',
    '2 ans (25 Décembre 2023)': '25/12/2023',
    '2 ans (25 Decembre 2023)': '25/12/2023',
    '10 ans (5 FÉVRIER 2016)': '05/02/2016',
    '7 ans (14/03/2019)': '14/03/2019',
    '7 ans (2019-03-14)': '14/03/2019',
    '  6 semaines   ( 9   mars   2026 ) ': '09/03/2026',
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(OA.birthDateFrom(text), want, text);
  for (const bad of ['39 ans', '30 ans (30 Février 1996)', '30 ans (31 Avril 1996)', '30 ans (12 Brumaire 1996)', '30 ans', '(9 Janvier 1985) (10 Janvier 1985)', '30 ans (inconnue)', '']) {
    assert.equal(OA.birthDateFrom(bad), null, bad);
  }
});

test('nom : civilité retirée, prénoms composés, particules, accents conservés', () => {
  const cases = {
    'Mme Alice EXEMPLE': 'Alice EXEMPLE',
    'M. Paul TEST': 'Paul TEST',
    'M Paul TEST': 'Paul TEST',
    'Mlle Zoé EXEMPLE': 'Zoé EXEMPLE',
    'Dr Marc TEST': 'Marc TEST',
    'Madame Marie-Ève DE EXEMPLE': 'Marie-Ève DE EXEMPLE',
    'Jean-Pierre VAN DEN TEST': 'Jean-Pierre VAN DEN TEST',
    'Léa Rose Anne D\'EXEMPLE': 'Léa Rose Anne D\'EXEMPLE',
    '  Mme   Alice    EXEMPLE  ': 'Alice EXEMPLE',
    'Mme Alice De Exemple': 'Alice De Exemple',
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(OA.cleanName(text), want, text);
  for (const bad of ['', 'Mme', 'EXEMPLE', 'Mme Alice', 'Alice EXEMPLE 123', 'Patient (archivé) TEST', 'x'.repeat(130) + ' Y']) assert.equal(OA.cleanName(bad), null, bad);
});

test('actions du bouton : combinaisons et texte copié', () => {
  assert.equal(COPY.comboOf({ shiftKey: false, ctrlKey: false, metaKey: false }), 'click');
  assert.equal(COPY.comboOf({ shiftKey: true }), 'shift');
  assert.equal(COPY.comboOf({ shiftKey: true, ctrlKey: true }), 'ctrlShift');
  assert.equal(COPY.comboOf({ shiftKey: true, metaKey: true }), 'ctrlShift', 'Cmd équivaut à Ctrl');
  assert.equal(COPY.comboOf({ altKey: true, shiftKey: true }), 'shift', 'Alt ignoré');
  const data = { name: 'Exemple Alice', nameWithDate: 'EXEMPLE Alice', birth: '09/01/1985' };
  assert.equal(COPY.textFor('name', data), 'Exemple Alice');
  assert.equal(COPY.textFor('date', data), '09/01/1985');
  assert.equal(COPY.textFor('both', data), 'EXEMPLE Alice - 09/01/1985');
  assert.equal(COPY.textFor('date', { ...data, birth: null }), null, 'date illisible : rien');
  assert.equal(COPY.textFor('both', { ...data, birth: null }), null);
  assert.equal(COPY.textFor('name', { name: null, nameWithDate: null, birth: '09/01/1985' }), null, 'nom illisible : rien');
});

test('3.2.1 : nom copié « Nom Prénom » seul, « NOM Prénom » avec la date ; noms composés et particules', () => {
  const forms = (t) => { const p = OA.splitName(OA.cleanName(t)); return p && OA.copyNames(p); };
  const cases = {
    'Mme Alice EXEMPLE': ['Exemple Alice', 'EXEMPLE Alice'],
    'Anne-Marie DUPONT-DURAND': ['Dupont-Durand Anne-Marie', 'DUPONT-DURAND Anne-Marie'],
    'Jean-Pierre VAN DEN TEST': ['Van Den Test Jean-Pierre', 'VAN DEN TEST Jean-Pierre'],
    'Léa Rose Anne D\'EXEMPLE': ['D\'Exemple Léa Rose Anne', 'D\'EXEMPLE Léa Rose Anne'],
    'Tom O’TEST': ['O’Test Tom', 'O’TEST Tom'],
    'Émile ÉTÉ': ['Été Émile', 'ÉTÉ Émile'],
    'Léa de la TOUR': ['De La Tour Léa', 'DE LA TOUR Léa'],
  };
  for (const [text, [name, nameWithDate]] of Object.entries(cases)) assert.deepEqual(forms(text), { name, nameWithDate }, text);
  // Séparation incertaine : pas d'inversion.
  for (const t of ['Alice De Exemple', 'alice exemple', 'ALICE EXEMPLE', 'Léa DE la TOUR']) assert.equal(OA.splitName(t), null, t);
});
