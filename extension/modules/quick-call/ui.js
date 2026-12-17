/*!
 * Lumod — Appel rapide : blocs propres au module dans le popup (derniers appels) et les options (aperçu, raccourci).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import '../../vendor/libphonenumber-max.js'; // avant core/phone.js : numéros de tous les pays
import '../../core/phone.js';
import './content/call-icon.js';
import { h } from '../../core/ui/dom.js';
import { button, confirmButton, settingRow, copyText } from '../../core/ui/components.js';
import { t } from '../../core/i18n.js';
import { getCore } from '../../core/storage.js';
import { loadHistory, addHistory, clearHistory } from './background.js';

const P = globalThis.LumodPhone;
/** Position dans les actions rapides du popup (plus petit = plus haut). */
export const POPUP_ORDER = 20;
const ICON = globalThis.__lumodQC.CALL_ICON;
const SIZE_FACTOR = { small: 0.85, normal: 1, large: 1.2 };
/** Icône du bouton d'appel (même dessin que dans OrthoADVANCE). */
const callGlyph = (px) => {
  if (!document.getElementById('lumod-call-icon-css')) document.head.append(h('style', { id: 'lumod-call-icon-css', text: ICON.CSS }));
  return ICON.buildSvg(ICON.variantFor(px));
};

function dial(e164, protocol) {
  const a = h('a', { href: P.toHref(e164, protocol) });
  document.body.append(a);
  a.click();
  a.remove();
}

/** Popup : derniers numéros appelés (clic : rappeler ; Maj + clic : copier). */
export async function renderPopup({ settings, notify }) {
  const box = h('section', { class: 'quick', 'aria-labelledby': 'qc-hist-title' });
  const draw = async () => {
    const items = settings.historyEnabled ? await loadHistory() : [];
    const list = h('ul', { class: 'hist' }, items.map((it) => h('li', {},
      h('button', {
        type: 'button', class: 'hist__item', title: t('mod_quickCall_callTo', P.format(it.e164)),
        onclick: async (ev) => {
          if (ev.shiftKey) {
            const text = P.copyText(it.e164, (await getCore()).copyNational, ev.ctrlKey || ev.metaKey);
            notify(await copyText(text) ? t('mod_quickCall_copied', text) : t('mod_quickCall_copyFailed'), 'ok');
            return;
          }
          dial(it.e164, settings.protocol);
          await addHistory(it.e164);
          await draw();
        },
      }, h('span', { class: 'qc-ico', style: { width: '18px', height: '18px' } }, callGlyph(18)), h('span', { class: 'mono', text: P.format(it.e164) })))));
    const clear = items.length ? button(t('mod_quickCall_historyClear'), { kind: 'quiet', iconName: 'trash', onClick: async () => { await clearHistory(); await draw(); } }) : null;
    box.replaceChildren(...[
      h('div', { class: 'quick__head' }, h('h2', { id: 'qc-hist-title', class: 'quick__title', text: t('mod_quickCall_historyTitle') }), clear),
      items.length ? list : h('p', { class: 'empty', text: t(settings.historyEnabled ? 'mod_quickCall_historyEmpty' : 'mod_quickCall_historyOff') }),
      items.length ? h('p', { class: 'hint', text: t('mod_quickCall_historyHint') }) : null,
    ].filter(Boolean));
    // 4.0.0 : popup plus compact, la carte n'apparaît que s'il y a des appels à rappeler.
    box.hidden = !items.length;
  };
  await draw();
  return box;
}

/** Options : aperçu du bouton, effacement de l'historique, raccourci clavier. */
export function renderOptions({ settings, notify }) {
  const fs = 16;
  const f = SIZE_FACTOR[settings.buttonSize] || 1;
  const size = Math.round(Math.min(28 * f, Math.max(18 * f, fs * 1.5 * f)) * 2) / 2;
  const text = t('mod_quickCall_previewText');
  const preview = h('p', { class: 'qc-preview__text' });
  let last = 0;
  for (const m of P.findAll(text)) {
    preview.append(text.slice(last, m.end), h('span', { class: 'qc-btn', role: 'img', 'aria-label': t('mod_quickCall_callTo', P.format(m.e164)), style: { width: `${size}px`, height: `${size}px` } }, callGlyph(size)));
    last = m.end;
  }
  preview.append(text.slice(last));
  return h('div', {},
    h('div', { class: 'qc-preview' }, h('p', { class: 'qc-preview__label', text: t('mod_quickCall_previewTitle') }), preview, h('p', { class: 'hint', text: t('mod_quickCall_previewHint') })),
    settingRow({
      label: t('mod_quickCall_shortcut'), help: t('mod_quickCall_shortcut_help'),
      control: button(t('mod_quickCall_shortcutBtn'), { iconName: 'keyboard', onClick: () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }) }),
    }),
    settingRow({
      label: t('mod_quickCall_historyClearTitle'), help: t('mod_quickCall_historyClear_help'),
      control: confirmButton(t('mod_quickCall_historyClear'), t('common_confirm'), async () => { await clearHistory(); notify(t('mod_quickCall_historyCleared')); }, { iconName: 'trash' }),
    }),
  );
}

