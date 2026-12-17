/*!
 * Lumod — tests unitaires : check-store bloque un paquet non conforme et accepte le paquet du dépôt.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cmpVersion, diffDigests } from '../../tools/check-store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHECK = path.join(ROOT, 'tools', 'check-store.mjs');

/** Zip du contenu de extension/ (sans config.txt), après modification éventuelle par mutate(dir). */
function makeZip(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-cs-'));
  fs.cpSync(path.join(ROOT, 'extension'), dir, { recursive: true, filter: (s) => path.basename(s) !== 'config.txt' && !path.basename(s).startsWith('.') });
  mutate?.(dir);
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-csz-')), 'paquet.zip');
  execFileSync('zip', ['-r', '-X', '-q', zip, '.'], { cwd: dir });
  return zip;
}
const check = (zip) => spawnSync(process.execPath, [CHECK, zip, '--comparer'], { encoding: 'utf8' });

test('versions : comparaison nombre par nombre', () => {
  assert.ok(cmpVersion('3.2.1', '3.2.0') > 0);
  assert.ok(cmpVersion('3.10.0', '3.9.9') > 0);
  assert.equal(cmpVersion('3.2', '3.2.0'), 0);
  assert.ok(cmpVersion('3.1.9', '3.2.0') < 0);
});

test('comparaison de zips : ajoutés, retirés, modifiés', () => {
  assert.deepEqual(diffDigests({ a: '1', b: '2', c: '3' }, { a: '1', b: 'x', d: '4' }), { ajoutes: ['d'], retires: ['c'], modifies: ['b'] });
});

test('paquet conforme (contenu de extension/) : accepté', () => {
  const r = check(makeZip());
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /fichiers, \d+ Ko/);
});

test('paquet non conforme : bloqué, chaque problème nommé', () => {
  const zip = makeZip((dir) => {
    const mf = path.join(dir, 'manifest.json');
    const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
    m.key = 'MIIB';
    m.permissions.push('tabs');
    m.host_permissions.push('<all_urls>');
    fs.writeFileSync(mf, JSON.stringify(m));
    fs.writeFileSync(path.join(dir, 'config.txt'), 'oa_url = https://exemple-app.orthoadvance.com\n');
    fs.writeFileSync(path.join(dir, '.DS_Store'), '');
    fs.mkdirSync(path.join(dir, 'tests'));
    fs.writeFileSync(path.join(dir, 'tests', 'a.test.mjs'), '');
    fs.appendFileSync(path.join(dir, 'background.js'), '\neval("1");\nimport("https://exemple.test/x.js");\n');
    fs.appendFileSync(path.join(dir, 'pages', 'legal.js'), '\n// https://cabinetreel-app.orthoadvance.com\n');
    const nl = path.join(dir, '_locales', 'nl', 'messages.json');
    const t = JSON.parse(fs.readFileSync(nl, 'utf8'));
    delete t.extName;
    fs.writeFileSync(nl, JSON.stringify(t));
  });
  const r = check(zip);
  assert.equal(r.status, 1);
  for (const msg of ['champ « key »', 'permission non validé : tabs', 'hôte non validé : <all_urls>', 'config.txt dans le zip', 'fichier caché', 'tests/a.test.mjs',
    'eval : background.js', 'import depuis Internet : background.js', 'cabinetreel-app.orthoadvance.com', 'texte manquant en nl : extName']) {
    assert.ok(r.stderr.includes(msg), `attendu : ${msg}\n${r.stderr}`);
  }
});

test('manifest.json dans un sous-dossier : bloqué', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-cs-'));
  fs.cpSync(path.join(ROOT, 'extension'), path.join(dir, 'Lumod'), { recursive: true, filter: (s) => path.basename(s) !== 'config.txt' });
  const zip = path.join(dir, 'p.zip');
  execFileSync('zip', ['-r', '-X', '-q', zip, 'Lumod'], { cwd: dir });
  const r = check(zip);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /manifest\.json absent de la racine/);
});
