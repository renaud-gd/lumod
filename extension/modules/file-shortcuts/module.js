/*!
 * Lumod — module « Raccourcis du dossier » : déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Dans un dossier patient d'OrthoADVANCE, Alt + 1 à 9 ouvre directement un onglet du dossier (Secrétariat,
// Clinique, Rendez-vous…) et Alt + 0 affiche l'aide. Le script ne lit que l'adresse de la page (numéro du
// dossier) : aucune donnée de patient n'est lue, stockée ni envoyée.
export const SECTIONS = Object.freeze([
  { key: '1', path: 'profile', label: 'mod_shortcuts_s_profile' },
  { key: '2', path: 'clinique', label: 'mod_shortcuts_s_clinique' },
  { key: '3', path: 'rdv', label: 'mod_shortcuts_s_rdv' },
  { key: '4', path: 'reglements', label: 'mod_shortcuts_s_reglements' },
  { key: '5', path: 'infos', label: 'mod_shortcuts_s_infos' },
  { key: '6', path: 'notes', label: 'mod_shortcuts_s_notes' },
  { key: '7', path: 'communications/add', label: 'mod_shortcuts_s_communications' },
  { key: '8', path: 'photos', label: 'mod_shortcuts_s_photos' },
  { key: '9', path: 'traitements/view', label: 'mod_shortcuts_s_traitements' },
]);

export const messages = {
  settings: {
    from: 'content',
    handle: async (_msg, { settings, core }) => ({ ok: true, settings: { ...settings, debug: core.debug } }),
  },
};

export default {
  id: 'file-shortcuts',
  name: 'mod_shortcuts_name',
  description: 'mod_shortcuts_desc',
  icon: 'modules/file-shortcuts/icon.svg',
  enabledByDefault: true,
  needsOaHosts: true,
  settings: [],
  config: [],
  data: [],
  contentScripts: [
    {
      id: 'keys',
      js: ['modules/file-shortcuts/content/keys.js'],
      matches: 'oa-hosts',
      allFrames: false,
      runAt: 'document_idle',
    },
  ],
  commands: [],
  messages,
};
