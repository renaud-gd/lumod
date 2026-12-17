/*!
 * Lumod — module « Fiche appelant » : service worker (rappel VoIP, test du rappel, création de dossier, correspondant, contact).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Appelés uniquement si Lumod et le module sont actifs et config.txt suffisant (voir core/runtime.js),
// et uniquement depuis la page prévue : appel → lookup.html, test du rappel → options.html.
import { sendCallback, buildCreateUrl, buildContactUrl } from './oa.js';
import '../../vendor/libphonenumber-max.js'; // avant core/phone.js : numéros de tous les pays
import '../../core/phone.js';
import { VALIDATORS, hostOf } from '../../core/config.js';
import { routeCall, rememberFicheTab, isCallUrl } from './tabs.js';
import { createLogger } from '../../core/log.js';
import { OFFICIAL_HOSTS, LEGACY_HOSTS } from './hosts.js';

const PHONE_RE = /^\+\d{8,15}$/;
const POSTE_RE = /^[0-9+*#]{1,20}$/;
/** Numéro → instant du dernier rappel (mémoire du service worker, jamais stockée). */
const recentCallbacks = new Map();
export const DEDUP_MS = 3000;

/** Rappel VoIP : une fois par appel, anti-doublon 3 s, délai 5 s, sans nouvel essai, jamais sans poste. */
export async function notifyOa(phone, settings, config, now = Date.now()) {
  if (!PHONE_RE.test(phone || '')) return { sent: false, reason: 'number' };
  if (!settings.notifyOa || !POSTE_RE.test(settings.internalNumber || '')) return { sent: false, reason: 'disabled' };
  const template = config.values.oa_callback_url;
  if (!template) return { sent: false, reason: 'config' };
  if (now - (recentCallbacks.get(phone) || 0) < DEDUP_MS) return { sent: false, reason: 'duplicate' };
  recentCallbacks.set(phone, now);
  for (const [k, t] of recentCallbacks) if (now - t > 60000) recentCallbacks.delete(k);
  return { sent: true, ...(await sendCallback(template, phone, settings.internalNumber)) };
}

/** Bouton « Tester le rappel » : envoie vraiment la requête et rend la réponse brute (à l'écran seulement). */
export async function testCallback(phone, settings, config) {
  if (!PHONE_RE.test(phone || '')) return { sent: false, reason: 'number' };
  if (!POSTE_RE.test(settings.internalNumber || '')) return { sent: false, reason: 'poste' };
  const template = config.values.oa_callback_url;
  if (!template) return { sent: false, reason: 'config' };
  return { sent: true, ...(await sendCallback(template, phone, settings.internalNumber, { withBody: true })) };
}

/**
 * Exécutée DANS la page de création d'OA (fonction autonome, sérialisée par chrome.scripting).
 * Attend le formulaire, trouve le champ dont le libellé est label (en minuscules). Champ avec choix du pays
 * (« BE ») : choisit le pays du numéro (region) puis inscrit la forme nationale ; pays absent de la liste ou
 * champ simple : inscrit la forme internationale. Place ensuite le curseur sur focusId. Ne lit aucune donnée.
 */
function fillPhone({ national, intl, region }, label, focusId) {
  const started = Date.now();
  const fire = (el, ...types) => types.forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
  const timer = setInterval(() => {
    if (Date.now() - started > 20000) return clearInterval(timer);
    const lbl = [...document.querySelectorAll('label.control-label')].find((l) => l.textContent.trim().toLowerCase() === label);
    const input = lbl?.closest('.form-group')?.querySelector('input[type="text"]');
    if (!input) return;
    clearInterval(timer);
    const select = input.closest('agitools-widget-phone')?.querySelector('select');
    const option = select && region ? [...select.options].find((o) => o.value.trim().toUpperCase() === region) : null;
    const write = (value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      fire(input, 'input', 'change');
      document.getElementById(focusId)?.focus();
    };
    if (!option || !national) return write(intl);
    if (select.value !== option.value) {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, option.value);
      fire(select, 'change');
    }
    setTimeout(() => write(national), 200); // le composant d'OA met à jour son pays avant de recevoir le numéro
  }, 150);
}

