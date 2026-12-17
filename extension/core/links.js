/*!
 * Lumod — liens capturés (declarativeNetRequest) et sections du manifest qui en découlent.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Chaque module peut déclarer des domaines de lien (links.officialHosts / legacyHosts). Une règle dynamique
// par module redirige toute navigation principale vers ces domaines (http ou https, chemin quelconque,
// paramètres conservés tels quels, « + » non encodé compris) vers la page du module, AVANT tout envoi
// réseau. Aucun autre domaine n'est capté. Fonctions pures, testées sans navigateur.
import { OA_MATCH } from './constants.js';

/** Premier identifiant des règles Lumod (les identifiants inférieurs, dont l'ancienne règle n° 1, sont retirés). */
export const LINK_RULE_BASE = 1000;

const escape = (h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const linkHosts = (mod) => [...(mod.links?.officialHosts || []), ...(mod.links?.legacyHosts || [])];

/** Expression (RE2 et JavaScript) : hôte exact, chemin quelconque, requête capturée dans \1. */
export function linkRegex(hosts) {
  return `^https?://(?:${hosts.map(escape).join('|')})(?:/[^?#]*)?(?:\\?([^#]*))?(?:#.*)?$`;
}

/** Règles dynamiques pour tous les modules qui déclarent des liens. */
export function buildLinkRules(modules, extensionId) {
  return modules
    .filter((m) => linkHosts(m).length)
    .map((m, i) => ({
      id: LINK_RULE_BASE + i,
      priority: 1,
      action: { type: 'redirect', redirect: { regexSubstitution: `chrome-extension://${extensionId}/${m.links.page}?\\1` } },
      condition: { regexFilter: linkRegex(linkHosts(m)), resourceTypes: ['main_frame'] },
    }));
}

/** Sections du manifest déduites des modules (recopiées par tools/sync-manifest.mjs, vérifiées par les tests). */
export function manifestSections(modules) {
  const linkMatches = (m) => linkHosts(m).flatMap((h) => [`https://${h}/*`, `http://${h}/*`]);
  const commands = {};
  for (const m of modules) {
    for (const c of m.commands || []) commands[c.id] = { suggested_key: { default: c.suggestedKey }, description: `__MSG_${c.description}__` };
  }
  return {
    host_permissions: [OA_MATCH, ...modules.flatMap(linkMatches)],
    web_accessible_resources: modules.filter((m) => linkHosts(m).length).map((m) => ({ resources: [m.links.page], matches: linkMatches(m) })),
    commands,
  };
}
