/*!
 * Lumod — outil de développement (non livré) : refait les images de la fiche du Chrome Web Store.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Usage : npm run store-images [-- --remplacer]
// Lance Chrome for Testing avec la vraie extension (extension/), un faux OrthoADVANCE local en HTTPS et des
// données FICTIVES, capture l'interface réelle de Lumod en haute définition, puis la met en page
// (tools/store-images/cadre.html : titre, sous-titre, points forts, fenêtre de navigateur) :
//   captures/1-appel-entrant.png   page de Lumod à l'arrivée d'un appel (dossiers, rendez-vous, montants)
//   captures/2-fiche-patient.png   fiche patient (fiche-demo.html) : Vigilance clinique, rendez-vous du jour, appel
//   captures/3-numero-inconnu.png  « Aucun dossier » : créer un dossier, un correspondant, un contact ; chercher par nom
//   captures/4-patients-du-jour.png fenêtre de l'extension : recherche et patients du jour (4.0.0)
//   captures/5-confidentialite.png Options › Général : fonctions activables, tout reste dans Chrome
//   vignette-440x280.png           tools/store-images/vignette.html
//   vignette-1400x560.png          tools/store-images/vignette-large.html (grande vignette promotionnelle, facultative)
//   icone-128.png                  copie de extension/icons/lumod-on-128.png
// Images finales en PNG 24 bits sans transparence (exigé par le Store).
// Par défaut, écrit dans livraison/Lumod-<version>-store-images/ pour relecture ; --remplacer écrit dans store/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchWithExtension, waitUntil } from './chrome.mjs';
import { toRgbPng } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'tools', 'store-images');
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
const OUT = process.argv.includes('--remplacer') ? path.join(ROOT, 'store') : path.resolve(ROOT, '..', 'livraison', `Lumod-${version}-store-images`);
const APP = 'exemple-app.orthoadvance.com';
const FRONT = 'exemple-front1.orthoadvance.com';
const CONFIG = `# Adresses d'exemple (captures du Chrome Web Store)\noa_url = https://${APP}\noa_front_url = https://${FRONT}\n`;
const PHONE = { list: '+32470000000', one: '+32470000001', none: '+32470000009' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (t) => String(t).replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/ :/g, '\u00a0:').replace(/ \?/g, '\u00a0?').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Date de RDV écrite comme OrthoADVANCE, à days jours d'aujourd'hui. */
function oaDate(days, time) {
  const d = new Date(); d.setDate(d.getDate() + days);
  const wd = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const mo = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  return `${wd[d.getDay()]} ${d.getDate()} ${mo[d.getMonth()]} ${d.getFullYear()} à ${time}`;
}
/** Heure affichée dans les captures : aujourd'hui à 10:05 (horloge des pages figée), RDV du jour à 10:30. */
const NOW = new Date(new Date().setHours(10, 5, 0, 0));
const soonTime = () => '10:30';

/** Dossiers FICTIFS (à modifier ici). */
const ROWS = [
  { id: '301', prenom: 'Léa', nom: 'EXEMPLE', birth: '09/01/2016', etat: '', rdvs: [oaDate(0, soonTime()), oaDate(21, '10:15')], solde: '' },
  { id: '302', prenom: 'Tom', nom: 'EXEMPLE', birth: '12/03/2012', etat: '', rdvs: [oaDate(2, '09:00')], solde: '45,00 €' },
  { id: '303', prenom: 'Zoé', nom: 'EXEMPLE', birth: '05/05/2017', etat: '', rdvs: [oaDate(6, '11:15'), oaDate(34, '14:00')], solde: '' },
  { id: '304', prenom: 'Marc', nom: 'EXEMPLE', birth: '01/06/1980', etat: 'Archivé', rdvs: [], solde: '' },
];

function resultsPage(rows) {
  const head = ['Naissance', 'Prénom', 'Nom', 'Portable', 'Email', 'Ville', 'État patient', 'Prochain RDV', 'À régler', 'ID'];
  const rdv = (r) => `<ul class="list-unstyled">${r.rdvs.map((x, i) => `<li><a href="/users/${r.id}/rdv/${i + 1}/view">${x}</a></li>`).join('')}</ul>`;
  const tr = (r) => `<tr><td>${r.birth}</td><td>${r.prenom}</td><td><a href="/users/${r.id}/profile">${r.nom}</a></td><td>0470000000</td><td></td><td>Exempleville</td><td>${r.etat || '<i class="fa fa-check"></i>'}</td><td>${rdv(r)}</td><td>${r.solde}</td><td>${r.id}</td></tr>`;
  return `<!doctype html><html><body><form id="form-search"></form><table id="browse-list"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></body></html>`;
}

