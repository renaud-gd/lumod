/*!
 * Lumod — tests de bout en bout : adresses du cabinet (options), enregistrées dans Chrome ; adresses d'exemple uniquement.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Depuis la 3.2.0, les adresses sont enregistrées dans chrome.storage.sync (texte au format de config.txt) ;
// config.txt, s'il existe dans le dossier, ne sert plus que de secours.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareExtension, launch, swWaitFor } from './helpers.mjs';
import { TEST_ID as ID } from './test-key.mjs';

const APP = 'https://exemple-app.orthoadvance.com';
const F1 = 'https://exemple-front1.orthoadvance.com';
const F2 = 'https://exemple-front2.orthoadvance.com';
const ORIGINAL = `# Configuration de test\r\n# 1. Application\r\noa_url = ${APP}\r\n\r\n# 2. Front\r\noa_front_url_1 = ${F1}\r\n# oa_front2_url = ${F2}   (À VÉRIFIER)\r\n\r\nsoftphone_variable = $CALLINGNUMBER\r\n`;
const sessions = [];
after(async () => { for (const s of sessions) await s.close(); });

const storedText = (p) => p.evaluate(() => chrome.storage.sync.get('lumod.configText').then((x) => x['lumod.configText'] ?? null));

/** Lance Lumod et ouvre l'éditeur des adresses (config: texte de config.txt, ou null = absent). */
async function open({ config = ORIGINAL } = {}) {
  const dir = prepareExtension({ config });
  const s = await launch(dir);
  sessions.push(s);
  s.dir = dir;
  const page = await s.ctx.newPage();
  // Adresses présentes : « Modifier les adresses » est rangé (replié) dans Technique ; absentes : écran de configuration dans Général.
  await page.goto(`chrome-extension://${ID}/pages/options.html#${config === null ? 'general' : 'technical'}`);
  if (config !== null) await page.locator('summary', { hasText: 'Modifier les adresses' }).click();
  // 4.0.0 : une seule adresse au premier plan ; les champs séparés sont dans « Réglages avancés ».
  await page.locator('#cfg-ed-simple').waitFor();
  s.page = page;
  return s;
}
// 4.0.0 : les champs séparés sont rangés dans « Réglages avancés » (ouvert ici pour les remplir).
const inputs = (p, key) => {
  p.evaluate(() => document.querySelectorAll('.cfg-ed__advanced').forEach((d) => { d.open = true; })).catch(() => {});
  return p.locator(`input[data-key="${key}"]`);
};
const saveBtn = (p) => p.getByRole('button', { name: 'Enregistrer', exact: true });
const tmpFile = (name, text) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-imp-')), name); fs.writeFileSync(f, text); return f; };

test('pré-remplissage depuis config.txt (secours) : adresses numérotées réunies, ligne en commentaire ignorée', async () => {
  const { page } = await open();
  await page.getByText('Adresses lues dans config.txt').waitFor();
  assert.equal(await inputs(page, 'oa_url').inputValue(), APP);
  assert.equal(await inputs(page, 'oa_front_url').inputValue(), F1);
  assert.equal(await inputs(page, 'oa_front2_url').inputValue(), F2, '4.0.0 : nouvelle version remplie d\'office (déduite)');
  assert.equal(await inputs(page, 'softphone_variable').inputValue(), '$CALLINGNUMBER');
  assert.match(await page.getByText(/^Si vide : https:\/\/exemple-app\.orthoadvance\.com\/apimobile/).textContent(), /\{numero\}/);
  assert.equal(await page.getByText(/^Si vide : https:\/\/exemple-front1/).count(), 0, 'champ rempli : pas d\'indication');
  await inputs(page, 'oa_front_url').fill('');
  await page.getByText('Si vide : https://exemple-front1.orthoadvance.com').waitFor();
  await page.getByText('Source : fichier config.txt du dossier de Lumod').waitFor();
});

test('vérification à la frappe : message clair, champ signalé, enregistrement bloqué tant qu\'une adresse est fausse', async () => {
  const { page } = await open();
  const f2 = inputs(page, 'oa_front2_url');
  await f2.fill('http://exemple-front2.orthoadvance.com');
  await page.getByText('l\'adresse doit commencer par https://').waitFor();
  assert.equal(await f2.getAttribute('aria-invalid'), 'true');
  assert.ok(await saveBtn(page).isDisabled());
  await f2.fill('https://exemple-front2.orthoadvance.com/patients');
  await page.getByText('seulement le domaine : rien après .orthoadvance.com').waitFor();
  await f2.fill(F2.toUpperCase());
  assert.equal(await f2.getAttribute('aria-invalid'), 'false');
  assert.ok(await saveBtn(page).isEnabled());
  await inputs(page, 'oa_url').fill('');
  await page.getByText('valeur vide').waitFor();
  assert.ok(await saveBtn(page).isDisabled(), 'oa_url obligatoire');
});

