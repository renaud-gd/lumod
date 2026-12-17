/*!
 * Lumod — tests de bout en bout des modules contre un faux OrthoADVANCE en HTTPS local (données fictives).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareExtension, launch, storeSet, storeGet, storePatch, waitMigrated, waitUntil } from './helpers.mjs';
import { startFakeOa, APP, FRONT } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
const NUM = { none: '+32470000000', one: '+32470000001', many: '+32470000002', login: '+32470000003', network: '+32470000004' };
let oa;

before(async () => { oa = await startFakeOa(); });
after(async () => { await oa?.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lance Chromium avec l'extension (configuration fictive) ; ouvre une page d'options pour piloter le stockage. */
async function session(opts = {}) {
  const ext = prepareExtension(opts);
  const s = await launch(ext, { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitMigrated(ctl);
  // Règle du lien installée au premier démarrage (elle persiste ensuite d'un démarrage à l'autre).
  await waitUntil(ctl, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.id === 1000)));
  // Ces tests lisent la page de chaque appel : un onglet par appel (la réutilisation a ses propres tests).
  await storeSet(ctl, { 'mod.caller-file': { reuseTab: 'new' } });
  s.ctl = ctl;
  s.ext = ext;
  s.set = (items) => storeSet(ctl, items);
  s.get = (keys) => storeGet(ctl, keys);
  s.waitScripts = (n) => waitUntil(ctl, (count) => chrome.scripting.getRegisteredContentScripts().then((x) => x.filter((c) => c.id.startsWith('lumod:quick-call')).length === count), n);
  return s;
}

