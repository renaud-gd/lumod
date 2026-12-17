/*!
 * Lumod — aides pour les tests de bout en bout (Chromium réel, configuration fictive).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchWithExtension, waitUntil } from '../../tools/chrome.mjs';
import { DEVICE_FIELDS } from '../../extension/core/constants.js';
import { TEST_KEY } from './test-key.mjs';

export { waitUntil };

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EXT_SRC = path.join(ROOT, 'extension');
export const FICTIVE_CONFIG = 'oa_url = https://exemple-app.orthoadvance.com\n';

/** Ajoute la clé de test au manifeste d'une copie temporaire (identifiant fixe ; voir test-key.mjs). */
export function addTestKey(dir) {
  const file = path.join(dir, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...m, key: TEST_KEY }, null, 2));
}

/**
 * Copie de l'extension dans un dossier temporaire, avec une configuration fictive
 * (jamais le config.txt réel du cabinet). config: texte, ou null pour « fichier absent ».
 * from : dossier à copier (par défaut extension/ ; les tests du paquet Store passent le zip dézippé).
 */
export function prepareExtension({ config = FICTIVE_CONFIG, mutate, from = EXT_SRC } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-ext-'));
  fs.cpSync(from, dir, { recursive: true, filter: (src) => path.basename(src) !== 'config.txt' });
  if (config !== null) fs.writeFileSync(path.join(dir, 'config.txt'), config);
  addTestKey(dir);
  mutate?.(dir);
  return dir;
}

/** Dézippe un paquet (zip du Store, ancienne version livrée) dans un dossier temporaire. */
export function unzipTo(zipPath, prefix = 'lumod-zip-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync('unzip', ['-q', '-o', zipPath, '-d', dir]);
  return dir;
}

/*
 * Stockage, comme le fait core/storage.js depuis la 3.2.0 : réglages (core, mod.<id>) dans chrome.storage.sync,
 * sauf les valeurs propres au poste (DEVICE_FIELDS), dans chrome.storage.local sous « device.<clé> » ; le reste
 * (historique…) dans chrome.storage.local. target : page de l'extension ou service worker.
 */

/** Écrit des éléments { clé: valeur } ; un réglage est remplacé en entier (partie commune). */
export function storeSet(target, items) {
  return target.evaluate(async ({ items, device }) => {
    for (const [k, v] of Object.entries(items)) {
      if (k !== 'core' && !k.startsWith('mod.')) { await chrome.storage.local.set({ [k]: v }); continue; }
      const shared = { ...v };
      const own = {};
      for (const f of device[k] || []) { if (f in shared) own[f] = shared[f]; delete shared[f]; }
      await chrome.storage.sync.set({ [k]: shared });
      if (Object.keys(own).length) {
        const cur = (await chrome.storage.local.get(`device.${k}`))[`device.${k}`] || {};
        await chrome.storage.local.set({ [`device.${k}`]: { ...cur, ...own } });
      }
    }
  }, { items, device: DEVICE_FIELDS });
}

/** Lit des clés : { clé: valeur } (réglage = partie commune + partie du poste). */
export function storeGet(target, keys) {
  return target.evaluate(async (keys) => {
    const s = await chrome.storage.sync.get(keys);
    const l = await chrome.storage.local.get([...keys, ...keys.map((k) => `device.${k}`)]);
    const out = {};
    for (const k of keys) {
      if (k === 'core' || k.startsWith('mod.')) {
        if (s[k] !== undefined || l[`device.${k}`] !== undefined) out[k] = { ...(s[k] || {}), ...(l[`device.${k}`] || {}) };
      } else if (l[k] !== undefined) out[k] = l[k];
    }
    return out;
  }, [].concat(keys));
}

/** Modifie quelques champs d'un réglage (les autres sont conservés). */
export async function storePatch(target, key, patch) {
  const cur = (await storeGet(target, key))[key] || {};
  await storeSet(target, { [key]: { ...cur, ...patch } });
}

/** Attend que pred(valeur du réglage ou de la donnée) soit vrai. */
export async function waitStored(target, key, pred, { timeout = 8000 } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = (await storeGet(target, key).catch(() => ({})))[key];
    if (pred(last)) return last;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`délai dépassé (${key}) : ${JSON.stringify(last)}`);
}

/** Attend la fin des migrations au démarrage : réglages passés dans chrome.storage.sync et retirés du stockage local. */
export const waitMigrated = (page) => waitUntil(page, () => chrome.storage.local.get(null)
  .then((a) => a.schemaVersion === 2 && a['lumod.syncMoved'] === true && !Object.keys(a).some((k) => k === 'core' || k.startsWith('mod.'))));

/** Extrait un zip d'origine (Fiche appelant / Appel rapide) dans un dossier temporaire. */
export function originalExtension(zip) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-orig-'));
  execFileSync('unzip', ['-q', '-o', path.join(ROOT, '..', zip), '-d', dir]);
  return dir;
}

export async function launch(extDir, opts) {
  return launchWithExtension(extDir, opts);
}

/** Attend qu'une condition évaluée dans le service worker devienne vraie. */
export async function swWaitFor(sw, fn, arg, { timeout = 8000 } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await sw.evaluate(fn, arg).catch((e) => ({ __error: String(e) }));
    if (last && !last.__error) return last;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`délai dépassé : ${JSON.stringify(last)}`);
}
