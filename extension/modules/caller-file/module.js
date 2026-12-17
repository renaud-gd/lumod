/*!
 * Lumod — module « Fiche appelant » : déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le softphone ouvre https://appelant.lumod/?phone=… ; l'extension redirige vers sa page de recherche
// avant tout envoi réseau, interroge OrthoADVANCE avec la session ouverte et ouvre la fiche.
import { messages, backgroundStart } from './background.js';

import { OFFICIAL_HOSTS, LEGACY_HOSTS } from './hosts.js';

export { OFFICIAL_HOSTS, LEGACY_HOSTS };


export default {
  id: 'caller-file',
  name: 'mod_callerFile_name',
  description: 'mod_callerFile_desc',
  icon: 'modules/caller-file/icon.svg',
  iconSmall: 'modules/caller-file/icon-small.svg',
  iconColor: true,
  enabledByDefault: true,
  needsOaHosts: true,
  ui: 'modules/caller-file/ui.js',
  settings: [
    // À chaque appel : réutiliser l'onglet « fiche » (par défaut) ou en ouvrir un nouveau ; jamais de nouvelle fenêtre.
    {
      key: 'reuseTab', type: 'choice', default: 'reuse', label: 'mod_callerFile_reuseTab', help: 'mod_callerFile_reuseTab_help',
      options: [{ value: 'reuse', label: 'mod_callerFile_reuseTab_reuse' }, { value: 'new', label: 'mod_callerFile_reuseTab_new' }],
    },
    { key: 'bringToFront', type: 'switch', default: true, label: 'mod_callerFile_bringToFront', help: 'mod_callerFile_bringToFront_help' },
    { key: 'openDirect', type: 'switch', default: true, label: 'mod_callerFile_openDirect', help: 'mod_callerFile_openDirect_help' },
    // 3.6.0 : bandeau « Rendez-vous aujourd'hui » sur une fiche ouverte depuis la page de l'appelant (background.js).
    { key: 'todayBanner', type: 'switch', default: true, label: 'mod_callerFile_todayBanner', help: 'mod_callerFile_todayBanner_help' },
    // 4.0.0 : « Patients du jour » dans le pop-up de l'extension (ui.js).
    { key: 'popupToday', type: 'switch', default: true, label: 'mod_callerFile_popupToday', help: 'mod_callerFile_popupToday_help' },
    {
      key: 'openIn', type: 'choice', default: 'same', label: 'mod_callerFile_openIn', help: 'mod_callerFile_openIn_help',
      options: [{ value: 'same', label: 'mod_callerFile_openIn_same' }, { value: 'new', label: 'mod_callerFile_openIn_new' }],
    },
    { key: 'notifyOa', type: 'switch', default: false, label: 'mod_callerFile_notifyOa', help: 'mod_callerFile_notifyOa_help' },
    {
      key: 'internalNumber', type: 'text', default: '', pattern: '^[0-9+*#]{1,20}$', maxLength: 20,
      label: 'mod_callerFile_internalNumber', help: 'mod_callerFile_internalNumber_help', placeholder: 'mod_callerFile_internalNumber_ph',
    },
  ],
  config: [
    // Hôtes OrthoADVANCE : clés communes (core/config.js) ; ce module exige l'application (oa_url).
    { key: 'oa_url', required: true },
    { key: 'oa_callback_url', required: false, validate: 'oaRequestTemplate', derive: 'oaCallbackFromApp', description: 'cfg_oa_callback_url' },
    { key: 'softphone_variable', required: false, validate: 'softphoneVariable', description: 'cfg_softphone_variable' },
  ],
  data: [],
  contentScripts: [],
  links: {
    officialHosts: OFFICIAL_HOSTS,
    legacyHosts: LEGACY_HOSTS,
    page: 'modules/caller-file/lookup.html',
  },
  commands: [],
  messages,
  backgroundStart,
};
