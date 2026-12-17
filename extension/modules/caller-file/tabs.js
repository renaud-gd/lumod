/*!
 * Lumod — Fiche appelant : un seul onglet « fiche » réutilisé à chaque appel, remis au premier plan, jamais de fenêtre en plus.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le softphone fait ouvrir le lien appelant.lumod par le système : Chrome crée un onglet (dans la dernière
// fenêtre active, ou dans une nouvelle fenêtre). Lumod réagit dès la création de cet onglet (son adresse est
// déjà connue, avant tout chargement), et la page de recherche le redemande au démarrage par sécurité :
//  - onglet « fiche » mémorisé utilisable → l'appel s'y charge, il passe au premier plan, l'onglet du
//    softphone est fermé ;
//  - sinon → l'onglet du softphone rejoint la fenêtre de travail (s'il est ailleurs), passe au premier plan et
//    devient l'onglet « fiche ».
// Mémoire : identifiants d'onglet et de fenêtre dans chrome.storage.session (jamais de contenu patient).
// Seuls des onglets ouverts par Lumod sont réutilisés ; la dernière fenêtre de Chrome n'est jamais fermée.
import { isConfiguredOaUrl } from '../../core/config.js';
import { OA_MATCH } from '../../core/constants.js';
import { createLogger } from '../../core/log.js';

const log = createLogger('onglet');
const MEMO = 'caller-file.ficheTab';
/** Délai maximal pour que l'onglet réutilisé affiche l'appel (sinon : boîte « Quitter la page ? », navigation refusée). */
const CONFIRM_MS = 2000;
const CONFIRM_STEP_MS = 50;

const lookupBase = () => chrome.runtime.getURL('modules/caller-file/lookup.html');

/** Adresse de la page de recherche pour un onglet du softphone (lien appelant.lumod ou page déjà redirigée). */
export function lookupUrlFor(rawUrl, linkHosts) {
  try {
    const u = new URL(rawUrl);
    if (rawUrl.startsWith(lookupBase())) return rawUrl;
    if (/^https?:$/.test(u.protocol) && linkHosts.includes(u.hostname.toLowerCase())) return `${lookupBase()}${u.search || '?'}`;
  } catch { /* adresse illisible */ }
  return null;
}

/** Vrai pour un appel du softphone (pas une recherche manuelle depuis le popup). */
export function isCallUrl(rawUrl, linkHosts) {
  const url = lookupUrlFor(rawUrl, linkHosts);
  if (!url) return false;
  try { return new URL(url).searchParams.get('manual') !== '1'; } catch { return false; }
}

/**
 * Adresse d'un onglet. Sans la permission « tabs », Chrome ne donne pas l'adresse des pages de l'extension
 * elle-même (tab.url vide) : on la demande alors à chrome.runtime.getContexts (pages de Lumod ouvertes dans
 * des onglets). Aucune permission supplémentaire.
 */
async function tabUrl(tab) {
  if (!tab) return '';
  if (tab.url || tab.pendingUrl) return tab.pendingUrl || tab.url;
  try {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ['TAB'], tabIds: [tab.id] });
    return ctx[0]?.documentUrl || '';
  } catch {
    return '';
  }
}

/** Adresse effectivement affichée (document chargé), pour confirmer qu'une navigation a abouti. */
async function shownUrl(tab) {
  if (!tab) return '';
  if (tab.url) return tab.url;
  try {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ['TAB'], tabIds: [tab.id] });
    return ctx[0]?.documentUrl || '';
  } catch {
    return '';
  }
}

const getMemo = async () => (await chrome.storage.session.get(MEMO))[MEMO] || null;
const setMemo = (tab) => chrome.storage.session.set({ [MEMO]: { tabId: tab.id, windowId: tab.windowId } });
const safe = (p) => p.catch(() => null);

/** Fenêtre normale, ouverte, du même profil (navigation privée exclue sauf si l'onglet de départ y est). */
async function usableWindow(id, incognito) {
  const w = id === undefined ? null : await safe(chrome.windows.get(id));
  return w && w.type === 'normal' && w.incognito === incognito ? w : null;
}

/**
 * Fenêtre cible : (1) celle de l'onglet « fiche » mémorisé ; (2) la fenêtre normale contenant l'onglet
 * OrthoADVANCE utilisé en dernier ; (3) la dernière fenêtre normale active ; sinon celle de l'onglet de départ.
 * Une fenêtre qui ne contient que l'onglet de départ (fenêtre ouverte par le softphone) n'est jamais choisie.
 */
async function targetWindow(start, memoTab, hosts) {
  const incognito = !!start.incognito;
  const notOnlyStart = async (w) => {
    if (!w) return null;
    const tabs = await safe(chrome.tabs.query({ windowId: w.id }));
    return tabs && tabs.some((t) => t.id !== start.id) ? w : null;
  };
  if (memoTab) {
    const w = await notOnlyStart(await usableWindow(memoTab.windowId, incognito));
    if (w) return w.id;
  }
  const oaTabs = (await safe(chrome.tabs.query({ url: OA_MATCH })) || [])
    .filter((t) => t.id !== start.id && isConfiguredOaUrl(t.url, hosts))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  for (const t of oaTabs) {
    const w = await notOnlyStart(await usableWindow(t.windowId, incognito));
    if (w) return w.id;
  }
  const normals = (await safe(chrome.windows.getAll({ windowTypes: ['normal'], populate: true })) || [])
    .filter((w) => w.incognito === incognito && w.tabs.some((t) => t.id !== start.id));
  const focused = normals.find((w) => w.focused);
  if (focused) return focused.id;
  if (normals.length) {
    // Dernière fenêtre active : celle dont un onglet a été utilisé le plus récemment.
    const last = (w) => Math.max(0, ...w.tabs.filter((t) => t.id !== start.id).map((t) => t.lastAccessed || 0));
    return normals.sort((a, b) => last(b) - last(a))[0].id;
  }
  return start.windowId;
}

