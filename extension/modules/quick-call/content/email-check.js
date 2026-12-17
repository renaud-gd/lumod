/*!
 * Lumod — Appel rapide, script de page : faute de frappe repérée dans les adresses e-mail d'OrthoADVANCE.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// 3.6.0, réglage « emailCheck » (éteint par défaut, propre à ce poste : jamais synchronisé). Pendant la saisie d'une
// adresse dans un champ e-mail, dès la première lettre après « @ » : « jean@g » → proposition « jean@gmail.com »
// sous le champ (Tab, → ou clic pour l'accepter). Domaine déjà tapé avec une faute (« jean@gmial.com ») : Mailcheck
// (licence MIT, vendor/mailcheck.js) propose « Vouliez-vous dire jean@gmail.com ? ». Tout se passe dans la page :
// aucune requête, rien n'est enregistré ni journalisé ; une adresse déjà présente à l'ouverture n'est jamais signalée.
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.emailCheck) return;
  QC.emailCheck = true;
  const M = globalThis.Mailcheck;
  if (!M) return;

  // Domaines courants en Belgique, en France et au Luxembourg (en plus de ceux de Mailcheck).
  const DOMAINS = [...new Set([
    'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.be', 'hotmail.fr', 'outlook.com', 'outlook.be', 'outlook.fr',
    'live.com', 'live.be', 'live.fr', 'msn.com', 'yahoo.com', 'yahoo.fr', 'icloud.com', 'me.com', 'mac.com',
    'skynet.be', 'telenet.be', 'proximus.be', 'scarlet.be', 'voo.be', 'base.be', 'orange.fr', 'wanadoo.fr', 'free.fr',
    'sfr.fr', 'laposte.net', 'gmx.com', 'gmx.fr', 'gmx.de', 'web.de', 'proton.me', 'protonmail.com', 'aol.com',
    ...M.defaultDomains,
  ])];
  const SECOND = [...new Set([...M.defaultSecondLevelDomains, 'gmail', 'icloud', 'skynet', 'telenet', 'proximus', 'orange', 'wanadoo', 'laposte'])];
  const TOP = [...new Set([...M.defaultTopLevelDomains, 'be', 'fr', 'lu', 'nl', 'de', 'me'])];

  const NAME = /^e-?mail$|email$/i;
  /** Champ e-mail d'un formulaire d'OA (jamais le formulaire de recherche). */
  function isEmailField(el) {
    if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) return false;
    if (el.closest('#form-search')) return false;
    if (el.type === 'email') return true;
    return el.type === 'text' && (NAME.test(el.id) || NAME.test(el.name) || /\.email$/i.test(el.getAttribute('ng-model') || ''));
  }

  const CSS = `
:host{all:initial;display:block;margin:4px 0 0}
.s{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:3px 4px 3px 8px;border-radius:6px;background:#e3f1f4;color:#13242b;
  font:13px/1.35 var(--ff,Arial,sans-serif)}
button{all:unset;cursor:pointer;border-radius:4px}
.y{color:#0b6475;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}.y b{font-weight:700}
.y:hover{color:#0f798c}.y:focus-visible,.n:focus-visible{outline:2px solid #0f798c;outline-offset:1px}
.k{color:#56666c;font-size:11.5px;border:1px solid #b9d3da;border-radius:4px;padding:0 4px;line-height:16px}
.n{width:20px;height:20px;text-align:center;line-height:20px;color:#56666c;font-size:15px}.n:hover{background:#cfe3e8}`;

  // 3.6.0 : complétion dès la première lettre après « @ », domaines les plus courants d'abord.
  const COMPLETE = [
    'gmail.com', 'hotmail.com', 'outlook.com', 'hotmail.be', 'hotmail.fr', 'outlook.be', 'outlook.fr', 'live.be', 'live.com',
    'live.fr', 'skynet.be', 'telenet.be', 'proximus.be', 'icloud.com', 'yahoo.fr', 'yahoo.com', 'me.com', 'msn.com',
    'orange.fr', 'free.fr', 'sfr.fr', 'laposte.net', 'wanadoo.fr', 'voo.be', 'scarlet.be', 'base.be', 'gmx.com', 'gmx.fr',
    'proton.me', 'protonmail.com', 'googlemail.com', 'mac.com', 'aol.com',
  ];

  /**
   * Proposition pour l'adresse en cours : { full, address, typed, domain, kind } ou null.
   * kind « complete » : la fin du domaine (« jean@g » → « jean@gmail.com ») ; kind « fix » : faute de frappe
   * repérée par Mailcheck (« jean@gmial.com » → « jean@gmail.com »).
   */
  function proposal(value) {
    const at = value.lastIndexOf('@');
    if (at < 1 || /\s/.test(value)) return null;
    const address = value.slice(0, at);
    const typed = value.slice(at + 1);
    if (!typed || address.includes('@')) return null;
    const lower = typed.toLowerCase();
    const done = COMPLETE.find((d) => d.startsWith(lower));
    if (done) return done === lower ? null : { full: `${address}@${done}`, address, typed, domain: done, kind: 'complete' };
    if (!typed.includes('.')) return null;
    const found = M.run({ email: value, domains: DOMAINS, secondLevelDomains: SECOND, topLevelDomains: TOP });
    if (!found?.full || found.full === value.toLowerCase()) return null;
    return { full: `${address}@${found.domain}`, address, typed, domain: found.domain, kind: 'fix' };
  }

  const hints = new WeakMap(); // champ → { host, prop } : ligne de suggestion affichée
  const ignored = new WeakMap(); // champ → adresse pour laquelle la suggestion a été écartée (× ou Échap)

  function clear(el) {
    hints.get(el)?.host.remove();
    hints.delete(el);
  }

  function apply(el, prop) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, prop.full);
    ['input', 'change'].forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
    clear(el);
    el.focus();
  }

  /** Curseur en fin de texte (les champs type="email" n'exposent pas la sélection : considérés en fin). */
  const atEnd = (el) => { try { return el.selectionStart === null || el.selectionStart === el.value.length; } catch { return true; } };

  function show(el) {
    const value = el.value.trim();
    const prop = ignored.get(el) === value || !atEnd(el) ? null : proposal(value);
    const cur = hints.get(el);
    if (cur && prop && cur.prop.full === prop.full && cur.prop.typed === prop.typed) return;
    clear(el);
    if (!prop) return;
    const host = document.createElement('div');
    host.setAttribute('data-lumod-mailcheck', prop.kind);
    host.style.setProperty('--ff', getComputedStyle(el).fontFamily || 'Arial, sans-serif');
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = document.createElement('span');
    box.className = 's';
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.className = 'y';
    const domain = document.createElement('b');
    if (prop.kind === 'complete') {
      // « jean@g » + « mail.com » en gras : on voit tout de suite ce qui sera ajouté.
      domain.textContent = prop.domain.slice(prop.typed.length);
      yes.append(`${prop.address}@${prop.domain.slice(0, prop.typed.length)}`, domain);
    } else {
      const [before, after] = QC.t('mod_quickCall_emailSuggest', '§§').split('§§');
      domain.textContent = prop.domain;
      yes.append(before, `${prop.address}@`, domain, after ?? '');
    }
    yes.title = QC.t(prop.kind === 'complete' ? 'mod_quickCall_emailComplete' : 'mod_quickCall_emailFix');
    const key = document.createElement('span');
    key.className = 'k';
    key.textContent = QC.t('mod_quickCall_emailKey');
    const no = document.createElement('button');
    no.type = 'button';
    no.className = 'n';
    no.textContent = '×';
    no.title = QC.t('mod_quickCall_emailIgnore');
    no.setAttribute('aria-label', no.title);
    yes.addEventListener('click', () => apply(el, prop));
    no.addEventListener('click', () => { ignored.set(el, value); clear(el); el.focus(); });
    box.append(yes, key, no);
    root.append(style, box);
    // Sous le champ, ou sous son groupe (bouton accolé) pour ne pas casser la mise en page d'OA.
    (el.closest('.input-group') || el).after(host);
    hints.set(el, { host, prop });
  }

  // Au fil de la frappe : rien avant le « @ » et sa première lettre ; jamais sur une adresse déjà présente à
  // l'ouverture de la fiche (seule la saisie déclenche une proposition).
  document.addEventListener('input', (ev) => {
    if (!QC.settings?.emailCheck || !isEmailField(ev.target)) return;
    show(ev.target);
  }, true);

  // Tab ou → (en fin de texte) accepte la proposition ; Échap l'écarte.
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    const cur = el instanceof HTMLInputElement ? hints.get(el) : null;
    if (!cur || !QC.settings?.emailCheck || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if ((ev.key === 'Tab' && !ev.shiftKey) || (ev.key === 'ArrowRight' && atEnd(el))) {
      ev.preventDefault();
      apply(el, cur.prop);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ignored.set(el, el.value.trim());
      clear(el);
    }
  }, true);

  // En quittant le champ : la proposition reste visible (cliquable) ; elle disparaît si l'adresse est complète.
  document.addEventListener('focusout', (ev) => {
    const el = ev.target;
    if (!QC.settings?.emailCheck || !isEmailField(el) || !hints.has(el)) return;
    if (ev.relatedTarget && hints.get(el)?.host.contains(ev.relatedTarget)) return;
    show(el);
  }, true);
})();
