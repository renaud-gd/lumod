/*!
 * Lumod — Fiche appelant : bouton « Copier » (nom, date de naissance, ou les deux), commun à la fiche et à la page de choix.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Fichier « classique » (globalThis.LumodCopy) : chargé par le script de page d'OrthoADVANCE et importé pour
// son effet par la page de choix de Lumod. Clic : action 1 ; Maj + clic : action 2 ; Ctrl (Cmd sur Mac) + Maj +
// clic : action 3 (nom / date / nom + date, réglables). Clavier : Entrée, Maj + Entrée, Ctrl + Maj + Entrée.
// Le nom et la date sont lus au moment du clic, copiés dans le presse-papiers, et jamais conservés ni journalisés.
(() => {
  'use strict';
  if (globalThis.LumodCopy) return;

  const t = (key, ...subs) => {
    try { return keyNames(chrome.i18n.getMessage(key, subs.map(String))) || key; } catch { return key; }
  };
  const keyNames = (x) => typeof x !== 'string' ? x : isMac
    ? x.replace(/\bCtrl\/Cmd\b/g, '⌘ Cmd').replace(/\bCtrl\b/g, '⌘ Cmd').replace(/\bAlt\b/g, '⌥ Option')
    : x.replace(/\bCtrl\/Cmd\b/g, 'Ctrl');
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

  // Icône « deux feuilles » (repli intégré ; remplacée par le logo vectorisé quand il est fourni).
  const ICON_PATHS = [
    'M9 3.5h8.5A2.5 2.5 0 0 1 20 6v10.5',
    'M6.5 7h8A2.5 2.5 0 0 1 17 9.5v9A2.5 2.5 0 0 1 14.5 21h-8A2.5 2.5 0 0 1 4 18.5v-9A2.5 2.5 0 0 1 6.5 7z',
  ];
  const CHECK = 'M5 12.5 10 17l9-10';
  let iconMarkup = null; // logo Copier (copy-icon.js), sinon icône de repli ci-dessus

  const CSS = `
:host{all:initial;display:inline-flex;vertical-align:middle;position:relative}
.b{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:var(--lumod-copy-size,20px);height:var(--lumod-copy-size,20px);
  border-radius:5px;cursor:pointer;color:currentColor;opacity:.85;transition:background-color 120ms ease,opacity 120ms ease}
.b:hover{opacity:1;background:color-mix(in srgb,currentColor 14%,transparent)}
.b:focus-visible{outline:2px solid currentColor;outline-offset:1px;opacity:1}
.b[aria-disabled=true]{opacity:.35;cursor:not-allowed}
svg{width:78%;height:78%;display:block;pointer-events:none}
svg.f{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.ok{display:none}
.b[data-state=done] .ic{display:none}
.b[data-state=done] .ok{display:block}
.tip{position:absolute;left:50%;top:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap;z-index:2147483646;
  font:600 12.5px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;background:#13242b;color:#fff;padding:4px 8px;border-radius:6px;
  box-shadow:0 4px 14px rgba(0,0,0,.2);opacity:0;pointer-events:none;transition:opacity 120ms ease}
.tip[data-show]{opacity:1}
@media (prefers-color-scheme:dark){.tip{background:#e6f0f2;color:#13242b}}
@media (prefers-reduced-motion:reduce){.b,.tip{transition:none}}
`;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function strokeIcon(paths, cls) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    s.setAttribute('class', cls);
    for (const d of paths) { const p = document.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); s.appendChild(p); }
    return s;
  }

  /** Combinaison de touches → 'click' | 'shift' | 'ctrlShift' (Alt ignoré ; Cmd équivaut à Ctrl). */
  function comboOf(e) {
    if (e.shiftKey && (e.ctrlKey || e.metaKey)) return 'ctrlShift';
    if (e.shiftKey) return 'shift';
    return 'click';
  }

  /** Texte à copier pour une action, ou null si l'information n'est pas sûre. */
  function textFor(action, { name, nameWithDate, birth }) {
    if (action === 'name') return name || null;
    if (action === 'date') return birth || null;
    if (action === 'both') return nameWithDate && birth ? `${nameWithDate} - ${birth}` : null;
    return null;
  }

  async function writeClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Repli : page sans focus ou API refusée.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        (document.body || document.documentElement).appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  const COMBO_KEYS = { click: 'copy_combo_click', shift: 'copy_combo_shift', ctrlShift: isMac ? 'copy_combo_cmdShift' : 'copy_combo_ctrlShift' };
  const DONE_KEYS = { name: 'copy_done_name', date: 'copy_done_date', both: 'copy_done_both' };

  /** Info-bulle : les trois combinaisons et leur action (seulement celles qui sont disponibles). */
  function tooltip(actions, data) {
    const parts = ['click', 'shift', 'ctrlShift']
      .filter((c) => textFor(actions[c], data))
      .map((c) => `${t(COMBO_KEYS[c])} : ${t(`copy_action_${actions[c]}`)}`);
    return parts.length ? `${t('copy_title')} — ${parts.join(' · ')}` : t('copy_unavailable');
  }

  /**
   * Crée un bouton Copier. getData() → { name, nameWithDate, birth } lu au moment du clic ; actions = { click, shift, ctrlShift }.
   * Retourne { host, update(actions) }.
   */
  function create({ getData, actions, size = 20, label = 'copy' }) {
    const host = document.createElement('span');
    host.setAttribute('data-lumod-copy', label);
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'b';
    host.style.setProperty('--lumod-copy-size', `${size}px`);
    const ic = iconMarkup ? iconMarkup.cloneNode(true) : strokeIcon(ICON_PATHS, 'f');
    ic.classList.add('ic');
    b.append(ic, strokeIcon([CHECK], 'f ok'));
    const tip = document.createElement('span');
    tip.className = 'tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    root.append(style, b, tip);
    let current = { ...actions };
    let timer;

    const refresh = () => {
      const data = getData();
      const any = ['click', 'shift', 'ctrlShift'].some((c) => textFor(current[c], data));
      const title = tooltip(current, data);
      b.title = title;
      b.setAttribute('aria-label', title);
      b.setAttribute('aria-disabled', String(!any));
    };

    const run = async (combo) => {
      const action = current[combo];
      const text = textFor(action, getData());
      clearTimeout(timer);
      if (!text) {
        tip.textContent = t('copy_unavailable');
      } else if (await writeClipboard(text)) {
        tip.textContent = t(DONE_KEYS[action]);
        b.dataset.state = 'done';
      } else {
        tip.textContent = t('copy_failed');
      }
      tip.dataset.show = '';
      timer = setTimeout(() => { delete b.dataset.state; delete tip.dataset.show; }, 1600);
    };

    // Aucune sélection de texte, aucune navigation, aucun nouvel onglet : l'événement s'arrête au bouton.
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    // Maj + clic sélectionnerait du texte : on l'empêche (sans empêcher le bouton de prendre le focus).
    b.addEventListener('mousedown', (e) => { e.stopPropagation(); if (e.shiftKey || e.ctrlKey || e.metaKey) e.preventDefault(); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    // Sur Mac, Ctrl + clic ouvre le menu contextuel au lieu d'un clic : on le traite comme Ctrl + Maj + clic.
    b.addEventListener('contextmenu', (e) => { if (e.ctrlKey && e.button === 0) { stop(e); run(comboOf(e)); } });
    b.addEventListener('auxclick', stop);
    b.addEventListener('click', (e) => { stop(e); run(comboOf(e)); });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      stop(e);
      run(comboOf(e));
    });
    b.addEventListener('mouseenter', refresh);
    b.addEventListener('focus', refresh);
    refresh();
    return { host, button: b, update(next) { current = { ...next }; refresh(); } };
  }

  /** Remplace l'icône par celle du logo (nœud SVG), pour les boutons créés ensuite. */
  function setIcon(svgNode) { iconMarkup = svgNode; }
  // Logo Copier livré avec l'extension (chaîne fixe, jamais du contenu de la page) ; illisible → repli.
  try {
    if (typeof globalThis.LumodCopyIcon === 'string') {
      const doc = new DOMParser().parseFromString(globalThis.LumodCopyIcon, 'image/svg+xml');
      const el = doc.documentElement;
      if (el?.localName === 'svg' && !doc.querySelector('parsererror')) {
        el.removeAttribute('width'); el.removeAttribute('height');
        el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false');
        setIcon(document.importNode(el, true));
      }
    }
  } catch { /* icône de repli */ }

  globalThis.LumodCopy = Object.freeze({ create, comboOf, textFor, setIcon });
})();
