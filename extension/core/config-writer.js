/*!
 * Lumod — écriture de config.txt depuis l'éditeur des options (texte seulement ; l'enregistrement est fait par la page).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le fichier existant est conservé tel quel (commentaires, ordre, autres réglages, fins de ligne Windows) :
// seules les lignes des réglages modifiés sont remplacées. Un réglage absent est ajouté sous sa ligne
// d'exemple en commentaire (« # oa_front2_url = … ») s'il y en a une, sinon en fin de fichier avec un
// sous-titre. Seules des valeurs déjà vérifiées et normalisées sont écrites (jamais le texte brut saisi).
import { VALIDATORS } from './config.js';

/** Réglages modifiables dans les options, dans l'ordre du fichier. */
export const EDITABLE_KEYS = Object.freeze([
  { key: 'oa_url', validate: 'oaOrigin', multiple: true, required: true, title: 'Serveur de l\'application OrthoADVANCE' },
  { key: 'oa_front_url', validate: 'oaOrigin', multiple: true, title: 'Interface web OrthoADVANCE (adresses « front »)' },
  { key: 'oa_front2_url', validate: 'oaOrigin', multiple: true, title: 'Interface web bêta OrthoADVANCE (front2)' },
  { key: 'softphone_variable', validate: 'softphoneVariable', title: 'Variable du softphone (numéro de l\'appelant)' },
  { key: 'oa_callback_url', validate: 'oaRequestTemplate', title: 'Requête de rappel VoIP envoyée à OrthoADVANCE' },
]);
const BY_KEY = new Map(EDITABLE_KEYS.map((k) => [k.key, k]));

const unquote = (v) => v.replace(/^(["'])(.*)\1$/, '$2').trim();
/** Nom de réglage d'une ligne active (« oa_front_url_2 » → oa_front_url), ou null. */
function keyOfLine(line) {
  const s = line.trim();
  if (!s || s.startsWith('#')) return null;
  const eq = s.indexOf('=');
  if (eq < 1) return null;
  const name = s.slice(0, eq).trim().toLowerCase();
  if (BY_KEY.has(name)) return name;
  const m = /^(.+?)_(\d{1,2})$/.exec(name);
  return m && BY_KEY.get(m[1])?.multiple ? m[1] : null;
}

/** Valeurs telles qu'écrites dans le fichier (y compris fautives), pour pré-remplir l'éditeur. */
export function rawValues(text) {
  const out = Object.fromEntries(EDITABLE_KEYS.map((k) => [k.key, []]));
  for (const line of String(text ?? '').replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
    const key = keyOfLine(line);
    if (!key) continue;
    const value = line.slice(line.indexOf('=') + 1).trim();
    const parts = BY_KEY.get(key).multiple ? unquote(value).split(',').map(unquote) : [unquote(value)];
    if (!BY_KEY.get(key).multiple) out[key] = [];
    out[key].push(...parts.filter(Boolean));
  }
  return out;
}

/**
 * Vérifie un brouillon { clé: [saisies] } : { values: { clé: [normalisées] }, errors: { clé: [{ index, code }] }, ok }.
 * Les lignes vides sont ignorées ; les doublons d'un même réglage sont retirés.
 */
export function checkDraft(draft) {
  const values = {};
  const errors = {};
  for (const k of EDITABLE_KEYS) {
    const list = (draft[k.key] || []).map((v) => String(v ?? '').trim());
    const good = [];
    list.forEach((v, index) => {
      if (!v) return;
      const r = VALIDATORS[k.validate](v);
      if (r.ok) { if (!good.includes(r.value)) good.push(r.value); } else (errors[k.key] ||= []).push({ index, code: r.code });
    });
    if (k.required && !good.length && !errors[k.key]) errors[k.key] = [{ index: 0, code: 'empty' }];
    values[k.key] = k.multiple ? good : good.slice(-1);
  }
  return { values, errors, ok: !Object.keys(errors).length };
}

/**
 * Nouveau texte de config.txt : `original` (texte actuel, ou modèle si le fichier n'existe pas) avec les
 * valeurs { clé: [normalisées] } (liste vide = réglage retiré).
 */
export function updateConfigText(original, values) {
  const text = String(original ?? '').replace(/^﻿/, '');
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  const lines = text.split(/\r\n|\r|\n/);
  const lineFor = (key) => `${key} = ${values[key].join(', ')}`;
  const done = new Set();
  const out = [];
  for (const line of lines) {
    const key = keyOfLine(line);
    if (!key || !(key in values)) { out.push(line); continue; }
    if (done.has(key) || !values[key].length) continue; // ligne en double, ou réglage retiré
    out.push(lineFor(key));
    done.add(key);
  }
  for (const k of EDITABLE_KEYS) {
    if (done.has(k.key) || !values[k.key]?.length) continue;
    const example = out.findIndex((l) => new RegExp(`^#\\s*${k.key}(_\\d+)?\\s*=`, 'i').test(l.trim()));
    if (example >= 0) { out.splice(example + 1, 0, lineFor(k.key)); continue; }
    while (out.length && out[out.length - 1].trim() === '') out.pop();
    out.push('', '', `# ${'─'.repeat(71)}`, `#  ${k.title}`, `# ${'─'.repeat(71)}`, lineFor(k.key));
  }
  let result = out.join(eol);
  if (!result.endsWith(eol)) result += eol;
  return result;
}

/**
 * 4.0.0 : adresses du cabinet devinées à partir d'adresses OrthoADVANCE ouvertes dans Chrome
 * (« https://exemple-front1.orthoadvance.com/ang/#!/home » → exemple-app, exemple-front1, exemple-front2).
 * Le cabinet le plus présent l'emporte. Retourne null si aucune adresse ne suit la forme « nom-app/front ».
 * Les adresses vues sont prioritaires ; les autres sont déduites du nom du cabinet.
 */
export function detectFromUrls(urls) {
  const seen = new Map(); // préfixe → { count, roles: Set }
  for (const u of urls || []) {
    let host;
    try { const x = new URL(u); if (x.protocol !== 'https:') continue; host = x.hostname.toLowerCase(); } catch { continue; }
    const m = /^([a-z0-9]+(?:-[a-z0-9]+)*?)-(app|front\d*)\.orthoadvance\.com$/.exec(host);
    if (!m) continue;
    const e = seen.get(m[1]) || { count: 0, roles: new Set() };
    e.count++; e.roles.add(m[2]);
    seen.set(m[1], e);
  }
  if (!seen.size) return null;
  const [prefix, e] = [...seen].sort((a, b) => b[1].count - a[1].count)[0];
  const origin = (role) => `https://${prefix}-${role}.orthoadvance.com`;
  return {
    prefix,
    values: {
      oa_url: [origin('app')],
      oa_front_url: [origin(e.roles.has('front') ? 'front' : 'front1')],
      oa_front2_url: [origin('front2')],
    },
    seenRoles: [...e.roles].sort(),
  };
}
