/*!
 * Lumod — tests de bout en bout : module « Vigilance clinique » (fiches v1, v2 et secours, fixtures fictives).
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
const APP = 'exemple-app.orthoadvance.com';
const F1 = 'exemple-front1.orthoadvance.com';
const F2 = 'exemple-front2.orthoadvance.com';
const CONFIG = `oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url = https://${F2}\n`;
const BANNER = '[data-lumod-alerts]';
let oa; let s;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  oa = await startFakeOa();
  s = await launch(prepareExtension({ config: CONFIG }), { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitUntil(ctl, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.some((c) => c.id.includes('clinical-alerts'))));
  s.ctl = ctl;
});
after(async () => { await s?.close(); await oa?.close(); });

async function setVC(patch) {
  await storePatch(s.ctl, 'mod.clinical-alerts', patch);
  await sleep(300);
}
async function open(host, params, { wait = true } = {}) {
  const p = await s.ctx.newPage();
  const logs = [];
  p.on('console', (m) => logs.push(m.text()));
  p.logs = logs;
  await p.goto(`https://${host}/fiche?${new URLSearchParams(params)}`);
  if (wait) await p.locator(BANNER).waitFor({ state: 'attached', timeout: 8000 });
  else await sleep(900);
  return p;
}
// Le shadow DOM est fermé (la page ne peut pas y toucher) : le test le lit par le protocole DevTools, qui le traverse.
async function shadowButtons(p) {
  const cdp = await p.context().newCDPSession(p);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const out = [];
  const textOf = (n) => (n.nodeType === 3 ? n.nodeValue : (n.children || []).map(textOf).join(''));
  const walk = (n, inBanner) => {
    const attrs = n.attributes || [];
    const here = inBanner || attrs.includes('data-lumod-alerts');
    if (here && n.localName === 'button') out.push({ id: n.nodeId, text: textOf(n) });
    for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) walk(c, here);
  };
  walk(root, false);
  return { cdp, out };
}
const pills = async (p) => { const { cdp, out } = await shadowButtons(p); await cdp.detach(); return out.map((b) => b.text); };
async function clickPill(p, text) {
  const { cdp, out } = await shadowButtons(p);
  const b = out.find((x) => x.text === text);
  const { model } = await cdp.send('DOM.getBoxModel', { nodeId: b.id });
  const [x1, y1, , , x3, y3] = model.content;
  await cdp.detach();
  await p.mouse.click((x1 + x3) / 2, (y1 + y3) / 2);
}
const count = (p) => p.locator(BANNER).count();
const render = (p, params) => p.evaluate((x) => window.__fx.render(x), params);

test('version 1 : une alerte → bandeau juste sous le bandeau du patient, alertes d\'origine intactes', async () => {
  const p = await open(F1, { v: '1', view: 'Clinique', alerts: 'Allergie latex' });
  assert.deepEqual(await pills(p), ['Allergie latex']);
  const place = await p.evaluate((sel) => ({ prev: document.querySelector(sel).previousElementSibling.id, sticky: getComputedStyle(document.querySelector(sel)).position }), BANNER);
  assert.deepEqual(place, { prev: 'profile-top-bar', sticky: 'sticky' });
  assert.equal(await p.locator('.clinic-alerts span.label-danger').count(), 1, 'alerte d\'origine toujours là');
  assert.ok(await p.locator('.clinic-alerts span.label-danger').isVisible());
  assert.equal(await p.getByRole('region', { name: 'Vigilance clinique' }).count(), 1);
  await p.close();
});

test('aucune alerte, zone absente → rien n\'est ajouté', async () => {
  for (const params of [{ v: '1', alerts: '' }, { v: '1', alerts: 'X', noalertzone: '1' }, { v: '2', alerts: '' }, { v: '2', alerts: 'X', noalertzone: '1' }, { v: 'fallback' }]) {
    const p = await open(params.v === '2' ? F2 : F1, params, { wait: false });
    assert.equal(await count(p), 0, JSON.stringify(params));
    await p.close();
  }
});

test('dix alertes, textes longs et caractères spéciaux : une seule ligne de 44 px, le reste dans « +N », texte brut', async () => {
  const many = Array.from({ length: 9 }, (_, i) => `Alerte n°${i + 1}`);
  const special = '<b>Allergie</b> & « pénicilline » — très long texte qui ne doit jamais casser la page';
  const p = await open(F1, { v: '1', alerts: [...many, special].join('|') });
  await p.setViewportSize({ width: 900, height: 700 });
  await sleep(300);
  const got = await pills(p);
  const more = got.find((x) => /^\+\d+$/.test(x));
  assert.ok(more, `regroupement « +N » présent : ${JSON.stringify(got)}`);
  assert.deepEqual(got.filter((x) => x !== more), [...many, special], 'toutes les alertes restent dans le bandeau');
  assert.equal((await p.locator(BANNER).boundingBox()).height, 44, 'hauteur 44 px');
  assert.equal(await p.locator('b').count(), 0, 'aucune balise injectée');
  // Fenêtre large : plus de place, moins d'alertes regroupées (recalcul au redimensionnement).
  await p.setViewportSize({ width: 2400, height: 800 });
  await sleep(300);
  const wide = (await pills(p)).find((x) => /^\+\d+$/.test(x));
  assert.ok(!wide || Number(wide.slice(1)) < Number(more.slice(1)), `${more} → ${wide}`);
  await p.close();
});

test('aspect natif : 44 px, police d\'OrthoADVANCE, une alerte = une étiquette rectangulaire', async () => {
  const p = await open(F1, { v: '1', alerts: 'Diabète' });
  assert.equal((await p.locator(BANNER).boundingBox()).height, 44);
  const ff = await p.evaluate((sel) => document.querySelector(sel).style.getPropertyValue('--ff'), BANNER);
  assert.equal(ff, await p.evaluate(() => getComputedStyle(document.body).fontFamily));
  assert.deepEqual(await pills(p), ['Diabète'], 'pas de « +N » quand tout tient');
  await p.close();
});

test('suivi en direct : alerte ajoutée tard, retirée, dernière retirée, changement de patient, re-rendu sans doublon', async () => {
  const p = await open(F1, { v: '1', alerts: '' }, { wait: false });
  assert.equal(await count(p), 0);
  await render(p, { v: '1', alerts: 'Diabète' });
  await p.locator(BANNER).waitFor({ state: 'attached' });
  assert.deepEqual(await pills(p), ['Diabète']);
  await render(p, { v: '1', alerts: 'Diabète|Anticoagulant' });
  await p.waitForFunction(() => true); await sleep(400);
  assert.deepEqual(await pills(p), ['Diabète', 'Anticoagulant']);
  await render(p, { v: '1', alerts: 'Anticoagulant' });
  await sleep(400);
  assert.deepEqual(await pills(p), ['Anticoagulant']);
  await render(p, { v: '1', alerts: '' });
  await sleep(400);
  assert.equal(await count(p), 0, 'dernière alerte retirée → bandeau retiré');
  await render(p, { v: '1', prenom: 'Gaspard', nom: 'TESTMAN', alerts: 'Allergie latex' });
  await sleep(400);
  assert.deepEqual(await pills(p), ['Allergie latex'], 'nouveau patient : seulement ses alertes');
  for (let i = 0; i < 5; i++) await render(p, { v: '1', prenom: 'Gaspard', nom: 'TESTMAN', alerts: 'Allergie latex' });
  await sleep(500);
  assert.equal(await count(p), 1, 'pas de doublon après plusieurs rendus');
  await p.close();
});

test('3.1.2 : alerte modifiée sur place par OrthoADVANCE (texte seul, sans nouvel élément) → bandeau à jour', async () => {
  const p = await open(F1, { v: '1', alerts: 'Diabète|Anticoagulant' });
  assert.deepEqual(await pills(p), ['Diabète', 'Anticoagulant']);
  await p.evaluate(() => { document.querySelector('.clinic-alerts .label-danger').firstChild.nodeValue = 'Diabète type 1'; });
  await sleep(500);
  assert.deepEqual(await pills(p), ['Diabète type 1', 'Anticoagulant']);
  await p.close();
});

test('3.1.2 : bandeau du patient absent (hors fiche) → aucun bandeau, même si des alertes restent dans la page', async () => {
  const p = await open(F1, { v: '1', alerts: 'Diabète' });
  await p.evaluate(() => document.querySelector('oa-user-profile-top').remove());
  await sleep(500);
  assert.equal(await count(p), 0);
  await p.close();
});

test('clic : transmis à l\'élément d\'origine d\'OrthoADVANCE (v1 et v2)', async () => {
  const p1 = await open(F1, { v: '1', alerts: 'Diabète' });
  await clickPill(p1, 'Diabète');
  assert.equal(await p1.evaluate(() => window.__fx.clicks), 1);
  await p1.close();
  const p2 = await open(F2, { v: '2', alerts: 'Allergie latex|Diabète' });
  assert.deepEqual(await pills(p2), ['Allergie latex', 'Diabète']);
  await clickPill(p2, 'Diabète');
  assert.equal(await p2.evaluate(() => window.__fx.clicks), 1);
  const prev = await p2.evaluate((sel) => document.querySelector(sel).previousElementSibling.localName, BANNER);
  assert.equal(prev, 'app-user-profile-bar');
  await p2.close();
});

test('bandeau collant : ne masque pas le haut de la page et reste visible en défilant', async () => {
  const p = await open(F1, { v: '1', alerts: 'Diabète' });
  const bar = await p.locator('#profile-top-bar').boundingBox();
  const b = await p.locator(BANNER).boundingBox();
  assert.ok(b.y >= bar.y + bar.height - 1, 'sous le bandeau du patient, sans le recouvrir');
  await p.mouse.wheel(0, 900);
  await sleep(300);
  const after = await p.locator(BANNER).boundingBox();
  assert.ok(after.y >= -1 && after.y < 5, `reste en haut (y=${after.y})`);
  await setVC({ sticky: false });
  await p.reload(); await p.locator(BANNER).waitFor({ state: 'attached' });
  assert.equal(await p.evaluate((sel) => getComputedStyle(document.querySelector(sel)).position, BANNER), 'static');
  await setVC({ sticky: true });
  await p.close();
});

test('vues : Clinique et bêta par défaut, Secrétariat seulement si activé', async () => {
  let p = await open(F1, { v: '1', view: 'Secrétariat', alerts: 'Diabète' }, { wait: false });
  assert.equal(await count(p), 0);
  await setVC({ showSecretariat: true });
  await p.locator(BANNER).waitFor({ state: 'attached' });
  await setVC({ showSecretariat: false, showBeta: false });
  await p.close();
  p = await open(F2, { v: '2', alerts: 'Diabète' }, { wait: false });
  assert.equal(await count(p), 0, 'bêta désactivée');
  await setVC({ showBeta: true });
  await p.locator(BANNER).waitFor({ state: 'attached' });
  await p.close();
  await setVC({ showClinique: false });
  p = await open(F1, { v: '1', view: 'Clinique', alerts: 'Diabète' }, { wait: false });
  assert.equal(await count(p), 0);
  await setVC({ showClinique: true });
  await p.close();
});

test('module désactivé → aucun bandeau', async () => {
  await setVC({ enabled: false });
  const p = await open(F1, { v: '1', alerts: 'Diabète' }, { wait: false });
  assert.equal(await count(p), 0);
  await setVC({ enabled: true });
  await p.locator(BANNER).waitFor({ state: 'attached', timeout: 8000 });
  await p.close();
});

// État de l'animation : nom d'animation calculé sur le bloc du bandeau (lu par DevTools, à travers le shadow DOM fermé).
async function animated(p) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let box = null;
  const walk = (n, inBanner) => {
    const here = inBanner || (n.attributes || []).includes('data-lumod-alerts');
    const cls = (n.attributes || [])[(n.attributes || []).indexOf('class') + 1];
    if (here && n.localName === 'div' && (n.attributes || []).includes('class') && /^b\b/.test(cls)) box ??= n;
    for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) walk(c, here);
  };
  walk(root, false);
  const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId: box.nodeId });
  await cdp.detach();
  return computedStyle.find((x) => x.name === 'animation-name').value === 'pulse';
}

test('animation : 10 s à l\'ouverture puis arrêt, continue, aucune, arrêt au survol, réduction des animations', async () => {
  let p = await open(F1, { v: '1', alerts: 'Diabète' });
  await p.mouse.move(5, 700);
  assert.ok(await animated(p), 'anime à l\'ouverture');
  await sleep(10600);
  assert.ok(!(await animated(p)), 'arrêtée après 10 s');
  await p.close();

  await setVC({ animation: 'continuous' });
  p = await open(F1, { v: '1', alerts: 'Diabète' });
  await p.mouse.move(5, 700);
  await sleep(10500);
  assert.ok(await animated(p), 'continue');
  await p.locator(BANNER).hover({ position: { x: 4, y: 4 } });
  await sleep(300);
  assert.ok(!(await animated(p)), 'arrêt au survol');
  await p.close();

  await setVC({ animation: 'off' });
  p = await open(F1, { v: '1', alerts: 'Diabète' });
  await p.mouse.move(5, 700);
  assert.ok(!(await animated(p)), 'aucune');
  await p.close();

  await setVC({ animation: 'continuous' });
  p = await s.ctx.newPage();
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(`https://${F1}/fiche?v=1&alerts=Diab%C3%A8te`);
  await p.locator(BANNER).waitFor({ state: 'attached' });
  await p.mouse.move(5, 700);
  assert.ok(!(await animated(p)), 'réduction des animations respectée');
  await p.close();
  await setVC({ animation: 'start' });
});

test('texte grand ; thème sombre du système sans effet (OrthoADVANCE reste clair) ; contraste AA', async () => {
  await setVC({ textSize: 'large' });
  const p = await s.ctx.newPage();
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.goto(`https://${F1}/fiche?v=1&alerts=Diab%C3%A8te`);
  await p.locator(BANNER).waitFor({ state: 'attached' });
  const fs = await p.evaluate((sel) => document.querySelector(sel).style.getPropertyValue('--fs'), BANNER);
  assert.equal(fs, '16px');
  assert.equal((await p.locator(BANNER).boundingBox()).height, 44, 'toujours 44 px en grand texte');
  await setVC({ textSize: 'normal' });
  await p.close();
  // Contrastes calculés : blanc sur le rouge du bandeau (#b3261e) et sur le rouge le plus clair de l'animation (#d1342b), étiquette #8c1d16 sur blanc.
  const lum = (hex) => { const c = hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [a, b] of [['ffffff', 'b3261e'], ['ffffff', 'd1342b'], ['8c1d16', 'ffffff']]) assert.ok(ratio(a, b) >= 4.5, `${a}/${b} = ${ratio(a, b).toFixed(2)}`);
});

test('confidentialité : aucun texte d\'alerte ni nom stocké ou journalisé, même en mode débogage', async () => {
  await storePatch(s.ctl, 'core', { debug: true });
  await sleep(300);
  const p = await open(F1, { v: '1', prenom: 'Gaspard', nom: 'TESTMAN', alerts: 'Allergie latex|Anticoagulant' });
  await render(p, { v: '1', prenom: 'Gaspard', nom: 'TESTMAN', alerts: 'Anticoagulant' });
  await sleep(500);
  const stored = JSON.stringify(await s.ctl.evaluate(async () => ({ l: await chrome.storage.local.get(null), y: await chrome.storage.sync.get(null), s: await chrome.storage.session.get(null) })));
  const logs = p.logs.join('\n');
  assert.ok(logs.includes('[Lumod:vigilance]'), 'les journaux de débogage existent');
  for (const w of ['Allergie', 'Anticoagulant', 'Gaspard', 'TESTMAN']) {
    assert.ok(!stored.includes(w), `« ${w} » stocké`);
    assert.ok(!logs.includes(w), `« ${w} » journalisé`);
  }
  await storePatch(s.ctl, 'core', { debug: false });
  await p.close();
});
