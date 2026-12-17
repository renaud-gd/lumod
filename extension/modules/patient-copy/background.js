/*!
 * Lumod — module « Copie du patient » : service worker (réglages du script de page).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Seules les actions choisies passent par ici ; le nom et la date restent dans la page.
export const messages = {
  settings: {
    from: 'content',
    handle: async (_msg, { settings, core }) => ({
      ok: true,
      settings: { actions: { click: settings.copyClick, shift: settings.copyShift, ctrlShift: settings.copyCtrlShift }, debug: core.debug },
    }),
  },
};
