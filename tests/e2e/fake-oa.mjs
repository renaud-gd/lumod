/*!
 * Lumod — faux serveur OrthoADVANCE en HTTPS local, pour les tests (données entièrement fictives).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Chromium est lancé avec --host-resolver-rules : tous les domaines testés pointent vers ce serveur local
// (port libre choisi au démarrage ; les adresses restent https://… sans port côté extension).
// Le scénario de recherche dépend des 8 derniers chiffres du numéro demandé (voir SCENARIOS).
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ficheHtml } from './fixtures-oa.mjs';

export const APP = 'exemple-app.orthoadvance.com';
export const FRONT = 'exemple-front1.orthoadvance.com';

/** Numéros de test (fictifs) → scénario. */
export const SCENARIOS = {
  '470000000': 'none',
  '470000001': 'one',
  '470000002': 'many',
  '470000003': 'login',
  '470000004': 'network',
  '470000005': 'http',
  '470000006': 'today', // 3.6.0 : un dossier avec un RDV aujourd'hui dans 20 min
  '470000007': 'todaymany', // 3.6.0 : le même, parmi deux dossiers
};

/** Date de RDV écrite comme OrthoADVANCE : « Mercredi 28 Octobre 2026 à 10:15 (Dans 2 jours.) ». */
export function oaDate(daysFromToday, time = '10:15') {
  const d = new Date(); d.setDate(d.getDate() + daysFromToday);
  const days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const rel = daysFromToday === 0 ? "Aujourd'hui" : `Dans ${daysFromToday} jours`;
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} à ${time} (${rel}.)`;
}

// Dossiers fictifs (aucune donnée réelle).
const ROWS = [
  { id: '101', nom: 'EXEMPLE', prenom: 'Alice', birth: '22/05/2007', mobile: '0470000002', etat: '', rdvs: [oaDate(2), oaDate(9, '17:15')], solde: '496,45 €' },
  { id: '102', nom: 'EXEMPLE', prenom: 'Bruno', birth: '03/04/2014', mobile: '0470000002', etat: 'Archivé', rdvs: [], solde: '' },
  { id: '103', nom: 'TEST', prenom: 'Chloé', birth: '09/07/2010', mobile: '0470000002', etat: '', rdv: oaDate(58, '15:45'), solde: '0,00 €' },
];

// Comme OA : une liste <ul><li> par RDV à venir (éventuellement vide) ; « rdv » seul = texte brut dans la cellule.
const rdvCell = (r) => (r.rdvs
  ? `<div><ul class="list-unstyled">${r.rdvs.map((x, i) => `<li><a href="/users/${r.id}/rdv/${i + 1}/view">${x}</a></li>`).join('')}</ul></div>`
  : r.rdv);

/** 3.6.0 : dossier fictif avec un RDV aujourd'hui, environ 20 min après le chargement de la page (23:59 au plus tard). */
export function todayRow() {
  const d = new Date(Math.min(Date.now() + 20 * 60000, new Date().setHours(23, 59, 0, 0)));
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { id: '104', nom: 'TEST', prenom: 'Daphné', birth: '12/12/2012', mobile: '0470000006', etat: '', rdvs: [oaDate(0, time), oaDate(14)], solde: '' };
}

function resultsPage(rows) {
  const head = ['Naissance', 'Prénom', 'Nom', 'Portable', 'Email', 'Ville', 'État patient', 'Prochain RDV', 'À régler', 'ID'];
  const tr = (r) => `<tr><td>${r.birth}</td><td>${r.prenom}</td><td><a href="/users/${r.id}/profile">${r.nom}</a></td><td>${r.mobile}</td><td></td><td>Exempleville</td><td>${r.etat || '<i class="fa fa-check"></i>'}</td><td>${rdvCell(r)}</td><td>${r.solde}</td><td>${r.id}</td></tr>`;
  return `<!doctype html><html><body><form id="form-search"></form><table id="browse-list"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></body></html>`;
}

function certificate(dir) {
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  if (!fs.existsSync(cert)) {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=exemple.orthoadvance.com',
      '-addext', 'subjectAltName=DNS:*.orthoadvance.com,DNS:appelant.lumod,DNS:fiche-appelant.test,DNS:*.lumod,DNS:*.test'], { stdio: 'ignore' });
  }
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

export async function startFakeOa({ port = 0 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-oa-'));
  const state = { requests: [], callbacks: [], callbackDelay: 0, loggedIn: true, jsonSearch: false };
  const server = https.createServer(certificate(dir), (req, res) => {
    const host = (req.headers.host || '').split(':')[0];
    const url = new URL(req.url, `https://${host}`);
    state.requests.push({ host, path: url.pathname, search: url.search, cookie: req.headers.cookie || '' });
    const html = (body, status = 200) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }); res.end(body); };

    if (host === APP && url.pathname === '/users/recherche/;manage_users') {
      // 3.6.0 : recherche par nom (searchable_title, sensible aux accents comme on ne sait pas ce que fait OA)
      // et/ou date de naissance (birthday deux fois en AAAA-MM-JJ, birthday-french-1/2 en JJ/MM/AAAA).
      const title = (url.searchParams.get('searchable_title') || '').toLowerCase();
      const births = url.searchParams.getAll('birthday').filter(Boolean);
      if (title || births.length) {
        if (!state.loggedIn) return html('<!doctype html><form><input type="password"></form>');
        const fr = births[0]?.split('-').reverse().join('/');
        if (births.length && (births.length !== 2 || url.searchParams.get('birthday-french-1') !== fr || url.searchParams.get('birthday-french-2') !== fr)) return html('plage invalide', 500);
        const all = [...ROWS, todayRow()];
        return html(resultsPage(all.filter((r) => (!title || `${r.prenom} ${r.nom}`.toLowerCase().includes(title)) && (!fr || r.birth === fr))));
      }
      const phone = url.searchParams.get('phone_numbers');
      if (phone === null) return html('<!doctype html><form id="form-search"></form><table id="browse-list"><thead><tr><th>Nom</th></tr></thead><tbody></tbody></table>');
      const scenario = SCENARIOS[phone.replace(/\D/g, '').slice(-9)] || 'none';
      // 4.0.0 : comme le vrai OA sans session, renvoi (302) vers la page de connexion de l'interface.
      if (scenario === 'login') { res.writeHead(302, { location: `https://${FRONT}/ang/#!/login` }); return res.end(); }
      if (!state.loggedIn) return html('<!doctype html><form><input type="password"></form>');
      if (scenario === 'network') return req.socket.destroy();
      if (scenario === 'http') return html('erreur', 500);
      const found = { one: ROWS.slice(0, 1), many: ROWS, today: [todayRow()], todaymany: [todayRow(), ROWS[1]] }[scenario] || [];
      return html(resultsPage(found));
    }
    if (host === APP && url.pathname === '/planning/calendar/;today_patient_json_view') {
      // 4.0.0 : patients du jour (fictifs), dont un rendez-vous déjà passé.
      if (!state.loggedIn) return html('<!doctype html><form><input type="password"></form>');
      const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
      const today_patients = [
        { name: '104', value: 'Daphné TEST', age: '13 ans', rdv: { dtime: at(23, 50), js_link: `https://${FRONT}/ang/#!/users/104/rdv/`, observations: 'NE DOIT JAMAIS ÊTRE AFFICHÉ' } },
        { name: '101', value: 'Alice EXEMPLE', age: '19 ans', rdv: { dtime: at(0, 5), js_link: `https://${FRONT}/ang/#!/users/101/rdv/` } },
      ];
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end(JSON.stringify({ today_patients, enumerates: {} }));
    }
    if (host === APP && url.pathname === '/users/recherche/;search_json') {
      // 4.0.0 : moteur rapide d'OA (JSON). Désactivé par défaut (comme une version d'OA qui ne l'aurait pas) :
      // les autres tests passent ainsi par la page de recherche classique ; state.jsonSearch = true pour l'activer.
      // Réponse HTML (et non 404) : Lumod doit repasser par la page classique sans erreur dans la console.
      if (!state.jsonSearch) return html('<!doctype html><title>OrthoADVANCE</title><p>Page introuvable</p>');
      if (!state.loggedIn) return html('<!doctype html><form><input type="password"></form>');
      const q = (url.searchParams.get('q') || '').trim();
      const group = url.searchParams.get('group') || 'patients';
      let found;
      if (/^[+\d\s./-]+$/.test(q) && q.replace(/\D/g, '').length >= 8) {
        const scenario = SCENARIOS[q.replace(/\D/g, '').slice(-9)] || 'none';
        if (scenario === 'login') { res.writeHead(302, { location: `https://${FRONT}/ang/#!/login` }); return res.end(); }
        if (scenario === 'network') return req.socket.destroy();
        if (scenario === 'http') return html('erreur', 500);
        found = { one: ROWS.slice(0, 1), many: ROWS, today: [todayRow()], todaymany: [todayRow(), ROWS[1]] }[scenario] || [];
      } else {
        const date = /\d{2}\/\d{2}\/\d{4}/.exec(q)?.[0];
        const words = q.replace(date || '', ' ').toLowerCase().split(/\s+/).filter(Boolean);
        found = [...ROWS, todayRow()].filter((r) => (!date || r.birth === date) && words.every((w) => `${r.prenom} ${r.nom}`.toLowerCase().includes(w)));
      }
      const archived = (r) => /archiv/i.test(r.etat);
      const results = found.filter((r) => (group === 'archives') === archived(r)).map((r) => ({
        name: r.id, abspath: `/users/${r.id}`, js_link: `https://${FRONT}/ang/#!/users/${r.id}`, is_patient: true,
        lastname: r.nom, firstname: r.prenom, birthday: r.birth, address_town: 'Exempleville', age: 10,
        icons: [{ icon: 'fa-user', title: archived(r) ? 'Dossier clos' : 'Dossier ouvert', color: '#1199DD' }],
        rdvs: (r.rdvs || (r.rdv ? [r.rdv] : [])).map((title, i) => ({ name: String(i + 1), title })),
        rdvs_to_take: [], unpaid: r.solde && r.solde !== '0,00 €' ? r.solde : null,
      }));
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end(JSON.stringify({ results, counters: { patients: results.length }, has_one_cabinet: true, enumerates: {} }));
    }
    if (host === APP && /^\/users\/\d+\/profile$/.test(url.pathname)) return html(`<!doctype html><title>Fiche</title><h1 id="profile">Fiche ${url.pathname.split('/')[2]}</h1>`);
    if (host === APP && url.pathname === '/apimobile/backend/v2/voip/providers/generic/callback') {
      state.callbacks.push({ phone: url.searchParams.get('phone'), internal: url.searchParams.get('internal_number'), at: Date.now() });
      setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"success":true}'); }, state.callbackDelay);
      return;
    }
    if (host === FRONT && url.pathname === '/ang/') {
      // Formulaire de création (patient ou correspondant, même composant) : trois champs téléphone.
      // Comme OA : composant avec liste des pays (réglée sur BE).
      const field = (label, id) => `<div class="form-group"><label class="control-label"> ${label} </label><div class="controls"><agitools-widget-phone><div class="input-group"><select id="${id}-pays"><option value="BE" selected>BE</option><option value="FR">FR</option><option value="MA">MA</option></select><input type="text" id="${id}"></div></agitools-widget-phone></div></div>`;
      return html(`<!doctype html><title>Ajouter</title>${field('Tél. Domicile', 'phone')}${field('Portable', 'portable')}${field('Tél. Travail', 'phonejob')}<input id="firstname">`);
    }
    if (host === APP && url.pathname === '/users/contacts/;new_resource') {
      return html('<!doctype html><title>Créer un nouveau contact</title><input id="title-fr">'
        + '<div class="form-group"><label class="control-label">Tél. Domicile</label><div class="controls"><input type="text" id="phone"></div></div>'
        + '<div class="form-group"><label class="control-label">Tél. travail</label><div class="control-tip">Veuillez ajouter l\'indicatif du pays.</div><div class="controls"><input type="text" id="phonejob"></div></div>');
    }
    if (url.pathname === '/numeros') {
      // ?theme=dark : page sombre, comme une interface en mode foncé.
      const dark = url.searchParams.get('theme') === 'dark';
      const style = dark ? 'body{background:#1b2327;color:#e6edf0;color-scheme:dark}' : 'body{background:#fff;color:#1d2a30}';
      return html(`<!doctype html><title>Numéros</title><style>body{font:15px/1.6 Arial,sans-serif;padding:16px}${style}</style><div id="zone" style="display:inline-block;padding:12px 16px"><p id="t1">Appelez le 0470 00 00 00 ou le 02 000 00 00.</p><p id="t2">Fixe : 02/000.00.01</p></div>`);
    }
    if (url.pathname === '/identifiants') {
      // Numéros qui ne sont PAS des téléphones (numéro d'entreprise, TVA, NISS, INAMI), mêlés à de vrais numéros fictifs.
      // #pdf imite un PDF affiché dans la page (visionneuse : chaque morceau de texte est un bloc positionné à part).
      const at = (x, y, t) => `<span style="position:absolute;left:${x}px;top:${y}px;white-space:pre">${t}</span>`;
      return html('<!doctype html><title>Identifiants</title><style>body{font:14px/1.5 Arial,sans-serif;padding:16px}</style>'
        + '<div id="pdf" style="position:relative;height:120px;border:1px solid #ccc">'
        + at(10, 10, 'Numéro BCE :') + at(120, 10, '0456.123.456') + at(10, 40, 'N° d\'entreprise') + at(140, 40, '0456 123 457')
        + at(10, 70, 'Téléphone :') + at(120, 70, '0470 00 00 06') + '</div>'
        + '<p id="p1">TVA BE0456.123.458 — Tél. 0470 00 00 05</p>'
        + '<p id="p2">BCE 0456.123.459, GSM 0470 00 00 04</p>'
        + '<table><tr><td>KBO</td><td id="kbo">0456 123 460</td></tr><tr><td>Fax</td><td>02 000 00 03</td></tr></table>'
        + '<p id="p3">Seul : 0456.123.461</p>'
        + '<p id="p4">NISS 85.01.09-123.45 · INAMI 1-23456-78-901</p>'
        + '<p id="p5">Portable écrit en trois groupes : 0470 000 002</p>');
    }
    if (url.pathname === '/fiche') return html(ficheHtml(url.searchParams));
    if (url.pathname === '/coller') {
      // Champs téléphone d'OA (3.5.0, collage propre) : composant avec choix du pays, et champ simple (contacts).
      const widget = (id, region) => `<div class="form-group"><label class="control-label"> Portable </label><div class="controls"><agitools-widget-phone><div class="input-group"><select id="${id}-pays"><option value="${region}" selected>${region}</option><option value="FR">FR</option><option value="MA">MA</option></select><input type="text" id="${id}"></div></agitools-widget-phone></div></div>`;
      return html(`<!doctype html><title>Coller</title>${widget('w1', 'BE')}${widget('w2', 'BE')}`
        + '<div class="form-group"><label class="control-label">Tél. travail</label><div class="controls"><input type="text" id="phonejob"></div></div>'
        + '<div class="form-group"><label class="control-label">Nom</label><div class="controls"><input type="text" id="nom"></div></div>');
    }
    if (url.pathname === '/email') {
      // 3.6.0 : champs e-mail d'OA (formulaire de dossier : type="email" + ng-model ; ancien formulaire : id="email").
      return html('<!doctype html><title>E-mail</title>'
        + '<div class="form-group"><label class="control-label">Email</label><div class="controls"><input type="email" id="m1" ng-model="$ctrl.user.email"></div></div>'
        + '<div class="form-group"><label class="control-label">Email 2</label><div class="controls"><input type="text" id="email" name="email"></div></div>'
        + '<div class="form-group"><label class="control-label">Nom</label><div class="controls"><input type="text" id="nom"></div></div>'
        + '<form id="form-search"><input type="text" id="email-search" name="email"></form>');
    }
    if (url.pathname === '/coordonnees') {
      // 4.0.0 : fiche fictive — numéro dans les coordonnées (colonne de gauche) puis répété dans les notes
      // (historique des appels), avec un autre numéro différent dans les notes. Les notes arrivent avant.
      const notes = '<table class="table-oa"><tbody>'
        + ['0470 00 00 01', '0470 00 00 02', '0470 00 00 06', '0470 00 00 01', '0470 00 00 02'].map((n, i) => `<tr><td>Appel ${i + 1}</td><td><a href="#"><div><span>${n}</span></div></a></td></tr>`).join('')
        + '</tbody></table>';
      return html('<!doctype html><title>Coordonnées</title><div id="notes">' + notes + '</div>'
        + '<script>setTimeout(() => { const d = document.createElement("div"); d.className = "user-coordonnees"; d.innerHTML = \'<table><tr><td>GSM</td><td><a href="tel:0470000001">0470 00 00 01</a></td></tr></table>\'; document.body.prepend(d); const v = document.createElement("oa-user-area-coordonnees-vertical"); v.innerHTML = \'<ul><li><a href="tel:0470000002">0470 00 00 02</a></li></ul>\'; document.body.prepend(v); }, 600);</script>');
    }
    if (url.pathname === '/divers') {
      return html('<!doctype html><title>Divers</title><p id="inc">Incomplet : 0470 00 00 0</p>'
        + '<p id="lnk"><a href="tel:+32470000009">Appeler le secrétariat</a></p>'
        + '<div id="ed" contenteditable="true" style="width:300px;padding:8px;border:1px solid #999">Note : 0470 00 00 08</div>'
        + '<p id="sel">Sélection : <span id="selnum">0470 00 00 07</span></p>');
    }
    return html(`<!doctype html><title>${host}</title><p id="host">${host}${url.pathname}${url.search}</p>`);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const actual = server.address().port;
  return {
    port: actual,
    /** Arguments Chromium : domaines de test résolus vers ce serveur (port compris), certificat auto-signé accepté. */
    chromeArgs: ['--ignore-certificate-errors', `--host-resolver-rules=MAP * 127.0.0.1:${actual}, EXCLUDE localhost`],
    state,
    reset() { state.requests.length = 0; state.callbacks.length = 0; state.callbackDelay = 0; state.loggedIn = true; },
    searches: () => state.requests.filter((r) => r.host === APP && r.path === '/users/recherche/;manage_users' && r.search),
    jsonSearches: () => state.requests.filter((r) => r.host === APP && r.path === '/users/recherche/;search_json'),
    close: () => new Promise((r) => server.close(r)),
  };
}
