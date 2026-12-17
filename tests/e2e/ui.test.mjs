/*!
 * Lumod — tests de bout en bout de l'interface : bouton d'appel (options avancées), popup, options, page de résultat.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepareExtension, launch, storeSet, storeGet, storePatch, waitStored, waitMigrated, waitUntil } from './helpers.mjs';
import { startFakeOa, APP } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
let oa;
before(async () => { oa = await startFakeOa(); });
after(async () => { await oa?.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function session(opts = {}) {
  const s = await launch(prepareExtension(opts), { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitMigrated(ctl);
  await waitUntil(ctl, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.id === 1000)));
  await waitUntil(ctl, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.length === 4));
  s.ctl = ctl;
  s.set = (items) => storeSet(ctl, items);
  s.get = (k) => storeGet(ctl, k).then((a) => a[k]);
  s.history = () => s.get('quick-call.history').then((h) => (h || []).map((x) => x.e164));
  return s;
}
const btn = (page, n) => page.locator(`span[data-lumod="quick-call"][data-number="${n}"]`);

/* ───────────── Bouton d'appel : fonctions d'Appel rapide conservées ───────────── */

test('confirmation avant appel : Échap annule, Entrée appelle', async () => {
  const s = await session();
  try {
    await s.set({ 'mod.quick-call': { enabled: true, confirmBeforeCall: true } });
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/numeros`);
    await btn(page, '+32470000000').click();
    await sleep(300);
    await page.keyboard.press('Escape');
    await sleep(400);
    assert.deepEqual(await s.history(), [], 'annulé : aucun appel');
    await btn(page, '+32470000000').click();
    await sleep(300);
    await page.keyboard.press('Enter');
    await waitUntil(s.ctl, () => chrome.storage.local.get('quick-call.history').then((x) => x['quick-call.history']?.length === 1));
  } finally {
    await s.close();
  }
});

test('numéros incomplets signalés seulement si l\'option est active ; liens tel: existants ; zone éditable', async () => {
  const s = await session();
  try {
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/divers`);
    await btn(page, '+32470000009').waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(() => document.querySelector('#lnk a').nextElementSibling?.dataset.number), '+32470000009', 'bouton juste après le lien tel:');
    // Zone éditable : bouton flottant placé à côté du numéro, hors du texte modifiable.
    await btn(page, '+32470000008').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => document.querySelector('#ed span[data-lumod]')), null, 'rien inséré dans la zone éditable');
    assert.equal(await page.locator('span[data-lumod][data-incomplete]').count(), 0);
    await s.set({ 'mod.quick-call': { enabled: true, flagIncomplete: true } });
    await page.locator('#inc span[data-lumod][data-incomplete]').waitFor({ state: 'attached' });
  } finally {
    await s.close();
  }
});

test('Maj + clic copie le numéro mis en forme ; raccourci (sélection) lance l\'appel', async () => {
  const s = await session();
  try {
    await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `https://${APP}` });
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/divers`);
    await btn(page, '+32470000009').click({ modifiers: ['Shift'] });
    await sleep(300);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '0470 00 00 09', '3.4.0 : sans indicatif');
    await btn(page, '+32470000009').click({ modifiers: ['ControlOrMeta', 'Shift'] });
    await sleep(300);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '+32 470 00 00 09', 'Ctrl + Maj : avec l\'indicatif');
    assert.deepEqual(await s.history(), [], 'copier n\'appelle pas');
    // Alt+Maj+P : le service worker demande à la page d'appeler le numéro sélectionné (même message que le raccourci).
    await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('selnum')); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await s.ctl.evaluate(async (app) => {
      const [tab] = await chrome.tabs.query({ url: `https://${app}/divers` });
      return chrome.tabs.sendMessage(tab.id, { type: 'quick-call:call-selection' });
    }, APP);
    await waitUntil(s.ctl, () => chrome.storage.local.get('quick-call.history').then((x) => x['quick-call.history']?.[0]?.e164 === '+32470000007'));
  } finally {
    await s.close();
  }
});

