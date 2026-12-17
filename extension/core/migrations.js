/*!
 * Lumod — migrations du stockage, import et export des réglages (fonctions pures).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Historique du schéma :
//   v0 — Fiche appelant 1.x (même identifiant d'extension, donc même stockage) : clés à plat.
//   v1 — Lumod 3.0 : core, mod.<id>, données de module, legacy.
//   v2 — Lumod 3.1 : le bouton Copier quitte Fiche appelant et devient le module « Copie du patient ».
// Chaque étape est idempotente ; les anciennes clés ne sont retirées qu'après écriture des nouvelles.
import { APP_NAME, AUTHOR, KEYS, SCHEMA_VERSION, DEVICE_FIELDS } from './constants.js';
import { CORE_SCHEMA, sanitize, sanitizeModule } from './settings.js';

/** Clés de Fiche appelant 1.x. */
export const CALLER_FILE_V0_KEYS = ['baseUrl', 'frontUrl', 'openDirect', 'openIn', 'theme', 'notifyOa', 'internalNumber'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/** Conversion d'un jeu de réglages Fiche appelant à plat (stockage v0 ou fichier importé). */
function fromCallerFileV0(flat, current = {}) {
  const out = {
    [KEYS.core]: { ...(current[KEYS.core] || {}), ...(flat.theme !== undefined ? { theme: flat.theme } : {}) },
    [KEYS.module('caller-file')]: { ...(current[KEYS.module('caller-file')] || {}), ...pick(flat, ['openDirect', 'openIn', 'notifyOa', 'internalNumber']) },
  };
  // Les adresses OA viennent désormais de config.txt : les anciennes valeurs sont gardées pour information.
  const legacy = pick(flat, ['baseUrl', 'frontUrl']);
  if (Object.keys(legacy).length) out[KEYS.legacy] = { ...(current[KEYS.legacy] || {}), 'caller-file': legacy };
  return out;
}

/** Réglages du bouton Copier rangés dans Fiche appelant (versions de test 3.1) → module « Copie du patient ». */
export const COPY_KEYS = ['copyClick', 'copyShift', 'copyCtrlShift'];
function splitCopySettings(cf = {}, pc = {}) {
  const caller = { ...cf };
  const copy = { ...pc };
  for (const k of COPY_KEYS) if (caller[k] !== undefined) { if (copy[k] === undefined) copy[k] = caller[k]; delete caller[k]; }
  if (typeof caller.showCopyButton === 'boolean') { if (copy.enabled === undefined) copy.enabled = caller.showCopyButton; }
  delete caller.showCopyButton;
  return { caller, copy };
}

const STEPS = [
  // 0 → 1
  (data) => {
    const rest = { ...data };
    for (const k of CALLER_FILE_V0_KEYS) delete rest[k];
    return { ...rest, ...fromCallerFileV0(data, data) };
  },
  // 1 → 2
  (data) => {
    const cfKey = KEYS.module('caller-file');
    const pcKey = KEYS.module('patient-copy');
    if (!data[cfKey]) return data;
    const { caller, copy } = splitCopySettings(data[cfKey], data[pcKey]);
    return { ...data, [cfKey]: caller, ...(Object.keys(copy).length ? { [pcKey]: copy } : {}) };
  },
];

/** { data, remove } : nouvel état complet et clés à supprimer. Ne touche à rien si déjà à jour. */
export function migrateData(all) {
  const from = typeof all[KEYS.schema] === 'number' ? all[KEYS.schema] : 0;
  if (from >= SCHEMA_VERSION) return { data: all, remove: [], changed: false };
  let out = { ...all };
  for (let v = from; v < SCHEMA_VERSION; v++) out = STEPS[v](out);
  out[KEYS.schema] = SCHEMA_VERSION;
  return { data: out, remove: Object.keys(all).filter((k) => !(k in out)), changed: true };
}

/* ───────────── Export / import ───────────── */

/** Retire les valeurs propres au poste (numéro de poste, mode débogage…) : elles ne voyagent pas d'un poste à l'autre. */
const withoutDevice = (key, obj) => Object.fromEntries(Object.entries(obj).filter(([f]) => !(DEVICE_FIELDS[key] || []).includes(f)));

/**
 * Fichier d'export : réglages communs et adresses du cabinet (texte au format config.txt).
 * Ni historique, ni valeurs propres au poste, ni anciennes adresses, ni aucune donnée de patient.
 */
export function exportPayload(all, modules, version, now = new Date()) {
  const config = typeof all[KEYS.configText] === 'string' && all[KEYS.configText].trim() ? all[KEYS.configText] : undefined;
  return {
    _meta: { product: APP_NAME, version, author: AUTHOR.name, exportedAt: now.toISOString() },
    schemaVersion: SCHEMA_VERSION,
    data: {
      core: withoutDevice(KEYS.core, sanitize(CORE_SCHEMA, all[KEYS.core])),
      modules: Object.fromEntries(modules.map((m) => [m.id, withoutDevice(KEYS.module(m.id), sanitizeModule(m, all[KEYS.module(m.id)]))])),
      ...(config ? { config } : {}),
    },
  };
}

export class ImportError extends Error {
  constructor(code) { super(code); this.code = code; }
}

/**
 * Convertit un fichier importé en modifications de stockage.
 * Formats : Lumod, Appel rapide 2.x (converti), Fiche appelant 1.x à plat (converti).
 * Retourne { source, patch, ignored: [{ key, reason }] } ; lève ImportError('json' | 'format').
 */
export function importToPatch(text, current, modules) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new ImportError('json'); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new ImportError('format');
  const known = new Set(modules.map((m) => m.id));
  const ignored = [];
  const product = obj._meta?.product;

  if (product === APP_NAME && obj.data && typeof obj.data === 'object') {
    const patch = {};
    if (obj.data.core) patch[KEYS.core] = { ...(current[KEYS.core] || {}), ...sanitize(CORE_SCHEMA, obj.data.core) };
    const mods = { ...(obj.data.modules || {}) };
    // Fichier exporté par une version de test 3.1 : réglages du bouton Copier encore dans Fiche appelant.
    if (mods['caller-file'] && known.has('patient-copy')) {
      const { caller, copy } = splitCopySettings(mods['caller-file'], mods['patient-copy']);
      mods['caller-file'] = caller;
      if (Object.keys(copy).length) mods['patient-copy'] = copy;
    }
    for (const [id, state] of Object.entries(mods)) {
      const decl = modules.find((m) => m.id === id);
      if (!decl) { ignored.push({ key: id, reason: 'unknownModule' }); continue; }
      patch[KEYS.module(id)] = sanitizeModule(decl, state);
    }
    // Adresses du cabinet (3.2.0 et suivantes) : texte au format config.txt, vérifié ensuite comme config.txt.
    if (typeof obj.data.config === 'string' && obj.data.config.trim()) {
      if (obj.data.config.length <= 7000) patch[KEYS.configText] = obj.data.config;
      else ignored.push({ key: 'config', reason: 'tooLong' });
    }
    return { source: 'lumod', patch, ignored };
  }

  if (product === 'Appel rapide' && obj.settings && typeof obj.settings === 'object') {
    if (!known.has('quick-call')) throw new ImportError('format');
    const s = obj.settings;
    const decl = modules.find((m) => m.id === 'quick-call');
    const mod = { ...(current[KEYS.module('quick-call')] || {}), ...pick(s, ['protocol', 'buttonSize', 'confirmBeforeCall', 'historyEnabled', 'flagIncomplete']) };
    // « enabled » d'Appel rapide visait toute l'extension : il devient l'interrupteur du module.
    if (typeof s.enabled === 'boolean') mod.enabled = s.enabled;
    const patch = { [KEYS.module('quick-call')]: sanitizeModule(decl, mod) };
    if (typeof s.debug === 'boolean') patch[KEYS.core] = { ...(current[KEYS.core] || {}), debug: s.debug };
    if (Array.isArray(s.disabledSites) && s.disabledSites.length) ignored.push({ key: 'disabledSites', reason: 'removedSites' });
    if (s.bannerDismissed !== undefined) ignored.push({ key: 'bannerDismissed', reason: 'obsolete' });
    return { source: 'appel-rapide', patch, ignored };
  }

  if (CALLER_FILE_V0_KEYS.some((k) => k in obj) && known.has('caller-file')) {
    const patch = fromCallerFileV0(obj, current);
    const decl = modules.find((m) => m.id === 'caller-file');
    patch[KEYS.module('caller-file')] = sanitizeModule(decl, patch[KEYS.module('caller-file')]);
    patch[KEYS.core] = { ...(current[KEYS.core] || {}), ...sanitize(CORE_SCHEMA, patch[KEYS.core]) };
    if (patch[KEYS.legacy]) ignored.push({ key: 'baseUrl/frontUrl', reason: 'useConfigTxt' });
    return { source: 'fiche-appelant', patch, ignored };
  }

  throw new ImportError('format');
}
