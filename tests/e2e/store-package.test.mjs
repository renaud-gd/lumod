/*!
 * Lumod — tests de bout en bout sur le paquet du Chrome Web Store dézippé (données et adresses fictives).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le zip est recréé par tools/package.mjs, puis dézippé : c'est exactement ce qui part sur le Store
// (seule la clé de test est ajoutée au manifeste de la copie, pour un identifiant fixe).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, prepareExtension, launch, unzipTo, addTestKey, storeGet, storeSet, waitMigrated, waitUntil } from './helpers.mjs';
import { TEST_ID as ID } from './test-key.mjs';
import { startFakeOa, APP } from './fake-oa.mjs';
import { cmpVersion, publishedVersions } from '../../tools/check-store.mjs';

const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
const ZIP = path.resolve(ROOT, '..', 'livraison', `Lumod-${version}-chrome-web-store.zip`);
let oa;
let pkg; // dossier du zip dézippé
before(async () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'package.mjs'), '--comparer'], { stdio: 'pipe' });
  pkg = unzipTo(ZIP, 'lumod-store-');
  oa = await startFakeOa();
});
after(async () => { await oa?.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Erreurs de page et de console des pages de Lumod (aucune n'est attendue). */
function watchErrors(ctx) {
  const errors = [];
  const track = (p) => {
    p.on('pageerror', (e) => errors.push(`${p.url()} : ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${p.url()} : ${m.text()}`); });
  };
  ctx.pages().forEach(track);
  ctx.on('page', track);
  return errors;
}

test('paquet du Store : manifest.json à la racine, sans « key », sans config.txt ni fichier caché', () => {
  const m = JSON.parse(fs.readFileSync(path.join(pkg, 'manifest.json'), 'utf8'));
  assert.equal(m.version, version);
  assert.equal('key' in m, false);
  const list = execFileSync('unzip', ['-Z1', ZIP], { encoding: 'utf8' }).trim().split('\n');
  assert.ok(list.includes('manifest.json'));
  assert.ok(!list.some((f) => /(^|\/)(config\.txt|\.[^/]+)$/.test(f) || /^(tests?|tools|node_modules)\//.test(f)), list.join('\n'));
});

test('première installation : configuration, boutons sur l\'hôte configuré et nulle part ailleurs, recherche, aucune erreur, aucun texte manquant', async () => {
  const s = await launch(prepareExtension({ from: pkg, config: null }), { args: oa.chromeArgs });
  const errors = watchErrors(s.ctx);
  try {
    // La page de configuration s'ouvre d'elle-même (après l'attente de la synchronisation).
    let page;
    for (const end = Date.now() + 20000; !page && Date.now() < end; await sleep(200)) page = s.ctx.pages().find((p) => p.url().includes('/pages/options.html#general'));
    assert.ok(page, 'options ouvertes à la première installation');
    await page.getByText('Configurer Lumod').waitFor();
    // 4.0.0 : une seule adresse, n'importe quelle page du cabinet.
    await page.locator('#cfg-ed-simple').fill(`https://${APP}/ang/#!/home`);
    await page.getByText('Reconnu : serveur').waitFor();
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await page.getByText('C\'est fait : Lumod est configuré.').waitFor();
    assert.equal(await page.evaluate(() => chrome.storage.sync.get('lumod.configText').then((x) => /oa_url = https:\/\/exemple-app/.test(x['lumod.configText']))), true);
    // Aucun texte manquant dans les pages de Lumod.
    for (const p of ['pages/options.html', 'pages/popup.html', 'pages/legal.html']) {
      await page.goto(`chrome-extension://${ID}/${p}`);
      await page.waitForLoadState('load');
      await sleep(300);
      const body = await page.evaluate(() => document.body.innerText);
      assert.ok(!/__MSG_|undefined/.test(body), `${p} : texte manquant`);
      assert.ok(body.trim().length > 20, `${p} : page vide`);
    }
    // Boutons d'appel sur l'hôte configuré.
    await waitUntil(page, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.length === 4));
    const oaPage = await s.ctx.newPage();
    await oaPage.goto(`https://${APP}/numeros`);
    await oaPage.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length >= 3, null, { timeout: 8000 });
    // Rien ailleurs.
    const other = await s.ctx.newPage();
    await other.goto('https://site-quelconque.test/numeros');
    await other.waitForSelector('#t1');
    await sleep(1200);
    assert.equal(await other.locator('[data-lumod]').count(), 0);
    // Lien du softphone : page de recherche de Lumod, dossier trouvé.
    const call = await s.ctx.newPage();
    const logs = [];
    call.on('console', (m) => logs.push(m.text()));
    await call.goto('https://appelant.lumod/?phone=%2B32470000001').catch(() => {});
    await call.waitForSelector('.title, #profile', { timeout: 10000 });
    // 3.1.2 : numéro reçu écrit dans la console seulement en mode débogage (désactivé ici).
    assert.ok(!logs.some((l) => l.includes('470000001')), logs.join('\n'));
    assert.deepEqual(errors, []);
  } finally {
    await s.close();
  }
});

