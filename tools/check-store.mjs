/*!
 * Lumod — outil de développement (non livré) : vérifications avant envoi d'un zip au Chrome Web Store.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Usage : npm run check-store [-- <zip>] [--comparer]
// Par défaut, le zip de la version du manifeste dans livraison/. Bloque (code de sortie 1) si :
//  - manifest.json absent de la racine du zip, ou manifeste invalide ;
//  - champ « key » (ou « update_url ») présent ;
//  - version non augmentée par rapport à la dernière version de publiees/ ;
//  - permission, hôte ou correspondance non validé (store/permissions-validees.json) ;
//  - code distant (script ou import venant d'Internet, eval, new Function), CSP modifiée ;
//  - clé de texte manquante en fr, en ou nl ;
//  - config.txt, fichier caché, fichier de test ou d'outil dans le zip ;
//  - nom de cabinet (adresse *.orthoadvance.com autre que les adresses d'exemple, ou nom lu dans un config.txt local).
// Affiche la taille du zip. Si la même version existe déjà dans publiees/, compare le contenu (hors dates).
// --comparer : version déjà publiée acceptée (pour régénérer une version publiée et la comparer, sans la republier).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { usedKeys } from './i18n-keys.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['fr', 'en', 'nl'];
const CSP = "script-src 'self'; object-src 'self'";
/** Premières parties d'hôte autorisées dans le code et la documentation (adresses d'exemple). */
const EXAMPLE_HOST = /^(exemple|autre|votre-cabinet)(-[a-z0-9]+)*$/;

const args = process.argv.slice(2);
const compareMode = args.includes('--comparer');
const srcVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8')).version;
const zipPath = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(ROOT, '..', 'livraison', `Lumod-${srcVersion}-chrome-web-store.zip`));

const errors = [];
const notes = [];
const fail = (msg) => errors.push(msg);

/** Comparaison de versions « a.b.c » (Chrome accepte jusqu'à 4 nombres). */
export function cmpVersion(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Fichiers d'un zip : { chemin: sha256 du contenu } (sans les dossiers ; dates ignorées). */
export function zipDigest(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-check-'));
  execFileSync('unzip', ['-q', '-o', file, '-d', dir]);
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    }
  };
  walk(dir);
  return { dir, files: out };
}

/** Différences entre deux empreintes de zip : { ajoutés, retirés, modifiés }. */
export function diffDigests(a, b) {
  return {
    ajoutes: Object.keys(b).filter((k) => !(k in a)).sort(),
    retires: Object.keys(a).filter((k) => !(k in b)).sort(),
    modifies: Object.keys(a).filter((k) => k in b && a[k] !== b[k]).sort(),
  };
}

/** Versions archivées dans publiees/ (dossiers « x.y.z »), de la plus ancienne à la plus récente. */
export function publishedVersions(dir = path.join(ROOT, 'publiees')) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((d) => /^\d+(\.\d+){1,3}$/.test(d)).sort(cmpVersion);
}

