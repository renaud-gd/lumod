/*!
 * Lumod — tests unitaires : stockage 3.2.0 (réglages synchronisés, valeurs propres au poste, reprise des anciens réglages).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FIELDS } from '../../extension/core/constants.js';
import { MODULES } from '../../extension/core/registry.js';

/** Doublure de chrome.storage : trois zones en mémoire, avec le compte des écritures. */
function area() {
  let data = {};
  const a = {
    writes: 0,
    dump: () => structuredClone(data),
    load: (d) => { data = structuredClone(d); },
    async get(keys) {
      if (keys === null || keys === undefined) return structuredClone(data);
      const list = [].concat(keys);
      return Object.fromEntries(list.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
    },
    async set(items) { a.writes++; Object.assign(data, structuredClone(items)); },
    async remove(keys) { for (const k of [].concat(keys)) delete data[k]; },
  };
  return a;
}
const sync = area();
const local = area();
const sessionArea = area();
globalThis.chrome = { storage: { sync, local, session: sessionArea, onChanged: { addListener() {}, removeListener() {} } } };

const S = await import('../../extension/core/storage.js');
const CF = MODULES.find((m) => m.id === 'caller-file');
const QC = MODULES.find((m) => m.id === 'quick-call');

beforeEach(() => { sync.load({}); local.load({}); sessionArea.load({}); sync.writes = 0; local.writes = 0; });

test('valeurs propres au poste déclarées : numéro de poste, mode débogage, message d\'accueil vu, repérage des fautes dans les e-mails', () => {
  assert.deepEqual(DEVICE_FIELDS, { core: ['debug', 'noticeSeen'], 'mod.caller-file': ['internalNumber'], 'mod.quick-call': ['emailCheck'] });
  assert.deepEqual(S.splitDevice('mod.quick-call', { protocol: 'tel', emailCheck: true }), { shared: { protocol: 'tel' }, device: { emailCheck: true } });
  assert.deepEqual(S.splitDevice('mod.caller-file', { notifyOa: true, internalNumber: '101' }), { shared: { notifyOa: true }, device: { internalNumber: '101' } });
  assert.deepEqual(S.splitDevice('mod.quick-call', { protocol: 'tel' }), { shared: { protocol: 'tel' }, device: {} });
});

test('écriture : partie commune synchronisée, numéro de poste et débogage sur le poste seulement', async () => {
  await S.setModule(CF, { notifyOa: true, internalNumber: '101' });
  await S.setCore({ theme: 'dark', debug: true });
  const y = sync.dump();
  const l = local.dump();
  assert.equal(y['mod.caller-file'].notifyOa, true);
  assert.equal('internalNumber' in y['mod.caller-file'], false);
  assert.equal(y.core.theme, 'dark');
  assert.equal('debug' in y.core, false);
  assert.deepEqual(l['device.mod.caller-file'], { internalNumber: '101' });
  assert.equal(l['device.core'].debug, true);
  // Relecture : les deux parties réunies.
  assert.equal((await S.getModule(CF)).internalNumber, '101');
  assert.equal((await S.getModule(CF)).notifyOa, true);
  assert.equal((await S.getCore()).debug, true);
});

test('lecture : la valeur du poste l\'emporte sur une valeur synchronisée par erreur', async () => {
  sync.load({ 'mod.caller-file': { notifyOa: true, internalNumber: '999' } });
  local.load({ 'device.mod.caller-file': { internalNumber: '101' } });
  assert.equal((await S.getModule(CF)).internalNumber, '101');
});

test('limite de Chrome : la partie synchronisée n\'est réécrite que si elle change', async () => {
  await S.setModule(QC, { protocol: 'callto' });
  const n = sync.writes;
  await S.setModule(QC, { protocol: 'callto' });
  assert.equal(sync.writes, n, 'aucune écriture synchronisée inutile');
  await S.setModule(CF, { internalNumber: '12' });
  const m = sync.writes;
  await S.setModule(CF, { internalNumber: '13' }); // seule la partie du poste change
  assert.equal(sync.writes, m);
  assert.equal((await S.getModule(CF)).internalNumber, '13');
});

test('« Rétablir les valeurs par défaut » garde l\'interrupteur et le numéro de poste', async () => {
  await S.setModule(CF, { enabled: false, notifyOa: true, internalNumber: '101', openIn: 'new' });
  const r = await S.resetModule(CF);
  assert.equal(r.enabled, false);
  assert.equal(r.internalNumber, '101');
  assert.equal(r.notifyOa, false);
  assert.equal(r.openIn, 'same');
});

test('reprise des réglages d\'une version précédente (stockage local) : déplacés vers la synchronisation, une seule fois', async () => {
  local.load({ schemaVersion: 2, core: { enabled: true, theme: 'dark', debug: true, noticeSeen: true }, 'mod.caller-file': { notifyOa: true, internalNumber: '101' }, 'quick-call.history': [{ e164: '+32470000000', at: 1 }], legacy: { x: 1 } });
  await S.ensureMigrated();
  const y = sync.dump();
  const l = local.dump();
  assert.deepEqual(y.core, { enabled: true, theme: 'dark' });
  assert.deepEqual(y['mod.caller-file'], { notifyOa: true });
  assert.deepEqual(l['device.core'], { debug: true, noticeSeen: true });
  assert.deepEqual(l['device.mod.caller-file'], { internalNumber: '101' });
  assert.equal(l['lumod.syncMoved'], true);
  assert.equal('core' in l, false);
  assert.equal('mod.caller-file' in l, false);
  assert.deepEqual(l['quick-call.history'], [{ e164: '+32470000000', at: 1 }], 'historique : reste sur le poste');
  assert.equal(JSON.stringify(y).includes('+32470000000'), false, 'aucun numéro synchronisé');
  // Idempotent : un second passage ne change rien.
  const before = sync.writes;
  await S.ensureMigrated();
  assert.equal(sync.writes, before);
});

test('reprise : si un autre poste a déjà synchronisé ses réglages, ils sont gardés ; le numéro de ce poste aussi', async () => {
  sync.load({ 'mod.caller-file': { notifyOa: false, openIn: 'new' } });
  local.load({ schemaVersion: 2, 'mod.caller-file': { notifyOa: true, internalNumber: '202' } });
  await S.ensureMigrated();
  assert.deepEqual(sync.dump()['mod.caller-file'], { notifyOa: false, openIn: 'new' });
  assert.equal((await S.getModule(CF)).internalNumber, '202');
});

test('import : réglages communs et adresses appliqués, numéro de poste de ce poste conservé', async () => {
  await S.setModule(CF, { internalNumber: '101' });
  await S.applyImport({ 'mod.caller-file': { notifyOa: true, internalNumber: '' }, 'lumod.configText': 'oa_url = https://exemple-app.orthoadvance.com\n', legacy: { y: 2 } });
  const cf = await S.getModule(CF);
  assert.equal(cf.notifyOa, true);
  assert.equal(cf.internalNumber, '101');
  assert.equal(await S.getConfigText(), 'oa_url = https://exemple-app.orthoadvance.com\n');
  assert.deepEqual(local.dump().legacy, { y: 2 });
});

test('export : réglages réunis et adresses, prêts pour exportPayload', async () => {
  await S.setCore({ theme: 'dark', debug: true });
  await S.setConfigText('oa_url = https://exemple-app.orthoadvance.com\n');
  const all = await S.getAllForExport(MODULES);
  assert.equal(all.core.theme, 'dark');
  assert.equal(all['lumod.configText'], 'oa_url = https://exemple-app.orthoadvance.com\n');
});

test('adresses enregistrées dans Chrome : lecture, limite de 7 000 caractères, effacement', async () => {
  assert.equal(await S.getConfigText(), null);
  await S.setConfigText('   ');
  assert.equal(await S.getConfigText(), null, 'texte vide = aucune adresse');
  await assert.rejects(S.setConfigText('#'.repeat(S.CONFIG_TEXT_MAX + 1)), /tooLong/);
  await S.setConfigText('oa_url = https://exemple-app.orthoadvance.com\n');
  assert.match(await S.getConfigText(), /^oa_url/);
  await S.clearConfigText();
  assert.equal(await S.getConfigText(), null);
});
