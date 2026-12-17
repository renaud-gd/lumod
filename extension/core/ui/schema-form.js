/*!
 * Lumod — génération des réglages d'un module à partir de son schéma (aucun HTML à écrire par module).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { h } from './dom.js';
import { switchEl, choiceEl, settingRow } from './components.js';
import { sanitizeValue } from '../settings.js';
import { t } from '../i18n.js';

/** Contrôle d'un champ ; onChange(valeur valide) n'est appelé qu'avec une valeur acceptée par le schéma. */
function control(field, value, onChange, labelId, helpId) {
  switch (field.type) {
    case 'switch':
      return switchEl({ checked: value, labelledBy: labelId, onChange });
    case 'choice':
      return choiceEl({ options: field.options, value, labelledBy: labelId, onChange });
    case 'number':
    case 'text': {
      const input = h('input', {
        class: 'input', id: `${labelId}-input`, type: field.type === 'number' ? 'number' : 'text', value: String(value ?? ''),
        'aria-labelledby': labelId, 'aria-describedby': helpId, autocomplete: 'off', spellcheck: 'false',
        placeholder: field.placeholder ? t(field.placeholder) : null, maxlength: field.maxLength ?? null,
        min: field.min ?? null, max: field.max ?? null, step: field.step ?? null,
        inputmode: field.type === 'number' ? 'decimal' : field.pattern && /^\^\[0-9/.test(field.pattern) ? 'numeric' : null,
      });
      const err = h('p', { class: 'field-error', id: `${labelId}-err`, role: 'alert', hidden: true, text: t('common_invalidValue') });
      input.addEventListener('input', () => {
        const raw = input.value.trim();
        const valid = field.type === 'text'
          ? raw === '' || sanitizeValue(field, raw) === raw
          : raw !== '' && Number.isFinite(Number(raw)) && sanitizeValue(field, Number(raw)) === Number(raw);
        input.setAttribute('aria-invalid', String(!valid));
        err.hidden = valid;
        if (valid) onChange(sanitizeValue(field, raw));
      });
      return h('div', { class: 'field' }, input, err);
    }
    default:
      return null;
  }
}

/** Lignes de réglages d'un module (champs « internal » exclus). */
export function renderSettings(decl, state, onChange) {
  return (decl.settings || []).filter((f) => !f.internal).map((f) => settingRow({
    id: `set-${decl.id}-${f.key}`,
    label: t(f.label),
    help: t(f.help),
    control: (labelId, helpId) => control(f, state[f.key], (v) => onChange(f.key, v), labelId, helpId),
  }));
}
