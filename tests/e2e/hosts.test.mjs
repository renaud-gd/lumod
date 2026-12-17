/*!
 * Lumod — tests de bout en bout : hôtes OrthoADVANCE de config.txt (application, front1, front2), rechargement à chaud.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { prepareExtension, launch, waitMigrated } from './helpers.mjs';
import { startFakeOa } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
const APP = 'exemple.orthoadvance.com';
const F1 = 'exemple-front1.orthoadvance.com';
const F2 = 'exemple-front2.orthoadvance.com';
const OTHER = 'autre-front1.orthoadvance.com';
const THREE = `oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url = https://${F2}\n`;
let oa;
before(async () => { oa = await startFakeOa(); });
after(async () => { await oa?.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function session(config) {
  const ext = prepareExtension({ config });
  const s = await launch(ext, { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html#technical`);
  await waitMigrated(ctl);
  return { ...s, ext, ctl };
}
const buttons = (page) => page.evaluate(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length);
async function countOn(s, host, wait = 1500) {
  const p = await s.ctx.newPage();
  await p.goto(`https://${host}/numeros`);
  await p.waitForSelector('#t1');
  await sleep(wait);
  const n = await buttons(p);
  await p.close();
  return n;
}

test('trois hôtes configurés : Appel rapide sur l\'application, front1 et front2 ; rien sur un hôte non configuré ni ailleurs', async () => {
  const s = await session(THREE);
  try {
    // Liste finale des scripts (Lumod peut les réenregistrer pendant le démarrage) : relue jusqu'à stabilité.
    let matches;
    for (let i = 0; i < 40 && !(matches?.length === 3); i++) {
      matches = await s.ctl.evaluate(() => chrome.scripting.getRegisteredContentScripts().then((x) => x.find((c) => c.id === 'lumod:quick-call:main')?.matches));
      if (!(matches?.length === 3)) await sleep(150);
    }
    assert.deepEqual(matches.sort(), [`https://${APP}/*`, `https://${F1}/*`, `https://${F2}/*`].sort());
    for (const h of [APP, F1, F2]) assert.equal(await countOn(s, h), 3, h);
    assert.equal(await countOn(s, OTHER), 0, 'hôte orthoadvance.com non configuré');
    assert.equal(await countOn(s, 'site-quelconque.test'), 0, 'autre domaine');
  } finally {
    await s.close();
  }
});

test('oa_front2_url vide : aucune erreur, front2 simplement inactif', async () => {
  const s = await session(`oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url =\n`);
  try {
    await s.ctl.getByText('Lue', { exact: true }).first().waitFor();
    assert.equal(await s.ctl.locator('.problems').count(), 0);
    assert.equal(await countOn(s, F1), 3);
    assert.equal(await countOn(s, F2), 0);
  } finally {
    await s.close();
  }
});

test('options : liste des hôtes détectés avec leur état (valide, invalide, absent)', async () => {
  const s = await session(`oa_url = https://${APP}\noa_front_url = http://${F1}, https://${F1}\n`);
  try {
    const list = s.ctl.locator('#panel-technical .hosts__list');
    await list.waitFor();
    const rows = await list.locator('li').allTextContents();
    assert.equal(rows.length, 4);
    assert.match(rows[0], /Valide.*oa_url.*exemple\.orthoadvance\.com/);
    assert.match(rows[1], /Invalide.*oa_front_url.*http:\/\/exemple-front1.*https:\/\//);
    assert.match(rows[2], /Valide.*oa_front_url.*exemple-front1/);
    assert.match(rows[3], /Absent.*oa_front2_url/);
    // Popup : rien de technique (ni liste des hôtes, ni diagnostic) ; seulement un avertissement si config.txt a une erreur.
    const pop = await s.ctx.newPage();
    await pop.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop.locator('#status[data-state="active"]').waitFor({ state: 'attached' }); // 4.0.0 : état « actif » masqué (l'interrupteur le dit déjà)
    assert.equal(await pop.locator('.hosts, .pop-hosts, .pop-diag').count(), 0);
    assert.equal(await pop.getByText(/Hôtes OrthoADVANCE|diagnostic/i).count(), 0);
    assert.equal(await pop.locator('#banners .banner').count(), 0, 'modules prêts : aucun avertissement');
  } finally {
    await s.close();
  }
});

test('modifier config.txt puis « Recharger la configuration » : appliqué partout, onglets déjà ouverts compris', async () => {
  const s = await session(`oa_url = https://${APP}\n`);
  try {
    const appTab = await s.ctx.newPage();
    await appTab.goto(`https://${APP}/numeros`);
    await appTab.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length === 3);
    const f1Tab = await s.ctx.newPage();
    await f1Tab.goto(`https://${F1}/numeros`);
    await sleep(1200);
    assert.equal(await buttons(f1Tab), 0, 'front1 pas encore configuré');

    // Ajout de front1, sans réinstaller ni recharger l'onglet.
    fs.writeFileSync(path.join(s.ext, 'config.txt'), `oa_url = https://${APP}\noa_front_url = https://${F1}\n`);
    await s.ctl.getByRole('button', { name: 'Recharger la configuration' }).first().click();
    await f1Tab.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length === 3, null, { timeout: 8000 });

    // Retrait de l'application : ses boutons disparaissent de l'onglet ouvert.
    fs.writeFileSync(path.join(s.ext, 'config.txt'), `oa_front_url = https://${F1}\n`);
    await s.ctl.getByRole('button', { name: 'Recharger la configuration' }).first().click();
    await appTab.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"]').length === 0, null, { timeout: 8000 });
    // front1 reste actif (les boutons sont reconstruits après le rechargement).
    await f1Tab.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length === 3, null, { timeout: 8000 });
  } finally {
    await s.close();
  }
});

test('config.txt n\'est pas lisible depuis une page web', async () => {
  const s = await session(THREE);
  try {
    const p = await s.ctx.newPage();
    await p.goto(`https://${APP}/numeros`);
    const r = await p.evaluate((id) => fetch(`chrome-extension://${id}/config.txt`).then((x) => `lu:${x.status}`, () => 'refusé'), ID);
    assert.equal(r, 'refusé');
  } finally {
    await s.close();
  }
});
