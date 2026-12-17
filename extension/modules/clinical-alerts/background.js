/*!
 * Lumod — module « Vigilance clinique » : service worker (réglages du script de page).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le texte des alertes ne passe jamais par ici : il reste dans la page, en mémoire, le temps de l'affichage.
export const messages = {
  settings: {
    from: 'content',
    handle: async (_msg, { settings, core }) => ({ ok: true, settings: { ...settings, debug: core.debug } }),
  },
};
