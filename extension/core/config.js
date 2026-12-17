/*!
 * Lumod — configuration locale : lecture et validation de config.txt.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Aucune adresse de cabinet dans le code. Elles sont saisies une fois dans les options et enregistrées dans
// Chrome (chrome.storage.sync : recopiées sur les postes du même compte Google), au format de config.txt ;
// à défaut, lues dans config.txt à la racine de l'extension (installation depuis un dossier). Lecture par le
// service worker et les pages de l'extension uniquement (jamais accessibles aux sites web ; les scripts de
// contenu reçoivent seulement les valeurs utiles, par message).
//
// Format : une ligne « clé=valeur » par réglage ; lignes vides et « # » ignorées ; espaces tolérés autour
// du « = » et des valeurs ; guillemets autour de la valeur tolérés ; clés insensibles à la casse ; ordre libre.
// Une clé « multiple » accepte plusieurs valeurs séparées par des virgules, répétées sur plusieurs lignes
// (elles s'additionnent) ou numérotées (oa_front_url_1, oa_front_url_2…).
//
// Hôtes OrthoADVANCE : SOURCE UNIQUE pour tous les modules. Les trois clés oa_url (application),
// oa_front_url (interface classique « front1 ») et oa_front2_url (interface bêta « front2 ») donnent la liste
// des hôtes configurés ; isConfiguredOaUrl() dit si une adresse en fait partie. Aucun autre fichier ne décide
// seul qu'une page est « dans OrthoADVANCE ».
import { CONFIG_FILE, OA_SUFFIX, KEYS } from './constants.js';

/** Clés des hôtes OrthoADVANCE, communes à tous les modules (rôle : application, front1, front2). */
export const HOST_KEYS = Object.freeze([
  { key: 'oa_url', role: 'app', validate: 'oaOrigin', multiple: true, description: 'cfg_oa_url' },
  { key: 'oa_front_url', role: 'front1', validate: 'oaOrigin', multiple: true, derive: 'oaFrontFromApp', description: 'cfg_oa_front_url' },
  { key: 'oa_front2_url', role: 'front2', validate: 'oaOrigin', multiple: true, allowEmpty: true, derive: 'oaFront2FromApp', description: 'cfg_oa_front2_url' },
]);
const HOST_KEY_NAMES = new Set(HOST_KEYS.map((k) => k.key));

