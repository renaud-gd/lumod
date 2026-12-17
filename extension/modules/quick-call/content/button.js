/*!
 * Lumod — Appel rapide, script de page : bouton d'appel (logo d'appel), point « numéro incomplet », actions.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Icône : modules/quick-call/content/call-icon.js (combiné Material Symbols, Apache 2.0 : THIRD_PARTY_NOTICES.md).
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.button) return;
  const P = globalThis.LumodPhone;

  QC.CALL_PATH = 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';
  const ICON = QC.CALL_ICON;
  /** Durée de l'état « appel en cours » (disque vert menthe) après un clic : 30 s au maximum. */
  const CALLING_MS = 30000;

  // Le bouton est l'icône d'appel elle-même (voir call-icon.js) ; les états changent ses couleurs.
  const CSS = `
.btn{all:unset;box-sizing:border-box;position:relative;display:flex;align-items:center;justify-content:center;
  width:100%;height:100%;border-radius:50%;cursor:pointer;transition:transform 140ms ease;-webkit-tap-highlight-color:transparent}
.btn::before{content:'';position:absolute;inset:-3px}
.btn:active{transform:scale(.92)}
.btn:focus-visible{outline:2px solid #0f798c;outline-offset:2px}
.btn[aria-disabled=true]{cursor:not-allowed}
${ICON.CSS}
.dot{all:unset;box-sizing:border-box;display:block;width:100%;height:100%;border-radius:50%;background:#c76a00;cursor:help}
@media (prefers-reduced-motion:reduce){.btn{transition:none}.btn:active{transform:none}}
`;

  let sheet;
  function adopt(root) {
    try {
      if (sheet === undefined) {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(CSS);
      }
      if (sheet && 'adoptedStyleSheets' in root) {
        root.adoptedStyleSheets = [sheet];
        return;
      }
    } catch {
      sheet = null;
    }
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);
  }

  const important = (el, prop, value) => el.style.setProperty(prop, value, 'important');

  /** Taille et position du bouton, imposées sans casser la mise en page de la page hôte. */
  QC.styleHost = (host, s) => {
    const drop = (s.size - s.fontSize) / 2;
    const props = [
      ['display', 'inline-flex'], ['box-sizing', 'border-box'], ['width', `${s.size}px`], ['height', `${s.size}px`],
      ['min-width', `${s.size}px`], ['max-width', `${s.size}px`], ['min-height', `${s.size}px`], ['max-height', `${s.size}px`],
      ['flex', 'none'], ['padding', '0'], ['border', '0'], ['float', 'none'], ['background', 'none'], ['text-indent', '0'],
      ['letter-spacing', 'normal'], ['line-height', '0'], ['font-size', `${s.fontSize}px`], ['visibility', 'visible'],
      ['opacity', '1'], ['pointer-events', 'auto'],
    ];
    if (s.floating) {
      props.push(['position', 'fixed'], ['margin', '0'], ['z-index', '2147483000'], ['vertical-align', 'baseline']);
    } else {
      props.push(
        ['position', 'relative'], ['vertical-align', 'middle'], ['top', `${-Math.round(s.fontSize * 0.06 * 10) / 10}px`],
        ['margin', `${-drop}px ${Math.max(2, s.fontSize * 0.14)}px ${-drop}px ${Math.max(3, s.fontSize * 0.3)}px`],
        ['z-index', 'auto'],
      );
    }
    for (const [k, v] of props) important(host, k, v);
  };

  const OWN = new WeakSet();
  QC.isOwnHost = (el) => el instanceof Element && OWN.has(el);

  QC.createCallButton = (e164, label, style) => {
    const host = document.createElement('span');
    host.setAttribute('data-lumod', 'quick-call');
    host.setAttribute('data-number', e164);
    const root = host.attachShadow({ mode: 'closed' });
    adopt(root);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    host.title = label;
    button.setAttribute('aria-label', label);
    button.appendChild(ICON.buildSvg(ICON.variantFor(style.size)));
    root.appendChild(button);
    QC.styleHost(host, style);
    OWN.add(host);
    let timer;
    const flash = (state, ms, text) => {
      button.dataset.state = state;
      if (text) button.setAttribute('aria-label', text);
      clearTimeout(timer);
      timer = window.setTimeout(() => { delete button.dataset.state; button.setAttribute('aria-label', label); }, ms);
    };
    return {
      host,
      button,
      flashCopied: (text) => flash('copied', 1300, QC.t('mod_quickCall_copied', text)),
      flashCalling: () => flash('calling', CALLING_MS, QC.t('mod_quickCall_calling')),
    };
  };

  QC.createDot = (label, style) => {
    const host = document.createElement('span');
    host.setAttribute('data-lumod', 'quick-call');
    host.setAttribute('data-incomplete', '');
    const root = host.attachShadow({ mode: 'closed' });
    adopt(root);
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.title = label;
    root.appendChild(dot);
    QC.styleHost(host, { ...style, size: Math.max(6, Math.round(style.fontSize * 0.45)) });
    host.style.setProperty('margin-inline', `${Math.max(2, style.fontSize * 0.2)}px`, 'important');
    OWN.add(host);
    return host;
  };

  /* ───────────── Actions ───────────── */

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.documentElement.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  function dial(e164, settings, onCalled) {
    const a = document.createElement('a');
    a.href = P.toHref(e164, settings.protocol);
    a.rel = 'noopener';
    QC.log('appel', a.href);
    a.click();
    onCalled?.();
    if (settings.historyEnabled) void QC.send('add-history', { e164 });
  }

  /**
   * Clic : appeler (avec confirmation si demandée). copy = 'auto' (Maj + clic) : copier, sans indicatif pour le pays
   * choisi dans les options ; copy = 'intl' (Ctrl + Maj + clic) : copier avec l'indicatif.
   */
  QC.activate = async (e164, settings, copy, anchor, onCopied, onCalled) => {
    if (copy) {
      const text = P.copyText(e164, settings.copyNational, copy === 'intl');
      if (await copyText(text)) {
        QC.log('copie', text);
        onCopied?.(text);
        QC.toast(QC.t('mod_quickCall_copied', text)); // 3.5.0 : on voit ce qui a été copié (avec ou sans indicatif)
      } else {
        QC.toast(QC.t('mod_quickCall_copyFailed'));
      }
      return;
    }
    if (settings.confirmBeforeCall) QC.confirmCall(anchor(), P.format(e164), () => dial(e164, settings, onCalled));
    else dial(e164, settings, onCalled);
  };

  QC.button = true;
})();