/** Ouvre le lien du softphone et attend l'état final de la page de recherche (ou la fiche). */
async function openLink(s, url, settle = '.title, #profile') {
  const page = await s.ctx.newPage();
  await page.goto(url).catch(() => {});
  await page.waitForSelector(settle, { timeout: 10000 }).catch(async () => {
    console.log('openLink: état inattendu', url, '→', page.url(), JSON.stringify((await page.textContent('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)));
  });
  return page;
}

const quickButtons = (page) => page.evaluate(() => [...document.querySelectorAll('span[data-lumod="quick-call"][data-number]')].map((e) => e.dataset.number));

/* ───────────── Appel rapide ───────────── */

test('a) Appel rapide : boutons sur une page OrthoADVANCE ; historique enregistré au clic', async () => {
  const s = await session();
  try {
    await s.waitScripts(1);
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/numeros`);
    await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length >= 3, null, { timeout: 8000 });
    assert.deepEqual(await quickButtons(page), ['+32470000000', '+3220000000', '+3220000001']);
    // Clic : l'appel part (lien tel:) et le numéro entre dans l'historique local.
    await page.locator('span[data-lumod="quick-call"][data-number="+32470000000"]').click();
    await waitUntil(s.ctl, () => chrome.storage.local.get('quick-call.history').then((x) => x['quick-call.history']?.[0]?.e164 === '+32470000000'));
  } finally {
    await s.close();
  }
});

test('4.0.0 : numéro des coordonnées du patient — un seul bouton (dans les coordonnées) ; un autre numéro garde le sien', async () => {
  const s = await session();
  try {
    await s.waitScripts(1);
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/coordonnees`);
    await page.waitForFunction(() => document.querySelector('.user-coordonnees span[data-lumod="quick-call"]'), null, { timeout: 8000 });
    await page.waitForTimeout(500);
    assert.deepEqual((await quickButtons(page)).sort(), ['+32470000001', '+32470000002', '+32470000006'], 'une seule fois chaque numéro des coordonnées, et l\'autre numéro');
    assert.equal(await page.locator('.user-coordonnees span[data-lumod="quick-call"][data-number="+32470000001"]').count(), 1, 'bouton gardé dans les coordonnées');
    assert.equal(await page.locator('oa-user-area-coordonnees-vertical span[data-lumod="quick-call"][data-number="+32470000002"]').count(), 1, 'colonne de gauche (composant OrthoADVANCE) reconnue');
    assert.equal(await page.locator('#notes span[data-lumod="quick-call"][data-number="+32470000006"]').count(), 1, 'autre numéro : bouton dans les notes');
    assert.match(await page.locator('#notes').textContent(), /Appel 10470 00 00 01/, 'texte des notes intact');
  } finally {
    await s.close();
  }
});

test('b) Appel rapide : aucun bouton ni script hors d\'OrthoADVANCE', async () => {
  const s = await session();
  try {
    await s.waitScripts(1);
    const page = await s.ctx.newPage();
    await page.goto('https://site-quelconque.test/numeros');
    await page.waitForSelector('#t1');
    await sleep(1200);
    assert.deepEqual(await quickButtons(page), []);
    assert.equal(await page.evaluate(() => typeof globalThis.__lumodQC), 'undefined');
  } finally {
    await s.close();
  }
});

test('e) Appel rapide éteint (ou Lumod éteint) : boutons retirés, aucun script sur les nouvelles pages', async () => {
  const s = await session();
  try {
    await s.waitScripts(1);
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/numeros`);
    await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"]').length >= 3);
    await s.set({ 'mod.quick-call': { enabled: false } });
    await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"]').length === 0);
    await s.waitScripts(0);
    const fresh = await s.ctx.newPage();
    await fresh.goto(`https://${APP}/numeros`);
    await sleep(1200);
    assert.deepEqual(await quickButtons(fresh), []);
    await s.set({ 'mod.quick-call': { enabled: true }, core: { enabled: false } });
    await sleep(800);
    assert.equal((await s.ctl.evaluate(() => chrome.scripting.getRegisteredContentScripts())).length, 0);
  } finally {
    await s.close();
  }
});

/* ───────────── Fiche appelant : liens ───────────── */

for (const host of ['appelant.lumod', 'fiche-appelant.test']) {
  test(`c) lien ${host} : 0, 1, plusieurs résultats, session expirée, erreur réseau`, async () => {
    const s = await session();
    try {
      oa.reset();
      let page = await openLink(s, `https://${host}/?phone=${encodeURIComponent(NUM.one)}`, '#profile');
      assert.equal(page.url(), `https://${APP}/users/101/profile`);

      page = await openLink(s, `https://${host}/?phone=${NUM.none}`);
      assert.match(page.url(), new RegExp(`^chrome-extension://${ID}/modules/caller-file/lookup.html\\?phone=`));
      assert.match(await page.textContent('.title'), /Aucun dossier pour 0470 00 00 00/);

      page = await openLink(s, `https://${host}/?phone=${NUM.many}`, '.row-link');
      assert.equal(await page.locator('.row-link').count(), 3);
      // Tous les RDV à venir : deux pour le premier dossier, un seul (texte brut d'OA) pour un autre, aucun pour l'archivé.
      const rdvCounts = await page.locator('.row-link').evaluateAll((rows) => rows.map((r) => r.querySelectorAll('.rdv:not(.rdv--none)').length));
      assert.deepEqual(rdvCounts.sort(), [0, 1, 2]);
      assert.equal(await page.locator('.rdv-list[title="2 rendez-vous à venir"]').count(), 1);

      // 4.0.0 : OA non connecté (renvoi vers sa page de connexion) : message clair et numéro copiable.
      page = await openLink(s, `https://${host}/?phone=${NUM.login}`);
      assert.match(await page.textContent('.title'), /pas connecté/);
      assert.equal(await page.locator('[data-shortcut="copy"]').count(), 1, 'numéro copiable sans OA');
      assert.equal(await page.getByText('Se connecter à OrthoADVANCE').count(), 1);

      page = await openLink(s, `https://${host}/?phone=${NUM.network}`);
      assert.match(await page.textContent('.title'), /injoignable/);

      // « + » non encodé (devenu espace) et paramètre « caller » : même résultat.
      page = await openLink(s, `https://${host}/?caller=+32470000001`, '#profile');
      assert.equal(page.url(), `https://${APP}/users/101/profile`);
    } finally {
      await s.close();
    }
  });
}

test('c) chemin et paramètres inconnus acceptés ; autres domaines .lumod / .test non interceptés', async () => {
  const s = await session();
  try {
    let page = await openLink(s, 'https://appelant.lumod/n-importe/quoi?foo=1&numero=0470000000');
    assert.match(await page.textContent('.title'), /Aucun dossier/);
    page = await openLink(s, 'https://appelant.lumod/', '.title');
    assert.match(await page.textContent('.title'), /Numéro absent/);
    for (const url of ['https://autre.lumod/?phone=+32470000001', 'https://autre.test/?phone=+32470000001', 'https://x.appelant.lumod/?phone=1']) {
      page = await openLink(s, url, '#host');
      assert.equal(page.url(), url.replace('+', '+'), url);
      assert.ok(!page.url().startsWith('chrome-extension://'), url);
    }
  } finally {
    await s.close();
  }
});

test('3.6.0 : RDV aujourd\'hui — pastille dans la liste ; bandeau discret sur la fiche ouverte depuis l\'appel, jamais autrement', async () => {
  const s = await session();
  const banner = (page) => page.waitForSelector('[data-lumod-today]', { state: 'attached', timeout: 5000 }).then((el) => el.getAttribute('aria-label')).catch(() => null);
  try {
    // Liste : « Aujourd'hui · dans 20 min » en tête du dossier concerné, à côté de son RDV suivant.
    let page = await openLink(s, 'https://appelant.lumod/?phone=+32470000007', '.row-link');
    // Le RDV fictif est à +20 min ; dans les 20 dernières minutes avant minuit, il est ramené à 23:59 (reste aujourd'hui).
    const nearMidnight = Date.now() + 21 * 60000 > new Date().setHours(23, 59, 0, 0);
    const when = nearMidnight ? '((dans|il y a)\\s\\d+\\smin|maintenant)' : 'dans\\s(19|20)\\smin';
    assert.match(await page.locator('.badge--now').textContent(), new RegExp(`^Aujourd.hui · ${when}$`));
    assert.equal(await page.locator('.row-link').first().locator('.rdv').count(), 2);
    // Clic sur le dossier depuis la liste : bandeau sur sa fiche.
    await page.locator('.row-link__a').first().click();
    await page.waitForSelector('#profile');
    assert.match(await banner(page), new RegExp(`^Rendez-vous aujourd.hui à \\d\\d:\\d\\d · ${when}$`));

    // Un seul dossier : fiche ouverte directement, bandeau aussi.
    page = await openLink(s, 'https://appelant.lumod/?phone=+32470000006', '#profile');
    assert.match(await banner(page), /^Rendez-vous aujourd.hui à /);

    // Même fiche ouverte autrement (pas depuis un appel) : aucun bandeau.
    page = await s.ctx.newPage();
    await page.goto(`https://${APP}/users/104/profile`);
    await page.waitForSelector('#profile');
    await sleep(1500);
    assert.equal(await page.locator('[data-lumod-today]').count(), 0);

    // Réglage éteint : aucun bandeau, même depuis un appel.
    await storePatch(s.ctl, 'mod.caller-file', { todayBanner: false });
    page = await openLink(s, 'https://appelant.lumod/?phone=+32470000006', '#profile');
    await sleep(1500);
    assert.equal(await page.locator('[data-lumod-today]').count(), 0);
  } finally {
    await s.close();
  }
});

test('3.6.0 : « Aucun dossier » — chercher par nom ou par date de naissance au fil de la frappe, sans quitter la page', async () => {
  const s = await session();
  const searches = () => oa.state.requests.filter((r) => r.path === '/users/recherche/;manage_users' && /searchable_title=(?!&)|birthday=\d/.test(r.search));
  const typeIn = async (page, text) => { await page.fill('#lk-query', ''); await page.type('#lk-query', text, { delay: 40 }); };
  const names = (page) => page.locator('#lk-qres .row-link__name strong').allTextContents();
  try {
    const page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    assert.equal(await page.locator('#lk-query').count(), 1);
    // R place le curseur dans la zone de recherche.
    await page.keyboard.press('r');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'lk-query');
    // Deux lettres : rien ne part. Trois lettres puis une pause : les résultats arrivent sous la zone, sans Entrée.
    const before = searches().length;
    await typeIn(page, 'ex');
    await sleep(900);
    assert.equal(searches().length, before, 'pas de recherche avant trois lettres');
    await page.type('#lk-query', 'emple', { delay: 40 });
    await page.waitForSelector('#lk-qres .row-link');
    assert.deepEqual((await names(page)).sort(), ['EXEMPLE', 'EXEMPLE']);
    assert.match(await page.textContent('#lk-qres'), /2 dossiers trouvés/);
    assert.deepEqual(await page.locator('#lk-qres .row-link__name mark.hl').allTextContents(), ['EXEMPLE', 'EXEMPLE'], 'lettres cherchées mises en évidence');
    assert.equal(await page.locator('.badge--likely').count(), 0, 'pas de « Probable » pour une recherche par nom');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'lk-query', 'le curseur reste dans la zone');
    assert.equal(await page.locator('[data-shortcut="create"]').count(), 1, 'les boutons « Créer » restent là');
    // ↓ descend dans les dossiers trouvés, ↑ remonte dans la zone.
    await page.keyboard.press('ArrowDown');
    assert.ok(await page.evaluate(() => document.activeElement?.matches('#lk-qres a.row-link__a')));
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'lk-query');
    // Date de naissance avec ou sans « / » (envoyée deux fois, comme OA).
    for (const date of ['09/07/2010', '09072010']) {
      await typeIn(page, date);
      await page.waitForFunction(() => document.querySelectorAll('#lk-qres .row-link').length === 1
        && document.querySelector('#lk-qres .row-link__name strong')?.textContent === 'TEST');
      assert.equal(await page.textContent('#lk-qres .row-link__sub mark.hl'), '09/07/2010', 'date cherchée mise en évidence');
    }
    // Date en cours de saisie : on attend la date complète.
    const mid = searches().length;
    await typeIn(page, '0907');
    await sleep(900);
    assert.equal(searches().length, mid, 'pas de recherche sur une date incomplète');
    // Nom et date ensemble ; puis Entrée cherche tout de suite.
    await page.fill('#lk-query', 'daphné 12.12.12');
    await page.press('#lk-query', 'Enter');
    await page.waitForFunction(() => document.querySelector('#lk-qres .row-link__name')?.textContent.includes('Daphné'));
    // Rien trouvé, date impossible, texte trop court (Entrée) : message sous la zone.
    await typeIn(page, 'zzz');
    await page.waitForFunction(() => /Aucun dossier pour « zzz »/.test(document.querySelector('#lk-qres')?.textContent || ''));
    await typeIn(page, '31022004');
    await page.waitForFunction(() => /n.existe pas/.test(document.querySelector('#lk-qres')?.textContent || ''));
    await page.fill('#lk-query', 'a');
    await page.press('#lk-query', 'Enter');
    await page.waitForFunction(() => /au moins deux lettres/.test(document.querySelector('#lk-qres')?.textContent || ''));
    // Zone vidée : résultats effacés.
    await page.fill('#lk-query', '');
    await page.waitForFunction(() => !document.querySelector('#lk-qres')?.children.length);
    // Les recherches ne partent que vers OA (serveur de l'application).
    const asked = searches();
    assert.ok(asked.length >= 4 && asked.every((r) => r.host === APP));
  } finally {
    await s.close();
  }
});

