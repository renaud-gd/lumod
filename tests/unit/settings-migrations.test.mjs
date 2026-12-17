/*!
 * Lumod — tests unitaires : schéma de réglages, registre, migrations, import et export.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_SCHEMA, sanitize, sanitizeValue, sanitizeModule, validateSchema, defaultsOf } from '../../extension/core/settings.js';
import { migrateData, exportPayload, importToPatch, ImportError } from '../../extension/core/migrations.js';
import { MODULES } from '../../extension/core/registry.js';
import { validateRegistry, validateModule } from '../../extension/core/module-contract.js';

const QC = MODULES.find((m) => m.id === 'quick-call');
const CF = MODULES.find((m) => m.id === 'caller-file');

test('types de réglages : valeurs valides gardées, invalides remplacées par le défaut', () => {
  const sw = { key: 'a', type: 'switch', default: true };
  assert.equal(sanitizeValue(sw, false), false);
  assert.equal(sanitizeValue(sw, 'false'), true);
  const ch = { key: 'b', type: 'choice', default: 'x', options: [{ value: 'x' }, { value: 'y' }] };
  assert.equal(sanitizeValue(ch, 'y'), 'y');
  assert.equal(sanitizeValue(ch, 'z'), 'x');
  const nb = { key: 'c', type: 'number', default: 5, min: 1, max: 10, step: 1 };
  assert.equal(sanitizeValue(nb, '7'), 7);
  assert.equal(sanitizeValue(nb, 11), 5);
  assert.equal(sanitizeValue(nb, 2.5), 5);
  assert.equal(sanitizeValue(nb, 'abc'), 5);
  const tx = { key: 'd', type: 'text', default: '', pattern: '^[0-9+*#]{1,20}$', maxLength: 20 };
  assert.equal(sanitizeValue(tx, ' 101 '), '101');
  assert.equal(sanitizeValue(tx, '10a'), '');
  assert.equal(sanitizeValue(tx, ''), '');
  assert.equal(sanitizeValue(tx, '1'.repeat(21)), '');
  assert.deepEqual(sanitize(CORE_SCHEMA, { theme: 'dark', extra: 1 }), { enabled: true, theme: 'dark', copyNational: 'BE', debug: false, noticeSeen: false });
});

test('registre : déclarations valides, schémas valides, défauts conformes', () => {
  assert.deepEqual(validateRegistry(MODULES), []);
  assert.deepEqual(validateSchema(CORE_SCHEMA, { forModule: false }), []);
  assert.deepEqual(sanitizeModule(QC, undefined), { enabled: true, protocol: 'tel', buttonSize: 'normal', confirmBeforeCall: false, historyEnabled: true, cleanPaste: false, emailCheck: false, flagIncomplete: false });
  assert.deepEqual(sanitizeModule(CF, null), { enabled: true, reuseTab: 'reuse', bringToFront: true, openDirect: true, todayBanner: true, popupToday: true, openIn: 'same', notifyOa: false, internalNumber: '' });
  assert.ok(validateModule({ id: 'Bad_Id' }).length > 0);
  assert.ok(validateRegistry([QC, QC]).some((e) => e.includes('double')));
  assert.deepEqual(defaultsOf(CF.settings).notifyOa, false);
  const VC = MODULES.find((m) => m.id === 'clinical-alerts');
  assert.deepEqual(sanitizeModule(VC, undefined), { enabled: true, sticky: true, textSize: 'normal', animation: 'start', showClinique: true, showBeta: true, showSecretariat: false });
});

test('migration Fiche appelant 1.6.1 → Lumod v1 : aucun réglage perdu, anciennes clés retirées', () => {
  const v0 = {
    baseUrl: 'https://exemple-app.orthoadvance.com', frontUrl: 'https://exemple-front1.orthoadvance.com',
    openDirect: false, openIn: 'new', theme: 'dark', notifyOa: true, internalNumber: '101',
  };
  const { data, remove, changed } = migrateData(v0);
  assert.equal(changed, true);
  assert.deepEqual(remove.sort(), Object.keys(v0).sort());
  assert.equal(data.schemaVersion, 2);
  assert.deepEqual(sanitizeModule(CF, data['mod.caller-file']), { enabled: true, reuseTab: 'reuse', bringToFront: true, openDirect: false, todayBanner: true, popupToday: true, openIn: 'new', notifyOa: true, internalNumber: '101' });
  assert.equal(sanitize(CORE_SCHEMA, data.core).theme, 'dark');
  assert.deepEqual(data.legacy, { 'caller-file': { baseUrl: v0.baseUrl, frontUrl: v0.frontUrl } });
  // Idempotence : une seconde passe ne change rien.
  const again = migrateData({ ...data });
  assert.equal(again.changed, false);
  assert.deepEqual(again.remove, []);
});

test('migration : installation neuve et réglages Fiche appelant restés par défaut', () => {
  const { data, remove } = migrateData({});
  assert.deepEqual(data, { schemaVersion: 2, core: {}, 'mod.caller-file': {} });
  assert.deepEqual(remove, []);
  assert.deepEqual(sanitizeModule(CF, data['mod.caller-file']).openDirect, true);
});

test('migration 1 → 2 : réglages du bouton Copier déplacés de Fiche appelant vers « Copie du patient »', () => {
  const v1 = { schemaVersion: 1, 'mod.caller-file': { openIn: 'new', showCopyButton: false, copyClick: 'date', copyShift: 'name', copyCtrlShift: 'both' } };
  const { data, changed } = migrateData(v1);
  assert.equal(changed, true);
  assert.equal(data.schemaVersion, 2);
  assert.deepEqual(data['mod.caller-file'], { openIn: 'new' });
  assert.deepEqual(data['mod.patient-copy'], { enabled: false, copyClick: 'date', copyShift: 'name', copyCtrlShift: 'both' });
  const PC = MODULES.find((m) => m.id === 'patient-copy');
  assert.deepEqual(sanitizeModule(PC, undefined), { enabled: true, copyClick: 'name', copyShift: 'date', copyCtrlShift: 'both' });
  assert.equal(migrateData(data).changed, false, 'idempotent');
  // Fichier exporté par une version de test 3.1 : converti de la même façon.
  const file = JSON.stringify({ _meta: { product: 'Lumod', version: '3.1.0' }, schemaVersion: 1, data: { modules: { 'caller-file': { copyClick: 'both', showCopyButton: true } } } });
  const { patch } = importToPatch(file, {}, MODULES);
  assert.equal(patch['mod.patient-copy'].copyClick, 'both');
  assert.equal(patch['mod.patient-copy'].enabled, true);
  assert.equal('copyClick' in patch['mod.caller-file'], false);
});

test('migration : une version future du schéma n\'est jamais rétrogradée', () => {
  const r = migrateData({ schemaVersion: 99, core: { theme: 'light' } });
  assert.equal(r.changed, false);
});

test('export : réglages seulement, sans historique ni anciennes adresses', () => {
  const all = { schemaVersion: 1, core: { theme: 'dark' }, 'mod.quick-call': { protocol: 'callto' }, 'quick-call.history': [{ e164: '+32470000000', at: 1 }], legacy: { x: 1 } };
  const p = exportPayload(all, MODULES, '3.0.0', new Date('2026-10-26T00:00:00Z'));
  assert.equal(p._meta.product, 'Lumod');
  assert.equal(p._meta.exportedAt, '2026-10-26T00:00:00.000Z');
  assert.equal(p.data.modules['quick-call'].protocol, 'callto');
  assert.equal(JSON.stringify(p).includes('+32470000000'), false);
  assert.equal(JSON.stringify(p).includes('legacy'), false);
});

test('import : fichier Lumod (aller-retour sans perte)', () => {
  const all = { core: { theme: 'light', debug: true }, 'mod.caller-file': { openIn: 'new', internalNumber: '12', enabled: false } };
  const text = JSON.stringify(exportPayload(all, MODULES, '3.0.0'));
  const { source, patch, ignored } = importToPatch(text, {}, MODULES);
  assert.equal(source, 'lumod');
  assert.deepEqual(ignored, []);
  assert.equal(patch.core.theme, 'light');
  // 3.2.0 : valeurs propres au poste (mode débogage, numéro de poste) jamais exportées.
  assert.equal(patch.core.debug, false);
  assert.deepEqual(patch['mod.caller-file'], { enabled: false, reuseTab: 'reuse', bringToFront: true, openDirect: true, todayBanner: true, popupToday: true, openIn: 'new', notifyOa: false, internalNumber: '' });
});

test('3.2.0 : export avec les adresses du cabinet, sans numéro de poste ni mode débogage ; import des adresses', () => {
  const cfg = '# Adresses\noa_url = https://exemple-app.orthoadvance.com\n';
  const all = { core: { debug: true, noticeSeen: true, theme: 'dark' }, 'mod.caller-file': { internalNumber: '12', notifyOa: true }, 'lumod.configText': cfg };
  const p = exportPayload(all, MODULES, '3.2.0');
  assert.equal(p.data.config, cfg);
  assert.equal('debug' in p.data.core, false);
  assert.equal('noticeSeen' in p.data.core, false);
  assert.equal('internalNumber' in p.data.modules['caller-file'], false);
  assert.equal(p.data.modules['caller-file'].notifyOa, true);
  assert.equal(JSON.stringify(p).includes('"12"'), false);
  const { patch, ignored } = importToPatch(JSON.stringify(p), {}, MODULES);
  assert.deepEqual(ignored, []);
  assert.equal(patch['lumod.configText'], cfg);
  // Sans adresses enregistrées : pas de champ « config ».
  assert.equal('config' in exportPayload({ 'lumod.configText': '  ' }, MODULES, '3.2.0').data, false);
  // Texte trop long pour chrome.storage.sync : ignoré et signalé.
  const big = { ...p, data: { ...p.data, config: `oa_url = https://exemple-app.orthoadvance.com\n${'#'.repeat(7001)}` } };
  const r = importToPatch(JSON.stringify(big), {}, MODULES);
  assert.equal(r.patch['lumod.configText'], undefined);
  assert.deepEqual(r.ignored, [{ key: 'config', reason: 'tooLong' }]);
});

test('import : fichier exporté par Appel rapide 2.0.1, converti', () => {
  const ar = {
    _meta: { product: 'Appel rapide', version: '2.0.1', author: 'Renaud Godefroid', exportedAt: '2026-10-23T00:00:00.000Z' },
    schemaVersion: 1,
    settings: { enabled: false, protocol: 'callto', buttonSize: 'large', disabledSites: ['exemple.be'], confirmBeforeCall: true, historyEnabled: false, cleanPaste: false, flagIncomplete: true, debug: true, bannerDismissed: true },
  };
  const { source, patch, ignored } = importToPatch(JSON.stringify(ar), { core: { theme: 'dark' } }, MODULES);
  assert.equal(source, 'appel-rapide');
  assert.deepEqual(patch['mod.quick-call'], { enabled: false, protocol: 'callto', buttonSize: 'large', confirmBeforeCall: true, historyEnabled: false, cleanPaste: false, emailCheck: false, flagIncomplete: true });
  assert.deepEqual(patch.core, { theme: 'dark', debug: true });
  assert.deepEqual(ignored.map((i) => i.reason), ['removedSites', 'obsolete']);
});

test('import : réglages Fiche appelant à plat, convertis', () => {
  const { source, patch } = importToPatch(JSON.stringify({ openDirect: false, theme: 'light', baseUrl: 'https://exemple-app.orthoadvance.com' }), {}, MODULES);
  assert.equal(source, 'fiche-appelant');
  assert.equal(patch['mod.caller-file'].openDirect, false);
  assert.equal(patch.core.theme, 'light');
  assert.equal(patch.legacy['caller-file'].baseUrl, 'https://exemple-app.orthoadvance.com');
});

test('import : fichiers invalides refusés proprement', () => {
  for (const [text, code] of [['{', 'json'], ['[]', 'format'], ['{"a":1}', 'format'], ['{"_meta":{"product":"Autre"}}', 'format'], ['null', 'format']]) {
    assert.throws(() => importToPatch(text, {}, MODULES), (e) => e instanceof ImportError && e.code === code, text);
  }
});