/** Validateurs disponibles pour les déclarations de modules ({ ok, value } ou { ok:false, code }). */
export const VALIDATORS = {
  /** Adresse OrthoADVANCE : https, hôte *.orthoadvance.com, domaine seul. Retourne l'origine. */
  oaOrigin(raw) {
    const v = String(raw ?? '').trim();
    if (!v) return { ok: false, code: 'empty' };
    let u;
    try { u = new URL(v); } catch { return { ok: false, code: 'badUrl' }; }
    if (u.protocol !== 'https:') return { ok: false, code: 'notHttps' };
    if (u.username || u.password) return { ok: false, code: 'credentials' };
    const host = u.hostname.toLowerCase();
    if (!host.endsWith(OA_SUFFIX) || host.length <= OA_SUFFIX.length || host.startsWith('.')) return { ok: false, code: 'badDomain' };
    if (u.port) return { ok: false, code: 'port' };
    if (u.search || u.hash || /[?#]/.test(v)) return { ok: false, code: 'query' };
    if (u.pathname !== '/') return { ok: false, code: 'path' };
    return { ok: true, value: u.origin };
  },

  /**
   * Adresse complète d'une requête vers OrthoADVANCE (chemin et paramètres autorisés), avec les repères
   * {numero} et {poste}. Sans aucun repère ni paramètre, « ?phone={numero}&internal_number={poste} » est ajouté.
   */
  oaRequestTemplate(raw) {
    const v = String(raw ?? '').trim();
    if (!v) return { ok: false, code: 'empty' };
    const hasNum = v.includes('{numero}');
    const hasPoste = v.includes('{poste}');
    let u;
    try { u = new URL(v.replaceAll('{numero}', 'LUMODNUMERO').replaceAll('{poste}', 'LUMODPOSTE')); } catch { return { ok: false, code: 'badUrl' }; }
    if (u.protocol !== 'https:') return { ok: false, code: 'notHttps' };
    if (u.username || u.password) return { ok: false, code: 'credentials' };
    const host = u.hostname.toLowerCase();
    if (!host.endsWith(OA_SUFFIX) || host.length <= OA_SUFFIX.length) return { ok: false, code: 'badDomain' };
    if (u.port) return { ok: false, code: 'port' };
    if (u.hash) return { ok: false, code: 'query' };
    if (!hasNum && !hasPoste) {
      if (u.search) return { ok: false, code: 'placeholders' };
      return { ok: true, value: `${u.origin}${u.pathname}?phone={numero}&internal_number={poste}` };
    }
    if (!hasNum || !hasPoste) return { ok: false, code: 'placeholders' };
    const rest = `${u.pathname}${u.search}`.replaceAll('LUMODNUMERO', '{numero}').replaceAll('LUMODPOSTE', '{poste}');
    return { ok: true, value: `${u.origin}${rest}` };
  },

  /** Variable du softphone qui sera remplacée par le numéro de l'appelant (ex. XXXXXX, %CALLERID%, {number}). */
  softphoneVariable(raw) {
    const v = String(raw ?? '').trim();
    if (!v) return { ok: false, code: 'empty' };
    if (v.length > 40 || /[\s&#?=]/.test(v)) return { ok: false, code: 'badVariable' };
    return { ok: true, value: v };
  },
};

/** Dérivations disponibles quand une clé facultative manque. */
export const DERIVERS = {
  /** Convention de nommage d'OA : « <nom>-app.orthoadvance.com » → « <nom>-front1.orthoadvance.com ». */
  oaFrontFromApp(values) {
    const app = values.oa_url?.[0];
    const m = typeof app === 'string' && /^https:\/\/([a-z0-9-]+)-app\.orthoadvance\.com$/.exec(app);
    return m ? [`https://${m[1]}-front1.orthoadvance.com`] : null;
  },
  /** 4.0.0 : nouvelle version d'OA (« <nom>-front2.orthoadvance.com »), déduite de la même façon. */
  oaFront2FromApp(values) {
    const app = values.oa_url?.[0];
    const m = typeof app === 'string' && /^https:\/\/([a-z0-9-]+)-app\.orthoadvance\.com$/.exec(app);
    return m ? [`https://${m[1]}-front2.orthoadvance.com`] : null;
  },
  /** Adresse standard du rappel VoIP d'OA (celle de Fiche appelant 1.6.1), sur le premier serveur oa_url. */
  oaCallbackFromApp(values) {
    const app = values.oa_url?.[0];
    return typeof app === 'string'
      ? [`${app}/apimobile/backend/v2/voip/providers/generic/callback?phone={numero}&internal_number={poste}`]
      : null;
  },
};

/** Remplit un modèle d'adresse : {numero} et {poste} encodés. */
export function fillTemplate(template, { numero = '', poste = '' } = {}) {
  return template.replaceAll('{numero}', encodeURIComponent(numero)).replaceAll('{poste}', encodeURIComponent(poste));
}

/** Nom d'hôte d'une adresse (minuscules), ou '' si l'adresse est illisible. */
export function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
}

/** Vrai si l'adresse est en https sur l'un des hôtes OrthoADVANCE configurés (liste de noms d'hôtes ou d'objets { host }). */
export function isConfiguredOaUrl(url, hosts) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return (hosts || []).some((x) => (typeof x === 'string' ? x : x.host) === h);
  } catch {
    return false;
  }
}

/** Rôle (app | front1 | front2) de l'hôte d'une adresse, ou null s'il n'est pas configuré. */
export function hostRole(url, hosts) {
  const h = hostOf(url);
  return (hosts || []).find((x) => x.host === h)?.role ?? null;
}

/** Motifs de correspondance Chrome (« https://hôte/* ») pour les hôtes configurés. */
export const hostPatterns = (hosts) => [...new Set((hosts || []).map((x) => `https://${typeof x === 'string' ? x : x.host}/*`))];

/** Réunit les déclarations : clés des hôtes (communes) puis clés des modules (une clé peut être partagée). */
export function collectDeclarations(modules) {
  const map = new Map(HOST_KEYS.map((d) => [d.key, { ...d, modules: [] }]));
  for (const mod of modules) {
    for (const d of mod.config || []) {
      const prev = map.get(d.key);
      map.set(d.key, prev ? { ...prev, modules: [...prev.modules, mod.id] } : { ...d, modules: [mod.id] });
    }
  }
  return [...map.values()];
}

/**
 * Analyse pure du texte. Retourne { values, derived, problems, lines } où problems liste
 * { line, key, code, severity: 'error' | 'warning' }.
 */
export function parseConfig(text, declarations) {
  const decl = new Map(declarations.map((d) => [d.key.toLowerCase(), d]));
  const raw = new Map(); // clé déclarée -> [{ n, value, line }]
  const problems = [];
  let lines = 0;
  String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/).forEach((src, i) => {
    const line = i + 1;
    const s = src.trim();
    if (!s || s.startsWith('#')) return;
    lines++;
    const eq = s.indexOf('=');
    if (eq < 1) { problems.push({ line, key: null, code: 'syntax', severity: 'error' }); return; }
    const name = s.slice(0, eq).trim().toLowerCase();
    const value = s.slice(eq + 1).trim();
    let d = decl.get(name);
    let n = 1;
    if (!d) {
      const m = /^(.+?)_(\d{1,2})$/.exec(name);
      const base = m && decl.get(m[1]);
      if (base?.multiple) { d = base; n = Number(m[2]); }
    }
    if (!d) { problems.push({ line, key: name, code: 'unknownKey', severity: 'warning' }); return; }
    const list = raw.get(d.key) || [];
    if (!d.multiple && list.length) problems.push({ line, key: d.key, code: 'duplicate', severity: 'warning' });
    list.push({ n, value, line });
    raw.set(d.key, list);
  });

  const values = {};
  const entries = []; // état de chaque valeur d'hôte, pour l'affichage (valide / invalide / ignorée / absente)
  const unquote = (v) => v.replace(/^(["'])(.*)\1$/, '$2').trim();
  for (const d of declarations) {
    const list = raw.get(d.key);
    if (!list) continue;
    const validate = VALIDATORS[d.validate] || ((v) => ({ ok: true, value: String(v) }));
    const checked = [];
    for (const item of d.multiple ? [...list].sort((a, b) => a.n - b.n) : [list[list.length - 1]]) {
      const parts = d.multiple ? unquote(item.value).split(',').map(unquote) : [unquote(item.value)];
      for (const part of parts) {
        if (part === '' && (d.allowEmpty || (d.multiple && parts.length > 1))) continue; // clé laissée vide ou virgule en trop
        const r = validate(part);
        const isHost = HOST_KEY_NAMES.has(d.key);
        if (r.ok) {
          const dup = checked.includes(r.value);
          if (!dup) checked.push(r.value);
          if (isHost) entries.push({ key: d.key, line: item.line, value: hostOf(r.value), status: dup ? 'ignored' : 'valid' });
        } else {
          problems.push({ line: item.line, key: d.key, code: r.code, severity: 'error', value: part.slice(0, 120) });
          if (isHost) entries.push({ key: d.key, line: item.line, value: part.slice(0, 120), status: 'invalid', code: r.code });
        }
      }
    }
    if (checked.length) values[d.key] = d.multiple ? checked : checked[0];
  }

  const derived = {};
  for (const d of declarations) {
    if (values[d.key] !== undefined || !d.derive || !DERIVERS[d.derive]) continue;
    const v = DERIVERS[d.derive](values);
    if (v) { values[d.key] = d.multiple ? v : v[0]; derived[d.key] = true; }
  }

  // Hôtes configurés et clés absentes. 4.0.0 : une interface déduite de oa_url (convention de nommage
  // d'OrthoADVANCE : -app / -front1 / -front2) en fait partie, pour qu'une seule adresse suffise.
  const hosts = [];
  for (const k of HOST_KEYS) {
    if (!entries.some((e) => e.key === k.key)) entries.push({ key: k.key, line: null, value: derived[k.key] ? hostOf(values[k.key]?.[0]) : null, status: derived[k.key] ? 'derived' : 'absent' });
    for (const origin of values[k.key] || []) {
      const host = hostOf(origin);
      if (!hosts.some((x) => x.host === host)) hosts.push({ host, origin, key: k.key, role: k.role });
    }
  }
  return { values, derived, problems, lines, hosts, entries };
}

/**
 * Évalue la configuration pour chaque module : { [id]: { ready, missing: [clés], invalid: [clés] } }.
 * Une clé obligatoire absente, ou présente mais invalide, met le module en pause.
 */
export function moduleReadiness(parsed, modules) {
  const out = {};
  for (const mod of modules) {
    const missing = [];
    const invalid = [];
    for (const d of mod.config || []) {
      if (!d.required || parsed?.values?.[d.key] !== undefined) continue;
      if (parsed?.problems?.some((p) => p.key === d.key && p.severity === 'error')) invalid.push(d.key);
      else missing.push(d.key);
    }
    // Module qui agit dans les pages OrthoADVANCE : il lui faut au moins un hôte configuré valide.
    if (mod.needsOaHosts && !(parsed?.hosts || []).length && !missing.length && !invalid.length) {
      if (parsed?.problems?.some((p) => HOST_KEY_NAMES.has(p.key) && p.severity === 'error')) invalid.push('oa_url');
      else missing.push('oa_url');
    }
    out[mod.id] = { ready: !missing.length && !invalid.length, missing, invalid };
  }
  return out;
}

/** Adresses enregistrées dans Chrome (options › « Modifier les adresses », synchronisées entre les postes), ou null. */
async function readStoredText() {
  try {
    const v = (await chrome.storage.sync.get(KEYS.configText))[KEYS.configText];
    return typeof v === 'string' && v.trim() ? v : null;
  } catch {
    return null;
  }
}

/**
 * Lit la configuration et rend un état complet, sans jamais lever d'exception :
 * { state: 'ok' | 'missing' | 'empty' | 'invalid', source: 'chrome' | 'file' | null, readAt, values, derived,
 *   problems, hosts, entries, modules }.
 * Source : d'abord les adresses enregistrées dans Chrome ; sinon config.txt dans le dossier de l'extension
 * (installation depuis un dossier) ; sinon rien.
 */
export async function loadConfig(modules, { fetchImpl = globalThis.fetch, url, now = Date.now, readStored = readStoredText } = {}) {
  const declarations = collectDeclarations(modules);
  let text = await readStored().catch(() => null);
  let source = text === null ? null : 'chrome';
  if (text === null) {
    const target = url ?? chrome.runtime.getURL(CONFIG_FILE);
    try {
      const res = await fetchImpl(target, { cache: 'no-store' });
      if (res.ok) { text = await res.text(); source = 'file'; }
    } catch {
      text = null;
    }
  }
  if (text === null) {
    const parsed = { values: {}, derived: {}, problems: [], lines: 0, hosts: [], entries: HOST_KEYS.map((k) => ({ key: k.key, line: null, value: null, status: 'absent' })) };
    return { state: 'missing', source: null, readAt: now(), ...parsed, modules: moduleReadiness(parsed, modules) };
  }
  const parsed = parseConfig(text, declarations);
  const readiness = moduleReadiness(parsed, modules);
  let state = 'ok';
  if (parsed.lines === 0) state = 'empty';
  else if (parsed.problems.some((p) => p.severity === 'error') || Object.values(readiness).some((r) => !r.ready)) state = 'invalid';
  return { state, source, readAt: now(), ...parsed, modules: readiness };
}