test('3.6.0 : e-mail (désactivé par défaut, réglage propre au poste) — suite proposée dès la 1re lettre après @, faute repérée', async () => {
  const s = await session();
  const kind = (page, id) => page.evaluate((i) => document.getElementById(i).nextElementSibling?.getAttribute('data-lumod-mailcheck') ?? null, id);
  const type = async (page, id, text) => { await page.fill(`#${id}`, ''); await page.type(`#${id}`, text); };
  try {
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/email`);
    await sleep(800);
    await type(page, 'm1', 'jean@g');
    assert.equal(await kind(page, 'm1'), null, 'désactivé par défaut');
    await storePatch(s.ctl, 'mod.quick-call', { emailCheck: true });
    // Propre au poste : enregistré dans le stockage local, jamais dans le stockage synchronisé.
    const where = await s.ctl.evaluate(async () => ({
      sync: (await chrome.storage.sync.get('mod.quick-call'))['mod.quick-call']?.emailCheck,
      local: (await chrome.storage.local.get('device.mod.quick-call'))['device.mod.quick-call']?.emailCheck,
    }));
    assert.deepEqual(where, { sync: undefined, local: true });
    await sleep(800);
    // Rien avant la première lettre après « @ » ; puis la suite du domaine, acceptée avec Tab.
    await type(page, 'm1', 'jean@');
    assert.equal(await kind(page, 'm1'), null, 'rien juste après @');
    await page.type('#m1', 'g');
    assert.equal(await kind(page, 'm1'), 'complete');
    await page.keyboard.press('Tab');
    assert.equal(await page.inputValue('#m1'), 'jean@gmail.com');
    assert.equal(await kind(page, 'm1'), null);
    // Suite qui change avec la frappe : « h » → hotmail.com, « hotmail.b » → hotmail.be ; clic pour accepter.
    await type(page, 'm1', 'anne@hotmail.b');
    const box = await page.locator('#m1 + [data-lumod-mailcheck]').boundingBox();
    await page.mouse.click(box.x + 30, box.y + box.height / 2);
    assert.equal(await page.inputValue('#m1'), 'anne@hotmail.be');
    // Échap écarte ; adresse complète : rien.
    await type(page, 'm1', 'paul@t');
    assert.equal(await kind(page, 'm1'), 'complete');
    await page.keyboard.press('Escape');
    assert.equal(await kind(page, 'm1'), null);
    await type(page, 'm1', 'marie@skynet.be');
    assert.equal(await kind(page, 'm1'), null, 'adresse correcte');
    // Faute dans un domaine déjà tapé : Mailcheck, sur l'autre champ e-mail aussi ; jamais dans la recherche.
    await type(page, 'email', 'paul@hotmial.fr');
    assert.equal(await kind(page, 'email'), 'fix');
    await type(page, 'email-search', 'paul@g');
    assert.equal(await kind(page, 'email-search'), null, 'formulaire de recherche : jamais');
  } finally {
    await s.close();
  }
});

test('« Créer un dossier » : page d\'ajout ouverte sur l\'adresse front, numéro inscrit dans « Portable »', async () => {
  const s = await session({ config: `oa_url = https://${APP}\noa_front_url_1 = https://${FRONT}\n` });
  try {
    const page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await page.getByRole('link', { name: 'Créer un dossier' }).click();
    await page.waitForURL(`https://${FRONT}/ang/#!/adduser/patient`);
    await page.waitForFunction(() => document.getElementById('portable')?.value === '0470000000', null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'firstname');
    assert.equal(await page.evaluate(() => document.getElementById('phone').value), '', 'rien dans « Tél. Domicile »');
  } finally {
    await s.close();
  }
});

test('3.5.0 : touche N = « Créer un dossier » ; numéro étranger : bon champ et affichage international', async () => {
  const s = await session({ config: `oa_url = https://${APP}\noa_front_url_1 = https://${FRONT}\n` });
  try {
    let page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await page.keyboard.press('n');
    await page.waitForURL(`https://${FRONT}/ang/#!/adduser/patient`);
    await page.waitForFunction(() => document.getElementById('portable')?.value === '0470000000', null, { timeout: 8000 });
    // Numéro marocain fixe : affiché avec l'indicatif ; « Tél. Domicile » passe tout seul sur MA, numéro marocain national.
    page = await openLink(s, `https://appelant.lumod/?phone=${encodeURIComponent('+212522123456')}`);
    await page.getByRole('heading', { name: 'Aucun dossier pour +212 5 22 12 34 56' }).waitFor();
    await page.getByText('Numéro fixe').waitFor();
    await page.keyboard.press('n');
    await page.waitForFunction(() => document.getElementById('phone')?.value === '0522123456', null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.getElementById('phone-pays').value), 'MA');
    assert.equal(await page.evaluate(() => document.getElementById('portable-pays').value), 'BE', 'les autres champs ne bougent pas');
  } finally {
    await s.close();
  }
});