/** Faux OrthoADVANCE local (certificat auto-signé, tous les domaines résolus vers lui). */
async function startServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-store-oa-'));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=exemple.orthoadvance.com',
    '-addext', 'subjectAltName=DNS:*.orthoadvance.com,DNS:appelant.lumod'], { stdio: 'ignore' });
  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const host = (req.headers.host || '').split(':')[0];
    const url = new URL(req.url, `https://${host}`);
    const html = (body) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(body); };
    if (host === APP && url.pathname === '/users/recherche/;manage_users') {
      const digits = (url.searchParams.get('phone_numbers') || '').replace(/\D/g, '').slice(-9);
      // Recherche par nom (capture 3) : sans tenir compte des accents ni des majuscules.
      const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const title = fold(url.searchParams.get('searchable_title') || '');
      const rows = title ? ROWS.filter((r) => fold(`${r.prenom} ${r.nom}`).includes(title))
        : digits === PHONE.list.slice(-9) ? ROWS : digits === PHONE.one.slice(-9) ? ROWS.slice(0, 1) : [];
      return html(resultsPage(rows));
    }
    // Fiche de Léa (ouverte depuis l'appel) et page de démonstration : même fiche fictive.
    if ((host === APP && url.pathname === '/users/301/profile') || url.pathname === '/fiche-demo') {
      return html(fs.readFileSync(path.join(SRC, 'fiche-demo.html'), 'utf8').replace('{{RDV}}', `Aujourd'hui à ${soonTime()}`));
    }
    if (host === APP && url.pathname === '/planning/calendar/;today_patient_json_view') {
      // Patients du jour FICTIFS (capture 4), heures autour de 10:05.
      const at = (hh, mm) => new Date(new Date(NOW).setHours(hh, mm, 0, 0)).toISOString();
      const list = [['311', 'Noah EXEMPLE', '11 ans', 8, 30], ['312', 'Emma TEST', '14 ans', 9, 15], ['301', 'Léa EXEMPLE', '10 ans', 10, 30],
        ['313', 'Lucas EXEMPLE', '13 ans', 11, 0], ['303', 'Zoé EXEMPLE', '9 ans', 14, 0], ['302', 'Tom EXEMPLE', '14 ans', 15, 30], ['314', 'Inès TEST', '12 ans', 16, 15]];
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end(JSON.stringify({ today_patients: list.map(([name, value, age, hh, mm]) => ({ name, value, age, rdv: { dtime: at(hh, mm), js_link: `https://${FRONT}/ang/#!/users/${name}/rdv/` } })) }));
    }
    if (url.pathname === '/formulaire-demo') return html(fs.readFileSync(path.join(SRC, 'formulaire-demo.html'), 'utf8'));
    return html(`<!doctype html><title>${host}</title>`);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { port: server.address().port, close: () => new Promise((r) => server.close(r)) };
}

const save = (file, buf) => {
  const dest = path.join(OUT, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  toRgbPng(dest);
  console.log(`  ${path.relative(path.dirname(ROOT), dest)}`);
};

/** Capture brute en haute définition (×2) ; largeur w affichée sur SHOT_W px dans la fenêtre (même proportion). */
async function raw(page, w = SHOT_W, h = Math.round((w * SHOT_H) / SHOT_W)) {
  await page.setViewportSize({ width: w, height: h });
  await sleep(400);
  await page.mouse.move(w - 1, h - 1);
  return page.screenshot({ scale: 'device' });
}

const LOGO = `data:image/svg+xml;base64,${fs.readFileSync(path.join(ROOT, 'extension', 'icons', 'lumod.svg')).toString('base64')}`;
const SHOT_W = 1080;
const SHOT_H = 520;
const TOP = 232;

/** Met une capture en page : titre, sous-titre, points forts, fenêtre de navigateur (1280 × 800). */
async function compose(ctx, file, { feature, title, sub, url, shot }) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  const html = fs.readFileSync(path.join(SRC, 'cadre.html'), 'utf8')
    .replaceAll('{{LOGO}}', LOGO).replace('{{FEATURE}}', esc(feature)).replace('{{TITLE}}', title).replace('{{SUB}}', esc(sub))
    .replace('{{URL}}', esc(url)).replace('{{TOP}}', String(TOP)).replace('{{W}}', String(SHOT_W))
        .replace('{{SHOT}}', `data:image/png;base64,${shot.toString('base64')}`);
  await page.setContent(html);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
  await sleep(300);
  save(file, await page.screenshot({ scale: 'css' }));
  await page.close();
}

