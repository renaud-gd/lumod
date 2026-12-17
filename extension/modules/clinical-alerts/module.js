/*!
 * Lumod — module « Vigilance clinique » : déclaration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Met en évidence, tout en haut de la fiche, les alertes cliniques qu'OrthoADVANCE affiche déjà (versions
// classique et bêta). S'il n'y a aucune alerte, ou si la zone ne peut pas être lue avec certitude, le module
// n'affiche RIEN. Il ne remplace jamais l'affichage d'OrthoADVANCE et ne modifie pas les alertes d'origine.
import { messages } from './background.js';

export default {
  id: 'clinical-alerts',
  name: 'mod_vigilance_name',
  description: 'mod_vigilance_desc',
  icon: 'modules/clinical-alerts/icon.svg',
  iconSmall: 'modules/clinical-alerts/icon-small.svg',
  iconColor: true,
  enabledByDefault: true,
  needsOaHosts: true,
  settings: [
    { key: 'sticky', type: 'switch', default: true, label: 'mod_vigilance_sticky', help: 'mod_vigilance_sticky_help' },
    {
      key: 'textSize', type: 'choice', default: 'normal', label: 'mod_vigilance_textSize', help: 'mod_vigilance_textSize_help',
      options: [{ value: 'normal', label: 'mod_vigilance_textSize_normal' }, { value: 'large', label: 'mod_vigilance_textSize_large' }],
    },
    {
      key: 'animation', type: 'choice', default: 'start', label: 'mod_vigilance_animation', help: 'mod_vigilance_animation_help',
      options: [{ value: 'off', label: 'mod_vigilance_animation_off' }, { value: 'start', label: 'mod_vigilance_animation_start' }, { value: 'continuous', label: 'mod_vigilance_animation_continuous' }],
    },
    { key: 'showClinique', type: 'switch', default: true, label: 'mod_vigilance_viewClinique', help: 'mod_vigilance_views_help' },
    { key: 'showBeta', type: 'switch', default: true, label: 'mod_vigilance_viewBeta', help: 'mod_vigilance_views_help' },
    { key: 'showSecretariat', type: 'switch', default: false, label: 'mod_vigilance_viewSecretariat', help: 'mod_vigilance_views_help' },
  ],
  config: [],
  data: [],
  contentScripts: [
    {
      id: 'banner',
      js: ['core/content/oa-page.js', 'modules/clinical-alerts/content/alerts.js'],
      matches: 'oa-hosts', // hôtes configurés (core/config.js)
      allFrames: true,
      runAt: 'document_idle',
    },
  ],
  commands: [],
  messages,
};