test('3.5.0 : Options › Général, pays copié sans indicatif choisi dans la liste de tous les pays', async () => {
  const s = await session();
  try {
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#general`);
    const sel = page.locator('select.input--select');
    await sel.waitFor();
    assert.equal(await sel.inputValue(), 'BE');
    assert.ok(await sel.locator('option').count() > 200, 'tous les pays');
    assert.equal(await sel.locator('option[value="MA"]').textContent(), 'Maroc');
    await sel.selectOption('MA');
    await waitUntil(page, () => chrome.storage.sync.get('core').then((x) => x.core?.copyNational === 'MA'));
    const call = await openLink(s, `https://appelant.lumod/?phone=${encodeURIComponent('+212612345678')}`);
    await call.getByRole('heading', { name: 'Aucun dossier pour 06 12 34 56 78' }).waitFor();
  } finally {
    await s.close();
  }
});

test('3.4.0 : numéro fixe → « Tél. Domicile » (dossier), « Tél. Travail » (correspondant, contact) ; portable du contact dans « Tél. travail » avec indicatif', async () => {
  const s = await session({ config: `oa_url = https://${APP}\noa_front_url_1 = https://${FRONT}\n` });
  const fixed = '+3221234567';
  const value = (page, id) => page.evaluate((i) => document.getElementById(i)?.value, id);
  try {
    let page = await openLink(s, `https://appelant.lumod/?phone=${encodeURIComponent(fixed)}`);
    await page.getByText('Numéro fixe').waitFor();
    await page.getByRole('link', { name: 'Créer un dossier' }).click();
    await page.waitForURL(`https://${FRONT}/ang/#!/adduser/patient`);
    await page.waitForFunction(() => document.getElementById('phone')?.value === '021234567', null, { timeout: 8000 });
    assert.equal(await value(page, 'portable'), '');

    page = await openLink(s, `https://appelant.lumod/?phone=${encodeURIComponent(fixed)}`);
    await page.getByRole('link', { name: 'Créer un correspondant' }).click();
    await page.waitForURL(`https://${FRONT}/ang/#!/adduser/correspondant`);
    await page.waitForFunction(() => document.getElementById('phonejob')?.value === '021234567', null, { timeout: 8000 });
    assert.deepEqual([await value(page, 'phone'), await value(page, 'portable')], ['', '']);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'firstname');

    page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await page.getByRole('link', { name: 'Créer un correspondant' }).click();
    await page.waitForURL(`https://${FRONT}/ang/#!/adduser/correspondant`);
    await page.waitForFunction(() => document.getElementById('portable')?.value === '0470000000', null, { timeout: 8000 });

    page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await page.getByRole('link', { name: 'Créer un contact' }).click();
    await page.waitForURL((u) => u.pathname === '/users/contacts/;new_resource' && u.searchParams.get('type') === 'contact');
    await page.waitForFunction(() => document.getElementById('phonejob')?.value === '+32470000000', null, { timeout: 8000 });
    assert.equal(await value(page, 'phone'), '');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'title-fr');
  } finally {
    await s.close();
  }
});

