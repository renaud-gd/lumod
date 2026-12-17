/*!
 * Lumod — tests unitaires : Fiche appelant, dates de RDV d'OrthoADVANCE, classement, adresses (données fictives).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDateFr, formatRdv, relativeDay, likelyId, rankRows, isToday, ageFrom, outstanding, readPhoneParam,
  buildSearchUrl, buildCallbackUrl, safeProfileUrl, searchAll, SearchError, stripInlineHandlers, minutesText, todayRdv, parseQuery, liveQuery, searchByQuery, highlightRanges,
} from '../../extension/modules/caller-file/oa.js';

const TODAY = new Date(2026, 9, 26, 9, 0); // lundi 26 octobre 2026

test('dates de RDV : toutes les formes rencontrées dans OrthoADVANCE', () => {
  const at = (t) => parseDateFr(t)?.getTime();
  assert.equal(at('Mercredi 28 Octobre 2026 à 10:15 (Dans 2 jours.)'), new Date(2026, 9, 28, 10, 15).getTime());
  assert.equal(at('Mercredi 23 Décembre 2026 à 15:45 (Dans 1 mois et demi.)'), new Date(2026, 11, 23, 15, 45).getTime());
  assert.equal(at('Lundi 1er Février 2027'), new Date(2027, 1, 1).getTime());
  assert.equal(at('jeudi 12 août 2027 à 9h30'), new Date(2027, 7, 12, 9, 30).getTime());
  assert.equal(at('03/12/2026'), new Date(2026, 11, 3).getTime());
  assert.equal(at('03/12/2026 14:30'), new Date(2026, 11, 3, 14, 30).getTime());
  for (const bad of ['', 'Aucun', '31 février 2027', '12 Brumaire 2027', '32/01/2027']) assert.equal(parseDateFr(bad), null, bad);
});

test('affichage du RDV : date courte, heure, délai relatif dans la langue de l\'interface', () => {
  assert.deepEqual(formatRdv('Mercredi 28 Octobre 2026 à 10:15 (Dans 2 jours.)', 'fr-BE', TODAY), { date: 'mer. 28 oct. 2026', time: '10:15', rel: 'après-demain', days: 2, at: new Date(2026, 9, 28, 10, 15).getTime() });
  assert.deepEqual(formatRdv('03/12/2026', 'fr-BE', TODAY), { date: 'jeu. 3 déc. 2026', time: '', rel: 'dans 5 semaines', days: 38, at: null });
  assert.equal(formatRdv('Lundi 26 Octobre 2026 à 16:00', 'fr-BE', TODAY).rel, 'aujourd’hui');
  assert.equal(formatRdv('Mardi 27 Octobre 2026', 'nl-BE', TODAY).rel, 'morgen');
  assert.deepEqual(formatRdv('À confirmer', 'fr-BE', TODAY), { raw: 'À confirmer' });
  assert.equal(relativeDay(new Date(2027, 1, 26), 'fr-BE', TODAY), 'dans 4 mois');
});

test('« RDV aujourd\'hui » et « Probable » fonctionnent avec les dates en toutes lettres', () => {
  assert.equal(isToday('Lundi 26 Octobre 2026 à 16:00 (Aujourd\'hui.)', TODAY), true);
  assert.equal(isToday('Mardi 27 Octobre 2026 à 16:00', TODAY), false);
  const rows = [
    { id: 'a', etat: '', rdv: 'Mercredi 23 Décembre 2026 à 15:45', solde: '' },
    { id: 'b', etat: '', rdv: 'Mercredi 28 Octobre 2026 à 10:15', solde: '' },
    { id: 'c', etat: 'Archivé', rdv: 'Mardi 27 Octobre 2026 à 08:00', solde: '' },
  ];
  assert.equal(likelyId(rows, TODAY), 'b', 'RDV ouvert le plus proche');
  // Fratrie le même jour, à des heures différentes : personne n'est désigné.
  assert.equal(likelyId([{ id: 'x', etat: '', rdv: 'Mercredi 28 Octobre 2026 à 10:15' }, { id: 'y', etat: '', rdv: 'Mercredi 28 Octobre 2026 à 10:45' }], TODAY), null);
  assert.deepEqual(rankRows(rows).map((r) => r.id), ['b', 'a', 'c'], 'archivés en dernier, puis RDV le plus proche');
  assert.deepEqual(rankRows([{ id: 'p', etat: '', rdv: '', solde: '0,00 €' }, { id: 'q', etat: '', rdv: '', solde: '25,00 €' }]).map((r) => r.id), ['q', 'p'], 'montant à régler d\'abord');
});

test('âge, montant à régler, paramètre du numéro', () => {
  assert.equal(ageFrom('22/05/2007', TODAY), 19);
  assert.equal(ageFrom('1985-03-12', TODAY), 41);
  assert.equal(ageFrom('?', TODAY), null);
  assert.equal(outstanding('0,00 €'), '');
  assert.equal(outstanding('496,45 €'), '496,45 €');
  assert.equal(readPhoneParam('?foo=1&numero=0470000000'), '0470000000');
  assert.equal(readPhoneParam('?phone=&caller=+32470000000'), ' 32470000000', '« + » non encodé reçu comme espace');
  assert.equal(readPhoneParam('?phone=+32470000001&tel=0470'), ' 32470000001', 'ordre de priorité');
  assert.equal(readPhoneParam('?x=1'), null);
});

test('adresses : recherche OA, rappel VoIP, fiches limitées à *.orthoadvance.com', () => {
  const url = new URL(buildSearchUrl('https://exemple-app.orthoadvance.com', '+32470000000'));
  assert.equal(url.pathname, '/users/recherche/;manage_users');
  assert.equal(url.searchParams.get('phone_numbers'), '+32470000000');
  assert.equal(url.searchParams.getAll('birthday').length, 2);
  assert.equal(new URL(buildSearchUrl('https://exemple-app.orthoadvance.com', '0470', true)).search, '?phone_numbers=0470&action=search');
  assert.equal(buildCallbackUrl('https://exemple-app.orthoadvance.com/cb?phone={numero}&internal_number={poste}', '+32470000000', '1#'), 'https://exemple-app.orthoadvance.com/cb?phone=%2B32470000000&internal_number=1%23');
  assert.equal(safeProfileUrl('/users/12/profile', 'https://exemple-app.orthoadvance.com'), 'https://exemple-app.orthoadvance.com/users/12/profile');
  assert.equal(safeProfileUrl('https://ailleurs.test/users/12/profile', 'https://exemple-app.orthoadvance.com'), null);
  assert.equal(safeProfileUrl('http://exemple-app.orthoadvance.com/users/12/profile', 'https://exemple-app.orthoadvance.com'), null);
});

test('recherche : toutes les variantes interrogées et fusionnées ; erreur seulement si aucun résultat', async () => {
  const rows = await searchAll('b', ['+32470000000', '0470000000'], async (_b, c) => (c.startsWith('+') ? [{ id: '1' }, { id: '2' }] : [{ id: '2' }, { id: '3' }]));
  assert.deepEqual(rows.map((r) => r.id), ['1', '2', '3']);
  const partial = await searchAll('b', ['a', 'b'], async (_b, c) => { if (c === 'a') throw new SearchError('timeout'); return [{ id: '9' }]; });
  assert.deepEqual(partial.map((r) => r.id), ['9']);
  await assert.rejects(searchAll('b', ['a'], async () => { throw new SearchError('login'); }), (e) => e.kind === 'login');
});

test('3.1.2 : nombre de jours jusqu\'au RDV (pastille aujourd\'hui et dans les 7 jours)', () => {
  assert.equal(formatRdv('Lundi 26 Octobre 2026 à 16:00', 'fr-BE', TODAY).days, 0);
  assert.equal(formatRdv('Lundi 2 Novembre 2026', 'fr-BE', TODAY).days, 7);
  assert.equal(formatRdv('Mardi 3 Novembre 2026', 'fr-BE', TODAY).days, 8);
  assert.equal(formatRdv('Vendredi 23 Octobre 2026', 'fr-BE', TODAY).days, -3);
  // Passage à l'heure d'hiver (25 octobre 2026) : le compte reste en jours entiers.
  assert.equal(formatRdv('Samedi 24 Octobre 2026', 'fr-BE', new Date(2026, 9, 26, 23, 30)).days, -2);
});

test('3.1.1 : gestionnaires inline retirés des balises avant analyse, texte affiché intact', () => {
  // Espaces laissés à la place des attributs retirés : sans effet sur l'analyse (comparaison sans eux).
  const strip = (h) => stripInlineHandlers(h).replace(/ {2,}/g, ' ').replace(/ >/g, '>');
  assert.equal(strip('<a href="/p/1" onclick="go(1)" class="x">Ouvrir</a>'), '<a href="/p/1" class="x">Ouvrir</a>');
  assert.equal(strip("<input ONCHANGE='f()' value=\"on\" onblur=g()>"), '<input value="on">');
  assert.equal(strip('<td title="onclick=1">onclick="pas une balise"</td>'), '<td title="onclick=1">onclick="pas une balise"</td>');
  assert.equal(strip('<button data-x=">" onmouseover="h()">Bouton</button>'), '<button data-x=">">Bouton</button>');
  assert.equal(strip('<p>Monsieur Exemple</p>'), '<p>Monsieur Exemple</p>');
  assert.equal(strip('<form id="form-search" onsubmit="return false"><option selected>a</option></form>'), '<form id="form-search"><option selected>a</option></form>');
});

test('3.6.0 : RDV du jour — premier RDV d\'aujourd\'hui parmi tous, délai à la minute', () => {
  const now = TODAY.getTime(); // lundi 26 octobre 2026, 9:00
  const rdvs = ['Mardi 27 Octobre 2026 à 10:15', 'Lundi 26 Octobre 2026 à 09:20 (Aujourd\'hui.)'];
  assert.deepEqual(todayRdv(rdvs, TODAY), { text: rdvs[1], at: new Date(2026, 9, 26, 9, 20).getTime() });
  assert.deepEqual(todayRdv(['26/10/2026'], TODAY), { text: '26/10/2026', at: null }, 'sans heure');
  assert.equal(todayRdv(['Mardi 27 Octobre 2026 à 10:15'], TODAY), null);
  assert.equal(todayRdv(undefined, TODAY), null);
  const sp = (x) => x.replace(/\s/g, ' ');
  assert.equal(sp(minutesText(now + 20 * 60000, 'fr-BE', now)), 'dans 20 min');
  assert.equal(sp(minutesText(now - 10 * 60000, 'fr-BE', now)), 'il y a 10 min');
  assert.equal(sp(minutesText(now + 150 * 60000, 'fr-BE', now)), 'dans 3 h');
  assert.equal(minutesText(now + 10000, 'fr-BE', now), 'maintenant');
  assert.equal(formatRdv('Lundi 26 Octobre 2026 à 09:20', 'fr-BE', TODAY).at, new Date(2026, 9, 26, 9, 20).getTime());
  assert.equal(formatRdv('26/10/2026', 'fr-BE', TODAY).at, null);
});

test('3.6.0 : recherche par nom ou date — texte tapé, adresse comme OA (date deux fois), mots dans le désordre', async () => {
  const T = new Date(2026, 10, 3);
  assert.deepEqual(parseQuery('  Chloé   Exemple ', T), { title: 'Chloé Exemple', birthday: null });
  assert.deepEqual(parseQuery('09/07/2010', T), { title: '', birthday: '2010-07-09' });
  assert.deepEqual(parseQuery('exemple 9.7.10', T), { title: 'exemple', birthday: '2010-07-09' });
  assert.deepEqual(parseQuery('2010-07-09', T), { title: '', birthday: '2010-07-09' });
  assert.equal(parseQuery('9.7.99', T).birthday, '1999-07-09', 'année sur deux chiffres jamais dans le futur');
  for (const bad of ['', 'a', '31/02/2010', '01/01/2030']) assert.equal(parseQuery(bad, T), null, bad);
  // Date sans séparateurs : JJMMAAAA et JJMMAA, seule ou avec le nom.
  assert.deepEqual(parseQuery('14082004', T), { title: '', birthday: '2004-08-14' });
  assert.deepEqual(parseQuery('140804', T), { title: '', birthday: '2004-08-14' });
  assert.equal(parseQuery('140895', T).birthday, '1995-08-14');
  assert.deepEqual(parseQuery('Dupont 14082004', T), { title: 'Dupont', birthday: '2004-08-14' });
  for (const bad of ['31022004', '01012030']) assert.equal(parseQuery(bad, T), null, bad);
  const url = new URL(buildSearchUrl('https://exemple-app.orthoadvance.com', { title: 'exemple', birthday: '2004-08-14' }));
  assert.equal(url.searchParams.get('searchable_title'), 'exemple');
  assert.deepEqual(url.searchParams.getAll('birthday'), ['2004-08-14', '2004-08-14']);
  assert.equal(url.searchParams.get('birthday-french-1'), '14/08/2004');
  assert.equal(url.searchParams.get('birthday-french-2'), '14/08/2004');
  assert.equal(url.searchParams.get('phone_numbers'), '');
  // La recherche d'un numéro reste identique.
  assert.equal(buildSearchUrl('https://x', '+32470000000'), buildSearchUrl('https://x', { phone: '+32470000000' }));
  // Faux OA sensible aux accents et à l'ordre : « exemple chloe » finit par trouver « Chloé EXEMPLE ».
  const people = [{ id: '1', prenom: 'Chloé', nom: 'EXEMPLE' }, { id: '2', prenom: 'Bruno', nom: 'EXEMPLE' }];
  const asked = [];
  const fake = async (_b, c) => { asked.push(c.title); return people.filter((p) => `${p.prenom} ${p.nom}`.toLowerCase().includes(c.title.toLowerCase())); };
  assert.deepEqual((await searchByQuery('https://x', { title: 'exemple chloe', birthday: null }, fake)).map((r) => r.id), ['1']);
  assert.deepEqual(asked, ['exemple chloe', 'exemple'], 'mot le plus long seul, puis filtre local sans accents');
});

test('3.6.0 : recherche au fil de la frappe — quand chercher, quand attendre', () => {
  const T = new Date(2026, 10, 3);
  const state = (s) => liveQuery(s, T).state;
  assert.equal(state('  '), 'empty');
  for (const s of ['d', 'du', '14/08', '1408', '1408200', 'dupont 14/0']) assert.equal(state(s), 'wait', s);
  for (const s of ['dup', 'dupont', '14082004', '14/08/2004', 'dupont 14082004']) assert.equal(state(s), 'ok', s);
  for (const s of ['31022004', '31/02/2004', '01/01/2030']) assert.equal(state(s), 'invalid', s);
  assert.deepEqual(liveQuery('14082004', T).q, { title: '', birthday: '2004-08-14' });
  assert.equal(liveQuery('14082004', T).slow, false);
  assert.equal(liveQuery('140804', T).slow, true, 'année sur deux chiffres : peut encore devenir 14/08/2004');
  assert.equal(liveQuery('14/08/04', T).slow, true);
  assert.equal(liveQuery('dupont', T).slow, false);
});

test('3.6.0 : lettres cherchées mises en évidence — sans accents ni majuscules, plages fusionnées', () => {
  assert.deepEqual(highlightRanges('Dupont', ['dup']), [[0, 3]]);
  assert.deepEqual(highlightRanges('Chloé', ['chloe']), [[0, 5]]);
  assert.deepEqual(highlightRanges('EXEMPLE', ['exemple']), [[0, 7]]);
  assert.deepEqual(highlightRanges('Léa', ['LEA']), [[0, 3]]);
  assert.deepEqual(highlightRanges('Anna-Anna', ['ann']), [[0, 3], [5, 8]]);
  assert.deepEqual(highlightRanges('Dupont', ['dup', 'upo']), [[0, 4]], 'plages qui se chevauchent : fusionnées');
  assert.deepEqual(highlightRanges('Dupont', ['zz']), []);
  assert.deepEqual(highlightRanges('Dupont', []), []);
  const decomposed = 'Le\u0301a'; // « Léa » écrit avec un accent séparé
  assert.deepEqual(highlightRanges(decomposed, ['lea']), [[0, 4]]);
});
