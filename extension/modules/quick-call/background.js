/*!
 * Lumod — module « Appel rapide » : service worker (réglages des pages, historique, raccourci clavier).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Ces gestionnaires ne sont appelés que si Lumod et le module sont actifs (voir core/runtime.js).
import '../../vendor/libphonenumber-max.js'; // avant core/phone.js : numéros de tous les pays
import '../../core/phone.js';
import { KEYS } from '../../core/constants.js';
import { store } from '../../core/storage.js';

export const HISTORY_MAX = 10;
const HISTORY_KEY = KEYS.data('quick-call', 'history');
const E164 = /^\+\d{8,15}$/;

/** Les 10 derniers numéros appelés (ce poste uniquement). */
export async function loadHistory() {
  const list = (await store.get(HISTORY_KEY))[HISTORY_KEY];
  if (!Array.isArray(list)) return [];
  return list.filter((h) => h && typeof h.e164 === 'string' && E164.test(h.e164) && typeof h.at === 'number').slice(0, HISTORY_MAX);
}

export async function addHistory(e164, now = Date.now()) {
  if (!E164.test(e164 || '')) return;
  const list = (await loadHistory()).filter((h) => h.e164 !== e164);
  list.unshift({ e164, at: now });
  await store.set({ [HISTORY_KEY]: list.slice(0, HISTORY_MAX) });
}

export const clearHistory = () => store.remove(HISTORY_KEY);

/** Alt + Maj + P : appelle le numéro sélectionné dans l'onglet OrthoADVANCE actif. */
export async function onCommand(tab) {
  if (tab?.id === undefined) return;
  let handled;
  try {
    handled = await chrome.tabs.sendMessage(tab.id, { type: 'quick-call:call-selection' });
  } catch {
    handled = undefined;
  }
  if (!handled?.handled) {
    await chrome.tabs.sendMessage(tab.id, { type: 'quick-call:notify', key: 'mod_quickCall_selectionNone' }, { frameId: 0 }).catch(() => {});
  }
}

export const messages = {
  /** Réglages utiles au script de page (le mode débogage vient du socle). */
  settings: {
    from: 'content',
    handle: async (_msg, { settings, core }) => ({ ok: true, settings: { ...settings, debug: core.debug, copyNational: core.copyNational } }),
  },
  'add-history': {
    from: 'content',
    handle: async (msg, { settings }) => {
      if (settings.historyEnabled) await addHistory(msg.e164);
      return { ok: true };
    },
  },
};
