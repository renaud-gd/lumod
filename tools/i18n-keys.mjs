/*!
 * Lumod — outil de développement (non livré) : clés de texte utilisées par le code livré.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Repère t('clé'), data-i18n, __MSG_clé__, et les clés de schémas (label, help, options, description…).
// Les clés construites dynamiquement (`préfixe_${x}`) sont listées dans DYNAMIC.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT = path.join(ROOT, 'extension');

export const DYNAMIC = {
  cfg_err_: ['syntax', 'unknownKey', 'duplicate', 'empty', 'badUrl', 'notHttps', 'credentials', 'badDomain', 'port', 'path', 'query', 'placeholders', 'badVariable'],
  cfg_state_: ['ok', 'missing', 'empty', 'invalid'],
  kind_: ['mobile', 'fixed'],
  mod_callerFile_err_: ['login_title', 'login_text', 'timeout_title', 'timeout_text', 'network_title', 'network_text', 'http_title', 'http_text', 'format_title', 'format_text'],
  mod_callerFile_diagOa_: ['ok', 'login', 'timeout', 'network', 'http', 'format', 'config'],
  popup_status_: ['active', 'off', 'setup', 'none'],
  opt_importSource_: ['lumod', 'appel_rapide', 'fiche_appelant'],
  copy_action_: ['name', 'date', 'both'],
  cfg_ed_lbl_: ['oa_url', 'oa_front_url', 'oa_front2_url', 'softphone_variable', 'oa_callback_url'],
  opt_importIgnored_: ['unknownModule', 'removedSites', 'obsolete', 'useConfigTxt', 'tooLong'],
};

/**
 * Clés présentes dans les _locales publiés de la 3.2.0 mais plus utilisées par le code (ancien éditeur par
 * fichier, ancien libellé « aujourd'hui »). Conservées pour que les _locales régénérés restent identiques à la
 * version publiée ; à retirer lors d'une prochaine version, avec l'accord de l'éditeur.
 */
export const UNUSED_KEPT = ['cfg_ed_chooseOther', 'cfg_ed_howToNoPicker', 'cfg_ed_notLumod', 'cfg_ed_notLumodText', 'cfg_ed_otherFile', 'cfg_ed_otherFileText', 'mod_callerFile_today'];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? (e.name === '_locales' ? [] : walk(p)) : /\.(js|html|json)$/.test(e.name) ? [p] : [];
  });
}

/** Clés utilisées par le code d'un dossier d'extension (par défaut extension/ ; check-store passe le zip dézippé). */
export async function usedKeys(dir = EXT) {
  const keys = new Set();
  for (const f of walk(dir)) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\bt\(\s*['"]([A-Za-z0-9_]+)['"]/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\bt\(\s*[a-zA-Z.]+\s*\?\s*['"]([A-Za-z0-9_]+)['"]\s*:\s*['"]([A-Za-z0-9_]+)['"]/g)) { keys.add(m[1]); keys.add(m[2]); }
    for (const m of s.matchAll(/data-i18n="([A-Za-z0-9_]+)"/g)) keys.add(m[1]);
    for (const m of s.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const pair of m[1].split(";")) { const k = pair.split(":")[1]?.trim(); if (k && /^[A-Za-z0-9_]+$/.test(k)) keys.add(k); }
    for (const m of s.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) keys.add(m[1]);
    for (const m of s.matchAll(/\b(?:label|help|description|name|placeholder):\s*'((?:core|mod|cfg)_[A-Za-z0-9_]+)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/['"]((?:mod|core|cfg|common|opt|popup|privacy|about|legal|action|copy|diag|cv)_[A-Za-z0-9_]+)['"]/g)) keys.add(m[1]);
  }
  for (const [p, list] of Object.entries(DYNAMIC)) for (const x of list) keys.add(p + x);
  for (const k of [...keys]) if (/_$/.test(k)) keys.delete(k);
  return keys;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadTable } = await import('./build-locales.mjs');
  const table = await loadTable();
  const used = await usedKeys();
  const missing = [...used].filter((k) => !table[k]).sort();
  const unused = Object.keys(table).filter((k) => !used.has(k) && !UNUSED_KEPT.includes(k)).sort();
  console.log('MANQUANTES', missing.length, '\n' + missing.join('\n'));
  console.log('INUTILISÉES', unused.length, unused.join(' '));
}
