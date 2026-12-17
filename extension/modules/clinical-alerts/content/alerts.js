/*!
 * Lumod — Vigilance clinique, script de page : bandeau des alertes cliniques sous le bandeau du patient.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Règles de sécurité (données de santé) :
//  - aucune alerte, ou zone introuvable, ou lecture incertaine → RIEN n'est ajouté à la page ;
//  - seules les alertes présentes à l'instant sont affichées ; le bandeau suit la page en direct ;
//  - les alertes d'OrthoADVANCE ne sont jamais modifiées, masquées ni supprimées ;
//  - aucun texte libre n'est analysé ; aucun texte d'alerte n'est stocké, journalisé ni envoyé.
//  Version 1 : oa-user-profile-clinique-display-alerts > div.clinic-alerts > span.label.label-danger (une par alerte).
//  Version 2 : app-user-edit-alertes > div.flex.flex-wrap > span.bg-red-800.text-white (une par alerte).
//  Secours : zone titrée « Alertes cliniques » / « Alertes » contenant des étiquettes colorées.
(() => {
  'use strict';
  const NS = (globalThis.__lumodVC ??= {});
  if (NS.started) return;
  NS.started = true;
  const OA = globalThis.LumodOA;

  // Noms de touches selon le système : sur Mac, « Ctrl » devient « ⌘ Cmd » et « Alt » devient « ⌥ Option ».
  const IS_MAC = /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
  const keyNames = (s) => typeof s !== 'string' ? s : IS_MAC
    ? s.replace(/\bCtrl\/Cmd\b/g, '⌘ Cmd').replace(/\bCtrl\b/g, '⌘ Cmd').replace(/\bAlt\b/g, '⌥ Option')
    : s.replace(/\bCtrl\/Cmd\b/g, 'Ctrl');
  const t = (key, ...subs) => { try { return keyNames(chrome.i18n.getMessage(key, subs.map(String))) || key; } catch { return key; } };

  let settings = null;
  let host = null; // élément ajouté (data-lumod-alerts)
  let shown = []; // textes affichés (mémoire de la page uniquement, effacée à chaque changement)
  let animTimer;
  let observer = null;
  let timer;
  let lastState = '';
  const log = (state) => { if (settings?.debug && state !== lastState) { lastState = state; console.debug('[Lumod:vigilance]', state); } };

  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

  /** Alertes présentes : { version, items: [{ text, el }], clickTarget } ; null si la zone est introuvable. */
  function readAlerts() {
    const v1 = document.querySelector('oa-user-profile-clinique-display-alerts');
    if (v1) {
      const box = v1.querySelector('.clinic-alerts');
      if (!box) return null;
      const items = [...box.querySelectorAll('span.label.label-danger')].filter(visible).map((el) => ({ text: clean(el.textContent), el })).filter((x) => x.text);
      return { version: 1, items, clickTarget: box };
    }
    const v2 = document.querySelector('app-user-edit-alertes');
    if (v2) {
      const items = [...v2.querySelectorAll('span.bg-red-800.text-white')].filter(visible).map((el) => ({ text: clean(el.textContent), el })).filter((x) => x.text);
      return { version: 2, items, clickTarget: null };
    }
    // Secours : une zone titrée « Alertes » suivie d'étiquettes (classe label/badge/tag/chip) à fond coloré.
    const title = [...document.querySelectorAll('label, legend, h1, h2, h3, h4, h5, th, span, div')]
      .find((e) => e.children.length === 0 && /^alertes?(\s+cliniques?)?\s*:?$/i.test(clean(e.textContent)));
    if (!title) return null;
    const zone = title.nextElementSibling || title.parentElement;
    const tags = zone ? [...zone.querySelectorAll('span, a, div')].filter((el) => el.children.length === 0 && /\b(label|badge|tag|chip|pill)\b/i.test(el.className) && visible(el)) : [];
    const colored = tags.filter((el) => { const bg = getComputedStyle(el).backgroundColor; return bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg); });
    if (!colored.length || colored.length !== tags.length) return null; // lecture incertaine : rien
    return { version: 'fallback', items: colored.map((el) => ({ text: clean(el.textContent), el })).filter((x) => x.text.length && x.text.length <= 80), clickTarget: null };
  }

  function viewAllowed() {
    const view = OA.viewOf();
    return view === 'beta' ? settings.showBeta : view === 'secretariat' ? settings.showSecretariat : settings.showClinique;
  }

  // Aspect « natif » : police et taille du texte d'OrthoADVANCE, hauteur fixe de 44 px (comme la ligne de
  // l'interface juste dessous), étiquettes rectangulaires comme celles d'OrthoADVANCE, aucun effet qui déborde.
  // OrthoADVANCE reste clair quel que soit le thème du système : le bandeau aussi.
  const CSS = `
:host{all:initial;display:block;box-sizing:border-box;margin:0;z-index:900}
.b{box-sizing:border-box;display:flex;align-items:center;gap:10px;height:44px;padding:0 15px;overflow:hidden;
  background:#b3261e;color:#fff;font:600 var(--fs,14px)/1.2 var(--ff,Arial,sans-serif);cursor:default;white-space:nowrap}
.b.click{cursor:pointer}
.i{flex:none;width:20px;height:20px}
.t{flex:none;font-weight:700}
.l{display:flex;align-items:center;gap:6px;margin:0;padding:0;list-style:none;min-width:0;overflow:hidden;flex:1}
.l li{flex:none}
button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-block;background:#fff;color:#8c1d16;padding:3px 8px;border-radius:3px;
  font:700 calc(var(--fs,14px) - 1px)/1.3 var(--ff,Arial,sans-serif);max-width:320px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
button:hover{background:#fbe9e7}
button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.more{background:rgba(255,255,255,.18);color:#fff}
.more:hover{background:rgba(255,255,255,.28)}
.b.anim{animation:pulse 2.4s ease-in-out infinite}
:host(:hover) .b.anim{animation:none}
@keyframes pulse{0%,100%{background:#b3261e}50%{background:#d1342b}}
@media (prefers-reduced-motion:reduce){.b.anim{animation:none}}
@media print{.b{animation:none}}
`;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  function warnIcon() {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'i');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', 'M12 2.5 1 21.5h22L12 2.5zm-1.2 6.5h2.4l-.3 6.6h-1.8L10.8 9zm1.2 8.2a1.45 1.45 0 1 1 0 2.9 1.45 1.45 0 0 1 0-2.9z');
    p.setAttribute('fill', '#fff');
    s.appendChild(p);
    return s;
  }

  function remove() {
    clearTimeout(animTimer);
    document.querySelectorAll('[data-lumod-alerts]').forEach((n) => n.remove());
    host = null;
    shown = [];
  }

  /** Relance la « respiration » du bandeau selon le réglage (quelques secondes, continue, ou aucune). */
  function animate(box) {
    clearTimeout(animTimer);
    box.classList.toggle('anim', settings.animation !== 'off');
    if (settings.animation === 'start') animTimer = setTimeout(() => box.classList.remove('anim'), 10000);
  }

  function render(found, bar) {
    const texts = found.items.map((x) => x.text);
    const same = host && host.isConnected && host.previousElementSibling === bar && texts.join('\u0000') === shown.join('\u0000');
    if (same) return;
    const added = texts.some((x) => !shown.includes(x));
    document.querySelectorAll('[data-lumod-alerts]').forEach((n) => n.remove());
    host = document.createElement('div');
    host.setAttribute('data-lumod-alerts', '');
    host.setAttribute('role', 'region');
    host.setAttribute('aria-label', t('mod_vigilance_title'));
    if (settings.sticky) { host.style.setProperty('position', 'sticky', 'important'); host.style.setProperty('top', '0', 'important'); }
    host.style.setProperty('--fs', settings.textSize === 'large' ? '16px' : '14px');
    host.style.setProperty('--ff', getComputedStyle(document.body).fontFamily || 'Arial, sans-serif');
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = document.createElement('div');
    box.className = `b${found.clickTarget ? ' click' : ''}`;
    const list = document.createElement('ul');
    list.className = 'l';
    for (const item of found.items) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item.text;
      b.title = t('mod_vigilance_open');
      // Même effet que le clic d'origine d'OrthoADVANCE ; si l'élément d'origine a disparu, rien.
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = found.clickTarget || item.el;
        if (target?.isConnected) target.click();
      });
      li.appendChild(b);
      list.appendChild(li);
    }
    const title = document.createElement('span');
    title.className = 't';
    title.textContent = t('mod_vigilance_title');
    box.append(warnIcon(), title, list);
    if (found.clickTarget) box.addEventListener('click', () => { if (found.clickTarget.isConnected) found.clickTarget.click(); });
    root.append(style, box);
    bar.after(host);
    fitOnOneLine(list, found.items.map((x) => x.text));
    if (added || !shown.length) animate(box);
    shown = texts;
  }

  /** Une seule ligne de 44 px : les alertes qui ne tiennent pas sont regroupées dans « +N » (liste au survol). */
  function fitOnOneLine(list, texts) {
    const fit = () => {
      list.querySelector('.more')?.parentElement?.remove();
      const items = [...list.children];
      items.forEach((li) => { li.hidden = false; });
      if (list.scrollWidth <= list.clientWidth + 1) return;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'more';
      const li = document.createElement('li');
      li.append(more);
      list.append(li);
      for (let n = items.length - 1; n >= 1; n--) {
        items[n].hidden = true;
        const hidden = texts.slice(n);
        more.textContent = `+${hidden.length}`;
        more.title = hidden.join('\n');
        more.setAttribute('aria-label', t('mod_vigilance_more', hidden.length, hidden.join(', ')));
        if (list.scrollWidth <= list.clientWidth + 1) break;
      }
    };
    fit();
    try { new ResizeObserver(() => fit()).observe(list); } catch { /* sans ResizeObserver : premier calcul seulement */ }
  }

  function update() {
    if (!settings || !viewAllowed()) { log('inactif dans cette vue'); return remove(); }
    // D'abord le bandeau du patient (peu coûteux) : hors fiche patient (agenda, listes…), on s'arrête là,
    // sans parcourir la page à la recherche des alertes.
    const bar = OA.findPatientBar()?.bar;
    const anchor = bar && (bar.closest('app-user-profile-bar') || (bar.id === 'profile-top-bar' ? bar : null));
    if (!anchor) { log('bandeau du patient introuvable : rien affiché'); return remove(); }
    const found = readAlerts();
    if (!found) { log('zone des alertes introuvable : rien affiché'); return remove(); }
    if (!found.items.length) { log('aucune alerte : rien affiché'); return remove(); }
    log(`${found.items.length} alerte(s), version ${found.version}`);
    render(found, anchor);
  }

  const schedule = () => { clearTimeout(timer); timer = setTimeout(update, 120); };

  async function apply() {
    try {
      const r = await chrome.runtime.sendMessage({ type: 'clinical-alerts:settings' });
      settings = r?.ok ? r.settings : null;
    } catch {
      settings = null;
    }
    if (!settings) { observer?.disconnect(); observer = null; remove(); return; }
    if (!observer) {
      observer = new MutationObserver((records) => {
        // Seuls nos propres ajouts/retraits sont ignorés ; tout changement de texte ou d'attribut d'OrthoADVANCE
        // (alerte modifiée sur place, masquée par une classe…) relance la mise à jour.
        const ours = (r) => r.type === 'childList' && (r.addedNodes.length + r.removedNodes.length) > 0
          && [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeType === 1 && n.hasAttribute?.('data-lumod-alerts'));
        if (records.every(ours)) return;
        schedule();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
      window.addEventListener('hashchange', schedule);
      window.addEventListener('popstate', schedule);
    }
    shown = [];
    update();
  }

  let pending;
  chrome.storage.onChanged.addListener((changes, area) => {
    // Réglages synchronisés (sync) ou propres au poste (local, « device.… »).
    if ((area === 'local' || area === 'sync') && (changes.core || changes['device.core'] || changes['mod.clinical-alerts'])) { clearTimeout(pending); pending = setTimeout(apply, 50); }
  });
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'lumod:refresh') { clearTimeout(pending); pending = setTimeout(apply, 50); }
    return false;
  });
  if (location.protocol === 'https:') apply();
})();
