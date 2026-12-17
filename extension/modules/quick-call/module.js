/*!
 * Lumod — module « Appel rapide » : déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Bouton téléphone à côté des numéros, uniquement sur les hôtes OrthoADVANCE configurés dans config.txt
// (application, front1, front2…), toutes les frames. Raccourci Alt+Maj+P sur la sélection.
import { onCommand, messages } from './background.js';

export default {
  id: 'quick-call',
  name: 'mod_quickCall_name',
  description: 'mod_quickCall_desc',
  icon: 'modules/quick-call/icon.svg',
  iconSmall: 'modules/quick-call/icon-small.svg',
  iconColor: true,
  enabledByDefault: true,
  needsOaHosts: true,
  ui: 'modules/quick-call/ui.js',
  settings: [
    {
      key: 'protocol', type: 'choice', default: 'tel', label: 'mod_quickCall_protocol', help: 'mod_quickCall_protocol_help',
      options: [{ value: 'tel', label: 'mod_quickCall_protocol_tel' }, { value: 'callto', label: 'mod_quickCall_protocol_callto' }],
    },
    {
      key: 'buttonSize', type: 'choice', default: 'normal', label: 'mod_quickCall_size', help: 'mod_quickCall_size_help',
      options: [{ value: 'small', label: 'mod_quickCall_size_small' }, { value: 'normal', label: 'mod_quickCall_size_normal' }, { value: 'large', label: 'mod_quickCall_size_large' }],
    },
    { key: 'confirmBeforeCall', type: 'switch', default: false, label: 'mod_quickCall_confirm', help: 'mod_quickCall_confirm_help' },
    { key: 'historyEnabled', type: 'switch', default: true, label: 'mod_quickCall_history', help: 'mod_quickCall_history_help' },
    // 3.5.0 : numéro collé dans un champ téléphone d'OA remis au bon format (content/paste.js).
    { key: 'cleanPaste', type: 'switch', default: false, label: 'mod_quickCall_cleanPaste', help: 'mod_quickCall_cleanPaste_help' },
    // 3.6.0 : faute de frappe repérée dans les adresses e-mail (content/email-check.js) ; propre à ce poste.
    { key: 'emailCheck', type: 'switch', default: false, label: 'mod_quickCall_emailCheck', help: 'mod_quickCall_emailCheck_help' },
    { key: 'flagIncomplete', type: 'switch', default: false, label: 'mod_quickCall_flagIncomplete', help: 'mod_quickCall_flagIncomplete_help' },
  ],
  config: [],
  data: ['history'],
  contentScripts: [
    {
      id: 'main',
      js: [
        'vendor/libphonenumber-max.js',
        'core/phone.js',
        'modules/quick-call/content/shared.js',
        'modules/quick-call/content/overlay.js',
        'modules/quick-call/content/call-icon.js',
        'modules/quick-call/content/button.js',
        'modules/quick-call/content/engine.js',
        'modules/quick-call/content/paste.js',
        'vendor/mailcheck.js',
        'modules/quick-call/content/email-check.js',
        'modules/quick-call/content/main.js',
      ],
      matches: 'oa-hosts', // hôtes configurés (core/config.js), réenregistrés à chaque rechargement
      allFrames: true,
      runAt: 'document_idle',
    },
  ],
  commands: [{ id: 'quick-call-selection', suggestedKey: 'Alt+Shift+P', description: 'mod_quickCall_cmd', onCommand }],
  messages,
};
