/*!
 * Lumod — accès unique au stockage de Chrome (synchronisé, local et de session).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Aucun autre fichier n'appelle chrome.storage directement (sauf les scripts de contenu, qui ne peuvent
// pas importer de module ES : ils lisent les mêmes clés, définies dans core/constants.js).
//
// Répartition (3.2.0) :
//  - chrome.storage.sync : réglages communs (socle « core » et modules « mod.<id> ») et adresses du cabinet
//    (KEYS.configText). Chrome les recopie sur tous les postes connectés au même compte Google, si la
//    synchronisation est activée ; sinon ils restent simplement sur ce poste. Aucune donnée de patient.
//  - chrome.storage.local : valeurs propres à ce poste (DEVICE_FIELDS : numéro de poste interne, mode
//    débogage…), historique d'Appel rapide, anciennes valeurs, schéma.
//  - chrome.storage.session : cache technique (onglet « fiche », hôtes validés).
import { KEYS, DEVICE_FIELDS } from './constants.js';
import { CORE_SCHEMA, sanitize, sanitizeModule } from './settings.js';
import { migrateData } from './migrations.js';

const local = () => chrome.storage.local;
const synced = () => chrome.storage.sync;

/** Réglage synchronisé (core, mod.<id>). */
const isSetting = (key) => key === KEYS.core || /^mod\./.test(key);
const deviceFields = (key) => DEVICE_FIELDS[key] || [];

/** Sépare un réglage en { shared, device } : la partie propre au poste ne quitte jamais ce poste. */
export function splitDevice(key, value) {
  const shared = { ...(value || {}) };
  const device = {};
  for (const f of deviceFields(key)) {
    if (f in shared) device[f] = shared[f];
    delete shared[f];
  }
  return { shared, device };
}

