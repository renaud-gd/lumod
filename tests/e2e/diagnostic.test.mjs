/*!
 * Lumod — tests de bout en bout : diagnostic anonymisé (aucun texte lisible de la page, aucun nom de domaine).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareExtension, launch } from './helpers.mjs';
import { startFakeOa } from './fake-oa.mjs';
import { anonymize, anonymizeUrl } from '../../extension/core/diagnostic.js';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
const APP = 'exemple-app.orthoadvance.com';
const F1 = 'exemple-front1.orthoadvance.com';
const F2 = 'exemple-front2.orthoadvance.com';
let oa; let s;
before(async () => {
  oa = await startFakeOa();
  s = await launch(prepareExtension({ config: `oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url = https://${F2}\n` }), { args: oa.chromeArgs });
  for (const h of [F1, F2]) await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `https://${h}` });
});
after(async () => { await s?.close(); await oa?.close(); });

// Mots reconnaissables des fixtures : aucun ne doit apparaître dans le diagnostic.
const SECRETS = ['Alice', 'EXEMPLE', 'Gaspard', 'TESTMAN', 'Allergie', 'latex', 'Diabète', 'Anticoagulant', 'Janvier', '1985', '1972', 'Novembre', 'exemple-front1', 'exemple-front2', 'exemple-app', 'orthoadvance.com', 'texte libre'];

async function diagFor(host, params) {
  const page = await s.ctx.newPage();
  await page.goto(`https://${host}/fiche?${new URLSearchParams(params)}`);
  await page.waitForSelector('[data-lumod-copy="fiche"]', { state: 'attached', timeout: 8000 }).catch(() => {});
  await page.evaluate(() => navigator.clipboard.writeText('—'));
  const opt = await s.ctx.newPage();
  await opt.goto(`chrome-extension://${ID}/pages/options.html#technical`);
  await opt.getByRole('button', { name: /Copier un diagnostic de la page/ }).click();
  await opt.getByText('Diagnostic copié dans le presse-papiers').waitFor();
  await page.bringToFront();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  await opt.close();
  await page.close();
  return text;
}

test('anonymisation : lettres → A/a, chiffres → 9, ponctuation et longueur gardées ; adresse réduite au type d\'hôte', () => {
  assert.equal(anonymize('Mme Alice EXEMPLE'), 'Aaa Aaaaa AAAAAAA');
  assert.equal(anonymize('39 ans et 9 mois (9 Janvier 1985)'), '99 aaa aa 9 aaaa (9 Aaaaaaa 9999)');
  assert.equal(anonymize('Éloïse Ñuñez-Ü'), 'Aaaaaa Aaaaa-A');
  assert.equal(anonymizeUrl('https://exemple-front1.orthoadvance.com/ang/#!/users/12345/profile', 'front1'), 'https://[front1]/ang/#!/users/9999/profile');
  assert.ok(!anonymizeUrl('https://exemple-front2.orthoadvance.com/patients/678?nom=Alice', 'front2').includes('Alice'));
});

test('diagnostic version 1 : structure du bandeau et des alertes, aucun texte lisible de la page', async () => {
  const text = await diagFor(F1, { v: '1', view: 'Clinique', prenom: 'Gaspard', nom: 'TESTMAN', alerts: 'Allergie latex|Diabète|Anticoagulant' });
  for (const w of SECRETS) assert.ok(!text.includes(w), `« ${w} » apparaît dans le diagnostic`);
  assert.match(text, /Version de Lumod : [3-9]\.\d+\.\d+/);
  assert.match(text, /Page : https:\/\/\[front1\]\/fiche\?/);
  assert.match(text, /Vue \(dernier mot du titre\) : Clinique/);
  assert.match(text, /oa_url = 1 valide\(s\) ; oa_front_url = 1 valide\(s\) ; oa_front2_url = 1 valide\(s\)/);
  for (const marker of ['#profile-top-bar', '#profile-top-bar-age', 'a.user-title', '<enumerate-value>', 'oa-user-profile-clinique-display-alerts', '.clinic-alerts', '.label.label-danger', '[élément ajouté par Lumod]']) {
    assert.ok(text.includes(marker.replace(/^a\./, '<a.')) || text.includes(marker), `repère attendu : ${marker}`);
  }
  assert.match(text, /« 99 aaa aa 9 aaaa \(9 Aaaaaaa 9999\) »/);
});

test('diagnostic version 2 (Pro2) : composants Angular et pastilles d\'alerte, toujours anonymes', async () => {
  const text = await diagFor(F2, { v: '2', civ: '', prenom: 'Gaspard', nom: 'TESTMAN', age: '53 ans (12 Novembre 1972)', alerts: 'Allergie latex' });
  for (const w of SECRETS) assert.ok(!text.includes(w), `« ${w} » apparaît dans le diagnostic`);
  assert.match(text, /\[front2\]/);
  assert.match(text, /Vue \(dernier mot du titre\) : Pro2/);
  for (const marker of ['<app-user-profile-bar>', '.profile-top-bar-infos', 'span.user-title', '<agi-enumerate-value>', 'span.age', '<app-user-edit-alertes>', '.bg-red-800.text-white']) {
    assert.ok(text.includes(marker.replace(/^span\./, '<span.')) || text.includes(marker), `repère attendu : ${marker}`);
  }
});
