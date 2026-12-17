/*!
 * Lumod — tests du moteur de recherche rapide d'OrthoADVANCE (4.0.0), données fictives.
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  jsonQueryText, buildJsonSearchUrl, parseJsonResults, fetchSearch, resetSearchEngine, isArchived,
  parseToday, OPEN_STATE, CLOSED_STATE, ARCHIVED_STATE, TUTOR_STATE,
} from '../../extension/modules/caller-file/oa.js';

const BASE = 'https://exemple-app.orthoadvance.com';
const FRONT = 'exemple-front1.orthoadvance.com';
const HOSTS = ['exemple-app.orthoadvance.com', FRONT];

const sample = (over = {}) => ({
  name: '101', abspath: '/users/101', js_link: `https://${FRONT}/ang/#!/users/101`, is_patient: true,
  lastname: 'EXEMPLE', firstname: 'Alice', birthday: '22/05/2007', address_town: 'Exempleville',
  icons: [{ icon: 'fa-user', title: 'Dossier ouvert', color: '#1199DD' }],
  rdvs: [{ name: '9', title: 'Mercredi 14 Janvier 2027 à 08:30 (Dans 4 semaines.)' }], unpaid: null, ...over,
});

beforeEach(() => resetSearchEngine());

test('texte de recherche : numéro tel quel, nom et date JJ/MM/AAAA', () => {
  assert.equal(jsonQueryText('+32470000001'), '+32470000001');
  assert.equal(jsonQueryText({ title: 'exemple', birthday: '2010-07-09' }), 'exemple 09/07/2010');
  assert.equal(jsonQueryText({ title: '', birthday: '2010-07-09' }), '09/07/2010');
  assert.equal(buildJsonSearchUrl(BASE, { title: 'chloé' }, 'archives'),
    `${BASE}/users/recherche/;search_json?q=chlo%C3%A9&group=archives`);
});

test('réponse JSON → lignes au format habituel (lien vers la fiche du front, état, RDV sans le délai)', () => {
  const rows = parseJsonResults({ results: [sample()] }, BASE, HOSTS);
  assert.deepEqual(rows, [{
    id: '101', url: `https://${FRONT}/ang/#!/users/101/profile`, nom: 'EXEMPLE', prenom: 'Alice', birth: '22/05/2007',
    mobile: '', city: 'Exempleville', etat: OPEN_STATE, rdv: 'Mercredi 14 Janvier 2027 à 08:30', rdvs: ['Mercredi 14 Janvier 2027 à 08:30'], solde: '',
  }]);
});

test('archivés, dossiers clos, tuteurs, liens hors des hôtes autorisés', () => {
  const [arch] = parseJsonResults({ results: [sample()] }, BASE, HOSTS, true);
  assert.equal(arch.etat, ARCHIVED_STATE);
  assert.ok(isArchived(arch));
  const [closed] = parseJsonResults({ results: [sample({ icons: [{ title: 'Dossier clos' }] })] }, BASE, HOSTS);
  assert.equal(closed.etat, CLOSED_STATE);
  assert.ok(isArchived(closed));
  assert.deepEqual(parseJsonResults({ results: [sample({ is_patient: false })] }, BASE, HOSTS), []);
  // Lien vers un autre domaine : remplacé par la fiche sur le serveur configuré.
  const [other] = parseJsonResults({ results: [sample({ js_link: 'https://pirate.example/ang/#!/users/101' })] }, BASE, HOSTS);
  assert.equal(other.url, `${BASE}/ang/#!/users/101/profile`);
  assert.equal(parseJsonResults({ foo: 1 }, BASE, HOSTS), null);
  assert.equal(parseJsonResults('texte', BASE, HOSTS), null);
});

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    const r = routes(url);
    return new Response(r.body, { status: r.status ?? 200, headers: { 'content-type': r.type || 'text/plain' } });
  };
  return calls;
}

test('fetchSearch : moteur rapide d\'abord, archives fusionnées sans doublon', async () => {
  const calls = mockFetch((url) => ({
    body: JSON.stringify({ results: url.includes('group=archives') ? [sample({ name: '102', lastname: 'ARCHIVE' })] : [sample(), sample()] }),
  }));
  const rows = await fetchSearch(BASE, '+32470000001', { allowedHosts: HOSTS });
  assert.deepEqual(rows.map((r) => r.id), ['101', '102']);
  assert.ok(calls.every((u) => u.includes(';search_json')));
});

test('fetchSearch : moteur rapide absent (autre version d\'OA) → page classique, et on n\'y revient plus', async () => {
  const page = '<form id="form-search"></form><table id="browse-list"><thead><tr><th>Nom</th></tr></thead><tbody></tbody></table>';
  const calls = mockFetch((url) => (url.includes(';search_json') ? { status: 404, body: 'non' } : { body: page, type: 'text/html' }));
  // La page classique est analysée par DOMParser (navigateur) : seul compte ici le chemin suivi.
  await fetchSearch(BASE, '+32470000001', { allowedHosts: HOSTS }).catch(() => {});
  const json = calls.filter((u) => u.includes(';search_json')).length;
  assert.ok(calls.some((u) => u.includes(';manage_users')));
  await fetchSearch(BASE, '+32470000002', { allowedHosts: HOSTS }).catch(() => {});
  assert.equal(calls.filter((u) => u.includes(';search_json')).length, json, 'pas de nouvel essai du moteur rapide');
});

test('fetchSearch : session expirée → erreur « login », sans secours', async () => {
  const calls = mockFetch(() => ({ status: 403, body: '' }));
  await assert.rejects(fetchSearch(BASE, '+32470000001', { allowedHosts: HOSTS }), (e) => e.kind === 'login');
  assert.ok(!calls.some((u) => u.includes(';manage_users')));
});

test('numéro sans dossier de patient : fiche du parent / tuteur proposée', async () => {
  const calls = mockFetch((url) => ({
    body: JSON.stringify({ results: url.includes('group=tuteurs') ? [sample({ name: '300', is_patient: false, lastname: 'PARENT', birthday: null })] : [] }),
  }));
  const rows = await fetchSearch(BASE, '+32470000009', { allowedHosts: HOSTS });
  assert.deepEqual(rows.map((r) => [r.id, r.etat]), [['300', TUTOR_STATE]]);
  assert.ok(calls.some((u) => u.includes('group=tuteurs')));
  // Recherche par nom : jamais de fiche de tuteur.
  const byName = await fetchSearch(BASE, { title: 'parent' }, { allowedHosts: HOSTS });
  assert.deepEqual(byName, []);
});

test('patients du jour : triés par heure, sans observations ni commentaires', () => {
  const list = parseToday({ today_patients: [
    { name: '2', value: 'Bruno EXEMPLE', age: '12 ans', rdv: { dtime: '2026-12-17T14:30:00+01:00', js_link: `https://${FRONT}/ang/#!/users/2/rdv/`, observations: 'secret' } },
    { name: '1', value: 'Alice EXEMPLE', age: '9 ans', rdv: { dtime: '2026-12-17T08:30:00+01:00', js_link: 'https://pirate.example/x' } },
    { name: 'x', value: 'Invalide' },
  ] }, BASE, HOSTS);
  assert.deepEqual(list.map((r) => r.id), ['1', '2']);
  assert.equal(list[0].url, `${BASE}/ang/#!/users/1/profile`);
  assert.equal(list[1].url, `https://${FRONT}/ang/#!/users/2/profile`);
  assert.deepEqual(Object.keys(list[1]).sort(), ['age', 'at', 'id', 'name', 'url']);
  assert.equal(parseToday({}, BASE, HOSTS), null);
});

test('4.0.0 : OA non connecté (renvoi vers « …-front1…/ang/#!/login ») reconnu comme demande de connexion', async () => {
  const { isLoginResponse } = await import('../../extension/modules/caller-file/oa.js');
  const asked = 'https://exemple-app.orthoadvance.com/users/recherche/;search_json?q=1&group=patients';
  assert.equal(isLoginResponse({ url: 'https://exemple-front1.orthoadvance.com/ang/', redirected: true }, asked, '<!doctype html>'), true);
  assert.equal(isLoginResponse({ url: 'https://exemple-app.orthoadvance.com/login_form', redirected: true }, asked), true);
  assert.equal(isLoginResponse({ url: asked, redirected: false }, asked, '<form><input type="password"></form>'), true);
  assert.equal(isLoginResponse({ url: asked, redirected: false }, asked, '<p>Page introuvable</p>'), false, 'autre page : format inattendu');
});
