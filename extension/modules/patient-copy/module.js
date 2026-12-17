/*!
 * Lumod — module « Copie du patient » : déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Bouton Copier dans le bandeau du patient d'OrthoADVANCE (versions classique et bêta) et sur chaque ligne de
// la page de choix de Fiche appelant : nom « Prénom NOM », date de naissance JJ/MM/AAAA, ou les deux.
// Les valeurs sont lues à l'écran au moment du clic : jamais stockées, jamais journalisées.
import { messages } from './background.js';

const ACTIONS = [
  { value: 'name', label: 'copy_action_name' },
  { value: 'date', label: 'copy_action_date' },
  { value: 'both', label: 'copy_action_both' },
];

export default {
  id: 'patient-copy',
  name: 'mod_copy_name',
  description: 'mod_copy_desc',
  icon: 'modules/patient-copy/icon.svg',
  iconColor: true,
  enabledByDefault: true,
  needsOaHosts: true,
  settings: [
    { key: 'copyClick', type: 'choice', default: 'name', label: 'mod_copy_click', help: 'mod_copy_action_help', options: ACTIONS },
    { key: 'copyShift', type: 'choice', default: 'date', label: 'mod_copy_shift', help: 'mod_copy_action_help', options: ACTIONS },
    { key: 'copyCtrlShift', type: 'choice', default: 'both', label: 'mod_copy_ctrlShift', help: 'mod_copy_action_help', options: ACTIONS },
  ],
  config: [],
  data: [],
  contentScripts: [
    {
      id: 'button',
      js: ['core/content/oa-page.js', 'modules/patient-copy/copy-icon.js', 'modules/patient-copy/copy-button.js', 'modules/patient-copy/content/copy.js'],
      matches: 'oa-hosts', // hôtes configurés (core/config.js)
      allFrames: true,
      runAt: 'document_idle',
    },
  ],
  commands: [],
  messages,
};