test('mise à jour depuis la version précédente : réglages repris, passés dans la synchronisation, numéro de poste gardé sur le poste', async () => {
  // Version précédente : la dernière de publiees/ plus ancienne que celle-ci, sinon Lumod 3.1.0 (installation depuis un dossier).
  const prev = publishedVersions().filter((v) => cmpVersion(v, version) < 0).pop();
  const prevZip = prev ? path.join(ROOT, 'publiees', prev, `Lumod-${prev}-chrome-web-store.zip`) : path.resolve(ROOT, '..', 'livraison', 'Lumod-3.1.0.zip');
  let prevDir = unzipTo(prevZip, 'lumod-prev-');
  if (fs.existsSync(path.join(prevDir, 'Lumod', 'manifest.json'))) prevDir = path.join(prevDir, 'Lumod');
  fs.writeFileSync(path.join(prevDir, 'config.txt'), `oa_url = https://${APP}\n`);
  addTestKey(prevDir);
  const first = await launch(prevDir);
  const profile = first.userDataDir;
  try {
    assert.equal(first.extensionId, ID);
    const page = await first.ctx.newPage();
    await page.goto(`chrome-extension://${ID}/pages/options.html`);
    // Attendre la fin des migrations de la version précédente : elles écrivent les réglages et écraseraient ceux du test.
    if (prev) await waitMigrated(page);
    else await waitUntil(page, () => chrome.storage.local.get('schemaVersion').then((a) => a.schemaVersion === 2));
    // Réglages tels que la version précédente les enregistre.
    if (prev) await storeSet(page, { core: { theme: 'dark', debug: true }, 'mod.caller-file': { notifyOa: true, internalNumber: '101' } });
    else await page.evaluate(() => chrome.storage.local.set({ core: { enabled: true, theme: 'dark', debug: true }, 'mod.caller-file': { notifyOa: true, internalNumber: '101' }, 'quick-call.history': [{ e164: '+32470000000', at: 1 }] }));
  } finally {
    await first.close();
  }
  const second = await launch(prepareExtension({ from: pkg, config: null }), { userDataDir: profile });
  try {
    assert.equal(second.extensionId, ID);
    const page = await second.ctx.newPage();
    await page.goto(`chrome-extension://${ID}/pages/options.html`);
    await waitMigrated(page);
    const got = await storeGet(page, ['core', 'mod.caller-file', 'quick-call.history']);
    assert.equal(got.core.theme, 'dark');
    assert.equal(got.core.debug, true);
    assert.equal(got['mod.caller-file'].notifyOa, true);
    assert.equal(got['mod.caller-file'].internalNumber, '101');
    const synced = await page.evaluate(() => chrome.storage.sync.get(null));
    assert.equal(synced.core.theme, 'dark');
    assert.equal(JSON.stringify(synced).includes('"101"'), false, 'numéro de poste jamais synchronisé');
    assert.equal('debug' in synced.core, false, 'mode débogage jamais synchronisé');
    // La nouvelle version tourne vraiment : elle répond et sa règle du softphone est en place.
    assert.equal((await page.evaluate(() => chrome.runtime.sendMessage({ type: 'core:status' }))).core.theme, 'dark');
    await waitUntil(page, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.length === 1 && r[0].id === 1000));
    if (!prev) assert.deepEqual(got['quick-call.history'], [{ e164: '+32470000000', at: 1 }], 'historique conservé sur le poste');
  } finally {
    await second.close();
  }
});
