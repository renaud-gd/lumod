/*!
 * Lumod — tests de bout en bout : bouton « Copier » (fiche v1, v2, secours, page de choix), sur fixtures fictives.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareExtension, launch, storePatch, waitUntil } from './helpers.mjs';
import { startFakeOa } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
const APP = 'exemple-app.orthoadvance.com'; // serveur de recherche du faux OA
const F1 = 'exemple-front1.orthoadvance.com';
const F2 = 'exemple-front2.orthoadvance.com';
const CONFIG = `oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url = https://${F2}\n`;
let oa; let s;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  oa = await startFakeOa();
  s = await launch(prepareExtension({ config: CONFIG }), { args: oa.chromeArgs });
  for (const h of [APP, F1, F2, 'autre-front1.orthoadvance.com']) await s.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `https://${h}` });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitUntil(ctl, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.length === 4));
  s.ctl = ctl;
});
after(async () => { await s?.close(); await oa?.close(); });

const url = (host, params) => `https://${host}/fiche?${new URLSearchParams(params)}`;
const COPY = '[data-lumod-copy="fiche"]';
async function open(host, params) {
  const p = await s.ctx.newPage();
  await p.goto(url(host, params));
  return p;
}
const clip = (p) => p.evaluate(() => navigator.clipboard.readText());
const setClip = (p, v) => p.evaluate((x) => navigator.clipboard.writeText(x), v);
async function press(p, mods) {
  await setClip(p, '—');
  await p.locator(COPY).click({ modifiers: mods });
  await sleep(150);
  return clip(p);
}

test('version 1 (front1) : bouton entre les deux liens, trois actions exactes, aucune navigation', async () => {
  const p = await open(F1, { v: '1', view: 'Clinique' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  const place = await p.evaluate((sel) => {
    const b = document.querySelector(sel);
    return { parent: b.parentElement.id, prevHasSex: !!b.previousElementSibling?.querySelector('enumerate-value'), nextText: b.nextElementSibling?.textContent };
  }, COPY);
  assert.deepEqual(place, { parent: 'profile-top-bar-age', prevHasSex: true, nextText: '39 ans et 9 mois (9 Janvier 1985)' });
  const before = p.url();
  const pages = s.ctx.pages().length;
  assert.equal(await press(p, []), 'Exemple Alice');
  assert.equal(await press(p, ['Shift']), '09/01/1985');
  assert.equal(await press(p, ['Control', 'Shift']), 'EXEMPLE Alice - 09/01/1985');
  assert.equal(await press(p, ['Meta', 'Shift']), 'EXEMPLE Alice - 09/01/1985', 'Cmd équivaut à Ctrl');
  assert.equal(p.url(), before, 'aucune navigation');
  assert.equal(s.ctx.pages().length, pages, 'aucun nouvel onglet');
  assert.equal(await p.locator(COPY).count(), 1);
  await p.close();
});

test('version 2 (front2, Pro2) : juste avant span.age, nom sans civilité, prénom composé et particule', async () => {
  const p = await open(F2, { v: '2', civ: '', prenom: 'Jean-Pierre', nom: 'VAN DEN TEST', age: '53 ans (12 Novembre 1972)', color: 'violet' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  assert.equal(await p.evaluate((sel) => document.querySelector(sel).nextElementSibling.className, COPY), 'age');
  assert.equal(await press(p, []), 'Van Den Test Jean-Pierre');
  assert.equal(await press(p, ['Shift']), '12/11/1972');
  assert.equal(await press(p, ['Control', 'Shift']), 'VAN DEN TEST Jean-Pierre - 12/11/1972');
  await p.close();
});

test('clavier : Entrée = nom, Maj + Entrée = date, Ctrl + Maj + Entrée = nom + date', async () => {
  const p = await open(F1, { v: '1' });
  await p.locator(COPY).click();
  for (const [keys, want] of [['Enter', 'Exemple Alice'], ['Shift+Enter', '09/01/1985'], ['Control+Shift+Enter', 'EXEMPLE Alice - 09/01/1985']]) {
    await setClip(p, '—');
    await p.keyboard.press(keys);
    await sleep(150);
    assert.equal(await clip(p), want, keys);
  }
  await p.close();
});

test('couleurs de bandeau (vert, violet, rouge, gris, sans) et formes d\'âge (nourrisson, anniversaire)', async () => {
  for (const color of ['vert', 'violet', 'rouge', 'gris', '']) {
    const p = await open(F1, { v: '1', color });
    await p.locator(COPY).waitFor({ state: 'attached' });
    await p.close();
  }
  for (const [age, cake, want] of [['8 mois (1er Août 2026)', '', '01/08/2026'], ['12 jours (3 Octobre 2026)', '', '03/10/2026'], ['40 ans (26 Octobre 1986)', '1', '26/10/1986']]) {
    const p = await open(F2, { v: '2', age, cake });
    await p.locator(COPY).waitFor({ state: 'attached' });
    assert.equal(await press(p, ['Shift']), want, age);
    await p.close();
  }
});

test('navigation interne : changement de patient et bandeau recréé, jamais de doublon', async () => {
  const p = await open(F1, { v: '1' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  await p.evaluate(() => window.__fx.render({ v: '1', civ: 'M.', prenom: 'Paul', nom: 'TEST', age: '12 ans (3 Mars 2014)' }));
  await sleep(400);
  assert.equal(await p.locator(COPY).count(), 1);
  assert.equal(await press(p, ['Control', 'Shift']), 'TEST Paul - 03/03/2014');
  for (let i = 0; i < 5; i++) await p.evaluate(() => window.__fx.render({ v: '1', civ: 'M.', prenom: 'Paul', nom: 'TEST', age: '12 ans (3 Mars 2014)' }));
  await sleep(400);
  assert.equal(await p.locator(COPY).count(), 1, 'recréé par « Angular » : un seul bouton');
  await p.close();
});

test('détection de secours : sans identifiants ni composants, le bouton fonctionne quand même', async () => {
  const p = await open(APP, { v: 'fallback', civ: 'Mme', prenom: 'Zoé', nom: 'EXEMPLE', age: '7 ans (14 Mars 2019)' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  assert.equal(await press(p, ['Control', 'Shift']), 'EXEMPLE Zoé - 14/03/2019');
  await p.close();
});

test('cas dégradés : date illisible (nom seul), nom illisible (date seule), rien de lisible (pas de bouton)', async () => {
  let p = await open(F1, { v: '1', age: '39 ans (date inconnue)' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  assert.equal(await press(p, []), 'Exemple Alice');
  assert.equal(await press(p, ['Shift']), '—', 'pas de date copiée');
  assert.equal(await press(p, ['Control', 'Shift']), '—');
  await p.close();
  p = await open(F1, { v: '1', civ: 'Mme', prenom: '', nom: 'EXEMPLE' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  assert.equal(await press(p, []), '—', 'nom incertain : rien');
  assert.equal(await press(p, ['Shift']), '09/01/1985');
  await p.close();
  p = await open(F1, { v: '1', civ: 'Mme', prenom: '', nom: 'EXEMPLE', age: '39 ans (date inconnue)' });
  await sleep(1200);
  assert.equal(await p.locator(COPY).count(), 0);
  await p.close();
});

test('hôte orthoadvance.com non configuré : aucun bouton', async () => {
  const p = await open('autre-front1.orthoadvance.com', { v: '1' });
  await sleep(1500);
  assert.equal(await p.locator(COPY).count(), 0);
  await p.close();
});

test('module « Copie du patient » : éteint = aucun bouton (fiche et page de choix), puis action du clic changée en « date »', async () => {
  const p = await open(F1, { v: '1' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  await storePatch(s.ctl, 'mod.patient-copy', { enabled: false });
  await p.waitForFunction((sel) => !document.querySelector(sel), COPY);
  await storePatch(s.ctl, 'mod.patient-copy', { enabled: true, copyClick: 'date' });
  await p.locator(COPY).waitFor({ state: 'attached' });
  await sleep(200);
  assert.equal(await press(p, []), '09/01/1985');
  await storePatch(s.ctl, 'mod.patient-copy', { copyClick: 'name' });
  await p.close();
});

test('page de choix : bouton avant la date de chaque ligne, sans ouvrir la fiche', async () => {
  const reader = await open(F1, { v: '1' });
  const p = await s.ctx.newPage();
  await p.goto('https://appelant.lumod/?phone=+32470000002');
  await p.waitForSelector('.row-link');
  const btns = p.locator('[data-lumod-copy="liste"]');
  assert.equal(await btns.count(), 3);
  assert.equal(await p.evaluate(() => document.querySelector('[data-lumod-copy="liste"]').nextElementSibling.textContent), '22/05/2007 · 19 ans');
  const before = p.url();
  await setClip(reader, '—');
  await btns.first().click();
  await sleep(150);
  assert.equal(await clip(reader), 'Exemple Alice');
  await btns.first().click({ modifiers: ['Shift'] });
  await sleep(150);
  assert.equal(await clip(reader), '22/05/2007');
  assert.equal(p.url(), before, 'la fiche ne s\'ouvre pas');
  // La ligne reste cliquable pour ouvrir la fiche.
  await p.locator('.row-link').nth(1).click({ position: { x: 600, y: 20 } });
  await p.waitForURL(/\/users\/103\/profile$/);
  // Module « Copie du patient » éteint : la page de choix n'a plus de bouton Copier.
  await storePatch(s.ctl, 'mod.patient-copy', { enabled: false });
  await sleep(300);
  await p.goto('https://appelant.lumod/?phone=+32470000002&manual=1');
  await p.waitForSelector('.row-link');
  assert.equal(await p.locator('[data-lumod-copy="liste"]').count(), 0);
  await storePatch(s.ctl, 'mod.patient-copy', { enabled: true });
  await p.close();
  await reader.close();
});