/** Stockage local (historique, anciennes valeurs, schéma). */
export const store = {
  get: (keys) => local().get(keys),
  getAll: () => local().get(null),
  set: (items) => local().set(items),
  remove: (keys) => local().remove(keys),
  /**
   * fn(changes) à chaque modification des réglages ou des données : stockage local ET synchronisé.
   * Les valeurs propres au poste (« device.core ») sont signalées sous la clé du réglage (« core »).
   * Retourne une fonction de désabonnement.
   */
  onChanged(fn) {
    const listener = (changes, area) => {
      if (area !== 'local' && area !== 'sync') return;
      const mapped = {};
      for (const [k, v] of Object.entries(changes)) mapped[k.startsWith('device.') ? k.slice(7) : k] = v;
      fn(mapped, area);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  },
};

/** Cache de session (effacé à la fermeture de Chrome, inaccessible aux scripts de contenu). */
export const session = {
  get: async (key) => (await chrome.storage.session.get(key))[key],
  set: (key, value) => chrome.storage.session.set({ [key]: value }),
  onChanged(key, fn) {
    const listener = (changes, area) => { if (area === 'session' && changes[key]) fn(changes[key].newValue); };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  },
};

/** Lit des réglages : partie synchronisée + partie propre au poste (prioritaire). { key: objet brut } */
async function readSettings(keys) {
  const [s, d] = await Promise.all([synced().get(keys), local().get(keys.map(KEYS.device))]);
  const out = {};
  for (const k of keys) {
    const device = d[KEYS.device(k)] || {};
    const own = Object.fromEntries(deviceFields(k).filter((f) => f in device).map((f) => [f, device[f]]));
    if (s[k] !== undefined || Object.keys(own).length) out[k] = { ...(s[k] || {}), ...own };
  }
  return out;
}

/**
 * Écrit un réglage complet : partie commune dans le stockage synchronisé, partie du poste en local.
 * La partie commune n'est réécrite que si elle a changé (Chrome limite le nombre d'écritures synchronisées,
 * et chaque écriture est recopiée sur les autres postes).
 */
async function writeSetting(key, value, { device = true } = {}) {
  const { shared, device: own } = splitDevice(key, value);
  const current = (await synced().get(key))[key];
  const ops = [];
  if (JSON.stringify(current) !== JSON.stringify(shared)) ops.push(synced().set({ [key]: shared }));
  if (device && Object.keys(own).length) ops.push(local().set({ [KEYS.device(key)]: own }));
  await Promise.all(ops);
}

/**
 * 3.2.0 : réglages encore dans chrome.storage.local (versions précédentes, même identifiant d'extension)
 * → chrome.storage.sync. Si un autre poste a déjà synchronisé ses réglages, ceux-ci sont conservés ;
 * les valeurs propres à ce poste (numéro de poste…) restent toujours sur ce poste. Idempotent.
 */
async function moveToSync(all) {
  if (all[KEYS.syncMoved]) return;
  const keys = Object.keys(all).filter(isSetting);
  if (keys.length) {
    const existing = await synced().get(keys);
    for (const k of keys) {
      const { shared, device } = splitDevice(k, all[k]);
      if (existing[k] === undefined) await synced().set({ [k]: shared });
      if (Object.keys(device).length) await local().set({ [KEYS.device(k)]: { ...(all[KEYS.device(k)] || {}), ...device } });
    }
  }
  await local().set({ [KEYS.syncMoved]: true });
  if (keys.length) await local().remove(keys);
}

let migrating = null;

/** Applique les migrations en attente (idempotent, sûr même si plusieurs pages l'appellent). */
export function ensureMigrated() {
  migrating ??= (async () => {
    let all = await store.getAll();
    const { data, remove, changed } = migrateData(all);
    if (changed) {
      await store.set(data);
      if (remove.length) await store.remove(remove);
      all = await store.getAll();
    }
    await moveToSync(all);
    return changed;
  })().finally(() => { migrating = null; });
  return migrating;
}

export async function getCore() {
  return sanitize(CORE_SCHEMA, (await readSettings([KEYS.core]))[KEYS.core]);
}

export async function setCore(patch) {
  const next = sanitize(CORE_SCHEMA, { ...(await getCore()), ...patch });
  await writeSetting(KEYS.core, next);
  return next;
}

export async function getModule(decl) {
  const key = KEYS.module(decl.id);
  return sanitizeModule(decl, (await readSettings([key]))[key]);
}

export async function setModule(decl, patch) {
  const next = sanitizeModule(decl, { ...(await getModule(decl)), ...patch });
  await writeSetting(KEYS.module(decl.id), next);
  return next;
}

/** Rétablit les valeurs par défaut du module (son interrupteur et les valeurs propres au poste restent tels quels). */
export async function resetModule(decl) {
  const current = await getModule(decl);
  const { device } = splitDevice(KEYS.module(decl.id), current);
  return setModule(decl, { ...sanitizeModule(decl, {}), enabled: current.enabled, ...device });
}

/** État complet : { core, modules: { [id]: { enabled, … } } }. */
export async function getState(modules) {
  const all = await readSettings([KEYS.core, ...modules.map((m) => KEYS.module(m.id))]);
  return {
    core: sanitize(CORE_SCHEMA, all[KEYS.core]),
    modules: Object.fromEntries(modules.map((m) => [m.id, sanitizeModule(m, all[KEYS.module(m.id)])])),
  };
}

/** Réglages et adresses, pour l'export : { core, 'mod.<id>', legacy, [KEYS.configText] }. */
export async function getAllForExport(modules) {
  const settings = await readSettings([KEYS.core, ...modules.map((m) => KEYS.module(m.id))]);
  const [loc, text] = await Promise.all([local().get(KEYS.legacy), getConfigText()]);
  return { ...settings, ...loc, ...(text ? { [KEYS.configText]: text } : {}) };
}

/**
 * Applique un import (core/migrations.js › importToPatch) : réglages communs et adresses dans le stockage
 * synchronisé ; les valeurs propres au poste NE SONT PAS remplacées par celles du fichier (un fichier venu
 * d'un autre poste ne change pas le numéro de poste de celui-ci) ; le reste en local.
 */
export async function applyImport(patch) {
  const rest = {};
  for (const [k, v] of Object.entries(patch)) {
    if (isSetting(k)) await writeSetting(k, v, { device: false });
    else if (k === KEYS.configText) await setConfigText(v);
    else rest[k] = v;
  }
  if (Object.keys(rest).length) await local().set(rest);
}

/* ───────────── Adresses du cabinet enregistrées dans Chrome ───────────── */

/** Taille maximale du texte des adresses (un élément de chrome.storage.sync est limité à 8 Ko). */
export const CONFIG_TEXT_MAX = 7000;

/** Texte des adresses enregistré dans Chrome, ou null. */
export async function getConfigText() {
  try {
    const v = (await synced().get(KEYS.configText))[KEYS.configText];
    return typeof v === 'string' && v.trim() ? v : null;
  } catch {
    return null;
  }
}

export async function setConfigText(text) {
  const v = String(text ?? '');
  if (v.length > CONFIG_TEXT_MAX) throw new Error('tooLong');
  await synced().set({ [KEYS.configText]: v });
}

export const clearConfigText = () => synced().remove(KEYS.configText);
