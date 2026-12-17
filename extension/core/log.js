/*!
 * Lumod — journalisation (console uniquement, détaillée en mode débogage).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Rien n'est jamais écrit ailleurs que dans la console du navigateur ; aucune donnée de patient.
import { APP_NAME, KEYS } from './constants.js';

let debug = false;
let watching = false;

/** Suit le réglage « Mode débogage » du socle. */
export async function initLogger() {
  if (watching) return;
  watching = true;
  // Le mode débogage est propre à chaque poste (KEYS.device(core), jamais synchronisé) ; ancienne clé en secours.
  const DEV = KEYS.device(KEYS.core);
  try {
    const r = await chrome.storage.local.get([DEV, KEYS.core]);
    debug = (r[DEV] ?? r[KEYS.core])?.debug === true;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[DEV]) debug = changes[DEV].newValue?.debug === true;
    });
  } catch {
    debug = false;
  }
}

export const isDebug = () => debug;

export function createLogger(scope) {
  const prefix = `[${APP_NAME}:${scope}]`;
  return {
    debug: (...a) => { if (debug) console.debug(prefix, ...a); },
    info: (...a) => { if (debug) console.info(prefix, ...a); },
    warn: (...a) => console.warn(prefix, ...a),
    error: (...a) => console.error(prefix, ...a),
  };
}
