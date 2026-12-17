/*!
 * Lumod — contrat d'un module : vérification d'une déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Une déclaration de module (modules/<id>/module.js, export par défaut) :
//   id                 identifiant (minuscules, chiffres, tirets), égal au nom du dossier
//   name, description  clés _locales
//   icon               chemin d'un SVG du module (affiché dans le popup et les options) ; monochrome par défaut
//   iconColor, iconSmall (facultatifs) icône en couleurs affichée telle quelle ; version simplifiée sous 22 px
//   enabledByDefault   état initial de l'interrupteur du module
//   settings           schéma de réglages (voir core/settings.js) → section d'options générée
//   config             clés de config.txt : { key, required, validate, multiple?, derive?, description }
//   data               noms des données propres au module (stockées sous « <id>.<nom> »)
//   contentScripts     [{ id, js: [...], matches: [...] | 'oa-hosts', allFrames, runAt }] (enregistrés dynamiquement ;
//                      'oa-hosts' = les hôtes OrthoADVANCE configurés dans config.txt)
//   needsOaHosts       vrai si le module agit dans les pages OrthoADVANCE (en pause sans hôte configuré)
//   links              { officialHosts, legacyHosts, page } : liens capturés vers une page du module
//   commands           [{ id, suggestedKey, description, onCommand(tab, ctx) }]
//   messages           { action: { from, handle(msg, ctx) } } ; from = 'page:<chemin>' | 'content'
//   backgroundStart    (facultatif) fonction appelée au démarrage du service worker pour enregistrer ses écouteurs
//   ui                 (facultatif) script exportant renderPopup(ctx) / renderOptions(ctx) : blocs propres au module
import { VALIDATORS, DERIVERS, HOST_KEYS } from './config.js';
import { validateSchema } from './settings.js';

const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*$/;

export function validateModule(m) {
  const e = [];
  if (!m || typeof m !== 'object') return ['déclaration absente'];
  if (!/^[a-z][a-z0-9-]*$/.test(m.id || '')) e.push(`id invalide : ${m.id}`);
  for (const k of ['name', 'description']) if (typeof m[k] !== 'string') e.push(`${k} manquant`);
  if (!/^modules\/[a-z0-9-]+\/[a-z0-9-]+\.svg$/.test(m.icon || '')) e.push('icône SVG manquante');
  if (m.iconSmall !== undefined && !/^modules\/[a-z0-9-]+\/[a-z0-9-]+\.svg$/.test(m.iconSmall)) e.push('icône réduite invalide');
  e.push(...validateSchema(m.settings || []).map((x) => `réglage ${x}`));
  for (const c of m.config || []) {
    if (HOST_KEYS.some((k) => k.key === c.key)) continue; // clé commune des hôtes, déjà décrite par le socle
    if (!/^[a-z][a-z0-9_]*$/.test(c.key || '') || /_\d+$/.test(c.key)) e.push(`clé de configuration invalide : ${c.key}`);
    if (c.validate && !VALIDATORS[c.validate]) e.push(`validateur inconnu : ${c.validate}`);
    if (c.derive && !DERIVERS[c.derive]) e.push(`dérivation inconnue : ${c.derive}`);
    if (typeof c.description !== 'string') e.push(`description manquante : ${c.key}`);
  }
  for (const cs of m.contentScripts || []) {
    if (!cs.id || !Array.isArray(cs.js) || !cs.js.length || !(cs.matches === 'oa-hosts' || (Array.isArray(cs.matches) && cs.matches.length))) e.push('script de contenu incomplet');
  }
  if (m.links) {
    const hosts = [...(m.links.officialHosts || []), ...(m.links.legacyHosts || [])];
    if (!m.links.officialHosts?.length) e.push('lien officiel manquant');
    for (const h of hosts) if (!HOST.test(h)) e.push(`domaine de lien invalide : ${h}`);
    if (!/^modules\/[a-z0-9-]+\/[a-z0-9-]+\.html$/.test(m.links.page || '')) e.push('page de lien invalide');
  }
  if (m.ui !== undefined && !/^modules\/[a-z0-9-]+\/[a-z0-9-]+\.js$/.test(m.ui)) e.push('script d\'interface invalide');
  for (const c of m.commands || []) if (!c.id || typeof c.onCommand !== 'function') e.push(`commande incomplète : ${c.id}`);
  for (const [name, h] of Object.entries(m.messages || {})) {
    if (typeof h?.handle !== 'function' || !/^(page:[\w/.-]+\.html|content)$/.test(h?.from || '')) e.push(`message incomplet : ${name}`);
  }
  return e;
}

/** Vérifie l'ensemble : déclarations valides, identifiants, domaines et commandes sans doublon. */
export function validateRegistry(modules) {
  const e = [];
  const ids = new Set();
  const hosts = new Set();
  const commands = new Set();
  for (const m of modules) {
    e.push(...validateModule(m).map((x) => `${m?.id} : ${x}`));
    if (ids.has(m.id)) e.push(`module en double : ${m.id}`);
    ids.add(m.id);
    for (const h of [...(m.links?.officialHosts || []), ...(m.links?.legacyHosts || [])]) {
      if (hosts.has(h)) e.push(`domaine de lien partagé : ${h}`);
      hosts.add(h);
    }
    for (const c of m.commands || []) {
      if (commands.has(c.id)) e.push(`commande en double : ${c.id}`);
      commands.add(c.id);
    }
  }
  return e;
}
