/*!
 * Lumod — Appel rapide, script de page : collage propre d'un numéro dans les champs téléphone d'OrthoADVANCE.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// 3.5.0, réglage « cleanPaste » (éteint par défaut). Un numéro collé (« +32 470 12 34 56 », « 0470/12.34.56 »…)
// dans un champ téléphone VIDE (ou entièrement sélectionné) est remis au format attendu par ce champ :
//  - champ avec choix du pays (formulaires de dossier, correspondant…) : le pays du numéro est choisi
//    automatiquement dans la liste du champ, puis la forme nationale sans espaces est inscrite (« 0470123456 »,
//    « 0612345678 » pour un numéro marocain) ; pays absent de la liste : forme internationale (« +212612345678 ») ;
//  - autre champ téléphone (contacts…) : forme internationale, comme le demande OrthoADVANCE.
// Rien n'est enregistré ni envoyé : c'est l'utilisateur qui valide le formulaire. Aucun numéro dans le journal.
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.paste) return;
  QC.paste = true;
  const P = globalThis.LumodPhone;

  const LABEL = /^(t[ée]l|portable|gsm|mobile|fax|t[ée]l[ée]phone)/i;
  const NAME = /^(phone|phonejob|portable|mobile|fax|tel|gsm)$/i;

  /** Champ téléphone d'OA : { select } (liste des pays du champ, ou null pour un champ simple), ou null. */
  function phoneField(el) {
    if (!(el instanceof HTMLInputElement) || !['text', 'tel', ''].includes(el.type)) return null;
    const widget = el.closest('agitools-widget-phone');
    if (widget) return { select: widget.querySelector('select') };
    const label = el.closest('.form-group')?.querySelector('label.control-label')?.textContent.trim() || '';
    return LABEL.test(label) || NAME.test(el.id) || NAME.test(el.name) ? { select: null } : null;
  }

  const fire = (el, ...types) => types.forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
  const setValue = (el, proto, value) => Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);

  document.addEventListener('paste', (ev) => {
    if (!QC.settings?.cleanPaste) return;
    const el = ev.target;
    const field = phoneField(el);
    if (!field) return;
    const whole = el.value === '' || (el.selectionStart === 0 && el.selectionEnd === el.value.length);
    if (!whole) return; // collage au milieu d'un texte : comportement normal
    const e164 = P.normalize(ev.clipboardData?.getData('text/plain') || '');
    if (!e164) return;
    ev.preventDefault();
    const region = P.regionOf(e164);
    const national = P.nationalDigits(e164);
    const option = field.select && region && national ? [...field.select.options].find((o) => o.value.trim().toUpperCase() === region) : null;
    const write = (value) => { setValue(el, HTMLInputElement.prototype, value); fire(el, 'input', 'change'); };
    QC.log?.('collage', 'numéro remis en forme');
    if (!option) return write(e164);
    if (field.select.value === option.value) return write(national);
    setValue(field.select, HTMLSelectElement.prototype, option.value);
    fire(field.select, 'change');
    setTimeout(() => write(national), 200); // le composant d'OA met à jour son pays avant de recevoir le numéro
  }, true);
})();
