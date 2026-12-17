/*!
 * Lumod — tests d'audit : manifest, identifiant, permissions, textes, contenu livré.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { APP_NAME } from '../../extension/core/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXT = path.join(ROOT, 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));

/** Fichiers livrés : tout le dossier extension/, sauf la configuration locale du cabinet. */
export function shippedFiles(dir = EXT) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...shippedFiles(p));
    else if (!(dir === EXT && e.name === 'config.txt') && !e.name.startsWith('.')) out.push(p);
  }
  return out;
}

test('paquet du Chrome Web Store : pas de champ « key » (le Store attribue l\'identifiant)', () => {
  assert.equal('key' in manifest, false);
  assert.equal('update_url' in manifest, false, 'mises à jour fournies par le Store');
});

test('manifest : nom central, version, permissions et hôtes au strict minimum', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, '__MSG_extName__');
  const fr = JSON.parse(fs.readFileSync(path.join(EXT, '_locales', 'fr', 'messages.json'), 'utf8'));
  assert.equal(fr.extName.message, APP_NAME);
  assert.equal(manifest.version, '4.0.0');
  assert.deepEqual(manifest.permissions, ['storage', 'declarativeNetRequest', 'scripting']);
  assert.deepEqual(manifest.host_permissions, ['https://*.orthoadvance.com/*', 'https://appelant.lumod/*', 'http://appelant.lumod/*', 'https://fiche-appelant.test/*', 'http://fiche-appelant.test/*']);
  assert.equal(manifest.content_scripts, undefined, 'aucun script de contenu statique : ils sont enregistrés seulement si le module est actif');
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'self'");
  assert.equal(manifest.background.type, 'module');
  for (const war of manifest.web_accessible_resources) assert.ok(!war.resources.some((r) => /config/.test(r)), 'config.txt jamais accessible aux sites');
});

test('manifest synchronisé avec les déclarations des modules', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'sync-manifest.mjs'), '--check'], { stdio: 'pipe' });
});

test('textes : _locales fr/en/nl générés, complets et identiques en clés', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-locales.mjs'), '--check'], { stdio: 'pipe' });
  const keys = (l) => Object.keys(JSON.parse(fs.readFileSync(path.join(EXT, '_locales', l, 'messages.json'), 'utf8'))).sort();
  assert.deepEqual(keys('en'), keys('fr'));
  assert.deepEqual(keys('nl'), keys('fr'));
});