test('3.4.0 : « Copier le numéro » sans indicatif, Maj + clic avec ; réglage « aucun » : toujours avec', async () => {
  const s = await session();
  // Texte copié relevé dans la page (le presse-papiers d'une page d'extension n'est pas lisible depuis le test).
  const spy = (p) => p.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = async (x) => { window.__copied.push(x); }; });
  const copied = (p) => p.evaluate(() => window.__copied);
  try {
    let page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await spy(page);
    const copy = page.locator('[data-shortcut="copy"]');
    await copy.click();
    await copy.click({ modifiers: ['Shift'] });
    await waitUntil(page, () => window.__copied.length === 2);
    assert.deepEqual(await copied(page), ['0470 00 00 00', '+32 470 00 00 00']);
    await page.getByText('Copié : +32 470 00 00 00').waitFor(); // 3.5.0 : le message montre ce qui a été copié
    // 3.5.0 : numéro affiché sans indicatif ; clavier C (Maj + C : avec l'indicatif).
    await page.getByRole('heading', { name: 'Aucun dossier pour 0470 00 00 00' }).waitFor();
    await page.keyboard.press('c');
    await page.keyboard.press('Shift+C');
    await waitUntil(page, () => window.__copied.length === 4);
    assert.deepEqual((await copied(page)).slice(2), ['0470 00 00 00', '+32 470 00 00 00']);
    await storePatch(s.ctl, 'core', { copyNational: 'none' });
    page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await spy(page);
    await page.locator('[data-shortcut="copy"]').click();
    await waitUntil(page, () => window.__copied.length === 1);
    assert.deepEqual(await copied(page), ['+32 470 00 00 00']);
  } finally {
    await s.close();
  }
});

/* ───────────── Fiche appelant : rappel VoIP ───────────── */

test('d) rappel VoIP désactivé par défaut : aucune requête', async () => {
  const s = await session();
  try {
    oa.reset();
    await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await sleep(800);
    assert.equal(oa.state.callbacks.length, 0);
  } finally {
    await s.close();
  }
});

test('d) rappel VoIP activé : une seule requête par appel, anti-doublon 3 s, jamais au rechargement ni en recherche manuelle, jamais sans poste', async () => {
  const s = await session();
  try {
    oa.reset();
    await s.set({ 'mod.caller-file': { reuseTab: 'new', notifyOa: true, internalNumber: '' } });
    await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 0, 'sans poste : rien');

    await s.set({ 'mod.caller-file': { reuseTab: 'new', notifyOa: true, internalNumber: '101' } });
    const page = await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await sleep(600);
    assert.deepEqual(oa.state.callbacks.map((c) => [c.phone, c.internal]), [['+32470000000', '101']]);

    await page.reload();
    await page.waitForSelector('.title');
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 1, 'rechargement : pas de nouveau rappel');

    await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 1, 'même numéro en moins de 3 s : pas de doublon');

    await openLink(s, `chrome-extension://${ID}/modules/caller-file/lookup.html?phone=${encodeURIComponent(NUM.many)}&manual=1`, '.row-link');
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 1, 'recherche manuelle : aucun rappel');

    await sleep(2600);
    await openLink(s, `https://appelant.lumod/?phone=${NUM.none}`);
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 2, 'après 3 s : nouvel appel, nouveau rappel');
  } finally {
    await s.close();
  }
});

