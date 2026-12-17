/*!
 * Lumod — tests de bout en bout du socle : chargement, identifiant, migration réelle, config.txt, liens, scripts.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { prepareExtension, originalExtension, launch, swWaitFor, storeSet, waitMigrated, waitUntil } from './helpers.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';

const linkRules = () => chrome.declarativeNetRequest.getDynamicRules().then((r) => (r.length ? r : null));
const scripts = () => chrome.scripting.getRegisteredContentScripts();
const configCache = () => chrome.storage.session.get('lumod.config').then((x) => x['lumod.config'] || null);

test('chargement : identifiant inchangé, règle de lien installée, script Appel rapide enregistré', async () => {
  const ext = prepareExtension();
  const { sw, extensionId, close } = await launch(ext);
  try {
    assert.equal(extensionId, ID);
    const rules = await swWaitFor(sw, linkRules);
    assert.deepEqual(rules.map((r) => r.id), [1000]);
    assert.equal(rules[0].action.redirect.regexSubstitution, `chrome-extension://${ID}/modules/caller-file/lookup.html?\\1`);
    const cs = await swWaitFor(sw, async () => { const s = await chrome.scripting.getRegisteredContentScripts(); return s.length === 4 ? s : null; });
    // Scripts enregistrés pour les seuls hôtes du cabinet (l'application et ses deux interfaces déduites), pas pour tout *.orthoadvance.com.
    assert.deepEqual(cs.map((c) => [c.id, c.matches, c.allFrames]).sort(), [
      ['lumod:clinical-alerts:banner', ['https://exemple-app.orthoadvance.com/*', 'https://exemple-front1.orthoadvance.com/*', 'https://exemple-front2.orthoadvance.com/*'], true],
      ['lumod:file-shortcuts:keys', ['https://exemple-app.orthoadvance.com/*', 'https://exemple-front1.orthoadvance.com/*', 'https://exemple-front2.orthoadvance.com/*'], false],
      ['lumod:patient-copy:button', ['https://exemple-app.orthoadvance.com/*', 'https://exemple-front1.orthoadvance.com/*', 'https://exemple-front2.orthoadvance.com/*'], true],
      ['lumod:quick-call:main', ['https://exemple-app.orthoadvance.com/*', 'https://exemple-front1.orthoadvance.com/*', 'https://exemple-front2.orthoadvance.com/*'], true],
    ]);
    // Cache de session : l'état et la liste des hôtes validés, rien d'autre.
    const cfg = await swWaitFor(sw, configCache);
    assert.deepEqual(Object.keys(cfg).sort(), ['hosts', 'readAt', 'source', 'state']);
    assert.equal(cfg.source, 'file', 'config.txt de secours (aucune adresse enregistrée dans Chrome)');
    assert.equal(cfg.state, 'ok');
    assert.deepEqual(cfg.hosts, ['exemple-app.orthoadvance.com', 'exemple-front1.orthoadvance.com', 'exemple-front2.orthoadvance.com']);
  } finally {
    await close();
  }
});

test('migration réelle : réglages de Fiche appelant 1.6.1 conservés après passage à Lumod (même identifiant)', async () => {
  const fa = originalExtension('fiche-appelant-v1.6.1.zip');
  const first = await launch(fa);
  const profile = first.userDataDir;
  try {
    assert.equal(first.extensionId, ID);
    // Réglages enregistrés depuis la page d'options de Fiche appelant 1.6.1, comme le ferait l'utilisateur.
    const page = await first.ctx.newPage();
    await page.goto(`chrome-extension://${ID}/options.html`);
    await page.evaluate(() => chrome.storage.local.set({ openDirect: false, openIn: 'new', theme: 'dark', notifyOa: true, internalNumber: '101', baseUrl: 'https://exemple-app.orthoadvance.com' }));
    await waitUntil(page, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.id === 1)));
  } finally {
    await first.close();
  }
  // Même profil, nouveau dossier (Lumod) : Chrome garde le stockage, Lumod migre au démarrage.
  const ext = prepareExtension();
  const second = await launch(ext, { userDataDir: profile });
  try {
    assert.equal(second.extensionId, ID);
    // Lecture depuis une page de Lumod (le service worker de l'ancien profil peut redémarrer pendant la mise à jour).
    const page = await second.ctx.newPage();
    await page.goto(`chrome-extension://${ID}/pages/options.html`);
    await waitMigrated(page);
    const all = await page.evaluate(() => chrome.storage.local.get(null));
    const synced = await page.evaluate(() => chrome.storage.sync.get(null));
    // Réglages communs synchronisés ; numéro de poste propre au poste (jamais synchronisé).
    assert.deepEqual(synced['mod.caller-file'], { openDirect: false, openIn: 'new', notifyOa: true });
    assert.deepEqual(all['device.mod.caller-file'], { internalNumber: '101' });
    assert.equal(synced.core.theme, 'dark');
    assert.deepEqual(all.legacy, { 'caller-file': { baseUrl: 'https://exemple-app.orthoadvance.com' } });
    for (const k of ['openDirect', 'openIn', 'theme', 'notifyOa', 'internalNumber', 'baseUrl', 'core', 'mod.caller-file']) assert.equal(k in all, false, k);
    assert.equal(JSON.stringify(synced).includes('101'), false, 'numéro de poste absent du stockage synchronisé');
  } finally {
    await second.close();
  }
});

test('ancienne règle n° 1 de Fiche appelant : remplacée par la règle de Lumod', async () => {
  const { ctx, close } = await launch(prepareExtension());
  try {
    const page = await ctx.newPage();
    await page.goto(`chrome-extension://${ID}/pages/options.html`);
    await waitUntil(page, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.id === 1000)));
    await page.evaluate((id) => chrome.declarativeNetRequest.updateDynamicRules({
      addRules: [{ id: 1, priority: 1, action: { type: 'redirect', redirect: { regexSubstitution: `chrome-extension://${id}/lookup.html?\\1` } }, condition: { regexFilter: '^https?://ancien-lien\\.test/\\?(.*)$', resourceTypes: ['main_frame'] } }],
    }), ID);
    await page.evaluate(() => chrome.runtime.sendMessage({ type: 'core:reload-config' }));
    await waitUntil(page, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.length === 1 && r[0].id === 1000));
  } finally {
    await close();
  }
});

test('config.txt absent : tous les modules qui agissent dans OrthoADVANCE en pause (icône avec pastille), aucun script', async () => {
  const ext = prepareExtension({ config: null });
  const { sw, close } = await launch(ext);
  try {
    const cfg = await swWaitFor(sw, configCache);
    assert.equal(cfg.state, 'missing');
    assert.deepEqual(cfg.hosts, []);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal((await sw.evaluate(scripts)).length, 0, 'aucun script de contenu sans hôte configuré');
    // La règle de lien reste installée : la page du module expliquera la pause.
    await swWaitFor(sw, linkRules);
    const title = await swWaitFor(sw, () => chrome.action.getTitle({}).then((t) => (t !== 'Lumod' ? t : null)));
    assert.match(title, /configuration/i);
  } finally {
    await close();
  }
});

test('config.txt invalide puis corrigé : relu à chaud sans recharger l\'extension', async () => {
  const ext = prepareExtension({ config: 'oa_url = http://exemple-app.orthoadvance.com\n' });
  const { sw, close } = await launch(ext);
  try {
    const cfg = await swWaitFor(sw, configCache);
    assert.equal(cfg.state, 'invalid');
    assert.deepEqual(cfg.hosts, []);
    fs.writeFileSync(path.join(ext, 'config.txt'), 'oa_url = https://exemple-app.orthoadvance.com\n');
    // Même lecture que le bouton « Recharger la configuration » : fetch sans cache du fichier du dossier.
    const fresh = await sw.evaluate(() => fetch(chrome.runtime.getURL('config.txt'), { cache: 'no-store' }).then((r) => r.text()));
    assert.match(fresh, /^oa_url = https:/);
  } finally {
    await close();
  }
});

test('interrupteurs : Lumod ou Appel rapide éteint = aucun script enregistré', async () => {
  const ext = prepareExtension();
  const { sw, close } = await launch(ext);
  try {
    await swWaitFor(sw, async () => { const s = await chrome.scripting.getRegisteredContentScripts(); return s.length === 4 ? s : null; });
    await storeSet(sw, { core: { enabled: false } });
    await swWaitFor(sw, async () => ((await chrome.scripting.getRegisteredContentScripts()).length === 0 ? true : null));
    await swWaitFor(sw, () => chrome.action.getTitle({}).then((t) => (t === 'Lumod est désactivé' ? t : null)));
    await storeSet(sw, { core: { enabled: true }, 'mod.quick-call': { enabled: false } });
    await new Promise((r) => setTimeout(r, 600));
    assert.deepEqual((await sw.evaluate(scripts)).map((c) => c.id).sort(), ['lumod:clinical-alerts:banner', 'lumod:file-shortcuts:keys', 'lumod:patient-copy:button'], 'plus de script Appel rapide');
    await storeSet(sw, { 'mod.quick-call': { enabled: true } });
    await swWaitFor(sw, async () => ((await chrome.scripting.getRegisteredContentScripts()).length === 4 ? true : null));
  } finally {
    await close();
  }
});
