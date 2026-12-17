/*!
 * Lumod — état calculé de l'extension (actif, en pause, icône) : fonctions pures.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Pour chaque module : { enabled, ready, active, missing, invalid }.
 * active = interrupteur général ET interrupteur du module ET configuration suffisante.
 */
export function moduleStatus(state, config, modules) {
  const out = {};
  for (const m of modules) {
    const enabled = state.modules[m.id]?.enabled === true;
    const r = config?.modules?.[m.id] ?? { ready: !(m.config || []).some((c) => c.required), missing: [], invalid: [] };
    out[m.id] = { enabled, ready: r.ready, active: state.core.enabled && enabled && r.ready, missing: r.missing, invalid: r.invalid };
  }
  return out;
}

/** Icône de la barre d'outils : 'off' (désactivée), 'notice' (un module actif attend sa configuration), 'on'. */
export function iconState(state, status) {
  if (!state.core.enabled) return 'off';
  return Object.values(status).some((s) => s.enabled && !s.ready) ? 'notice' : 'on';
}

export const ICON_SIZES = [16, 32, 48, 128];
export const iconPaths = (kind) => Object.fromEntries(ICON_SIZES.map((s) => [s, `icons/lumod-${kind}-${s}.png`]));
