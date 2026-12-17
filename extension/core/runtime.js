/*!
 * Lumod — moteur du service worker : configuration, activation des modules, liens, messages, raccourcis.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Rôle : appliquer l'état voulu (interrupteurs + config.txt) à Chrome.
//  - scripts de contenu : enregistrés seulement pour les modules actifs, et seulement sur les hôtes
//    OrthoADVANCE configurés dans config.txt (aucun script ailleurs) ; au rechargement de la configuration,
//    les onglets déjà ouverts sont mis à jour (script injecté, ou arrêté s'il n'a plus lieu d'agir) ;
//  - règles de lien : toujours installées, la page du module explique s'il est désactivé ;
//  - messages : transmis seulement aux modules actifs, depuis l'expéditeur déclaré ;
//  - icône : normale, grisée (Lumod désactivé) ou avec pastille (configuration attendue).
import { MODULES } from './registry.js';
import { KEYS, OA_MATCH, CONFIG_FILE, version } from './constants.js';
import { loadConfig, isConfiguredOaUrl, hostPatterns, hostRole, HOST_KEYS } from './config.js';
import { runDiagnostic } from './diagnostic.js';
import { store, session, ensureMigrated, getState, setCore, setModule, getConfigText, setConfigText, clearConfigText } from './storage.js';
import { buildLinkRules } from './links.js';
import { moduleStatus, iconState, iconPaths } from './status.js';
import { createLogger, initLogger } from './log.js';
import { t } from './i18n.js';

const log = createLogger('core');
const CS_PREFIX = 'lumod:';

export function createRuntime(modules = MODULES) {
  let config = null;
  let ready = null;
  let syncing = Promise.resolve();

  async function refreshConfig() {
    config = await loadConfig(modules);
    // Cache de session : l'état et la liste des hôtes validés, rien d'autre.
    await session.set(KEYS.configCache, { state: config.state, source: config.source, readAt: config.readAt, hosts: config.hosts.map((x) => x.host) }).catch(() => {});
    log.debug('configuration', config.state, config.problems);
    return config;
  }

  async function snapshot() {
    const state = await getState(modules);
    if (!config) await refreshConfig();
    return { state, config, status: moduleStatus(state, config, modules) };
  }

  async function syncContentScripts(status) {
    const desired = [];
    for (const m of modules) {
      if (!status[m.id].active) continue;
      for (const cs of m.contentScripts || []) {
        const matches = cs.matches === 'oa-hosts' ? hostPatterns(config?.hosts) : cs.matches;
        if (!matches.length) continue;
        desired.push({ id: `${CS_PREFIX}${m.id}:${cs.id}`, js: cs.js, matches, allFrames: cs.allFrames === true, runAt: cs.runAt || 'document_idle', persistAcrossSessions: true });
      }
    }
    const current = (await chrome.scripting.getRegisteredContentScripts()).filter((c) => c.id.startsWith(CS_PREFIX));
    const same = (a, b) => JSON.stringify([a.js, a.matches, a.allFrames, a.runAt]) === JSON.stringify([b.js, b.matches, b.allFrames, b.runAt]);
    const stale = current.filter((c) => !desired.some((d) => d.id === c.id && same(c, d))).map((c) => c.id);
    if (stale.length) await chrome.scripting.unregisterContentScripts({ ids: stale });
    const missing = desired.filter((d) => !current.some((c) => c.id === d.id && same(c, d)));
    if (missing.length) await chrome.scripting.registerContentScripts(missing);
    return desired;
  }

  /**
   * Onglets déjà ouverts : les scripts en place relisent leur état (et s'arrêtent si le module ou l'hôte n'est
   * plus actif) ; sur les hôtes configurés, les scripts des modules actifs sont injectés s'ils n'y sont pas encore
   * (chaque script ignore une seconde injection).
   */
  async function refreshOpenTabs(desired) {
    let tabs = [];
    try { tabs = await chrome.tabs.query({ url: OA_MATCH }); } catch { return; }
    for (const tab of tabs) {
      if (tab.id === undefined || !tab.url) continue;
      if (isConfiguredOaUrl(tab.url, config?.hosts)) {
        for (const d of desired) {
          await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: d.allFrames }, files: d.js }).catch(() => {});
        }
      }
      chrome.tabs.sendMessage(tab.id, { type: 'lumod:refresh' }).catch(() => {});
    }
  }

  async function syncLinkRules() {
    const desired = buildLinkRules(modules, chrome.runtime.id);
    const current = await chrome.declarativeNetRequest.getDynamicRules();
    const key = (rules) => JSON.stringify([...rules].sort((a, b) => a.id - b.id).map((r) => [r.id, r.condition.regexFilter, r.action.redirect?.regexSubstitution]));
    if (key(current) === key(desired)) return;
    // Retire aussi les règles d'une ancienne version (dont la règle n° 1 de Fiche appelant 1.x).
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: current.map((r) => r.id), addRules: desired });
  }

  async function syncIcon(state, status) {
    const kind = iconState(state, status);
    await chrome.action.setIcon({ path: iconPaths(kind) }).catch(() => {});
    const title = kind === 'off' ? t('action_title_off') : kind === 'notice' ? t('action_title_notice') : t('extName');
    await chrome.action.setTitle({ title }).catch(() => {});
  }

  /** Applique l'état courant (sérialisé : jamais deux synchronisations en même temps). */
  function sync({ refreshTabs = false } = {}) {
    syncing = syncing.then(async () => {
      const { state, status } = await snapshot();
      const [desired] = await Promise.all([
        syncContentScripts(status).catch((e) => { log.error('scripts de contenu', e); return []; }),
        syncLinkRules().catch((e) => log.error('règles de lien', e)),
        syncIcon(state, status),
      ]);
      if (refreshTabs) await refreshOpenTabs(desired || []);
    });
    return syncing;
  }

  function boot({ refreshTabs = false } = {}) {
    ready ??= (async () => {
      await initLogger();
      await ensureMigrated().catch((e) => log.error('migration', e));
      await refreshConfig();
      await sync();
    })();
    // Installation ou mise à jour : les onglets OrthoADVANCE déjà ouverts reçoivent les nouveaux scripts.
    if (refreshTabs) ready = ready.then(() => sync({ refreshTabs: true }));
    return ready;
  }

  /* ───────────── Messages ───────────── */

  const pageUrl = (path) => chrome.runtime.getURL(path);
  const isExtensionPage = (sender) => typeof sender.url === 'string' && sender.url.startsWith(pageUrl(''));
  // Script de page : seulement depuis un hôte OrthoADVANCE configuré (source unique : core/config.js).
  const isOaContent = (sender) => !!sender.tab && isConfiguredOaUrl(sender.url, config?.hosts);
  const senderOk = (from, sender) => (from === 'content' ? isOaContent(sender) : isExtensionPage(sender) && sender.url.startsWith(pageUrl(from.slice(5))));

  const CORE = {
    async status() {
      const { state, config: cfg, status } = await snapshot();
      const all = await store.get(KEYS.legacy);
      return { core: state.core, modules: state.modules, status, config: cfg, legacy: all[KEYS.legacy] || {} };
    },
    async 'reload-config'() {
      await refreshConfig();
      await sync({ refreshTabs: true });
      return CORE.status();
    },
    /**
     * Enregistre les adresses du cabinet dans Chrome (texte au format config.txt, déjà vérifié par l'éditeur ;
     * revérifié à la lecture comme config.txt), puis les applique partout. Synchronisées entre les postes.
     */
    async 'save-config'(msg) {
      if (typeof msg.text !== 'string' || !msg.text.trim()) return { ok: false, reason: 'empty' };
      try {
        await setConfigText(msg.text);
      } catch (e) {
        return { ok: false, reason: e?.message === 'tooLong' ? 'tooLong' : 'storage' };
      }
      return { ok: true, ...(await CORE['reload-config']()) };
    },
    /** Retire les adresses enregistrées dans Chrome (config.txt, s'il existe, reprend la main). */
    async 'clear-config'() {
      await clearConfigText().catch(() => {});
      return { ok: true, ...(await CORE['reload-config']()) };
    },
    /** Texte des adresses en vigueur, pour pré-remplir l'éditeur : { source, text }. */
    async 'config-text'() {
      const stored = await getConfigText();
      if (stored !== null) return { source: 'chrome', text: stored };
      const file = await fetch(chrome.runtime.getURL(CONFIG_FILE), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
      return { source: file === null ? null : 'file', text: file };
    },
    /**
     * Diagnostic anonymisé (sur clic seulement) : onglet donné, sinon le dernier onglet OrthoADVANCE configuré utilisé.
     * Le texte est rendu à la page de Lumod, qui le copie dans le presse-papiers ; il n'est envoyé nulle part.
     */
    async diagnostic(msg) {
      let tab = null;
      if (Number.isInteger(msg.tabId)) tab = await chrome.tabs.get(msg.tabId).catch(() => null);
      if (!tab) {
        const tabs = (await chrome.tabs.query({ url: OA_MATCH }).catch(() => [])).filter((x) => isConfiguredOaUrl(x.url, config?.hosts));
        tab = tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0] || null;
      }
      if (!tab || !isConfiguredOaUrl(tab.url, config?.hosts)) return { ok: false, reason: 'noTab' };
      const hostCounts = Object.fromEntries(HOST_KEYS.map((k) => [k.key, (config.entries || []).filter((e) => e.key === k.key && e.status === 'valid').length]));
      try {
        return { ok: true, text: await runDiagnostic(tab, { version: version(), role: hostRole(tab.url, config.hosts), hostCounts }) };
      } catch {
        return { ok: false, reason: 'error' };
      }
    },
    async 'set-enabled'(msg) {
      if (msg.module === undefined) await setCore({ enabled: msg.enabled === true });
      else {
        const m = modules.find((x) => x.id === msg.module);
        if (!m) return { ok: false, reason: 'unknownModule' };
        await setModule(m, { enabled: msg.enabled === true });
      }
      await sync({ refreshTabs: true });
      return CORE.status();
    },
  };

  async function route(msg, sender) {
    await boot();
    const [scope, action] = msg.type.split(':');
    if (scope === 'core') {
      if (!isExtensionPage(sender) || !CORE[action]) return { ok: false, reason: 'refused' };
      return CORE[action](msg);
    }
    const mod = modules.find((m) => m.id === scope);
    const handler = mod?.messages?.[action];
    if (!handler || !senderOk(handler.from, sender)) return { ok: false, reason: 'refused' };
    const { state, config: cfg, status } = await snapshot();
    if (!status[mod.id].active) return { ok: false, reason: 'inactive', status: status[mod.id] };
    return handler.handle(msg, { sender, config: cfg, settings: state.modules[mod.id], core: state.core, module: mod });
  }

  /** Écouteurs enregistrés immédiatement (obligatoire pour un service worker MV3). */
  function start() {
    chrome.runtime.onInstalled.addListener(async (details) => {
      await boot({ refreshTabs: true });
      // Première installation sans adresses : la page de configuration s'ouvre. Avec des adresses (déjà
      // synchronisées depuis un autre poste, ou config.txt), rien n'est demandé. La synchronisation de Chrome
      // pouvant arriver quelques secondes après l'installation, on attend un peu avant de conclure.
      if (details?.reason !== 'install') return;
      const missing = (c) => c?.state === 'missing' || c?.state === 'empty';
      if (!missing((await snapshot()).config)) return;
      await new Promise((r) => setTimeout(r, 8000));
      if (missing(await refreshConfig())) chrome.tabs.create({ url: chrome.runtime.getURL('pages/options.html#general') }).catch(() => {});
      else sync({ refreshTabs: true });
    });
    chrome.runtime.onStartup.addListener(() => { boot(); });
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (sender.id !== chrome.runtime.id || typeof msg?.type !== 'string' || !msg.type.includes(':')) return false;
      route(msg, sender).then(sendResponse, (e) => { log.error('message', msg.type, e); sendResponse({ ok: false, reason: 'error' }); });
      return true;
    });
    chrome.commands.onCommand.addListener(async (command, tab) => {
      await boot();
      const mod = modules.find((m) => (m.commands || []).some((c) => c.id === command));
      if (!mod) return;
      const { state, config: cfg, status } = await snapshot();
      if (!status[mod.id].active) return;
      const cmd = mod.commands.find((c) => c.id === command);
      await cmd.onCommand(tab, { config: cfg, settings: state.modules[mod.id], core: state.core, module: mod });
    });
    store.onChanged(async (changes) => {
      // Adresses du cabinet modifiées (ici ou sur un autre poste, par la synchronisation Chrome) : relecture.
      if (changes[KEYS.configText]) { await boot(); await refreshConfig(); sync({ refreshTabs: true }); return; }
      if (Object.keys(changes).some((k) => k === KEYS.core || k.startsWith('mod.'))) sync({ refreshTabs: true });
    });
    // Écouteurs propres aux modules (enregistrés tout de suite, comme l'exige un service worker MV3).
    for (const m of modules) {
      m.backgroundStart?.({
        /** Réglages et configuration du module s'il est actif, sinon null. */
        activeContext: async () => {
          await boot();
          const { state, config: cfg, status } = await snapshot();
          return status[m.id].active ? { settings: state.modules[m.id], config: cfg, core: state.core } : null;
        },
      });
    }
    boot();
  }

  return { start, boot, sync, refreshConfig, snapshot };
}