export const CREATE_KINDS = ['patient', 'correspondant', 'contact'];

/**
 * Où inscrire le numéro : patient → « Tél. Domicile » si fixe, sinon « Portable » ; correspondant → « Tél. Travail »
 * si fixe, sinon « Portable » ; contact → toujours « Tél. travail » (pas de champ portable), avec l'indicatif
 * comme le demande OA. 3.5.0 : patient et correspondant → pays du numéro choisi automatiquement dans le champ.
 */
export function createTarget(kind, phone) {
  const P = globalThis.LumodPhone;
  const fixed = P.describe(phone).kind === 'fixed';
  const number = { national: P.nationalDigits(phone), intl: phone, region: P.regionOf(phone) };
  if (kind === 'contact') return { label: 'tél. travail', number: { national: null, intl: phone, region: null }, focus: 'title-fr' };
  if (kind === 'correspondant') return { label: fixed ? 'tél. travail' : 'portable', number, focus: 'firstname' };
  return { label: fixed ? 'tél. domicile' : 'portable', number, focus: 'firstname' };
}

/** « Créer un dossier / un correspondant / un contact » : ouvre la page de création d'OA et inscrit le numéro. */
export async function createRecord({ phone, newTab, kind = 'patient' }, { front, base }, senderTab) {
  if (!CREATE_KINDS.includes(kind) || !PHONE_RE.test(phone || '')) throw new Error('paramètres invalides');
  const origin = VALIDATORS.oaOrigin(kind === 'contact' ? base : front);
  if (!origin.ok) throw new Error('paramètres invalides');
  const { label, number, focus } = createTarget(kind, phone);
  const url = kind === 'contact' ? buildContactUrl(origin.value) : buildCreateUrl(origin.value, kind);
  const tab = newTab || !senderTab?.id ? await chrome.tabs.create({ url }) : await chrome.tabs.update(senderTab.id, { url });
  const onUpdated = (tabId, info, t) => {
    if (tabId !== tab.id || info.status !== 'complete' || !t.url?.startsWith(origin.value)) return;
    chrome.tabs.onUpdated.removeListener(onUpdated);
    chrome.scripting.executeScript({ target: { tabId }, func: fillPhone, args: [number, label, focus] }).catch(() => {});
  };
  chrome.tabs.onUpdated.addListener(onUpdated);
  setTimeout(() => chrome.tabs.onUpdated.removeListener(onUpdated), 60000);
}

/* ───────────── 3.6.0 : bandeau « Rendez-vous aujourd'hui » ───────────── */

/**
 * Petit bandeau discret (couleurs de Lumod) en bas à droite de la fiche d'OA : « Rendez-vous aujourd'hui à 14:30 ·
 * dans 20 min », remis à jour toutes les 30 s. Retiré à la fermeture ou dès qu'on quitte le dossier. Ne lit rien.
 */
