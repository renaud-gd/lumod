/*!
 * Lumod — module « Raccourcis du dossier » : script de page (Alt + chiffre dans un dossier patient).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Seule l'adresse de la page est lue (« #!/users/123/… »). Les touches ne sont prises que dans un dossier
// patient, jamais pendant la saisie dans un champ, et seulement avec Alt seul (sans Ctrl, Maj ni Cmd).
(() => {
  'use strict';
  const NS = (globalThis.__lumodFS ??= {});
  if (NS.started) return;
  NS.started = true;

  // Noms de touches selon le système : sur Mac, « Ctrl » devient « ⌘ Cmd » et « Alt » devient « ⌥ Option ».
  const IS_MAC = /Mac|iPhone|iPad/i.test(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
  const keyNames = (s) => typeof s !== 'string' ? s : IS_MAC
    ? s.replace(/\bCtrl\/Cmd\b/g, '⌘ Cmd').replace(/\bCtrl\b/g, '⌘ Cmd').replace(/\bAlt\b/g, '⌥ Option')
    : s.replace(/\bCtrl\/Cmd\b/g, 'Ctrl');
  const t = (key, ...subs) => { try { return keyNames(chrome.i18n.getMessage(key, subs.map(String))) || key; } catch { return key; } };
  // Même liste que module.js (SECTIONS), recopiée ici : un script de page ne peut pas importer de module.
  const SECTIONS = [
    ['1', 'profile', 'mod_shortcuts_s_profile'], ['2', 'clinique', 'mod_shortcuts_s_clinique'], ['3', 'rdv', 'mod_shortcuts_s_rdv'],
    ['4', 'reglements', 'mod_shortcuts_s_reglements'], ['5', 'infos', 'mod_shortcuts_s_infos'], ['6', 'notes', 'mod_shortcuts_s_notes'],
    ['7', 'communications/add', 'mod_shortcuts_s_communications'], ['8', 'photos', 'mod_shortcuts_s_photos'], ['9', 'traitements/view', 'mod_shortcuts_s_traitements'],
  ];
  let settings = null;
  let help = null;

  /** Numéro du dossier ouvert, d'après l'adresse de l'interface classique (« /ang/#!/users/123/… »). */
  const fileId = () => /^#!\/users\/(\d+)(?:\/|$)/.exec(location.hash || '')?.[1] || null;
  const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  function go(path) {
    const id = fileId();
    if (!id) return false;
    location.hash = `#!/users/${id}/${path}`;
    return true;
  }

  function closeHelp() { help?.remove(); help = null; }

  function showHelp() {
    if (help) return closeHelp();
    help = document.createElement('div');
    help.dataset.lumod = 'file-shortcuts';
    const root = help.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `:host{all:initial;position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(15,23,42,.35);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
      .box{background:#fff;color:#0f172a;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.25);padding:18px 20px;min-width:300px;max-width:92vw}
      h2{margin:0 0 10px;font-size:16px} ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
      li{display:flex;align-items:center;gap:10px} kbd{display:inline-block;min-width:44px;text-align:center;padding:2px 6px;border:1px solid #cbd5e1;border-bottom-width:2px;border-radius:6px;background:#f8fafc;font:600 12px ui-monospace,Menlo,Consolas,monospace}
      p{margin:12px 0 0;color:#475569;font-size:12.5px}
      @media (prefers-color-scheme: dark){.box{background:#0f172a;color:#e2e8f0}kbd{background:#1e293b;border-color:#334155}p{color:#94a3b8}}`;
    const box = document.createElement('div');
    box.className = 'box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', t('mod_shortcuts_helpTitle'));
    const h2 = document.createElement('h2');
    h2.textContent = t('mod_shortcuts_helpTitle');
    const ul = document.createElement('ul');
    for (const [key, , label] of SECTIONS) {
      const li = document.createElement('li');
      const kbd = document.createElement('kbd');
      kbd.textContent = keyNames(`Alt + ${key}`);
      li.append(kbd, document.createTextNode(t(label)));
      ul.append(li);
    }
    const p = document.createElement('p');
    p.textContent = t('mod_shortcuts_helpFoot');
    box.append(h2, ul, p);
    root.append(style, box);
    help.addEventListener('click', closeHelp);
    document.documentElement.append(help);
  }

  document.addEventListener('keydown', (ev) => {
    if (!settings) return;
    if (ev.key === 'Escape' && help) { closeHelp(); return; }
    if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.repeat) return;
    if (!fileId() || typing(ev.target)) return;
    const digit = /^Digit(\d)$/.exec(ev.code)?.[1] ?? /^Numpad(\d)$/.exec(ev.code)?.[1];
    if (digit === undefined) return;
    if (digit === '0') { showHelp(); ev.preventDefault(); ev.stopPropagation(); return; }
    const sec = SECTIONS.find(([k]) => k === digit);
    if (sec && go(sec[1])) { closeHelp(); ev.preventDefault(); ev.stopPropagation(); }
  }, true);

  const onRoute = () => { if (!fileId()) closeHelp(); };
  window.addEventListener('hashchange', onRoute);

  (async () => {
    try {
      const r = await chrome.runtime.sendMessage({ type: 'file-shortcuts:settings' });
      settings = r?.ok ? r.settings : null;
      onRoute();
    } catch { settings = null; }
  })();
})();