test('d) « Tester le rappel » : délai de 5 s respecté, sans nouvel essai', async () => {
  const s = await session();
  try {
    oa.reset();
    oa.state.callbackDelay = 7000;
    await s.set({ 'mod.caller-file': { reuseTab: 'new', notifyOa: false, internalNumber: '101' } });
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#technical`);
    const input = page.getByLabel('Numéro pour le test du rappel');
    await input.fill('0470 00 00 00');
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Tester le rappel' }).click();
    await page.getByText('Échec : délai dépassé.').waitFor({ timeout: 9000 });
    const elapsed = Date.now() - t0;
    assert.ok(elapsed >= 4800 && elapsed < 7000, `délai ${elapsed} ms`);
    assert.equal(oa.state.callbacks.length, 1, 'une seule tentative');
  } finally {
    await s.close();
  }
});

/* ───────────── Interrupteurs, configuration ───────────── */

test('e) Fiche appelant éteint : page Lumod explicative, aucune recherche ; « Réactiver » relance', async () => {
  const s = await session();
  try {
    oa.reset();
    await s.set({ 'mod.caller-file': { reuseTab: 'new', enabled: false } });
    const page = await openLink(s, `https://appelant.lumod/?phone=${NUM.one}`);
    assert.match(await page.textContent('.title'), /Fiche appelant est désactivé/);
    assert.equal(oa.searches().length, 0);
    await page.getByRole('button', { name: 'Réactiver' }).click();
    await page.waitForURL(`https://${APP}/users/101/profile`);
  } finally {
    await s.close();
  }
});

test('g) config.txt absent : modules en pause avec bandeau d\'aide, aucun bouton dans OrthoADVANCE', async () => {
  const s = await session({ config: null });
  try {
    const page = await openLink(s, `https://appelant.lumod/?phone=${NUM.one}`);
    assert.match(await page.textContent('.title'), /Configuration à compléter/);
    assert.match(await page.textContent('.banner'), /indiquez les adresses OrthoADVANCE/);
    assert.doesNotMatch(await page.textContent('.banner'), /config\.(exemple\.)?txt/);
    assert.match(await page.textContent('.banner'), /oa_url/);
    const pop = await s.ctx.newPage();
    await pop.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop.waitForSelector('.banner');
    assert.match(await pop.textContent('.banner'), /adresses OrthoADVANCE du cabinet/);
    assert.equal(await pop.getByText(/config\.txt|oa_url/).count(), 0, 'rien de technique');
    assert.equal(await pop.locator('#statusText').textContent(), 'Configuration requise');
    const oaPage = await s.ctx.newPage();
    await oaPage.goto(`https://${APP}/numeros`);
    await sleep(1200);
    assert.deepEqual(await quickButtons(oaPage), []);
  } finally {
    await s.close();
  }
});

test('g) config.txt invalide (mauvais domaine) : ligne et raison affichées, corrigé puis rechargé à chaud', async () => {
  const s = await session({ config: 'oa_url = https://exemple.autre-domaine.test\n' });
  try {
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#technical`);
    await page.getByText('Invalide', { exact: true }).first().waitFor();
    assert.match(await page.textContent('.problems'), /Ligne 1 — oa_url \(https:\/\/exemple\.autre-domaine\.test\) : l'adresse doit se terminer par \.orthoadvance\.com/);
    fs.writeFileSync(path.join(s.ext, 'config.txt'), `oa_url = https://${APP}\n`);
    await page.getByRole('button', { name: 'Recharger la configuration' }).first().click();
    await page.getByText('Lue', { exact: true }).first().waitFor();
    const lk = await openLink(s, `https://appelant.lumod/?phone=${NUM.one}`, '#profile');
    assert.equal(lk.url(), `https://${APP}/users/101/profile`);
  } finally {
    await s.close();
  }
});

/* ───────────── Import ───────────── */

test('f) import d\'un fichier exporté par Appel rapide 2.0.1 : converti, sites désactivés signalés', async () => {
  const s = await session();
  try {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-imp-')), 'appel-rapide-reglages.json');
    fs.writeFileSync(file, JSON.stringify({
      _meta: { product: 'Appel rapide', version: '2.0.1', author: 'Renaud Godefroid', exportedAt: '2026-10-23T00:00:00.000Z' },
      schemaVersion: 1,
      settings: { enabled: true, protocol: 'callto', buttonSize: 'large', disabledSites: ['exemple.be'], confirmBeforeCall: true, historyEnabled: true, flagIncomplete: true, debug: false, bannerDismissed: true },
    }));
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#transfer`);
    await page.locator('#panel-transfer input[type=file]').setInputFiles(file);
    await page.getByText(/Réglages importés depuis un fichier Appel rapide/).waitFor();
    assert.match(await page.textContent('#panel-transfer'), /Appel rapide ne fonctionne plus que dans OrthoADVANCE/);
    const all = await s.get('mod.quick-call');
    assert.deepEqual(all['mod.quick-call'], { enabled: true, protocol: 'callto', buttonSize: 'large', confirmBeforeCall: true, historyEnabled: true, cleanPaste: false, flagIncomplete: true });
  } finally {
    await s.close();
  }
});

test('popup : aucun module listé, recherche par numéro en premier (sans rappel VoIP)', async () => {
  const s = await session();
  try {
    oa.reset();
    await s.set({ 'mod.caller-file': { reuseTab: 'new', notifyOa: true, internalNumber: '101' } });
    const pop = await s.ctx.newPage();
    await pop.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop.waitForSelector('#cf-phone');
    assert.equal(await pop.getByRole('switch').count(), 1, 'seul l\'interrupteur général');
    assert.equal(await pop.getByText(/Appel rapide|Fiche appelant|Copie du patient|Vigilance clinique/).count(), 0, 'aucun module listé');
    assert.equal(await pop.locator('#statusText').textContent(), 'Lumod est actif');
    const first = await pop.evaluate(() => document.querySelector('#quick > *')?.querySelector('#cf-phone') !== null);
    assert.ok(first, 'la recherche est la première action rapide');
    const opened = s.ctx.waitForEvent('page');
    await pop.fill('#cf-phone', '0470 00 00 02');
    await pop.getByRole('button', { name: 'Chercher' }).click();
    const lk = await opened;
    await lk.waitForSelector('.row-link');
    assert.match(lk.url(), /manual=1/);
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 0);
  } finally {
    await s.close();
  }
});