test('enregistrement dans Chrome : texte gardé (commentaires, fins de ligne), appliqué aussitôt, config.txt intact', async () => {
  const s = await open();
  const { page } = s;
  await inputs(page, 'oa_front2_url').fill(F2);
  await page.getByRole('button', { name: '+ Ajouter une adresse' }).nth(1).click(); // second front classique
  await inputs(page, 'oa_front_url').nth(1).fill('https://autre-front1.orthoadvance.com');
  await page.locator('summary', { hasText: 'Voir le texte enregistré' }).click();
  assert.match(await page.locator('.cfg-ed__preview').textContent(), /oa_front2_url = https:\/\/exemple-front2\.orthoadvance\.com/);
  await saveBtn(page).click();
  await page.getByText('Enregistré et appliqué').first().waitFor();
  assert.equal(await storedText(page), `# Configuration de test\r\n# 1. Application\r\noa_url = ${APP}\r\n\r\n# 2. Front\r\noa_front_url = ${F1}, https://autre-front1.orthoadvance.com\r\n# oa_front2_url = ${F2}   (À VÉRIFIER)\r\noa_front2_url = ${F2}\r\n\r\nsoftphone_variable = $CALLINGNUMBER\r\n`);
  assert.equal(fs.readFileSync(path.join(s.dir, 'config.txt'), 'utf8'), ORIGINAL, 'config.txt jamais modifié');
  // Lumod a relu les adresses : les nouveaux hôtes sont actifs (liste des hôtes et scripts de page).
  await page.locator('.hosts__summary', { hasText: '4 utilisé(s)' }).waitFor();
  await page.getByText('Source : adresses enregistrées dans Chrome').waitFor();
  const matches = await page.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).flatMap((c) => c.matches));
  assert.ok(matches.includes('https://exemple-front2.orthoadvance.com/*'));
  assert.ok(matches.includes('https://autre-front1.orthoadvance.com/*'));
  // Rien d'autre que les réglages et les adresses dans le stockage synchronisé.
  const synced = await page.evaluate(() => chrome.storage.sync.get(null));
  assert.ok(Object.keys(synced).every((k) => k === 'core' || k.startsWith('mod.') || k === 'lumod.configText'), Object.keys(synced).join());
});

test('adresses enregistrées dans Chrome prioritaires sur config.txt ; « Effacer » rend la main à config.txt', async () => {
  const s = await open();
  await inputs(s.page, 'oa_url').fill('https://autre-app.orthoadvance.com');
  await saveBtn(s.page).click();
  await s.page.getByText('Enregistré et appliqué').first().waitFor();
  const hosts = () => s.sw.evaluate(() => chrome.storage.session.get('lumod.config').then((x) => x['lumod.config']));
  await swWaitFor(s.sw, async () => { const c = await chrome.storage.session.get('lumod.config'); return c['lumod.config']?.source === 'chrome' ? true : null; });
  assert.ok((await hosts()).hosts.includes('autre-app.orthoadvance.com'));
  await s.page.getByRole('button', { name: 'Effacer les adresses enregistrées dans Chrome' }).click();
  await s.page.getByRole('button', { name: 'Confirmer' }).click();
  await s.page.getByText('Adresses effacées').first().waitFor();
  assert.equal(await storedText(s.page), null);
  await swWaitFor(s.sw, async () => { const c = await chrome.storage.session.get('lumod.config'); return c['lumod.config']?.source === 'file' ? true : null; });
  assert.ok((await hosts()).hosts.includes('exemple-app.orthoadvance.com'));
});

test('ni adresses ni config.txt : écran de configuration, enregistrement à partir du modèle commenté', async () => {
  const s = await open({ config: null });
  await s.page.getByText('Configurer Lumod').waitFor();
  await s.page.getByText('Aucune adresse enregistrée').waitFor();
  assert.equal(await inputs(s.page, 'oa_url').inputValue(), '');
  await inputs(s.page, 'oa_url').fill(APP);
  await saveBtn(s.page).click();
  await s.page.getByText('Enregistré et appliqué').first().waitFor();
  const text = await storedText(s.page);
  assert.match(text, /Lumod : configuration du cabinet/);
  assert.match(text, /^oa_url = https:\/\/exemple-app\.orthoadvance\.com$/m);
  assert.ok(!/^oa_front_url\s*=/m.test(text), 'exemple du modèle retiré : front déduit de oa_url');
  assert.equal(fs.existsSync(path.join(s.dir, 'config.txt')), false, 'aucun fichier créé');
  await s.page.getByText('C\'est fait : Lumod est configuré.').waitFor();
});

