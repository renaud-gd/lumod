/*!
 * Lumod — tests unitaires : lecture et validation de config.txt, hôtes OrthoADVANCE (configuration fictive).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  VALIDATORS, parseConfig, loadConfig, collectDeclarations, moduleReadiness, fillTemplate, isConfiguredOaUrl, hostRole, hostPatterns,
} from '../../extension/core/config.js';
import { MODULES } from '../../extension/core/registry.js';

const CB = { key: 'oa_callback_url', required: false, validate: 'oaRequestTemplate', derive: 'oaCallbackFromApp' };
const VAR = { key: 'softphone_variable', required: false, validate: 'softphoneVariable' };
const TEST_MODULES = [
  { id: 'needs-app', config: [{ key: 'oa_url', required: true }, CB, VAR], needsOaHosts: true },
  { id: 'needs-hosts', config: [], needsOaHosts: true },
  { id: 'independent', config: [] },
];
const DECL = collectDeclarations(TEST_MODULES);
const parse = (t) => parseConfig(t, DECL);
const fakeFetch = (text, status = 200) => async () => {
  if (text === null) throw new TypeError('Failed to fetch');
  return { ok: status === 200, text: async () => text };
};
const hosts = (p) => p.hosts.map((x) => `${x.role}:${x.host}`);

test('validateur oaOrigin : https, *.orthoadvance.com, domaine seul', () => {
  const v = VALIDATORS.oaOrigin;
  assert.deepEqual(v('https://exemple.orthoadvance.com'), { ok: true, value: 'https://exemple.orthoadvance.com' });
  assert.deepEqual(v('  HTTPS://Exemple-Front1.OrthoAdvance.com/  '), { ok: true, value: 'https://exemple-front1.orthoadvance.com' });
  const bad = {
    'http://exemple.orthoadvance.com': 'notHttps',
    'https://orthoadvance.com': 'badDomain',
    'https://.orthoadvance.com': 'badDomain',
    'https://evilorthoadvance.com': 'badDomain',
    'https://exemple.orthoadvance.com.evil.test': 'badDomain',
    'https://exemple.orthoadvanse.com': 'badDomain',
    'https://exemple.orthoadvance.com/users': 'path',
    'https://exemple.orthoadvance.com/?a=1': 'query',
    'https://exemple.orthoadvance.com#x': 'query',
    'https://exemple.orthoadvance.com:8443': 'port',
    'https://user:pw@exemple.orthoadvance.com': 'credentials',
    'exemple.orthoadvance.com': 'badUrl',
    '': 'empty',
  };
  for (const [input, code] of Object.entries(bad)) assert.equal(v(input).code, code, input);
});

test('les trois clés d\'hôtes : application, front1, front2 (rôles et liste unique)', () => {
  const p = parse('oa_url=https://exemple.orthoadvance.com\noa_front_url=https://exemple-front1.orthoadvance.com\noa_front2_url=https://exemple-front2.orthoadvance.com');
  assert.deepEqual(hosts(p), ['app:exemple.orthoadvance.com', 'front1:exemple-front1.orthoadvance.com', 'front2:exemple-front2.orthoadvance.com']);
  assert.deepEqual(p.values.oa_url, ['https://exemple.orthoadvance.com']);
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.entries.map((e) => e.status), ['valid', 'valid', 'valid']);
});

test('plusieurs hôtes par virgules et clé répétée : tout s\'additionne, sans doublon', () => {
  const p = parse([
    'oa_url = https://a.orthoadvance.com',
    'oa_front_url = https://a-front1.orthoadvance.com, https://b-front1.orthoadvance.com',
    'oa_front_url = https://c-front1.orthoadvance.com,https://a-front1.orthoadvance.com',
    'oa_front_url_2 = https://d-front1.orthoadvance.com',
  ].join('\n'));
  assert.deepEqual(p.values.oa_front_url, ['https://a-front1.orthoadvance.com', 'https://b-front1.orthoadvance.com', 'https://c-front1.orthoadvance.com', 'https://d-front1.orthoadvance.com']);
  assert.equal(p.hosts.length, 5);
  assert.deepEqual(p.entries.filter((e) => e.key === 'oa_front_url').map((e) => e.status), ['valid', 'valid', 'valid', 'ignored', 'valid']);
});

test('tolérance de format : espaces, CRLF, BOM, guillemets, majuscules, barre oblique finale', () => {
  const text = '﻿# titre\r\n\r\n   OA_URL   =   "HTTPS://Exemple.OrthoAdvance.com/"   \r\nOa_Front_Url=\'https://EXEMPLE-front1.orthoadvance.com/\'\r\n# fin';
  const p = parse(text);
  assert.deepEqual(hosts(p), ['app:exemple.orthoadvance.com', 'front1:exemple-front1.orthoadvance.com']);
  assert.deepEqual(p.problems, []);
  assert.equal(p.lines, 2);
});

test('oa_front2_url vide ou absente : aucune erreur, front2 simplement inactif', () => {
  for (const t of ['oa_url=https://exemple.orthoadvance.com\noa_front2_url=', 'oa_url=https://exemple.orthoadvance.com\noa_front2_url =   ', 'oa_url=https://exemple.orthoadvance.com']) {
    const p = parse(t);
    assert.deepEqual(p.problems, [], t);
    assert.equal(p.entries.find((e) => e.key === 'oa_front2_url').status, 'absent');
    assert.ok(!p.hosts.some((x) => x.role === 'front2'));
  }
});

test('valeurs invalides refusées une à une (clé et valeur nommées), les autres restent actives', () => {
  const p = parse([
    'oa_url = https://exemple.orthoadvance.com',
    'oa_front_url = http://exemple-front1.orthoadvance.com, https://exemple-front1.orthoadvance.com/chemin, https://exemple-front1.orthoadvance.com:8443, https://exemple-front1.orthoadvanse.com, https://bon-front1.orthoadvance.com',
  ].join('\n'));
  assert.deepEqual(hosts(p), ['app:exemple.orthoadvance.com', 'front1:bon-front1.orthoadvance.com']);
  assert.deepEqual(p.problems.map((x) => [x.line, x.key, x.code]), [[2, 'oa_front_url', 'notHttps'], [2, 'oa_front_url', 'path'], [2, 'oa_front_url', 'port'], [2, 'oa_front_url', 'badDomain']]);
  assert.equal(p.problems[0].value, 'http://exemple-front1.orthoadvance.com');
  assert.equal(p.entries.filter((e) => e.status === 'invalid').length, 4);
});

test('clé inconnue : avertissement sans casser le reste ; ligne sans « = » signalée', () => {
  const p = parse('oa_url=https://a.orthoadvance.com\nautre=1\nnimporte quoi');
  assert.deepEqual(p.problems.map((x) => [x.line, x.key, x.code, x.severity]), [[2, 'autre', 'unknownKey', 'warning'], [3, null, 'syntax', 'error']]);
  assert.deepEqual(hosts(p), ['app:a.orthoadvance.com']);
});

test('fonction unique « cette adresse est-elle sur un hôte configuré ? »', () => {
  const p = parse('oa_url=https://exemple.orthoadvance.com\noa_front_url=https://exemple-front1.orthoadvance.com\noa_front2_url=https://exemple-front2.orthoadvance.com');
  for (const ok of ['https://exemple.orthoadvance.com/users/recherche', 'https://exemple-front1.orthoadvance.com/ang/#!/users/1/profile', 'https://EXEMPLE-front2.orthoadvance.com/x']) assert.equal(isConfiguredOaUrl(ok, p.hosts), true, ok);
  for (const no of ['https://autre-front1.orthoadvance.com/', 'http://exemple.orthoadvance.com/', 'https://exemple.orthoadvance.com.evil.test/', 'https://ailleurs.test/', 'pas une adresse']) assert.equal(isConfiguredOaUrl(no, p.hosts), false, no);
  assert.equal(isConfiguredOaUrl('https://exemple.orthoadvance.com/', ['exemple.orthoadvance.com']), true, 'liste de noms d\'hôtes acceptée');
  assert.equal(hostRole('https://exemple-front2.orthoadvance.com/a', p.hosts), 'front2');
  assert.deepEqual(hostPatterns(p.hosts), ['https://exemple.orthoadvance.com/*', 'https://exemple-front1.orthoadvance.com/*', 'https://exemple-front2.orthoadvance.com/*']);
});

test('4.0.0 : interfaces devinées (convention -app → -front1 / -front2) utilisées comme hôtes : une seule adresse suffit', () => {
  const p = parse('oa_url=https://exemple-app.orthoadvance.com');
  assert.deepEqual(p.values.oa_front_url, ['https://exemple-front1.orthoadvance.com']);
  assert.equal(p.derived.oa_front_url, true);
  assert.deepEqual(hosts(p), ['app:exemple-app.orthoadvance.com', 'front1:exemple-front1.orthoadvance.com', 'front2:exemple-front2.orthoadvance.com']);
  assert.equal(p.entries.find((e) => e.key === 'oa_front_url').status, 'derived');
  assert.equal(p.entries.find((e) => e.key === 'oa_front2_url').status, 'derived');
  assert.equal(parse('oa_url=https://exemple.orthoadvance.com').values.oa_front_url, undefined);
});

test('modules en pause sans hôte valide, les autres non', () => {
  const r = moduleReadiness(parse('oa_url=http://exemple.orthoadvance.com'), TEST_MODULES);
  assert.deepEqual(r['needs-app'], { ready: false, missing: [], invalid: ['oa_url'] });
  assert.deepEqual(r['needs-hosts'], { ready: false, missing: [], invalid: ['oa_url'] });
  assert.equal(r.independent.ready, true);
  // Seulement front1 : les modules « dans les pages » marchent, Fiche appelant attend oa_url.
  const front = moduleReadiness(parse('oa_front_url=https://exemple-front1.orthoadvance.com'), TEST_MODULES);
  assert.equal(front['needs-hosts'].ready, true);
  assert.deepEqual(front['needs-app'].missing, ['oa_url']);
});

test('loadConfig : fichier absent, vide, invalide, correct', async () => {
  const now = () => 1234;
  const missing = await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch(null), url: 'x', now });
  assert.equal(missing.state, 'missing');
  assert.equal(missing.readAt, 1234);
  assert.deepEqual(missing.hosts, []);
  assert.deepEqual(missing.entries.map((e) => e.status), ['absent', 'absent', 'absent']);
  assert.equal(missing.modules['needs-hosts'].ready, false);
  assert.equal(missing.modules.independent.ready, true);
  assert.equal((await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch('', 404), url: 'x' })).state, 'missing');
  assert.equal((await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch('# rien\n\n'), url: 'x' })).state, 'empty');
  assert.equal((await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch('oa_url=https://exemple.autre-domaine.test'), url: 'x' })).state, 'invalid');
  const ok = await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch('oa_url=https://exemple-app.orthoadvance.com\ninconnue=1'), url: 'x' });
  assert.equal(ok.state, 'ok');
  assert.equal(ok.modules['needs-app'].ready, true);
});

test('3.2.0 : adresses enregistrées dans Chrome prioritaires, config.txt en secours, source indiquée', async () => {
  const file = fakeFetch('oa_url=https://exemple-app.orthoadvance.com');
  const stored = 'oa_url=https://autre-app.orthoadvance.com\n';
  const fromChrome = await loadConfig(TEST_MODULES, { fetchImpl: file, url: 'x', readStored: async () => stored });
  assert.equal(fromChrome.source, 'chrome');
  assert.deepEqual(fromChrome.hosts.map((h) => h.host), ['autre-app.orthoadvance.com', 'autre-front1.orthoadvance.com', 'autre-front2.orthoadvance.com']);
  const fromFile = await loadConfig(TEST_MODULES, { fetchImpl: file, url: 'x', readStored: async () => null });
  assert.equal(fromFile.source, 'file');
  assert.deepEqual(fromFile.hosts.map((h) => h.host), ['exemple-app.orthoadvance.com', 'exemple-front1.orthoadvance.com', 'exemple-front2.orthoadvance.com']);
  const broken = await loadConfig(TEST_MODULES, { fetchImpl: file, url: 'x', readStored: async () => { throw new Error('stockage indisponible'); } });
  assert.equal(broken.source, 'file', 'stockage illisible : secours config.txt');
  const none = await loadConfig(TEST_MODULES, { fetchImpl: fakeFetch(null), url: 'x', readStored: async () => null });
  assert.equal(none.state, 'missing');
  assert.equal(none.source, null);
  // Les adresses enregistrées sont vérifiées exactement comme config.txt.
  assert.equal((await loadConfig(TEST_MODULES, { fetchImpl: file, url: 'x', readStored: async () => 'oa_url=http://exemple-app.orthoadvance.com' })).state, 'invalid');
});

test('rechargement : une nouvelle lecture reflète immédiatement le fichier modifié', async () => {
  let content = '';
  const fetchImpl = async () => ({ ok: true, text: async () => content });
  assert.equal((await loadConfig(TEST_MODULES, { fetchImpl, url: 'x' })).state, 'empty');
  content = 'oa_url=https://exemple-app.orthoadvance.com\noa_front2_url=https://exemple-front2.orthoadvance.com';
  const r = await loadConfig(TEST_MODULES, { fetchImpl, url: 'x' });
  assert.equal(r.state, 'ok');
  assert.equal(r.hosts.length, 3, 'front1 déduit en plus');
});

test('adresse du rappel VoIP : repères {numero} et {poste}, adresse standard par défaut', () => {
  const v = VALIDATORS.oaRequestTemplate;
  const std = 'https://exemple-app.orthoadvance.com/apimobile/backend/v2/voip/providers/generic/callback?phone={numero}&internal_number={poste}';
  assert.deepEqual(v(std), { ok: true, value: std });
  assert.deepEqual(v('https://exemple-app.orthoadvance.com/apimobile/backend/v2/voip/providers/generic/callback'), { ok: true, value: std });
  assert.equal(v('https://exemple.orthoadvance.com/x?phone={numero}').code, 'placeholders');
  assert.equal(v('https://exemple.orthoadvance.com/x?a=1').code, 'placeholders');
  assert.equal(parse('oa_url=https://exemple-app.orthoadvance.com').values.oa_callback_url, std);
  assert.equal(parse(`oa_url=https://exemple-app.orthoadvance.com\noa_callback_url="${std}"`).values.oa_callback_url, std, 'guillemets tolérés');
  assert.equal(fillTemplate(std, { numero: '+32470123456', poste: '101' }),
    'https://exemple-app.orthoadvance.com/apimobile/backend/v2/voip/providers/generic/callback?phone=%2B32470123456&internal_number=101');
});

test('variable du softphone : casse conservée ($CALLINGNUMBER)', () => {
  const v = VALIDATORS.softphoneVariable;
  for (const ok of ['XXXXXX', '%CALLERID%', '{number}', '$CALLINGNUMBER']) assert.deepEqual(v(ok), { ok: true, value: ok });
  for (const bad of ['', 'a b', 'x&y', 'x#', 'x?y', 'a=b', 'X'.repeat(41)]) assert.equal(v(bad).ok, false, bad);
});

test('compatibilité : config.txt au format de Lumod 3.0.0 (oa_front_url_1) accepté tel quel', () => {
  const v300 = 'oa_url = https://exemple-app.orthoadvance.com\noa_front_url_1 = https://exemple-front1.orthoadvance.com\nsoftphone_variable = $CALLINGNUMBER\n';
  const p = parseConfig(v300, collectDeclarations(MODULES));
  assert.deepEqual(p.problems, []);
  assert.deepEqual(hosts(p), ['app:exemple-app.orthoadvance.com', 'front1:exemple-front1.orthoadvance.com', 'front2:exemple-front2.orthoadvance.com']);
  assert.ok(Object.values(moduleReadiness(p, MODULES)).every((r) => r.ready));
});

test('config.exemple.txt livré : valeurs fictives, trois clés d\'hôtes, conforme', () => {
  const text = fs.readFileSync(new URL('../../extension/config.exemple.txt', import.meta.url), 'utf8');
  const p = parseConfig(text, collectDeclarations(MODULES));
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.hosts.map((x) => x.role), ['app', 'front1', 'front2']);
  for (const host of text.match(/[a-z0-9-]+\.orthoadvance\.com/g)) assert.match(host, /^exemple(-[a-z0-9]+)?\.orthoadvance\.com$/);
});
