/*!
 * Lumod — Appel rapide, script de page : bulle de confirmation et message bref (Shadow DOM fermé).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.overlay) return;

  // Couleurs Lumod (turquoise #0F798C) ; styles isolés de la page.
  const CSS = `
:host{all:initial}
.card{position:fixed;z-index:2147483646;box-sizing:border-box;font:14px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;
  background:#fff;color:#14232b;border:1px solid #cfdde2;border-radius:10px;padding:10px 12px;
  box-shadow:0 6px 24px rgba(10,40,50,.18);animation:in 140ms ease both}
.card.toast{background:#14232b;color:#fff;border-color:transparent;padding:8px 12px}
.msg{white-space:nowrap;margin:0 0 8px;font-weight:500}
.row{display:flex;gap:8px;justify-content:flex-end}
button{all:unset;box-sizing:border-box;cursor:pointer;font:inherit;padding:5px 12px;border-radius:7px;font-weight:500}
button:focus-visible{outline:2px solid #0f798c;outline-offset:2px}
.ok{background:#0f798c;color:#fff}.ok:hover{background:#0b6475}
.no{background:#eaf1f3;color:#14232b}.no:hover{background:#dce8ec}
@keyframes in{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
@media (prefers-color-scheme:dark){
  .card{background:#18262c;color:#e8f1f3;border-color:#2c3f47}.card.toast{background:#e8f1f3;color:#14232b}
  .ok{background:#5cc3d3;color:#0b2228}.ok:hover{background:#79d0dd}
  .no{background:#24363d;color:#e8f1f3}.no:hover{background:#2e434b}}
@media (prefers-reduced-motion:reduce){.card{animation:none}}
@media print{:host{display:none!important}}
`;

  let host = null;
  let root = null;
  let timer;
  let outside = null;

  QC.isOverlay = (n) => n === host;

  function ensure() {
    if (host && host.isConnected && root) return root;
    host = document.createElement('span');
    host.setAttribute('data-lumod', 'quick-call');
    host.setAttribute('data-overlay', '');
    root = host.attachShadow({ mode: 'closed' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch {
      const style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);
    }
    (document.body ?? document.documentElement).appendChild(host);
    return root;
  }

  QC.closeOverlay = () => {
    clearTimeout(timer);
    if (outside) {
      window.removeEventListener('pointerdown', outside, true);
      outside = null;
    }
    root?.querySelectorAll('.card').forEach((c) => c.remove());
  };

  QC.toast = (message) => {
    QC.closeOverlay();
    const r = ensure();
    const card = document.createElement('div');
    card.className = 'card toast';
    card.setAttribute('role', 'status');
    card.style.right = '16px';
    card.style.bottom = '16px';
    card.textContent = message;
    r.appendChild(card);
    timer = window.setTimeout(QC.closeOverlay, 3200);
  };

  QC.confirmCall = (anchor, number, onConfirm) => {
    QC.closeOverlay();
    const r = ensure();
    const card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-label', QC.t('mod_quickCall_confirmTitle', number));
    const msg = document.createElement('p');
    msg.className = 'msg';
    msg.textContent = QC.t('mod_quickCall_confirmTitle', number);
    const row = document.createElement('div');
    row.className = 'row';
    const no = document.createElement('button');
    no.className = 'no';
    no.type = 'button';
    no.textContent = QC.t('common_cancel');
    const ok = document.createElement('button');
    ok.className = 'ok';
    ok.type = 'button';
    ok.textContent = QC.t('mod_quickCall_call');
    row.append(no, ok);
    card.append(msg, row);
    r.appendChild(card);
    const w = card.offsetWidth || 240;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, anchor.left + anchor.width / 2 - w / 2));
    const below = anchor.bottom + 8 + (card.offsetHeight || 80) < window.innerHeight;
    card.style.left = `${left}px`;
    card.style.top = `${below ? anchor.bottom + 8 : Math.max(8, anchor.top - 8 - (card.offsetHeight || 80))}px`;
    const done = (go) => {
      QC.closeOverlay();
      if (go) onConfirm();
    };
    ok.addEventListener('click', () => done(true));
    no.addEventListener('click', () => done(false));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') done(false);
      e.stopPropagation();
    });
    outside = (e) => {
      if (e.target !== host) done(false);
    };
    window.addEventListener('pointerdown', outside, true);
    ok.focus();
  };

  QC.overlay = true;
})();
