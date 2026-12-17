/*!
 * Lumod — thème des pages (Automatique / Clair / Foncé) et initialisation commune.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { AUTHOR, APP_NAME, KEYS, version } from '../constants.js';
import { applyI18n } from '../i18n.js';
import { ensureMigrated, getCore, store } from '../storage.js';

export function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** Marqueurs d'auteur, textes, thème suivi en direct. Retourne les réglages du socle. */
export async function initPage() {
  document.documentElement.dataset.author = `${AUTHOR.name} <${AUTHOR.email}>`;
  applyI18n();
  await ensureMigrated().catch(() => {});
  const core = await getCore();
  applyTheme(core.theme);
  // Thème relu en entier : une modification peut ne concerner que la partie propre au poste du réglage.
  store.onChanged((changes) => {
    if (changes[KEYS.core]) getCore().then((c) => applyTheme(c.theme)).catch(() => {});
  });
  console.info(`${APP_NAME} v${version()} — ${AUTHOR.copyright} <${AUTHOR.email}> · ${AUTHOR.license} · ${AUTHOR.source}`);
  return core;
}
