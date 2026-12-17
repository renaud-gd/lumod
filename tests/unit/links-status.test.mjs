/*!
 * Lumod — tests unitaires : liens capturés, sections du manifest, état calculé.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkRegex, buildLinkRules, manifestSections, LINK_RULE_BASE } from '../../extension/core/links.js';
import { moduleStatus, iconState, iconPaths } from '../../extension/core/status.js';
import { MODULES } from '../../extension/core/registry.js';
import { OFFICIAL_HOSTS, LEGACY_HOSTS } from '../../extension/modules/caller-file/module.js';

test('règle de lien : domaines listés captés, chemin et paramètres conservés', () => {
  const re = new RegExp(linkRegex([...OFFICIAL_HOSTS, ...LEGACY_HOSTS]));
  const cases = {
    'https://appelant.lumod/?phone=+32470123456': 'phone=+32470123456',
    'https://appelant.lumod/n-importe-quoi?phone=0470%2012': 'phone=0470%2012',
    'http://appelant.lumod?caller=1&x=2#frag': 'caller=1&x=2',
    'https://fiche-appelant.test/?phone=2': 'phone=2',
    'https://appelant.lumod/': undefined,
  };
  for (const [url, q] of Object.entries(cases)) assert.equal(re.exec(url)?.[1], q, url);
  for (const url of ['https://autre.lumod/?phone=1', 'https://x.appelant.lumod/?phone=1', 'https://appelant.lumod.evil.test/?phone=1',
    'https://autre.test/?phone=1', 'https://appelantxlumod/?phone=1', 'ftp://appelant.lumod/?phone=1', 'https://appelant.lumod:8443/?phone=1']) {
    assert.equal(re.test(url), false, url);
  }
});

test('règles dynamiques construites avec l\'identifiant de l\'extension', () => {
  const rules = buildLinkRules(MODULES, 'abc');
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, LINK_RULE_BASE);
  assert.equal(rules[0].action.redirect.regexSubstitution, 'chrome-extension://abc/modules/caller-file/lookup.html?\\1');
  assert.deepEqual(rules[0].condition.resourceTypes, ['main_frame']);
});

test('sections du manifest : uniquement OrthoADVANCE et les domaines de lien déclarés', () => {
  const s = manifestSections(MODULES);
  assert.deepEqual(s.host_permissions, ['https://*.orthoadvance.com/*', 'https://appelant.lumod/*', 'http://appelant.lumod/*', 'https://fiche-appelant.test/*', 'http://fiche-appelant.test/*']);
  assert.deepEqual(s.web_accessible_resources, [{ resources: ['modules/caller-file/lookup.html'], matches: s.host_permissions.slice(1) }]);
  assert.deepEqual(Object.keys(s.commands), ['quick-call-selection']);
  assert.equal(s.commands['quick-call-selection'].suggested_key.default, 'Alt+Shift+P');
});

test('état : interrupteur général, interrupteurs de module, configuration', () => {
  const state = (enabled, qc, cf) => ({ core: { enabled }, modules: { 'quick-call': { enabled: qc }, 'caller-file': { enabled: cf } } });
  const cfgMissing = { modules: { 'quick-call': { ready: true, missing: [], invalid: [] }, 'caller-file': { ready: false, missing: ['oa_url'], invalid: [] } } };
  const cfgOk = { modules: { 'quick-call': { ready: true, missing: [], invalid: [] }, 'caller-file': { ready: true, missing: [], invalid: [] } } };
  let st = moduleStatus(state(true, true, true), cfgMissing, MODULES);
  assert.equal(st['quick-call'].active, true);
  assert.equal(st['caller-file'].active, false);
  assert.equal(iconState(state(true, true, true), st), 'notice');
  st = moduleStatus(state(true, true, false), cfgMissing, MODULES);
  assert.equal(iconState(state(true, true, false), st), 'on');
  st = moduleStatus(state(false, true, true), cfgOk, MODULES);
  assert.equal(st['quick-call'].active, false);
  assert.equal(iconState(state(false, true, true), st), 'off');
  assert.equal(iconPaths('off')[16], 'icons/lumod-off-16.png');
});
