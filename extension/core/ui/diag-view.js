/*!
 * Lumod — bouton « Copier un diagnostic de la page » (options > Dépannage, popup sur une fiche OrthoADVANCE).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { h, send } from './dom.js';
import { button, copyText } from './components.js';
import { t } from '../i18n.js';

/** Bouton qui copie le diagnostic anonymisé (onglet donné, sinon dernier onglet OrthoADVANCE configuré). */
export function diagnosticButton({ tabId, notify, kind = '' } = {}) {
  return button(t('diag_button'), {
    kind, iconName: 'copy',
    onClick: async () => {
      const r = await send('core:diagnostic', tabId === undefined ? {} : { tabId });
      if (!r?.ok) { notify(t(r?.reason === 'noTab' ? 'diag_noTab' : 'diag_error'), 'error'); return; }
      notify(t(await copyText(r.text) ? 'diag_copied' : 'common_copyFailed'), 'ok');
    },
  });
}

/** Bloc « Dépannage » de la page d'options. */
export function troubleshootingBlock(notify) {
  return h('div', { class: 'stack' },
    h('p', { class: 'row__help', text: t('diag_help') }),
    h('ul', { class: 'bullets' }, ['diag_point1', 'diag_point2', 'diag_point3'].map((k) => h('li', { text: t(k) }))),
    h('div', { class: 'actions' }, diagnosticButton({ notify, kind: 'primary' })));
}
