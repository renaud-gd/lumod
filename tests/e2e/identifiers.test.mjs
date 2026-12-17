/*!
 * Lumod — tests de bout en bout : Appel rapide ignore les numéros d'entreprise, de TVA, NISS et INAMI (numéros fictifs).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareExtension, launch, waitUntil } from './helpers.mjs';
import { startFakeOa, APP } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
let oa; let s;
before(async () => {
  oa = await startFakeOa();
  s = await launch(prepareExtension(), { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitUntil(ctl, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.some((c) => c.id === 'lumod:quick-call:main')));
});
after(async () => { await s?.close(); await oa?.close(); });

test('numéros d\'entreprise (BCE/KBO, TVA), NISS et INAMI : aucun bouton ; vrais numéros à côté : bouton', async () => {
  const page = await s.ctx.newPage();
  await page.goto(`https://${APP}/identifiants`);
  await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length >= 5, null, { timeout: 8000 });
  await new Promise((r) => setTimeout(r, 800)); // laisse finir l'analyse de toute la page
  const found = await page.evaluate(() => [...document.querySelectorAll('span[data-lumod="quick-call"][data-number]')].map((e) => e.dataset.number));
  assert.deepEqual(found.sort(), ['+3220000003', '+32470000002', '+32470000004', '+32470000005', '+32470000006'].sort());
});

test('OrthoADVANCE bêta : rien à côté du bouton « Appeler » d\'OrthoADVANCE ; numéro dans un lien d\'appel → bouton juste après le lien, pas dedans', async () => {
  const page = await s.ctx.newPage();
  await page.goto(`https://${APP}/fiche?v=2&phone=1`);
  await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length >= 1, null, { timeout: 8000 });
  await new Promise((r) => setTimeout(r, 800));
  const info = await page.evaluate(() => {
    const all = [...document.querySelectorAll('span[data-lumod="quick-call"][data-number]')];
    const b = document.querySelector('#coords span[data-lumod="quick-call"]');
    return { count: all.length, inActions: document.querySelectorAll('#actions span[data-lumod="quick-call"]').length, insideLink: !!b?.closest('a'), afterLink: b?.previousElementSibling?.localName };
  });
  assert.deepEqual(info, { count: 1, inActions: 0, insideLink: false, afterLink: 'a' });
});