test('3.6.0 : popup — nom ou date de naissance (avec ou sans « / ») au fil de la frappe, dossier ouvert d\'un clic, sans rappel VoIP', async () => {
  const s = await session();
  const typeIn = async (pop, text) => { await pop.fill('#cf-phone', ''); await pop.type('#cf-phone', text, { delay: 40 }); };
  try {
    oa.reset();
    await s.set({ 'mod.caller-file': { reuseTab: 'new', notifyOa: true, internalNumber: '101' } });
    const pop = await s.ctx.newPage();
    await pop.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop.waitForSelector('#cf-phone');
    // Trois lettres : les dossiers arrivent sous la zone, lettres cherchées en évidence, sans Entrée.
    await typeIn(pop, 'exe');
    await pop.waitForSelector('#cf-res a.pop-row');
    assert.deepEqual(await pop.locator('#cf-res .pop-row__name strong').allTextContents(), ['EXEMPLE', 'EXEMPLE']);
    assert.deepEqual(await pop.locator('#cf-res .pop-row__name mark.hl').allTextContents(), ['EXE', 'EXE']);
    assert.equal(await pop.evaluate(() => document.activeElement?.id), 'cf-phone', 'le curseur reste dans la zone');
    fs.mkdirSync(path.join(process.cwd(), 'test-results', 'captures'), { recursive: true });
    await pop.setViewportSize({ width: 360, height: 560 });
    await pop.screenshot({ path: path.join(process.cwd(), 'test-results', 'captures', 'popup-recherche-nom.png') });
    // ↓ descend dans les dossiers, ↑ remonte.
    await pop.keyboard.press('ArrowDown');
    assert.ok(await pop.evaluate(() => document.activeElement?.matches('#cf-res a.pop-row')));
    await pop.keyboard.press('ArrowUp');
    assert.equal(await pop.evaluate(() => document.activeElement?.id), 'cf-phone');
    // Date sans « / » : un seul dossier, date en évidence.
    await typeIn(pop, '09072010');
    await pop.waitForFunction(() => document.querySelectorAll('#cf-res a.pop-row').length === 1
      && document.querySelector('#cf-res .pop-row__name strong')?.textContent === 'TEST');
    assert.equal(await pop.textContent('#cf-res .pop-row__sub mark.hl'), '09/07/2010');
    // Un numéro de téléphone : pas de liste ici (recherche classique à la validation).
    await typeIn(pop, '0470 00 00 02');
    await pop.waitForFunction(() => !document.querySelector('#cf-res')?.children.length);
    // Rien trouvé ; date impossible.
    await typeIn(pop, 'zzz');
    await pop.waitForFunction(() => /Aucun dossier pour « zzz »/.test(document.querySelector('#cf-res')?.textContent || ''));
    await typeIn(pop, '31022004');
    await pop.waitForFunction(() => /n.existe pas/.test(document.querySelector('#cf-res')?.textContent || ''));
    // Clic sur un dossier : ouvert dans un onglet, aucun rappel VoIP (recherche manuelle).
    await typeIn(pop, 'daph');
    await pop.waitForSelector('#cf-res a.pop-row');
    assert.match(await pop.textContent('#cf-res .pop-row'), /Aujourd.hui/, 'RDV du jour signalé');
    const opened = s.ctx.waitForEvent('page');
    await pop.locator('#cf-res a.pop-row').first().click();
    const fiche = await opened;
    await fiche.waitForSelector('#profile');
    assert.match(fiche.url(), /\/users\/104\/profile$/);
    await sleep(600);
    assert.equal(oa.state.callbacks.length, 0);
    const asked = oa.state.requests.filter((r) => r.path === '/users/recherche/;manage_users');
    assert.ok(asked.length >= 3 && asked.every((r) => r.host === APP), 'recherches envoyées uniquement à OA');
  } finally {
    await s.close();
  }
});

