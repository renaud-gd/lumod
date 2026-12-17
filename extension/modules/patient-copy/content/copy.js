/*!
 * Lumod — Copie du patient, script de page : bouton « Copier » dans le bandeau patient d'OrthoADVANCE.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Enregistré uniquement pour les hôtes OrthoADVANCE configurés. Le bandeau est repéré par sa structure
// (versions 1 et 2), puis par motif en secours (core/content/oa-page.js). Angular recrée le bandeau quand on
// change de patient : un MutationObserver réinsère le bouton, jamais en double (attribut data-lumod-copy).
// Aucune valeur (nom, date) n'est stockée ni journalisée, même en mode débogage.
(() => {
  'use strict';
  const NS = (globalThis.__lumodPC ??= {});
  if (NS.started) return;
  NS.started = true;
  const OA = globalThis.LumodOA;
  const COPY = globalThis.LumodCopy;

  let settings = null;
  let current = null; // { host, update, found }
  let observer = null;
  let timer;
  let lastLog = '';

  const log = (...a) => { if (settings?.debug) console.debug('[Lumod:copier]', ...a); };

  async function fetchSettings() {
    try {
      const r = await chrome.runtime.sendMessage({ type: 'patient-copy:settings' });
      return r?.ok ? r.settings : null;
    } catch {
      return null;
    }
  }

  function removeAll() {
    document.querySelectorAll('[data-lumod-copy="fiche"]').forEach((n) => n.remove());
    current = null;
  }

  /** Place (ou replace) le bouton au bon endroit ; ne fait rien si tout est déjà en ordre. */
  function ensure() {
    if (!settings) return removeAll();
    const found = OA.findPatientBar();
    const id = found ? OA.readIdentity(found) : { name: null, birth: null };
    const state = found ? `bandeau v${found.version} · nom ${id.name ? 'lisible' : 'illisible'} · date ${id.birth ? 'lisible' : 'illisible'}` : 'aucun bandeau';
    if (state !== lastLog) { lastLog = state; log(state); }
    if (!found || (!id.name && !id.birth)) return removeAll(); // rien de lisible : pas de bouton
    const placed = current && current.host.isConnected && current.host.parentNode === found.slot && current.host.nextSibling === found.before;
    // Bouton orphelin ou en double (bandeau recréé) : on ne garde que celui du bon emplacement.
    document.querySelectorAll('[data-lumod-copy="fiche"]').forEach((n) => { if (!placed || n !== current.host) n.remove(); });
    // L'icône suit la couleur du texte du bandeau (blanc sur les bandeaux colorés d'OrthoADVANCE).
    const tint = (host) => host.style.setProperty('color', getComputedStyle(found.slot).color, 'important');
    if (placed) { current.found = found; current.update(settings.actions); tint(current.host); return; }
    const ref = { found };
    const btn = COPY.create({ label: 'fiche', size: 18, actions: settings.actions, getData: () => OA.readIdentity(ref.found) });
    btn.host.style.setProperty('margin', '0 4px', 'important');
    tint(btn.host);
    found.slot.insertBefore(btn.host, found.before);
    current = { host: btn.host, update: btn.update, get found() { return ref.found; }, set found(f) { ref.found = f; } };
  }

  const schedule = () => { clearTimeout(timer); timer = setTimeout(ensure, 120); };

  async function apply() {
    settings = await fetchSettings();
    if (!settings) {
      observer?.disconnect();
      observer = null;
      removeAll();
      return;
    }
    if (!observer) {
      observer = new MutationObserver((records) => {
        // Nos propres insertions ne relancent rien.
        // Seuls nos propres ajouts/retraits sont ignorés ; un changement de texte d'OrthoADVANCE relance la vérification.
        const ours = (r) => r.type === 'childList' && (r.addedNodes.length + r.removedNodes.length) > 0
          && [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeType === 1 && n.hasAttribute?.('data-lumod-copy'));
        if (records.every(ours)) return;
        schedule();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      window.addEventListener('hashchange', schedule);
      window.addEventListener('popstate', schedule);
    }
    ensure();
  }

  let pending;
  chrome.storage.onChanged.addListener((changes, area) => {
    // Réglages synchronisés (sync) ou propres au poste (local, « device.… »).
    if ((area === 'local' || area === 'sync') && (changes.core || changes['device.core'] || changes['mod.patient-copy'])) { clearTimeout(pending); pending = setTimeout(apply, 50); }
  });
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'lumod:refresh') { clearTimeout(pending); pending = setTimeout(apply, 50); }
    return false;
  });
  if (location.protocol === 'https:') apply();
})();