test('3.5.0 : collage propre (désactivé par défaut) — format du champ, autre pays, champ simple, champ non téléphonique', async () => {
  const s = await session();
  const paste = (page, id, text, selectAll = false) => page.evaluate(([i, t, all]) => {
    const el = document.getElementById(i);
    el.focus();
    if (all) el.select(); else el.setSelectionRange(el.value.length, el.value.length);
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return el.value;
  }, [id, text, selectAll]);
  try {
    const page = await s.ctx.newPage();
    await page.goto(`https://${APP}/coller`);
    await page.waitForFunction(() => !!globalThis.document.getElementById('w1'));
    await sleep(800);
    assert.equal(await paste(page, 'w1', '+32 470 12 34 56'), '', 'désactivé par défaut : rien ne change');
    await storePatch(s.ctl, 'mod.quick-call', { cleanPaste: true });
    await sleep(800);
    assert.equal(await paste(page, 'w1', '+32 470 12 34 56'), '0470123456');
    assert.equal(await paste(page, 'w2', '0470/12.34.57'), '0470123457');
    assert.equal(await paste(page, 'w2', '+212 6 12 34 56 78'), '0470123457', 'collage au milieu d\'un texte : comportement normal');
    await paste(page, 'w2', '+212 6 12 34 56 78', true);
    await page.waitForFunction(() => document.getElementById('w2').value === '0612345678');
    assert.equal(await page.evaluate(() => document.getElementById('w2-pays').value), 'MA', 'pays du champ choisi tout seul');
    await paste(page, 'w1', '+90 532 123 45 67', true);
    await sleep(400);
    assert.equal(await page.evaluate(() => document.getElementById('w1').value), '+905321234567', 'pays absent de la liste : avec l\'indicatif');
    assert.equal(await paste(page, 'phonejob', '0470 12 34 58'), '+32470123458', 'champ simple : avec l\'indicatif');
    assert.equal(await paste(page, 'nom', '0470 12 34 59'), '', 'champ non téléphonique : jamais touché');
  } finally {
    await s.close();
  }
});

/* ───────────── Popup ───────────── */