function todayBanner({ id, at, title, close, locale }) {
  document.querySelectorAll('[data-lumod-today]').forEach((n) => n.remove());
  const rel = () => {
    const min = Math.round((at - Date.now()) / 60000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
    return min === 0 ? rtf.format(0, 'second') : Math.abs(min) < 90 ? rtf.format(min, 'minute') : rtf.format(Math.round(min / 60), 'hour');
  };
  const host = document.createElement('div');
  host.setAttribute('data-lumod-today', '');
  host.setAttribute('role', 'status');
  host.style.setProperty('--ff', getComputedStyle(document.body).fontFamily || 'Arial, sans-serif');
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
:host{all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483000}
.b{display:flex;align-items:center;gap:10px;box-sizing:border-box;max-width:420px;padding:10px 8px 10px 12px;border-radius:10px;
  background:#fff;color:#13242b;border:1px solid #cfe3e8;border-left:4px solid #0f798c;box-shadow:0 4px 16px rgba(11,100,117,.14);
  font:14px/1.35 var(--ff);animation:in .25s ease-out}
svg{flex:none;width:18px;height:18px}
.t{font-weight:600}.r{color:#0b6475}
button{all:unset;cursor:pointer;flex:none;width:26px;height:26px;border-radius:6px;text-align:center;line-height:26px;color:#56666c;font:18px/26px var(--ff)}
button:hover{background:#e3f1f4;color:#0b6475}button:focus-visible{outline:2px solid #0f798c}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){.b{animation:none}}
@media print{:host{display:none}}`;
  const box = document.createElement('div');
  box.className = 'b';
  const NS = 'http://www.w3.org/2000/svg';
  const ico = document.createElementNS(NS, 'svg');
  ico.setAttribute('viewBox', '0 0 24 24');
  ico.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('fill', '#0f798c');
  path.setAttribute('d', 'M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zM5 9v10h14V9H5zm2 2h4v4H7v-4z');
  ico.append(path);
  const text = document.createElement('span');
  const strong = document.createElement('span');
  strong.className = 't';
  strong.textContent = title;
  const when = document.createElement('span');
  when.className = 'r';
  text.append(strong, when);
  const x = document.createElement('button');
  x.type = 'button';
  x.textContent = '×';
  x.title = close;
  x.setAttribute('aria-label', close);
  box.append(ico, text, x);
  root.append(style, box);
  const update = () => {
    if (at) when.textContent = ` · ${rel()}`;
    host.setAttribute('aria-label', strong.textContent + when.textContent);
  };
  const timer = setInterval(update, 30000);
  const remove = () => {
    clearInterval(timer);
    window.removeEventListener('hashchange', check);
    window.removeEventListener('popstate', check);
    host.remove();
  };
  // L'application d'OA change d'écran sans recharger la page : bandeau retiré dès qu'on quitte ce dossier.
  const check = () => { if (!new RegExp(`/users/${id}(?:\\D|$)`).test(location.href)) remove(); };
  window.addEventListener('hashchange', check);
  window.addEventListener('popstate', check);
  x.addEventListener('click', remove);
  update();
  document.documentElement.append(host);
}

/** Fiches annoncées par la page de l'appelant : « hôte|identifiant » → bandeau (mémoire seulement, 60 s). */
const pendingToday = new Map();
const TODAY_TTL_MS = 60000;
const profileKey = (url) => {
  try {
    const u = new URL(url);
    const id = /\/users\/(\d+)(?:\D|$)/.exec(u.pathname + u.hash)?.[1];
    return u.protocol === 'https:' && id ? `${u.hostname.toLowerCase()}|${id}` : null;
  } catch {
    return null;
  }
};

function showTodayWhenLoaded(tabId, info, tab) {
  if (!pendingToday.size || info.status !== 'complete') return;
  const key = profileKey(tab.url || '');
  const banner = key && pendingToday.get(key);
  if (!banner) return;
  pendingToday.delete(key);
  if (Date.now() - banner.since > TODAY_TTL_MS) return;
  chrome.scripting.executeScript({ target: { tabId }, func: todayBanner, args: [banner.args] }).catch(() => {});
}

/** Vérifie l'annonce de la page de l'appelant : fiche d'un hôte OA configuré, textes courts, heure plausible. */
export function todayRequest(msg, hosts) {
  const key = profileKey(msg.url);
  if (!key || !hosts.includes(key.split('|')[0])) return null;
  const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!str(msg.title, 120) || !str(msg.close, 60) || !/^[a-z]{2}-[A-Z]{2}$/.test(msg.locale || '')) return null;
  const at = msg.at === null ? null : Number(msg.at);
  if (at !== null && !(Number.isFinite(at) && Math.abs(at - Date.now()) < 86400000)) return null;
  return { key, args: { id: key.split('|')[1], at, title: msg.title, close: msg.close, locale: msg.locale } };
}

/* ───────────── Onglet « fiche » unique (réutilisé à chaque appel) ───────────── */

const LINK_HOSTS = [...OFFICIAL_HOSTS, ...LEGACY_HOSTS];
const log = createLogger('onglet');
const routing = new Map(); // onglet → routage en cours (une seule décision par onglet)
let queue = Promise.resolve(); // appels traités l'un après l'autre (deux appels rapprochés)

function route(tab, ctxPromise) {
  if (routing.has(tab.id)) return routing.get(tab.id);
  const p = queue = queue.then(async () => {
    const ctx = await ctxPromise();
    if (!ctx) return { run: true };
    return routeCall(tab, { settings: ctx.settings, hosts: ctx.config.hosts, linkHosts: LINK_HOSTS });
  }).catch((e) => { log.warn('routage impossible', e?.message || e); return { run: true }; });
  routing.set(tab.id, p);
  setTimeout(() => routing.delete(tab.id), 30000);
  return p;
}

/**
 * Écouteurs du service worker (enregistrés au démarrage) : réaction dès la création de l'onglet du softphone,
 * avant même le chargement de la page (adresse déjà connue grâce à l'accès déclaré à appelant.lumod).
 */
export function backgroundStart({ activeContext }) {
  const early = (tab) => {
    const url = tab.pendingUrl || tab.url || '';
    if (tab.id !== undefined && isCallUrl(url, LINK_HOSTS)) route(tab, activeContext);
  };
  chrome.tabs.onCreated.addListener(early);
  chrome.tabs.onUpdated.addListener(showTodayWhenLoaded);
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => { if (info.url && !routing.has(tabId)) early(tab); });
}

const LOOKUP = 'page:modules/caller-file/lookup.html';
const OPTIONS = 'page:pages/options.html';

export const messages = {
  /** La page de recherche demande (par sécurité) où afficher l'appel ; réponse partagée avec la réaction précoce. */
  'route-call': {
    from: LOOKUP,
    handle: async (_msg, { sender, settings, config }) => (sender.tab ? route(sender.tab, async () => ({ settings, config })) : { run: true }),
  },
  /** La fiche a été ouverte dans un nouvel onglet : il devient l'onglet « fiche ». */
  'fiche-tab': {
    from: LOOKUP,
    handle: async (msg) => {
      const tab = Number.isInteger(msg.tabId) ? await chrome.tabs.get(msg.tabId).catch(() => null) : null;
      if (tab) await rememberFicheTab(tab);
      return { ok: !!tab };
    },
  },
  /** 3.6.0 : dossier avec un RDV aujourd'hui ouvert depuis la page de l'appelant → bandeau sur sa fiche. */
  'today-banner': {
    from: LOOKUP,
    handle: async (msg, { config }) => {
      const hosts = [...new Set([...config.hosts.map((x) => x.host), ...(config.values.oa_front_url || []).map(hostOf)])];
      const req = todayRequest(msg, hosts);
      if (!req) return { ok: false };
      pendingToday.set(req.key, { args: req.args, since: Date.now() });
      setTimeout(() => pendingToday.delete(req.key), TODAY_TTL_MS);
      return { ok: true };
    },
  },
  'notify-oa': {
    from: LOOKUP,
    handle: (msg, { settings, config }) => notifyOa(msg.phone, settings, config).catch(() => ({ sent: false, reason: 'error' })),
  },
  'test-callback': {
    from: OPTIONS,
    handle: (msg, { settings, config }) => testCallback(msg.phone, settings, config).catch(() => ({ sent: false, reason: 'error' })),
  },
  'create-dossier': {
    from: LOOKUP,
    handle: async (msg, { config, sender }) => {
      const front = config.values.oa_front_url?.[0];
      if (msg.kind !== 'contact' && !front) return { ok: false, error: 'front' };
      try {
        await createRecord(msg, { front, base: config.values.oa_url?.[0] }, sender.tab);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: String(e) };
      }
    },
  },
};
