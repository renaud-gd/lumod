/*!
 * Lumod — page « Confidentialité et mentions légales ».
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Texte complet, dans la langue de l'interface (fr / en / nl, fichiers _locales). Même contenu que PRIVACY.md.
import { AUTHOR, APP_NAME, version } from '../core/constants.js';
import { initPage } from '../core/ui/theme.js';
import { h } from '../core/ui/dom.js';
import { t } from '../core/i18n.js';

/** Section : titre et liste de points (clés _locales). */
const section = (title, keys) => h('section', { class: 'doc__section' },
  h('h2', { text: t(title) }),
  keys.length === 1 ? h('p', { text: t(keys[0]) }) : h('ul', { class: 'bullets' }, keys.map((k) => h('li', { text: t(k) }))));

async function main() {
  await initPage();
  document.getElementById('doc').replaceChildren(
    h('header', { class: 'doc__head' }, h('img', { src: '../icons/lumod.svg', width: '32', height: '32', alt: '' }), h('span', { text: APP_NAME })),
    h('h1', { text: t('legal_pageTitle') }),
    h('p', { class: 'muted', text: `${t('common_version', version())} · ${t('legal_updated')}` }),
    h('p', { text: t('legal_intro') }),
    h('section', { class: 'doc__section' }, h('h2', { text: t('legal_summary_title') }),
      h('ul', { class: 'bullets' }, ['privacy_short1', 'privacy_short2', 'privacy_short3', 'privacy_short4', 'privacy_short5', 'privacy_short6'].map((k) => h('li', { text: t(k) })))),
    section('legal_read_title', ['legal_read_1', 'legal_read_2', 'legal_read_4', 'legal_read_3']),
    section('legal_store_title', ['legal_store_1', 'legal_store_2', 'legal_store_3', 'legal_store_4']),
    section('legal_send_title', ['legal_send_1', 'legal_send_2']),
    section('legal_export_title', ['legal_export_text']),
    section('legal_diag_title', ['legal_diag_text']),
    section('legal_perm_title', ['legal_perm_storage', 'legal_perm_scripting', 'legal_perm_dnr', 'legal_perm_hosts']),
    section('legal_terms_title', ['legal_terms_author', 'legal_terms_aid', 'legal_terms_brands', 'legal_terms_third']),
    h('section', { class: 'doc__section' }, h('h2', { text: t('about_contact') }),
      h('p', {}, `${AUTHOR.name} — `, h('a', { href: `mailto:${AUTHOR.email}`, text: AUTHOR.email }), ` · ${t('about_country')}`),
      h('p', { class: 'small', text: `${AUTHOR.copyright} · ${t('about_license', AUTHOR.license)}` }),
      h('p', {}, h('a', { href: AUTHOR.source, target: '_blank', rel: 'noopener noreferrer', text: t('about_source') }))),
  );
}

main();
