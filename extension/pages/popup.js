/*!
 * Lumod — popup : interrupteur général, état de Lumod, recherche par numéro, derniers appels, aide à la configuration.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Les modules ne sont pas listés ici : ils se gèrent uniquement dans les options. Chaque module peut seulement
// fournir une carte d'action (renderPopup), sans modifier ce fichier.
import { MODULES } from '../core/registry.js';
import { initPage } from '../core/ui/theme.js';
import { h, icon, send, fetchStatus } from '../core/ui/dom.js';
import { banner, button, switchEl, createNotifier } from '../core/ui/components.js';
import { t } from '../core/i18n.js';
import { store, getModule } from '../core/storage.js';
import { version } from '../core/constants.js';

const $ = (id) => document.getElementById(id);
const notify = createNotifier();
const uiCache = new Map();

async function loadUi(mod) {
  if (!mod.ui) return null;
  if (!uiCache.has(mod.id)) uiCache.set(mod.id, import(chrome.runtime.getURL(mod.ui)).catch(() => null));
  return uiCache.get(mod.id);
}

function openOptions(hash = '') {
  chrome.tabs.create({ url: chrome.runtime.getURL(`pages/options.html${hash}`) });
  window.close();
}

/** État global affiché sous l'en-tête : 'off' | 'setup' | 'none' | 'active'. */
function statusOf(st) {
  if (!st.core.enabled) return 'off';
  const states = MODULES.map((m) => st.status[m.id]);
  if (states.some((s) => s.enabled && !s.ready)) return 'setup';
  return states.some((s) => s.active) ? 'active' : 'none';
}

async function render() {
  const st = await fetchStatus();
  if (!st?.core) return;
  const focusKey = document.activeElement?.dataset?.fk;
  document.body.classList.toggle('is-off', !st.core.enabled);
  const master = switchEl({ checked: st.core.enabled, label: t('core_enabled'), size: 'lg', onChange: (on) => send('core:set-enabled', { enabled: on }) });
  master.dataset.fk = 'master';
  $('master').replaceChildren(master);
  const state = statusOf(st);
  $('status').dataset.state = state;
  $('statusText').textContent = t(`popup_status_${state}`);
  const off = state === 'off' ? h('p', { class: 'off-note', text: t('popup_offNote') }) : null;
  const none = state === 'none' ? button(t('popup_options'), { iconName: 'settings', onClick: () => openOptions() }) : null;
  // Rien de technique ici : le détail des adresses en cause est dans les options.
  const setup = state === 'setup' ? banner({
    kind: 'warn',
    text: t(st.config.state === 'invalid' ? 'popup_setupInvalid' : 'popup_setupText'),
    actions: [button(t('cfg_setup_btn'), { kind: 'primary', iconName: 'settings', onClick: () => openOptions('#general') })],
  }) : null;
  $('banners').replaceChildren(...[off, setup, none].filter(Boolean));

  const quick = [];
  for (const mod of MODULES) {
    if (!st.status[mod.id].active) continue;
    const ui = await loadUi(mod);
    const node = await ui?.renderPopup?.({ mod, settings: await getModule(mod), status: st.status[mod.id], config: st.config, notify, send });
    if (node) quick.push({ node, order: ui.POPUP_ORDER ?? 50 });
  }
  // Ordre d'affichage choisi par chaque module (la recherche par numéro en premier).
  $('quick').replaceChildren(...quick.sort((a, b) => a.order - b.order).map((q) => q.node));
  // Après une mise à jour, le focus clavier revient sur le même interrupteur.
  if (focusKey) document.querySelector(`[data-fk="${focusKey}"]`)?.focus();
}

async function main() {
  await initPage();
  $('version').textContent = t('common_version', version());
  for (const [id, name] of [['lnkOptions', 'settings'], ['lnkPrivacy', 'shield'], ['lnkAbout', 'info']]) $(id).prepend(icon(name, { size: 16 }));
  $('lnkOptions').addEventListener('click', (e) => { e.preventDefault(); openOptions(); });
  $('lnkAbout').addEventListener('click', (e) => { e.preventDefault(); openOptions('#about'); });
  $('lnkPrivacy').addEventListener('click', (e) => { e.preventDefault(); chrome.tabs.create({ url: chrome.runtime.getURL('pages/legal.html') }); window.close(); });
  await render();
  let pending;
  store.onChanged((changes) => {
    // Réglages modifiés ici ou sur un autre poste (synchronisation), ou adresses du cabinet modifiées.
    const keys = Object.keys(changes);
    if (!keys.some((k) => k === 'core' || k.startsWith('mod.') || k === 'lumod.configText')) return;
    clearTimeout(pending);
    pending = setTimeout(render, keys.includes('lumod.configText') ? 400 : 80);
  });
}

main();