const server = await startServer();
const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-store-ext-'));
fs.cpSync(path.join(ROOT, 'extension'), ext, { recursive: true, filter: (x) => path.basename(x) !== 'config.txt' && !path.basename(x).startsWith('.') });
const s = await launchWithExtension(ext, { args: ['--ignore-certificate-errors', `--host-resolver-rules=MAP * 127.0.0.1:${server.port}, EXCLUDE localhost`, '--lang=fr', '--force-device-scale-factor=2'] });
const base = `chrome-extension://${s.extensionId}`;
await s.ctx.clock.setFixedTime(NOW); // « dans 25 min » quelle que soit l'heure de la capture
try {
  console.log(`Images de la fiche du Store (Lumod ${version}) :`);
  const page = await s.ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/pages/options.html#general`);
  // Adresses d'exemple enregistrées comme le fait « Configurer Lumod » ; scripts de page actifs sur ces hôtes.
  // Bandeau Vigilance sans animation (capture nette), e-mail complété sur ce poste, une fiche par appel.
  await page.evaluate((t) => chrome.storage.sync.set({ 'lumod.configText': t, 'mod.clinical-alerts': { animation: 'off' }, 'mod.caller-file': { reuseTab: 'new' } }), CONFIG);
  await page.evaluate(() => chrome.storage.local.set({ 'device.mod.quick-call': { emailCheck: true } }));
  await waitUntil(page, () => chrome.scripting.getRegisteredContentScripts().then((x) => x.length >= 3), null, { timeout: 15000 });
  for (const p of s.ctx.pages()) if (p !== page) await p.close(); // page de configuration ouverte à l'installation
  const shots = {};

  // 1. Appel entrant : liste des dossiers.
  let p = await s.ctx.newPage();
  await p.setViewportSize({ width: SHOT_W, height: SHOT_H });
  await p.goto(`https://appelant.lumod/?phone=${encodeURIComponent(PHONE.list)}`).catch(() => {});
  await p.waitForSelector('.row-link', { timeout: 15000 });
  await p.evaluate(() => document.activeElement?.blur());
  shots.list = await raw(p, 1240);
  await p.close();

  // 2. Un seul dossier : fiche ouverte directement, Vigilance clinique et bandeau « Rendez-vous aujourd'hui ».
  p = await s.ctx.newPage();
  await p.setViewportSize({ width: SHOT_W, height: SHOT_H });
  await p.goto(`https://appelant.lumod/?phone=${encodeURIComponent(PHONE.one)}`).catch(() => {});
  await p.waitForSelector('#profile-top-bar', { timeout: 15000 });
  await p.locator('[data-lumod-alerts]').waitFor({ state: 'attached', timeout: 15000 });
  await p.locator('[data-lumod-today]').waitFor({ state: 'attached', timeout: 15000 });
  await p.waitForFunction(() => document.querySelectorAll('[data-lumod="quick-call"][data-number]').length >= 2, null, { timeout: 15000 });
  // Le bandeau calcule « dans 25 min » dans le monde isolé de l'extension, que l'horloge figée de Playwright
  // n'atteint pas : même heure figée injectée là, puis attente de sa mise à jour (toutes les 30 s).
  await s.sw.evaluate(async (now) => {
    const [tab] = await chrome.tabs.query({ url: 'https://*/users/301/profile' });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (t) => { Date.now = () => t; }, args: [now] });
  }, NOW.getTime());
  await sleep(31000);
  shots.fiche = await raw(p, SHOT_W, SHOT_H);
  await p.close();

  // 3. Numéro inconnu : créer, ou chercher par nom.
  p = await s.ctx.newPage();
  await p.setViewportSize({ width: SHOT_W, height: SHOT_H });
  await p.goto(`https://appelant.lumod/?phone=${encodeURIComponent(PHONE.none)}`).catch(() => {});
  await p.waitForSelector('#lk-query', { timeout: 15000 });
  // Résultats affichés au fil de la frappe, sous la zone de recherche.
  await p.type('#lk-query', 'léa exe', { delay: 60 });
  await p.waitForSelector('#lk-qres .row-link', { timeout: 15000 });
  await p.evaluate(() => document.activeElement?.blur());
  shots.none = await raw(p, 1240);
  await p.close();

  // 4. Fenêtre de l'extension : recherche et patients du jour, présentée au centre de la capture.
  p = await s.ctx.newPage();
  await p.setViewportSize({ width: SHOT_W, height: SHOT_H });
  await p.goto(`${base}/pages/popup.html`);
  await p.waitForSelector('.pop-row--today', { timeout: 15000 });
  await p.addStyleTag({ content: 'html{background:linear-gradient(135deg,#eef4fb,#f7f3ff)!important;min-height:100%;display:grid;justify-content:center;align-content:start;padding-top:14px} body{border-radius:14px;box-shadow:0 18px 40px rgba(15,23,42,.18);overflow:hidden}' });
  await p.evaluate(() => document.activeElement?.blur());
  shots.form = await raw(p, SHOT_W, SHOT_H);
  await p.close();

  // 5. Options › Général : chaque fonction s'active séparément.
  await page.goto(`${base}/pages/options.html#general`);
  await sleep(600);
  shots.options = await raw(page, 1180);

  await compose(s.ctx, 'captures/1-appel-entrant.png', {
    feature: 'Fiche appelant', url: 'Lumod — Fiche appelant', shot: shots.list,
    title: 'Le téléphone sonne : <em>la bonne fiche est déjà là</em>',
    sub: 'Lumod cherche le numéro dans OrthoADVANCE : dossiers, rendez-vous à venir et montants à régler, en un coup d\'œil.',
  });
  await compose(s.ctx, 'captures/2-fiche-patient.png', {
    feature: 'Vigilance clinique', url: 'OrthoADVANCE — Dossier patient', shot: shots.fiche,
    title: 'Les alertes importantes, <em>impossibles à manquer</em>',
    sub: 'Allergies et traitements en haut de la fiche, rendez-vous du jour rappelé, appel en un clic.',
  });
  await compose(s.ctx, 'captures/3-numero-inconnu.png', {
    feature: 'Numéro inconnu', url: 'Lumod — Fiche appelant', shot: shots.none,
    title: 'Numéro inconnu ? <em>Créez le dossier en un clic</em>',
    sub: 'Le numéro est déjà inscrit dans le bon champ. Ou tapez un nom ou une date : les dossiers s’affichent au fil de la frappe.',
  });
  await compose(s.ctx, 'captures/4-patients-du-jour.png', {
    feature: 'Patients du jour', url: 'Lumod', shot: shots.form,
    title: 'La journée du cabinet, <em>à un clic</em>',
    sub: 'Patients attendus aujourd’hui avec l’heure du rendez-vous, recherche par nom, date ou numéro : un clic ouvre le dossier.',
  });
  await compose(s.ctx, 'captures/5-confidentialite.png', {
    feature: 'Confidentialité', url: 'Lumod — Options', shot: shots.options,
    title: 'Tout reste <em>dans Chrome</em>',
    sub: 'Aucun serveur, aucun compte, aucune publicité, aucune donnée de patient enregistrée.',
  });

  // Vignettes : petite (440 × 280, obligatoire) et grande (1400 × 560, facultative).
  for (const [file, w, h, src] of [['vignette-440x280.png', 440, 280, 'vignette.html'], ['vignette-1400x560.png', 1400, 560, 'vignette-large.html']]) {
    const v = await s.ctx.newPage();
    await v.setViewportSize({ width: w, height: h });
    await v.setContent(fs.readFileSync(path.join(SRC, src), 'utf8').replaceAll('{{LOGO}}', LOGO).replace('{{SHOT}}', `data:image/png;base64,${shots.list.toString('base64')}`));
    await v.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
    await sleep(300);
    save(file, await v.screenshot({ scale: 'css' }));
    await v.close();
  }

  fs.copyFileSync(path.join(ROOT, 'extension', 'icons', 'lumod-on-128.png'), path.join(OUT, 'icone-128.png'));
  console.log(`  ${path.relative(path.dirname(ROOT), path.join(OUT, 'icone-128.png'))}`);
} finally {
  await s.close();
  await server.close();
}