test('popup : derniers appels (effacer, rappeler) et interrupteur général', async () => {
  const s = await session();
  try {
    await s.set({ 'quick-call.history': [{ e164: '+32470000005', at: 2 }, { e164: '+3220000000', at: 1 }] });
    const pop = await s.ctx.newPage();
    await pop.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop.getByText('+32 470 00 00 05').waitFor();
    await pop.getByRole('button', { name: 'Effacer' }).click();
    await pop.locator('#qc-hist-title').waitFor({ state: 'hidden' }); // 4.0.0 : carte masquée quand il n'y a plus d'appel
    assert.deepEqual(await s.history(), []);
    // Rappeler depuis l'historique (en dernier : Chromium en mode test ouvre ensuite une fenêtre « tel: » qui bloque la page).
    await s.set({ 'quick-call.history': [{ e164: '+32470000005', at: 2 }, { e164: '+3220000000', at: 1 }] });
    const pop2 = await s.ctx.newPage();
    await pop2.goto(`chrome-extension://${ID}/pages/popup.html`);
    await pop2.getByRole('switch', { name: 'Activer Lumod' }).click();
    await waitStored(s.ctl, 'core', (c) => c?.enabled === false);
    await pop2.getByText(/Aucun module n'agit/).waitFor();
    assert.equal(await pop2.locator('#statusText').textContent(), 'Lumod est désactivé');
    assert.equal(await s.ctl.evaluate(() => chrome.action.getTitle({})), 'Lumod est désactivé');
    await pop2.getByRole('switch', { name: 'Activer Lumod' }).click();
    await pop2.getByText('+32 2 000 00 00').click();
    await waitUntil(s.ctl, () => chrome.storage.local.get('quick-call.history').then((x) => x['quick-call.history']?.[0]?.e164 === '+3220000000'));
  } finally {
    await s.close();
  }
});

/* ───────────── Options ───────────── */

test('options : poste invalide refusé, valide enregistré ; thème ; valeurs par défaut ; export', async () => {
  const s = await session();
  try {
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#mod-caller-file`);
    const poste = page.locator('#set-caller-file-internalNumber-input');
    await poste.fill('12a');
    await page.getByText('Valeur non valide').first().waitFor();
    await sleep(300);
    assert.equal((await s.get('mod.caller-file'))?.internalNumber ?? '', '');
    await poste.fill('202');
    await waitStored(page, 'mod.caller-file', (x) => x?.internalNumber === '202');
    await page.getByRole('switch', { name: 'Rappel VoIP vers OrthoADVANCE' }).click();
    await waitStored(page, 'mod.caller-file', (x) => x?.notifyOa === true);

    await page.getByRole('button', { name: 'Rétablir les valeurs par défaut' }).click();
    await page.getByRole('button', { name: 'Confirmer' }).click();
    // 3.2.0 : le numéro de poste est propre au poste et n'est pas touché par « Rétablir les valeurs par défaut ».
    await waitStored(page, 'mod.caller-file', (x) => x?.notifyOa === false && x?.internalNumber === '202');

    await page.getByRole('tab', { name: 'Apparence' }).click();
    await page.getByRole('radio', { name: 'Foncé' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    assert.equal((await s.get('core')).theme, 'dark');

    await page.getByRole('tab', { name: 'Importer / Exporter' }).click();
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exporter' }).click();
    const file = await (await dl).path();
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(data._meta.product, 'Lumod');
    assert.equal(data.data.core.theme, 'dark');
    // 3.2.0 : ni numéro de poste ni mode débogage dans l'export (propres au poste).
    assert.equal('internalNumber' in data.data.modules['caller-file'], false);
    assert.equal('debug' in data.data.core, false);
    assert.equal(JSON.stringify(data).includes('"202"'), false);
  } finally {
    await s.close();
  }
});

test('options › Général : liste des modules, interrupteur et accès aux réglages', async () => {
  const s = await session();
  try {
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#general`);
    const cards = page.locator('#panel-general .mod-card');
    await cards.first().waitFor();
    assert.equal(await cards.count(), 5);
    const quick = cards.filter({ hasText: 'Appel rapide' });
    await quick.getByRole('switch').click();
    await waitStored(page, 'mod.quick-call', (x) => x?.enabled === false);
    await page.locator('#panel-general .mod-card', { hasText: 'Appel rapide' }).getByRole('link').click();
    await page.locator('#panel-mod-quick-call h1').waitFor();
  } finally {
    await s.close();
  }
});

test('options : diagnostic, rappel réussi, lien du softphone avec la variable de config.txt', async () => {
  const s = await session({ config: `oa_url = https://${APP}\nsoftphone_variable = %CALLERID%\n` });
  try {
    oa.reset();
    await s.set({ 'mod.caller-file': { enabled: true, internalNumber: '101' } });
    const page = s.ctl;
    await page.goto(`chrome-extension://${ID}/pages/options.html#technical`);
    assert.equal(await page.textContent('#cf-link'), 'https://appelant.lumod/?phone=%CALLERID%');
    await page.getByRole('button', { name: 'Copier le lien' }).click();
    await page.getByText('Lien copié').waitFor();
    await page.getByRole('button', { name: 'Lancer le diagnostic' }).click();
    await page.getByText('Le lien du softphone est bien pris en charge par Lumod.').waitFor();
    await page.getByText('Session OrthoADVANCE valide, recherche accessible.').waitFor();
    await page.getByLabel('Numéro pour le test du rappel').fill('+32 470 00 00 00');
    await page.getByRole('button', { name: 'Tester le rappel' }).click();
    await page.getByText('Envoyé (code 200).').waitFor();
    assert.deepEqual(oa.state.callbacks.map((c) => [c.phone, c.internal]), [['+32470000000', '101']]);
  } finally {
    await s.close();
  }
});

/* ───────────── Page de résultat ───────────── */

test('résultat : touches 1 à 9 ouvrent la fiche ; ordre (dossiers ouverts d\'abord) ; ouverture dans un nouvel onglet', async () => {
  const s = await session();
  try {
    let page = await s.ctx.newPage();
    await page.goto('https://appelant.lumod/?phone=+32470000002');
    await page.waitForSelector('.row-link');
    const names = await page.locator('.row-link__name strong').allTextContents();
    assert.deepEqual(names, ['EXEMPLE', 'TEST', 'EXEMPLE'], 'RDV le plus proche d\'abord, archivé en dernier');
    // Dates écrites en toutes lettres par OA : reconnues (date courte, heure, délai) et dossier « Probable ».
    const first = page.locator('.row-link').first();
    assert.match(await first.locator('.rdv__main').first().textContent(), /^\S+\.? \d{1,2} \S+ 20\d\d · 10:15$/);
    // 3.1.2 : délai de 7 jours ou moins affiché en pastille (style des badges), avec majuscule.
    assert.equal(await first.locator('.rdv__rel').first().textContent(), 'Après-demain');
    assert.match(await first.locator('.rdv__rel').first().getAttribute('class'), /\bbadge\b/);
    // 3.6.0 : le rendez-vous suivant est affiché lui aussi, sous le prochain.
    assert.match(await first.locator('.rdv__main').nth(1).textContent(), / · 17:15$/);
    assert.equal(await first.locator('.rdv__rel').nth(1).textContent(), 'dans 9 jours');
    assert.equal(await first.locator('.badge--likely').count(), 1);
    assert.match(await first.textContent(), /À régler : 496,45 €/);
    assert.match(await first.textContent(), /Dossier ouvert/);
    await page.keyboard.press('2');
    await page.waitForURL(`https://${APP}/users/103/profile`);

    await s.set({ 'mod.caller-file': { enabled: true, openIn: 'new' } });
    page = await s.ctx.newPage();
    const opened = s.ctx.waitForEvent('page');
    await page.goto('https://appelant.lumod/?phone=+32470000001').catch(() => {});
    const fiche = await opened;
    await fiche.waitForURL(`https://${APP}/users/101/profile`);
    await sleep(500);
    assert.ok(page.isClosed(), 'la page de recherche se ferme quand la fiche s\'ouvre dans un nouvel onglet');
  } finally {
    await s.close();
  }
});