test('contenu livré : aucune adresse de cabinet, aucun innerHTML, aucun code ni ressource distants', () => {
  const local = fs.existsSync(path.join(EXT, 'config.txt'))
    ? [...fs.readFileSync(path.join(EXT, 'config.txt'), 'utf8').matchAll(/https:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()).filter((h) => h.endsWith(".orthoadvance.com"))
    : [];
  for (const file of shippedFiles()) {
    if (!/\.(js|mjs|html|css|json|txt|md|svg)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(EXT, file);
    // Ignore les modèles construits par le code (« ${nom}-front1… », « <nom>-app… »).
    for (const h of text.matchAll(/(?<![}>)\]a-z0-9-])([a-z0-9-]+)\.orthoadvance\.com/gi)) {
      assert.match(h[1].toLowerCase(), /^exemple(-[a-z0-9]+)?$/, `${rel} : adresse OrthoADVANCE non fictive`);
    }
    for (const h of local) if (!/^exemple/.test(h)) assert.ok(!text.toLowerCase().includes(h), `${rel} contient une adresse de config.txt`);
    assert.ok(!/\bOrange\b/.test(text), `${rel} : nom du fournisseur du softphone`);
    if (/\.(js|html|json)$/.test(file)) assert.ok(!/monday/i.test(text), `${rel} : exclusion monday.com retirée du code`);
    if (/\.(js|html)$/.test(file)) {
      assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write\(/.test(text), `${rel} : HTML injecté`);
      assert.ok(!/\beval\(|new Function\(/.test(text), `${rel} : code dynamique`);
      for (const u of text.matchAll(/(?:src|href)\s*=\s*["'](https?:)?\/\//gi)) assert.fail(`${rel} : ressource distante ${u[0]}`);
    }
    if (/\.css$/.test(file)) assert.ok(!/@import|url\(\s*['"]?https?:/i.test(text), `${rel} : ressource CSS distante`);
  }
});

test('noms de fichiers acceptés par Chrome et Windows', () => {
  for (const file of shippedFiles()) {
    for (const part of path.relative(EXT, file).split(path.sep)) {
      assert.ok(!part.startsWith('_') || part === '_locales', `${part} : Chrome refuse les noms commençant par « _ »`);
      assert.ok(!/[<>:"|?*\\]/.test(part) && !/[. ]$/.test(part), `${part} : caractère interdit`);
      assert.ok(!/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(part), `${part} : nom réservé Windows`);
    }
  }
});

test('textes : toute clé utilisée existe, aucune clé inutile', async () => {
  const { usedKeys, UNUSED_KEPT } = await import('../../tools/i18n-keys.mjs');
  const { loadTable } = await import('../../tools/build-locales.mjs');
  const table = await loadTable();
  const used = await usedKeys();
  assert.deepEqual([...used].filter((k) => !table[k]).sort(), [], 'clés manquantes');
  assert.deepEqual(Object.keys(table).filter((k) => !used.has(k) && !UNUSED_KEPT.includes(k)).sort(), [], 'clés inutilisées');
  for (const k of UNUSED_KEPT) assert.ok(table[k], `${k} : clé conservée absente`);
});

test('tests et outils : pas de waitForFunction sur une promesse (elle serait vraie tout de suite, sans rien attendre)', () => {
  const dirs = [path.join(ROOT, 'tests', 'e2e'), path.join(ROOT, 'tools')];
  const files = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.mjs')).map((f) => path.join(d, f)));
  for (const f of files) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (/\.waitForFunction\(/.test(line)) assert.ok(!/chrome\.|\.then\(|async |Promise/.test(line), `${path.basename(f)} : ${line.trim()}`);
    }
  }
});

test('fichiers référencés présents (manifest, scripts de contenu, pages, icônes de modules)', async () => {
  const { MODULES } = await import('../../extension/core/registry.js');
  const refs = [manifest.background.service_worker, manifest.action.default_popup, manifest.options_ui.page,
    ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon), ...manifest.web_accessible_resources.flatMap((w) => w.resources)];
  for (const m of MODULES) refs.push(m.icon, ...(m.ui ? [m.ui] : []), ...(m.links ? [m.links.page] : []), ...(m.contentScripts || []).flatMap((c) => c.js));
  for (const kind of ['on', 'off', 'notice']) for (const s of [16, 32, 48, 128]) refs.push(`icons/lumod-${kind}-${s}.png`);
  for (const r of refs) assert.ok(fs.existsSync(path.join(EXT, r)), `fichier absent : ${r}`);
});

test('aucun nom de domaine propre au cabinet dans le dépôt (code, tests, fixtures, outils, documentation)', () => {
  const cfgFile = path.join(EXT, 'config.txt');
  if (!fs.existsSync(cfgFile)) return; // poste sans configuration réelle : rien à comparer
  const hosts = [...fs.readFileSync(cfgFile, 'utf8').matchAll(/https:\/\/([a-z0-9.-]+)\.orthoadvance\.com/gi)].map((m) => m[1].toLowerCase());
  // Nom du cabinet = début de l'hôte (avant « -app », « -front1 »…), s'il est assez long pour être significatif.
  const labels = [...new Set(hosts.map((h) => h.split(/[-.]/)[0]).filter((l) => l.length >= 4 && !/^exemple$/.test(l)))];
  const skip = new Set(['node_modules', '.tmp', 'test-results', 'dist']);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (skip.has(e.name) || (dir === EXT && e.name === 'config.txt')) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(js|mjs|json|html|css|md|txt|svg)$/.test(e.name) ? [p] : [];
  });
  const files = [...walk(ROOT), ...fs.readdirSync(path.join(ROOT, '..')).filter((f) => f.endsWith('.md')).map((f) => path.join(ROOT, '..', f))];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8').toLowerCase();
    for (const l of labels) assert.ok(!new RegExp(`\\b${l}\\b`).test(text), `${path.relative(ROOT, f)} contient le nom du cabinet`);
  }
});
