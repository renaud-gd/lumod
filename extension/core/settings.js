/*!
 * Lumod — schéma de réglages : types, valeurs par défaut, validation (fonctions pures).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Un réglage = { key, type, default, label, help, … } ; label et help sont des clés _locales.
// Types : 'switch' (booléen), 'choice' (options: [{ value, label }]), 'number' (min, max, step),
// 'text' (pattern, maxLength). « internal: true » = conservé mais jamais affiché dans les options.
// Toute valeur invalide est remplacée par la valeur par défaut : rien ne peut casser l'extension.

export const TYPES = ['switch', 'choice', 'number', 'text'];

/** Réglages du socle (interrupteur général, apparence, journalisation). */
export const CORE_SCHEMA = Object.freeze([
  { key: 'enabled', type: 'switch', default: true, label: 'core_enabled', help: 'core_enabled_help', internal: true },
  {
    key: 'theme', type: 'choice', default: 'auto', label: 'core_theme', help: 'core_theme_help',
    options: [{ value: 'auto', label: 'core_theme_auto' }, { value: 'light', label: 'core_theme_light' }, { value: 'dark', label: 'core_theme_dark' }],
  },
  // 3.4.0 : numéros de ce pays copiés sans indicatif (fiche appelant, Maj + clic sur les pages) ; « none » = toujours avec.
  // 3.5.0 : n'importe quel pays (code ISO à deux lettres, liste dans les options) ; « BE », « FR », « none » restent valables.
  { key: 'copyNational', type: 'text', default: 'BE', pattern: '^([A-Z]{2}|none)$', maxLength: 4, label: 'core_copyNational', help: 'core_copyNational_help' },
  { key: 'debug', type: 'switch', default: false, label: 'core_debug', help: 'core_debug_help' },
  { key: 'noticeSeen', type: 'switch', default: false, internal: true },
]);

/** Valeur valide pour ce champ, ou sa valeur par défaut. */
export function sanitizeValue(field, value) {
  switch (field.type) {
    case 'switch':
      return typeof value === 'boolean' ? value : field.default;
    case 'choice':
      return field.options.some((o) => o.value === value) ? value : field.default;
    case 'number': {
      const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
      if (!Number.isFinite(n)) return field.default;
      if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) return field.default;
      if (field.step && Math.abs(Math.round(n / field.step) * field.step - n) > 1e-9) return field.default;
      return n;
    }
    case 'text': {
      if (typeof value !== 'string') return field.default;
      const v = value.trim();
      if (field.maxLength !== undefined && v.length > field.maxLength) return field.default;
      if (v !== '' && field.pattern && !new RegExp(field.pattern).test(v)) return field.default;
      return v;
    }
    default:
      return field.default;
  }
}

export const defaultsOf = (schema) => Object.fromEntries(schema.map((f) => [f.key, f.default]));

/** Objet ne contenant que les clés du schéma, toutes valides. */
export function sanitize(schema, raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(schema.map((f) => [f.key, sanitizeValue(f, r[f.key])]));
}

/** État complet d'un module : { enabled, …réglages }. */
export function sanitizeModule(decl, raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : decl.enabledByDefault !== false,
    ...sanitize(decl.settings || [], r),
  };
}

/** Erreurs d'un schéma déclaré (utilisé par le registre et les tests). */
export function validateSchema(schema, { forModule = true } = {}) {
  const errors = [];
  const seen = new Set();
  for (const f of schema) {
    if (!f || typeof f.key !== 'string' || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(f.key)) { errors.push(`clé invalide : ${f?.key}`); continue; }
    if (forModule && f.key === 'enabled') errors.push('« enabled » est réservé à l\'interrupteur du module');
    if (seen.has(f.key)) errors.push(`clé en double : ${f.key}`);
    seen.add(f.key);
    if (!TYPES.includes(f.type)) errors.push(`${f.key} : type inconnu ${f.type}`);
    if (f.type === 'choice' && (!Array.isArray(f.options) || !f.options.length)) errors.push(`${f.key} : options manquantes`);
    if (sanitizeValue(f, f.default) !== f.default) errors.push(`${f.key} : valeur par défaut invalide`);
    if (!f.internal && (typeof f.label !== 'string' || typeof f.help !== 'string')) errors.push(`${f.key} : libellé ou aide manquant`);
  }
  return errors;
}
