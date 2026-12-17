/*!
 * Lumod — composants d'interface réutilisables (interrupteur, choix, champ, ligne de réglage, bandeau, confirmation).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Accessibles au clavier ; l'état n'est jamais porté uniquement par la couleur (texte « Activé / Désactivé »).
import { h, icon } from './dom.js';
import { t } from '../i18n.js';

let uid = 0;
export const nextId = (p = 'lm') => `${p}-${++uid}`;

/** Interrupteur (role=switch). onChange(bool) peut être asynchrone. */
export function switchEl({ checked, labelledBy, label, onChange, size = 'md' }) {
  const btn = h('button', {
    type: 'button', class: `switch switch--${size}`, role: 'switch', 'aria-checked': String(!!checked),
    'aria-labelledby': labelledBy, 'aria-label': labelledBy ? null : label,
  }, h('span', { class: 'switch__track', 'aria-hidden': 'true' }, h('span', { class: 'switch__thumb' })),
  h('span', { class: 'switch__state', 'aria-hidden': 'true', text: t(checked ? 'common_on' : 'common_off') }));
  btn.addEventListener('click', async () => {
    const next = btn.getAttribute('aria-checked') !== 'true';
    setSwitch(btn, next);
    await onChange?.(next);
  });
  return btn;
}

export function setSwitch(btn, on) {
  btn.setAttribute('aria-checked', String(!!on));
  const s = btn.querySelector('.switch__state');
  if (s) s.textContent = t(on ? 'common_on' : 'common_off');
}

/** Choix exclusif (groupe de boutons radio, flèches gauche/droite). */
export function choiceEl({ options, value, labelledBy, onChange }) {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': labelledBy });
  const buttons = options.map((o) => h('button', { type: 'button', role: 'radio', 'data-value': o.value, text: t(o.label) }));
  const select = (v, focus = false) => {
    buttons.forEach((b) => {
      const on = b.dataset.value === v;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
  };
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => { select(b.dataset.value); onChange?.(b.dataset.value); });
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = buttons[(i + d + buttons.length) % buttons.length];
      select(n.dataset.value, true);
      onChange?.(n.dataset.value);
    });
  });
  group.append(...buttons);
  select(value);
  return group;
}

/** Ligne de réglage : libellé, phrase d'aide, contrôle à droite. */
export function settingRow({ id, label, help, control, extra }) {
  const labelId = id || nextId('lbl');
  const helpId = `${labelId}-help`;
  const row = h('div', { class: 'row' },
    h('div', { class: 'row__text' },
      h('div', { class: 'row__label', id: labelId, text: label }),
      help ? h('p', { class: 'row__help', id: helpId, text: help }) : null),
    h('div', { class: 'row__control' }, typeof control === 'function' ? control(labelId, helpId) : control),
    extra || null);
  return row;
}

/** Bandeau d'information ou d'erreur. kind : info | warn | error | ok. */
export function banner({ kind = 'info', title, text, items = [], actions = [] }) {
  const ico = { info: 'info', warn: 'alert', error: 'alert', ok: 'check' }[kind];
  return h('div', { class: `banner banner--${kind}`, role: kind === 'error' || kind === 'warn' ? 'alert' : 'status' },
    h('span', { class: 'banner__icon' }, icon(ico)),
    h('div', { class: 'banner__body' },
      title ? h('p', { class: 'banner__title', text: title }) : null,
      text ? h('p', { class: 'banner__text', text }) : null,
      items.length ? h('ul', { class: 'banner__list' }, items.map((i) => h('li', {}, i))) : null,
      actions.length ? h('div', { class: 'banner__actions' }, actions) : null));
}

export function button(label, { kind = '', iconName, onClick, type = 'button', ...attrs } = {}) {
  return h('button', { type, class: `btn${kind ? ` btn--${kind}` : ''}`, onclick: onClick, ...attrs }, iconName ? icon(iconName, { size: 16 }) : null, h('span', { text: label }));
}

/** Petite confirmation discrète (« Enregistré »), annoncée aux lecteurs d'écran. */
export function createNotifier(host = document.body) {
  const el = h('div', { class: 'notice', role: 'status', 'aria-live': 'polite' });
  host.append(el);
  let timer;
  return (msg, kind = 'ok') => {
    el.replaceChildren(icon(kind === 'error' ? 'alert' : 'check', { size: 16 }), h('span', { text: msg }));
    el.dataset.kind = kind;
    el.dataset.show = '';
    clearTimeout(timer);
    timer = setTimeout(() => delete el.dataset.show, 1800);
  };
}

/** Bouton en deux temps pour les actions irréversibles (« Effacer » → « Confirmer »). */
export function confirmButton(label, confirmLabel, onConfirm, { kind = 'danger', iconName } = {}) {
  const btn = button(label, { kind, iconName });
  let armed;
  const text = btn.querySelector('span');
  const disarm = () => { clearTimeout(armed); armed = undefined; text.textContent = label; btn.classList.remove('btn--armed'); };
  btn.addEventListener('click', async () => {
    if (armed === undefined) {
      text.textContent = confirmLabel;
      btn.classList.add('btn--armed');
      armed = setTimeout(disarm, 4000);
      return;
    }
    disarm();
    await onConfirm();
  });
  return btn;
}

/** Copie un texte dans le presse-papiers ; vrai si réussi. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
