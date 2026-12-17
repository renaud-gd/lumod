/*!
 * Lumod — Appel rapide, script de page : outils communs (textes, journal, échanges avec le service worker).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Scripts de contenu « classiques » (pas de module ES) : ils partagent l'objet globalThis.__lumodQC.
// Ils ne lisent jamais config.txt ni le stockage directement : le service worker leur envoie les réglages,
// et seulement si le module est actif.
(() => {
  'use strict';

  const QC = (globalThis.__lumodQC ??= {});
  if (QC.shared) return;
  QC.shared = true;
  // Noms de touches selon le système : sur Mac, « Ctrl » devient « ⌘ Cmd » et « Alt » devient « ⌥ Option ».
  const IS_MAC = /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
  const keyNames = (s) => typeof s !== 'string' ? s : IS_MAC
    ? s.replace(/\bCtrl\/Cmd\b/g, '⌘ Cmd').replace(/\bCtrl\b/g, '⌘ Cmd').replace(/\bAlt\b/g, '⌥ Option')
    : s.replace(/\bCtrl\/Cmd\b/g, 'Ctrl');
  QC.IS_MAC = IS_MAC;

  QC.PRODUCT = 'Lumod';
  QC.SIZE_FACTOR = { small: 0.85, normal: 1, large: 1.2 };

  QC.t = (key, ...subs) => {
    try {
      return keyNames(chrome.i18n.getMessage(key, subs.map(String))) || key;
    } catch {
      return key;
    }
  };

  QC.settings = null;
  QC.log = (...args) => {
    if (QC.settings?.debug) console.debug('[Lumod:quick-call]', ...args);
  };

  /** Message au service worker ; null si l'extension est rechargée ou le module inactif. */
  QC.send = async (action, payload = {}) => {
    try {
      return await chrome.runtime.sendMessage({ type: `quick-call:${action}`, ...payload });
    } catch {
      return null;
    }
  };

  /** Réglages actuels du module ({ protocol, buttonSize, …, debug }) ou null si le module est inactif. */
  QC.fetchSettings = async () => {
    const r = await QC.send('settings');
    return r?.ok ? r.settings : null;
  };
})();