test('captures : bouton d\'appel à côté d\'un numéro (clair/foncé, taille normale/minimale), survol et « appel en cours » (30 s)', async () => {
  const s = await session();
  const dir = path.join(process.cwd(), 'test-results', 'captures');
  fs.mkdirSync(dir, { recursive: true });
  try {
    await s.waitScripts(1);
    const widths = {};
    for (const size of ['normal', 'small']) {
      await s.set({ 'mod.quick-call': { enabled: true, buttonSize: size } });
      await sleep(400);
      for (const theme of ['light', 'dark']) {
        const page = await s.ctx.newPage();
        await page.emulateMedia({ colorScheme: theme });
        await page.goto(`https://${APP}/numeros?theme=${theme}`);
        await page.waitForFunction(() => document.querySelectorAll('span[data-lumod="quick-call"][data-number]').length >= 3);
        await sleep(300);
        await page.locator('#zone').screenshot({ path: path.join(dir, `bouton-${size}-${theme}.png`), scale: 'device' });
        widths[size] = await page.evaluate(() => document.querySelector('span[data-lumod="quick-call"][data-number]').getBoundingClientRect().width);
        await page.close();
      }
    }
    assert.ok(widths.small < widths.normal, `taille minimale plus petite : ${JSON.stringify(widths)}`);
    // Clic : le disque passe au vert menthe (« appel en cours ») puis revient.
    await s.set({ 'mod.quick-call': { enabled: true, buttonSize: 'large' } });
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/numeros`);
    const btn = page.locator('span[data-lumod="quick-call"][data-number="+32470000000"]');
    await btn.waitFor();
    await page.mouse.move(0, 0);
    const before = await btn.screenshot({ path: path.join(dir, 'bouton-avant-clic.png') });
    await btn.hover();
    await sleep(250);
    const hovered = await btn.screenshot({ path: path.join(dir, 'bouton-survol.png') });
    assert.notDeepEqual(hovered, before, 'survol : disque plus clair');
    await btn.click();
    await page.mouse.move(0, 0);
    await sleep(200);
    const during = await btn.screenshot({ path: path.join(dir, 'bouton-appel-en-cours.png') });
    assert.notDeepEqual(during, before, 'état « appel en cours » visible');
    await sleep(3000);
    // Toujours « appel en cours » (pas revenu à l'état normal) ; comparaison à l'état normal, insensible au lissage.
    assert.ok(!(await btn.screenshot()).equals(before), 'toujours « appel en cours » après 3 s (affiché jusqu\'à 30 s)');
  } finally {
    await s.close();
  }
});

/* ───────────── 4.0.0 : moteur de recherche rapide d'OrthoADVANCE ───────────── */

test('z) Fiche appelant : moteur rapide (JSON) utilisé quand OA le propose, sans passer par la page classique', async () => {
  const s = await session();
  oa.reset();
  oa.state.jsonSearch = true;
  try {
    let page = await openLink(s, `https://appelant.lumod/?phone=${NUM.many}`, '.row-link');
    assert.equal(await page.locator('.row-link').count(), 3);
    assert.equal(await page.getByText('Archivé', { exact: true }).count(), 1);
    assert.equal(await page.getByText('Dossier ouvert', { exact: true }).count(), 2);
    const groups = oa.jsonSearches().map((r) => new URLSearchParams(r.search).get('group'));
    assert.ok(groups.includes('patients') && groups.includes('archives'), 'dossiers en cours et archivés interrogés');
    assert.equal(oa.searches().length, 0, 'aucune requête vers la page de recherche classique');

    page = await openLink(s, `https://appelant.lumod/?phone=${NUM.one}`, '#host');
    assert.match(page.url(), /\/ang\/#!\/users\/101\/profile$/);

    page = await openLink(s, `https://appelant.lumod/?phone=${NUM.login}`);
    assert.match(await page.textContent('.title'), /pas connecté/);
    assert.equal(oa.searches().length, 0, 'session expirée : pas de secours vers la page classique');
  } finally {
    oa.state.jsonSearch = false;
    await s.close();
  }
});

test('z2) Raccourcis du dossier : Alt + 3 ouvre les rendez-vous du dossier, Alt + 0 l\'aide, rien pendant la saisie', async () => {
  const s = await session();
  try {
    await waitUntil(s.ctl, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.some((c) => c.id.startsWith('lumod:file-shortcuts'))));
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/fiche?v=1#!/users/123/profile`);
    // Aucun message affiché à l'ouverture du dossier (4.0.0) ; le script est prêt dès que Alt + 3 répond.
    for (const end = Date.now() + 10000; Date.now() < end && (await page.evaluate(() => location.hash)) !== '#!/users/123/rdv';) {
      await page.keyboard.press('Alt+Digit3');
      await page.waitForTimeout(200);
    }
    assert.equal(await page.evaluate(() => location.hash), '#!/users/123/rdv');
    assert.equal(await page.locator('[data-lumod="file-shortcuts-hint"]').count(), 0, 'aucun rappel affiché');
    await page.keyboard.press('Alt+Digit0');
    await page.waitForSelector('[data-lumod="file-shortcuts"]', { state: 'attached' });
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-lumod="file-shortcuts"]', { state: 'detached' });
    await page.evaluate(() => { const i = document.createElement('input'); i.id = 'champ'; document.body.append(i); i.focus(); });
    await page.keyboard.press('Alt+Digit4');
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await page.evaluate(() => location.hash), '#!/users/123/rdv', 'aucun effet pendant la saisie');
    // Noms de touches adaptés au système qui fait tourner le test (Mac : ⌥ Option ; Windows / Linux : Alt).
    const opt = await s.ctx.newPage();
    await opt.goto(`chrome-extension://${ID}/pages/options.html#modules`);
    await opt.waitForFunction(() => /Option \+ 1|Alt \+ 1/.test(document.body.innerText), null, { timeout: 8000 });
    const txt = await opt.evaluate(() => document.body.innerText);
    if (process.platform === 'darwin') assert.match(txt, /⌥ Option \+ 1/), assert.doesNotMatch(txt, /\bAlt \+ 1/);
    else assert.match(txt, /\bAlt \+ 1/), assert.doesNotMatch(txt, /Option \+ 1/);
  } finally {
    await s.close();
  }
});