test('« Importer config.txt… » : champs remplis, rien d\'enregistré avant « Enregistrer » ; fichier étranger refusé', async () => {
  const s = await open({ config: null });
  const file = tmpFile('config.txt', `# Copie de sauvegarde\noa_url = ${APP}\noa_front2_url = ${F2}\n`);
  await s.page.locator('.cfg-ed input[type=file]').setInputFiles(file);
  await s.page.getByText('Fichier importé').waitFor();
  assert.equal(await inputs(s.page, 'oa_url').inputValue(), APP);
  assert.equal(await inputs(s.page, 'oa_front2_url').inputValue(), F2);
  assert.equal(await storedText(s.page), null, 'pas encore enregistré');
  await saveBtn(s.page).click();
  await s.page.getByText('Enregistré et appliqué').first().waitFor();
  assert.match(await storedText(s.page), /^# Copie de sauvegarde\noa_url = https:\/\/exemple-app\.orthoadvance\.com\noa_front2_url = /);
  await s.page.locator('.cfg-ed input[type=file]').first().setInputFiles(tmpFile('notes.txt', 'liste de courses\n'));
  await s.page.getByText('Fichier non reconnu').waitFor();
  assert.equal(await inputs(s.page, 'oa_url').inputValue(), APP, 'champs inchangés');
});

test('« Télécharger config.txt » : copie de sauvegarde au format config.txt', async () => {
  const s = await open();
  await inputs(s.page, 'oa_front2_url').fill(F2);
  const [dl] = await Promise.all([s.page.waitForEvent('download'), s.page.getByRole('button', { name: 'Télécharger config.txt' }).click()]);
  assert.equal(dl.suggestedFilename(), 'config.txt');
  assert.ok(fs.readFileSync(await dl.path(), 'utf8').includes(`oa_front2_url = ${F2}`));
  await s.page.getByText('config.txt téléchargé').waitFor();
  assert.equal(await storedText(s.page), null, 'télécharger n\'enregistre pas');
});

test('texte trop long pour Chrome (plus de 7 000 caractères) : refusé avec un message clair, rien d\'enregistré', async () => {
  const s = await open({ config: null });
  const filler = Array.from({ length: 70 }, (_, i) => `# commentaire de remplissage n° ${String(i).padStart(2, '0')} ${'-'.repeat(60)}`).join('\n');
  await s.page.locator('.cfg-ed input[type=file]').setInputFiles(tmpFile('config.txt', `${filler}\noa_url = ${APP}\n`));
  await s.page.getByText('Fichier importé').waitFor();
  await inputs(s.page, 'oa_front2_url').fill(F2);
  await saveBtn(s.page).click();
  await s.page.getByText('7 000 caractères au plus').waitFor();
  assert.equal(await storedText(s.page), null);
});

test('adresses modifiées par la synchronisation (autre poste) : appliquées sans rien faire sur ce poste', async () => {
  const s = await open();
  await s.sw.evaluate((t) => chrome.storage.sync.set({ 'lumod.configText': t }), `oa_url = ${APP}\noa_front2_url = ${F2}\n`);
  const matches = await swWaitFor(s.sw, async () => {
    const m = (await chrome.scripting.getRegisteredContentScripts()).flatMap((c) => c.matches);
    return m.includes('https://exemple-front2.orthoadvance.com/*') ? m : null;
  });
  assert.ok(matches.includes('https://exemple-app.orthoadvance.com/*'));
});

test('config.txt présent : comme en 3.0.0, rien n\'est demandé (Général sans adresses, aucune page ouverte d\'office)', async () => {
  const s = await open();
  await s.page.goto(`chrome-extension://${ID}/pages/options.html#general`);
  await s.page.getByRole('switch', { name: 'Activer Lumod' }).waitFor();
  assert.equal(await s.page.locator('#panel-general input[data-key], #panel-general .hosts').count(), 0);
  assert.equal(await s.page.getByText('Configurer Lumod').count(), 0);
  assert.equal(s.ctx.pages().filter((p) => p !== s.page && p.url().includes('options.html')).length, 0);
});

test('première installation sans adresses : la page de configuration s\'ouvre d\'elle-même (après l\'attente de la synchronisation)', async () => {
  const dir = prepareExtension({ config: null });
  const s = await launch(dir);
  sessions.push(s);
  const deadline = Date.now() + 20000;
  let page;
  while (!page && Date.now() < deadline) {
    page = s.ctx.pages().find((p) => p.url().includes('/pages/options.html#general'));
    if (!page) await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(page, 'options ouvertes');
  await page.getByText('Configurer Lumod').waitFor();
  await page.locator('#panel-general #cfg-ed-simple').waitFor();
});
