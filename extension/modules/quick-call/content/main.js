/*!
 * Lumod — Appel rapide, script de page : démarrage, réglages en direct, raccourci clavier.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Enregistré uniquement pour les hôtes OrthoADVANCE configurés (toutes les frames), et seulement si Lumod et
// le module sont actifs. Le service worker revérifie l'hôte à chaque demande : si le module est éteint ou
// l'hôte retiré de config.txt pendant que la page est ouverte, les boutons disparaissent.
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.started) return;
  QC.started = true;
  const P = globalThis.LumodPhone;

  async function main() {
    if (location.protocol !== 'https:') return;
    let engine = null;
    let announced = false;

    let applied = null; // réglages déjà appliqués (aucun redessin si rien n'a changé pour ce module)
    const apply = async () => {
      const settings = await QC.fetchSettings();
      QC.settings = settings;
      if (!settings) {
        engine?.stop();
        applied = null;
        return;
      }
      const key = JSON.stringify(settings);
      if (key === applied && engine?.running) return;
      applied = key;
      if (settings.debug && !announced && window === window.top) {
        announced = true;
        console.info(`Lumod — Appel rapide v${chrome.runtime.getManifest().version}`);
      }
      engine ??= new QC.Engine(settings);
      engine.applySettings(settings);
      engine.start();
    };

    let pending;
    chrome.storage.onChanged.addListener((changes, area) => {
      // Réglages synchronisés (sync) ou propres au poste (local, « device.… »).
      if ((area !== 'local' && area !== 'sync') || !(changes.core || changes['device.core'] || changes['mod.quick-call'])) return;
      clearTimeout(pending);
      pending = setTimeout(apply, 50);
    });

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'quick-call:call-selection') {
        if (!QC.settings) return false;
        const sel = window.getSelection();
        const text = sel?.toString().trim() ?? '';
        if (!text) return false;
        const m = P.findAll(text)[0];
        if (!m) {
          QC.toast(QC.t('mod_quickCall_selectionInvalid'));
        } else {
          const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : new DOMRect(window.innerWidth / 2, 80, 0, 0);
          QC.log('raccourci', P.format(m.e164));
          void QC.activate(m.e164, QC.settings, false, () => rect);
        }
        sendResponse({ handled: true });
        return false;
      }
      if (msg?.type === 'quick-call:notify' && typeof msg.key === 'string' && window === window.top) QC.toast(QC.t(msg.key));
      // Configuration rechargée ou interrupteur changé : relit l'état (s'arrête si le module n'a plus lieu d'agir ici).
      if (msg?.type === 'lumod:refresh') { clearTimeout(pending); pending = setTimeout(apply, 50); }
      return false;
    });

    await apply();
  }

  void main();
})();
