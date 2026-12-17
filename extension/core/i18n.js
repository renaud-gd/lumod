/*!
 * Lumod — textes de l'interface (chrome.i18n, fichiers _locales fr / en / nl).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Aucune chaîne en dur dans l'interface : tout passe par t('clé'). Les pages HTML utilisent
// data-i18n="clé" (texte) et data-i18n-attr="aria-label:clé;title:clé2" (attributs).

/** Vrai sur Mac (raccourcis avec ⌘ Cmd et ⌥ Option au lieu de Ctrl et Alt). */
export const IS_MAC = /Mac|iPhone|iPad/i.test(globalThis.navigator?.userAgentData?.platform || globalThis.navigator?.platform || globalThis.navigator?.userAgent || '');

/** Noms de touches adaptés au système : sur Mac « Ctrl » → « ⌘ Cmd », « Alt » → « ⌥ Option ». */
export function keyNames(s, mac = IS_MAC) {
  if (typeof s !== 'string') return s;
  return mac
    ? s.replace(/\bCtrl\/Cmd\b/g, '⌘ Cmd').replace(/\bCtrl\b/g, '⌘ Cmd').replace(/\bAlt\b/g, '⌥ Option')
    : s.replace(/\bCtrl\/Cmd\b/g, 'Ctrl');
}

/** Texte traduit ; la clé elle-même si elle est inconnue (visible, donc repérable). */
export function t(key, ...subs) {
  try {
    return keyNames(chrome.i18n.getMessage(key, subs.map(String))) || key;
  } catch {
    return key;
  }
}

/** Langue de l'interface : 'fr' | 'en' | 'nl'. */
export function lang() {
  try {
    const l = chrome.i18n.getUILanguage().slice(0, 2).toLowerCase();
    return ['fr', 'en', 'nl'].includes(l) ? l : 'fr';
  } catch {
    return 'fr';
  }
}

/** Traduit les attributs data-i18n et data-i18n-attr d'un sous-arbre. */
export function applyI18n(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
  if (root === document) document.documentElement.lang = lang();
}

/** Nom d'un pays (code ISO : BE, MA…) dans la langue de l'interface, par le navigateur ; le code si inconnu. */
export function countryName(code) {
  try {
    return new Intl.DisplayNames([lang()], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}