/** Met la fenêtre au premier plan (restaurée si réduite) ; si le système refuse, la fait clignoter. */
export async function focusWindow(windowId) {
  const w = await safe(chrome.windows.get(windowId));
  if (!w) return;
  await safe(chrome.windows.update(windowId, { focused: true, ...(w.state === 'minimized' ? { state: 'normal' } : {}) }));
  const after = await safe(chrome.windows.get(windowId));
  if (after && !after.focused) await safe(chrome.windows.update(windowId, { drawAttention: true }));
}

/** Ferme l'onglet de départ (ou sa fenêtre vide), sans jamais fermer la dernière fenêtre de Chrome. */
async function closeStart(start, keepWindowId) {
  const tabs = await safe(chrome.tabs.query({ windowId: start.windowId })) || [];
  const windows = await safe(chrome.windows.getAll()) || [];
  if (tabs.length <= 1 && start.windowId !== keepWindowId && windows.length > 1) await safe(chrome.windows.remove(start.windowId));
  else await safe(chrome.tabs.remove(start.id));
}

/** Vrai quand l'onglet affiche effectivement la page de recherche de cet appel (adresse validée, pas seulement demandée). */
async function confirmShown(tabId, url) {
  const want = new URL(url);
  const deadline = Date.now() + CONFIRM_MS;
  for (;;) {
    const t = await safe(chrome.tabs.get(tabId));
    if (!t) return false;
    try {
      const u = new URL(await shownUrl(t));
      if (`${u.origin}${u.pathname}` === `${want.origin}${want.pathname}` && u.search === want.search) return true;
    } catch { /* adresse illisible : on attend */ }
    if (Date.now() >= deadline) return false;
    await new Promise((r) => setTimeout(r, CONFIRM_STEP_MS));
  }
}

/** Onglet « fiche » mémorisé encore utilisable : ouvert, sur un hôte configuré ou sur la page de recherche de Lumod. */
async function usableMemo(memo, hosts, startId) {
  if (!memo || memo.tabId === startId) return null;
  const tab = await safe(chrome.tabs.get(memo.tabId));
  if (!tab) return null;
  const url = await tabUrl(tab);
  return isConfiguredOaUrl(url, hosts) || url.startsWith(lookupBase()) ? tab : null;
}

/**
 * Routage d'un appel arrivé dans l'onglet « start ». Retourne { run } : run = false si l'onglet de départ est
 * fermé (l'appel est affiché ailleurs), true s'il doit afficher lui-même la recherche.
 */
export async function routeCall(start, { settings, hosts, linkHosts }) {
  const url = lookupUrlFor(start.url || start.pendingUrl || '', linkHosts);
  if (!url) return { run: true };
  const memo = await getMemo();
  // C'est l'onglet « fiche » lui-même qui charge l'appel (il vient d'être réutilisé) : rien d'autre à faire.
  if (memo?.tabId === start.id) return { run: true };
  const memoTab = await usableMemo(memo, hosts, start.id);
  const winId = await targetWindow(start, memoTab, hosts);
  const front = settings.bringToFront !== false;

  if (settings.reuseTab !== 'new' && memoTab) {
    // 1. charge l'appel dans l'onglet mémorisé ; 2. premier plan ; 3. ferme l'onglet du softphone, mais
    // seulement une fois l'appel réellement affiché dans l'onglet mémorisé.
    await safe(chrome.tabs.update(memoTab.id, { url, ...(front ? { active: true } : {}) }));
    if (front) await focusWindow(memoTab.windowId);
    if (await confirmShown(memoTab.id, url)) {
      await closeStart(start, memoTab.windowId);
      log.debug('appel affiché dans l\'onglet réutilisé');
      return { run: false };
    }
    // Navigation refusée ou en attente (modifications non enregistrées, « Quitter la page ? ») : l'onglet
    // réutilisé est laissé tel quel et l'appel s'affiche dans l'onglet du softphone, ci-dessous. Rien n'est perdu.
    log.debug('onglet réutilisé indisponible : appel affiché dans l\'onglet du softphone');
  }

  // Pas d'onglet réutilisable (ou réglage « nouvel onglet ») : l'onglet de départ rejoint la fenêtre de travail.
  let tab = start;
  if (start.windowId !== winId) {
    const index = memoTab && memoTab.windowId === winId ? memoTab.index + 1 : -1;
    const moved = await safe(chrome.tabs.move(start.id, { windowId: winId, index }));
    if (moved) tab = Array.isArray(moved) ? moved[0] : moved;
    // La fenêtre ouverte par le softphone se ferme d'elle-même quand son dernier onglet la quitte.
  }
  await setMemo({ id: tab.id, windowId: winId });
  // L'onglet doit afficher la page de recherche de Lumod : on l'y envoie directement s'il n'y est pas déjà
  // (sans dépendre du moment où la redirection s'applique, ni envoyer de requête réseau vers le lien).
  const cur = await safe(chrome.tabs.get(tab.id));
  const curUrl = await tabUrl(cur);
  const update = curUrl.startsWith(lookupBase()) ? {} : { url };
  if (front) update.active = true;
  if (Object.keys(update).length) await safe(chrome.tabs.update(tab.id, update));
  if (front) await focusWindow(winId);
  return { run: true };
}

/** Quand la recherche ouvre la fiche dans un nouvel onglet, c'est lui qui devient l'onglet « fiche ». */
export const rememberFicheTab = (tab) => setMemo(tab);