function run() {
  if (!fs.existsSync(zipPath)) { console.error(`Zip introuvable : ${zipPath}`); process.exit(1); }
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' }).trim().split('\n');
  const { dir, files } = zipDigest(zipPath);
  const list = Object.keys(files);

  // Fichiers interdits.
  for (const f of entries) {
    const parts = f.replace(/\/$/, '').split('/');
    if (parts.some((p) => p.startsWith('.') || p === '__MACOSX')) fail(`fichier caché dans le zip : ${f}`);
    if (parts[parts.length - 1] === 'config.txt') fail(`config.txt dans le zip : ${f}`);
    if (parts.some((p) => /^(tests?|tools|node_modules|test-results|examples|store|publiees|livraison)$/.test(p))) fail(`dossier de développement dans le zip : ${f}`);
    if (/\.(test|spec)\.m?js$|\.map$|^package(-lock)?\.json$/.test(parts[parts.length - 1])) fail(`fichier de test ou d'outil dans le zip : ${f}`);
  }

  // Manifeste.
  const mPath = path.join(dir, 'manifest.json');
  let m = null;
  if (!fs.existsSync(mPath)) fail('manifest.json absent de la racine du zip');
  else {
    try { m = JSON.parse(fs.readFileSync(mPath, 'utf8')); } catch (e) { fail(`manifest.json illisible : ${e.message}`); }
  }
  if (m) {
    if (m.manifest_version !== 3) fail('manifest_version doit valoir 3');
    if (!/^\d+(\.\d+){0,3}$/.test(m.version || '')) fail(`version invalide : ${m.version}`);
    if (!m.name || !m.description) fail('nom ou description absent');
    if ('key' in m) fail('champ « key » présent dans le manifeste (interdit pour le Store)');
    if ('update_url' in m) fail('champ « update_url » présent (les mises à jour viennent du Store)');
    if (m.content_security_policy?.extension_pages !== CSP) fail(`CSP modifiée : ${JSON.stringify(m.content_security_policy)}`);
    const refs = [m.background?.service_worker, m.action?.default_popup, m.options_ui?.page, ...Object.values(m.icons || {}), ...Object.values(m.action?.default_icon || {}),
      ...(m.web_accessible_resources || []).flatMap((w) => w.resources), ...(m.content_scripts || []).flatMap((c) => [...(c.js || []), ...(c.css || [])])].filter(Boolean);
    for (const r of refs) if (!r.includes('*') && !files[r]) fail(`fichier référencé par le manifeste absent : ${r}`);
    if (m.default_locale && !files[`_locales/${m.default_locale}/messages.json`]) fail(`langue par défaut absente : ${m.default_locale}`);

    // Version.
    const published = publishedVersions();
    const last = published[published.length - 1];
    if (last) {
      const c = cmpVersion(m.version, last);
      if (c < 0) fail(`version ${m.version} inférieure à la dernière publiée (${last})`);
      else if (c === 0 && !compareMode) fail(`version ${m.version} déjà publiée (publiees/${last}) : augmentez la version`);
      else if (c === 0) notes.push(`version ${m.version} déjà publiée : vérification « version augmentée » ignorée (--comparer)`);
    }

    // Permissions validées.
    const okFile = path.join(ROOT, 'store', 'permissions-validees.json');
    if (!fs.existsSync(okFile)) fail('store/permissions-validees.json absent');
    else {
      const ok = JSON.parse(fs.readFileSync(okFile, 'utf8'));
      const check = (label, found, allowed = []) => { for (const x of found || []) if (!allowed.includes(x)) fail(`${label} non validé : ${x}`); };
      check('permission', m.permissions, ok.permissions);
      check('permission facultative', m.optional_permissions, ok.optional_permissions);
      check('hôte', m.host_permissions, ok.host_permissions);
      check('hôte facultatif', m.optional_host_permissions, ok.optional_host_permissions);
      check('correspondance de script de contenu', (m.content_scripts || []).flatMap((c) => c.matches || []), ok.content_scripts_matches);
      check('correspondance de ressource accessible', (m.web_accessible_resources || []).flatMap((w) => w.matches || []), ok.web_accessible_matches);
      if (m.externally_connectable) fail('externally_connectable non validé');
    }
  }

  // Code distant.
  for (const f of list.filter((x) => /\.(m?js|html)$/.test(x))) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/<script[^>]+src\s*=\s*["']?(https?:)?\/\//i.test(s)) fail(`script chargé depuis Internet : ${f}`);
    if (/\bimport\s*(\(\s*)?["'`](https?:)?\/\//.test(s) || /\bfrom\s+["'`](https?:)?\/\//.test(s)) fail(`import depuis Internet : ${f}`);
    if (/\bimportScripts\s*\(/.test(s)) fail(`importScripts : ${f}`);
    if (/(^|[^.\w])eval\s*\(/.test(s)) fail(`eval : ${f}`);
    if (/\bnew\s+Function\s*\(/.test(s)) fail(`new Function : ${f}`);
    if (/\bset(Timeout|Interval)\s*\(\s*["'`]/.test(s)) fail(`code passé en texte à setTimeout/setInterval : ${f}`);
    if (/<link[^>]+href\s*=\s*["']?(https?:)?\/\//i.test(s)) fail(`feuille de style chargée depuis Internet : ${f}`);
  }

  // Textes.
  const loc = {};
  for (const l of LANGS) {
    const p = `_locales/${l}/messages.json`;
    if (!files[p]) { fail(`langue absente : ${l}`); continue; }
    loc[l] = JSON.parse(fs.readFileSync(path.join(dir, p), 'utf8'));
  }
  const all = new Set(Object.values(loc).flatMap((o) => Object.keys(o)));
  for (const k of all) for (const l of Object.keys(loc)) if (!loc[l][k]?.message) fail(`texte manquant en ${l} : ${k}`);
  return Promise.resolve(usedKeys(dir)).then((used) => {
    for (const k of used) if (!loc.fr?.[k]) fail(`clé de texte utilisée mais absente : ${k}`);

    // Noms de cabinet.
    const labels = new Set();
    for (const cfg of [path.join(ROOT, 'extension', 'config.txt'), path.join(ROOT, '..', 'livraison', 'config.txt')]) {
      if (!fs.existsSync(cfg)) continue;
      for (const mm of fs.readFileSync(cfg, 'utf8').matchAll(/https:\/\/([a-z0-9.-]+)\.orthoadvance\.com/gi)) {
        const label = mm[1].toLowerCase().split(/[-.]/)[0];
        if (label.length >= 4 && !EXAMPLE_HOST.test(label)) labels.add(label);
      }
    }
    for (const f of list.filter((x) => /\.(m?js|html|json|css|md|txt|svg)$|^[A-Z]+$/.test(x))) {
      const s = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const mm of s.matchAll(/(?<![\w.…*-])([a-z0-9][a-z0-9-]*)\.orthoadvance\.com/gi)) {
        if (!EXAMPLE_HOST.test(mm[1].toLowerCase())) fail(`adresse OrthoADVANCE qui n'est pas un exemple dans ${f} : ${mm[1]}.orthoadvance.com`);
      }
      const low = s.toLowerCase();
      for (const l of labels) if (low.includes(l)) fail(`nom de cabinet trouvé dans ${f}`);
    }

    // Taille et comparaison avec la version publiée du même numéro.
    const size = fs.statSync(zipPath).size;
    const unpacked = list.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
    console.log(`\n${path.basename(zipPath)} : ${list.length} fichiers, ${(size / 1024).toFixed(0)} Ko (${(unpacked / 1024).toFixed(0)} Ko décompressé)`);
    const pubZip = m && path.join(ROOT, 'publiees', m.version, `Lumod-${m.version}-chrome-web-store.zip`);
    if (pubZip && fs.existsSync(pubZip) && path.resolve(pubZip) !== zipPath) {
      const d = diffDigests(zipDigest(pubZip).files, files);
      const same = !d.ajoutes.length && !d.retires.length && !d.modifies.length;
      console.log(same ? `Contenu identique à publiees/${m.version} (hors dates).` : `Différences avec publiees/${m.version} (hors dates) :`);
      for (const [k, v] of Object.entries(d)) if (v.length) console.log(`  ${k} : ${v.join(', ')}`);
    }
    for (const n of notes) console.log(`Note : ${n}`);
    fs.rmSync(dir, { recursive: true, force: true });
    if (errors.length) {
      console.error(`\nBLOQUÉ — ${errors.length} problème(s) :`);
      for (const e of errors) console.error(`  ✖ ${e}`);
      process.exit(1);
    }
    console.log('check-store : tout est en ordre.');
  });
}

if (import.meta.url === `file://${process.argv[1]}`) run();
