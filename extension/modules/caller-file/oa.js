/*!
 * Lumod — Fiche appelant : échanges avec OrthoADVANCE (recherche, analyse des résultats, rappel VoIP).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Repris de Fiche appelant 1.6.1. Requêtes avec la session OrthoADVANCE déjà ouverte (credentials:'include'),
// analyse par DOMParser (jamais innerHTML). Les adresses viennent de config.txt, jamais du code.
// Aucune donnée de patient n'est stockée ni journalisée.
import { fillTemplate, hostOf } from '../../core/config.js';

export const SEARCH_TIMEOUT_MS = 8000;
/** Paramètres d'adresse acceptés pour le numéro, par ordre de priorité. */
export const PHONE_PARAMS = ['phone', 'number', 'tel', 'numero', 'caller'];
/** Valeur interne de l'état « dossier ouvert » (icône coche d'OA) ; l'interface affiche le texte traduit. */
export const OPEN_STATE = '__open__';
/** 4.0.0 : états « dossier clos » et « dossier archivé » lus par le moteur rapide (texte traduit à l'affichage). */
export const CLOSED_STATE = '__closed__';
export const ARCHIVED_STATE = '__archived__';
/** 4.0.0 : fiche de parent / tuteur (le numéro appartient au responsable d'un patient). */
export const TUTOR_STATE = '__tutor__';

/** Premier paramètre trouvé parmi PHONE_PARAMS (valeur brute, « + » non encodé = espace). null si aucun. */
export function readPhoneParam(search) {
  const params = new URLSearchParams(search);
  let firstEmpty = null;
  for (const key of PHONE_PARAMS) {
    if (!params.has(key)) continue;
    const v = params.get(key);
    if (v.trim() !== '') return v;
    firstEmpty ??= v;
  }
  return firstEmpty;
}

/* ───────────── Rappel VoIP (arrière-plan) ───────────── */

export const CALLBACK_TIMEOUT_MS = 5000;

/** Adresse du rappel VoIP : modèle de config.txt (oa_callback_url) rempli avec le numéro et le poste. */
export function buildCallbackUrl(template, phone, internalNumber) {
  return fillTemplate(template, { numero: phone, poste: internalNumber });
}

/**
 * Envoie le rappel en arrière-plan : requête GET silencieuse, session OA de l'utilisateur, aucun nouvel essai.
 * Ne lève jamais d'exception. Le corps de la réponse n'est lu que si `withBody` est vrai (bouton « Tester »).
 */
export async function sendCallback(template, phone, internalNumber, { withBody = false, timeoutMs = CALLBACK_TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(buildCallbackUrl(template, phone, internalNumber), {
      method: 'GET', credentials: 'include', cache: 'no-store', redirect: 'follow', signal: ctrl.signal,
    });
    const out = { ok: res.ok, status: res.status };
    if (withBody) out.body = (await res.text()).slice(0, 500);
    else res.body?.cancel().catch(() => {}); // la réponse n'est jamais lue hors du bouton « Tester »
    return out;
  } catch (e) {
    return { ok: false, status: 0, error: e?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────── Recherche OA ───────────── */

const SEARCH_FIELDS = [
  'searchable_title', 'email', 'id_bleu', 'id_archive', 'phone_numbers', 'address_street', 'birthday', 'birthday',
  'birthday-french-1', 'birthday-french-2', 'address_town', 'address_department', 'ctime', 'ctime', 'ctime-french-1',
  'ctime-french-2', 'user_workflow_state', 'odf', 'assistant', 'cabinet', 'user_language', 'num_ss',
  'couverture_secu', 'favorite_payment_way', 'user_statistics_group',
];

/**
 * Adresse de recherche OA (formulaire complet). `query` : un numéro (texte), ou, 3.6.0, des critères
 * { phone, title, birthday } (birthday au format AAAA-MM-JJ). La date de naissance est une plage Du / Au :
 * OA attend la même date deux fois, en AAAA-MM-JJ (birthday) et en JJ/MM/AAAA (birthday-french-1 et -2).
 */
export function buildSearchUrl(base, query = '', minimal = false) {
  const c = typeof query === 'string' ? { phone: query } : query || {};
  const fr = c.birthday ? c.birthday.split('-').reverse().join('/') : '';
  const value = {
    phone_numbers: c.phone || '', searchable_title: c.title || '', birthday: c.birthday || '',
    'birthday-french-1': fr, 'birthday-french-2': fr,
  };
  const q = new URLSearchParams();
  // Les champs « birthday » et « ctime » sont des plages (Du / Au) : OA attend chacun deux fois.
  for (const f of SEARCH_FIELDS) if (!minimal || value[f]) q.append(f, value[f] ?? '');
  q.append('action', 'search');
  return `${base}/users/recherche/;manage_users?${q}`;
}

const foldText = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * 3.6.0 : passages de text à mettre en évidence pour les mots cherchés, sans tenir compte des accents ni des
 * majuscules : highlightRanges('Chloé', ['chloe']) → [[0, 5]]. Plages [début, fin[ triées et fusionnées.
 */
export function highlightRanges(text, words) {
  const src = String(text || '');
  let folded = '';
  const at = []; // position dans src de chaque caractère de folded
  for (let i = 0; i < src.length; i++) {
    const f = src[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const ch of f) { folded += ch; at.push(i); }
  }
  const ranges = [];
  for (const w of new Set((words || []).map(foldText).filter(Boolean))) {
    for (let k = folded.indexOf(w); k !== -1; k = folded.indexOf(w, k + 1)) ranges.push([at[k], at[k + w.length - 1] + 1]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

/**
 * 3.6.0 : texte tapé sur la page de l'appelant → critères de recherche, ou null s'il n'y a rien d'exploitable.
 * « exemple », « chloé exemple », « 09/07/2010 », « 9.7.10 », « exemple 09/07/2010 » (nom et date ensemble),
 * et la date sans séparateurs : « 09072010 » (JJMMAAAA) ou « 090710 » (JJMMAA).
 * Année sur deux chiffres : siècle le plus récent qui ne la place pas dans le futur.
 */
export function parseQuery(text, today = new Date()) {
  let rest = String(text || '').replace(/\s+/g, ' ').trim();
  let birthday = null;
  const m = /(?:^|\s)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?=\s|$)/.exec(rest) || /(?:^|\s)(\d{4})-(\d{2})-(\d{2})(?=\s|$)/.exec(rest)
    || COMPACT_DATE.exec(rest);
  if (m) {
    let [d, mo, y] = m[1].length === 4 ? [+m[3], +m[2], +m[1]] : [+m[1], +m[2], +m[3]];
    if (y < 100) { const cur = today.getFullYear() % 100; y += y <= cur ? 2000 : 1900; }
    const date = new Date(y, mo - 1, d);
    if (y < 1900 || date.getMonth() !== mo - 1 || date.getDate() !== d || date > today) return null;
    birthday = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    rest = rest.replace(m[0], ' ').trim();
  }
  const title = rest.replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!birthday && title.length < 2) return null;
  return { title, birthday };
}

const COMPACT_DATE = /(?:^|\s)(\d{2})(\d{2})(\d{4}|\d{2})(?=\s|$)/; // « 14082004 », « 140804 »
const FULL_DATE = /(?:^|\s)(?:\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|\d{8}|\d{6})(?=\s|$)/;
const SHORT_YEAR = /(?:^|\s)(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2}|\d{6})(?=\s|$)/;

/**
 * 3.6.0 : recherche au fil de la frappe. Dit s'il faut chercher maintenant le texte en cours de saisie :
 * { state: 'empty' } (rien de tapé), 'wait' (moins de trois lettres, date pas encore complète : « 14/08 »,
 * « 1408 »), 'invalid' (date complète mais impossible ou future), 'ok' avec { q, slow } ; slow : date à année
 * sur deux chiffres (« 14/08/20 », « 140820 »), qui peut encore s'allonger en « 14/08/2004 » : on attend plus.
 */
export function liveQuery(text, today = new Date()) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  if (!raw) return { state: 'empty' };
  const q = parseQuery(raw, today);
  if (!q) return { state: FULL_DATE.test(raw) ? 'invalid' : 'wait' };
  if (/\d/.test(q.title)) return { state: 'wait' }; // date en cours de saisie
  if (!q.birthday && (q.title.match(/\p{L}/gu) || []).length < 3) return { state: 'wait' };
  return { state: 'ok', q, slow: Boolean(q.birthday) && SHORT_YEAR.test(raw) };
}

/** Page de recherche OA (sans filtre). */
export function buildSearchPageUrl(base) {
  return `${base}/users/recherche/;manage_users`;
}

/** Page « Ajouter un patient » (kind = 'patient') ou « Ajouter un correspondant » ('correspondant') d'OA. */
export function buildCreateUrl(front, kind = 'patient') {
  return `${front}/ang/#!/adduser/${kind}`;
}

/** Page « Créer un nouveau contact » d'OA (application). */
export function buildContactUrl(base) {
  const list = `${base}/users/contacts`;
  return `${list}/;new_resource?type=contact&referrer=${encodeURIComponent(list)}`;
}

/**
 * Lien de fiche : https et un hôte autorisé (hôtes configurés, adresse « front » et serveur de recherche).
 * Retourne l'URL absolue ou null.
 */
export function safeProfileUrl(href, base, allowedHosts = [hostOf(base)]) {
  try {
    const u = new URL(href, base);
    if (u.protocol !== 'https:' || !allowedHosts.includes(u.hostname.toLowerCase())) return null;
    return u.href;
  } catch {
    return null;
  }
}

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
const fold = (t) => clean(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const COLUMN_KEYS = [
  ['birth', 'naissance'], ['prenom', 'prenom'], ['nom', 'nom'], ['mobile', 'portable'], ['email', 'email'],
  ['city', 'ville'], ['etat', 'etat'], ['rdv', 'prochain'], ['solde', 'regler'], ['id', 'id'],
];

function columnIndexes(headers) {
  const idx = {};
  headers.forEach((h, i) => {
    const f = fold(h);
    for (const [key, needle] of COLUMN_KEYS) {
      if (idx[key] === undefined && (key === 'id' ? f === 'id' : f.includes(needle))) { idx[key] = i; break; }
    }
  });
  return idx;
}

/**
 * Retire les gestionnaires d'événements inline (onclick="…", onchange=…, etc.) des balises d'une page OA,
 * avant son analyse par DOMParser. Rien n'y est jamais exécuté, mais Chrome signalait chaque attribut
 * comme une violation de la CSP de l'extension (erreurs « Executing inline event handler… »).
 * Seuls les attributs à l'intérieur des balises sont touchés : le texte affiché reste intact.
 */
export function stripInlineHandlers(html) {
  return String(html).replace(/<([A-Za-z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g, (tag, name, rest) => {
    if (!/on/i.test(rest)) return tag;
    const attrs = rest.replace(/(\s*)([^\s=>"'/]+)(\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]*))?/g,
      (m, sp, attr) => (/^on/i.test(attr) ? (sp ? ' ' : '') : m));
    return `<${name}${attrs}>`;
  });
}

/**
 * Analyse la page de résultats OA (DOMParser, jamais innerHTML).
 * Retourne { ok:true, rows:[…] } ou { ok:false, reason:'login'|'format' }.
 */
export function parseResults(html, base, allowedHosts) {
  const doc = new DOMParser().parseFromString(stripInlineHandlers(html), 'text/html');
  if (!doc.getElementById('form-search')) {
    const looksLikeLogin = doc.querySelector('input[type="password"]') !== null;
    return { ok: false, reason: looksLikeLogin ? 'login' : 'format' };
  }
  const table = doc.getElementById('browse-list');
  const rows = [];
  let seen = 0;
  if (table) {
    const headerCells = [...table.querySelectorAll('thead th')];
    const idx = columnIndexes(headerCells.map((c) => c.textContent));
    const body = table.tBodies.length ? [...table.tBodies].flatMap((b) => [...b.rows]) : [...table.rows];
    for (const tr of body) {
      const cells = [...tr.cells];
      if (!cells.length || tr.querySelector('th')) continue;
      seen++;
      const cell = (k) => (idx[k] === undefined ? '' : clean(cells[idx[k]]?.textContent));
      // « État patient » est souvent une icône (coche verte = dossier ouvert) sans texte.
      const etatCell = idx.etat === undefined ? null : cells[idx.etat];
      let etat = clean(etatCell?.textContent);
      if (!etat && etatCell) {
        const icon = etatCell.querySelector('i');
        if (icon) etat = /fa-check/.test(icon.className) ? OPEN_STATE : clean(icon.getAttribute('title'));
      }
      let url = null;
      for (const a of tr.querySelectorAll('a[href]')) {
        if (/\/users\/\d+\/profile/.test(a.getAttribute('href'))) { url = safeProfileUrl(a.getAttribute('href'), base, allowedHosts); break; }
      }
      if (!url) continue;
      const id = /\/users\/(\d+)\/profile/.exec(url)?.[1] || cell('id');
      // OA liste chaque RDV à venir dans un <li> ; sans liste, le texte de la cellule est un seul RDV.
      const rdvCell = idx.rdv === undefined ? null : cells[idx.rdv];
      const items = rdvCell ? [...rdvCell.querySelectorAll('li')].map((li) => clean(li.textContent)).filter(Boolean) : [];
      const rdvs = items.length ? items : [cell('rdv')].filter(Boolean);
      rows.push({
        id, url, nom: cell('nom'), prenom: cell('prenom'), birth: cell('birth'), mobile: cell('mobile'),
        city: cell('city'), etat, rdv: rdvs[0] || '', rdvs, solde: cell('solde'),
      });
    }
  }
  // Des lignes présentes mais aucune fiche exploitable : structure inattendue plutôt que « aucun dossier ».
  if (seen > 0 && rows.length === 0) return { ok: false, reason: 'format' };
  return { ok: true, rows };
}

/** Fusionne en dédoublonnant par identifiant. */
export function mergeRows(...lists) {
  const map = new Map();
  for (const l of lists) for (const r of l) if (!map.has(r.id)) map.set(r.id, r);
  return [...map.values()];
}

export class SearchError extends Error {
  constructor(kind, status = null) { super(kind); this.kind = kind; this.status = status; } // login | timeout | network | http | format
}

/**
 * 4.0.0 : OA non connecté → la recherche est renvoyée (302) vers la page de connexion de l'interface
 * (« …-front1…/ang/#!/login » : le « #!/login » n'apparaît pas dans l'adresse finale). Toute redirection vers
 * une autre page que celle demandée, ou une page avec mot de passe, est donc une demande de connexion.
 */
export function isLoginResponse(res, requested, text = '') {
  try {
    const end = new URL(res.url);
    if (/login|signin|connexion|sso|auth/i.test(end.pathname)) return true;
    if (res.redirected && requested) {
      const start = new URL(requested);
      if (end.host !== start.host || end.pathname !== start.pathname) return true;
    }
  } catch { /* adresse illisible */ }
  return /type=["']?password/i.test(text);
}

/* ───────────── Recherche rapide (4.0.0) ───────────── */

/**
 * 4.0.0 : texte de recherche pour le moteur rapide d'OA (celui de sa barre de recherche) : un numéro tel quel,
 * ou le nom et la date de naissance au format JJ/MM/AAAA (« exemple 09/07/2010 »), seuls ou ensemble.
 */
export function jsonQueryText(query) {
  const c = typeof query === 'string' ? { phone: query } : query || {};
  if (c.phone) return String(c.phone).trim();
  const fr = c.birthday ? c.birthday.split('-').reverse().join('/') : '';
  return [c.title, fr].filter(Boolean).join(' ').trim();
}

/** Groupes du moteur rapide interrogés : dossiers en cours et dossiers archivés. */
export const JSON_GROUPS = ['patients', 'archives'];

/** Adresse du moteur rapide d'OA (réponse JSON) pour un groupe. */
export function buildJsonSearchUrl(base, query, group = 'patients') {
  return `${base}/users/recherche/;search_json?${new URLSearchParams({ q: jsonQueryText(query), group })}`;
}

const rdvTitle = (r) => clean(String(r?.title ?? '').replace(/\s*\([^)]*\)\s*$/, '')); // sans « (Dans 2 jours.) »

/**
 * 4.0.0 : réponse JSON du moteur rapide → lignes au même format que parseResults (id, url, nom, prenom, birth,
 * city, etat, rdv, rdvs, solde). `archived` : la réponse vient du groupe « archives ».
 * Retourne null si la réponse n'a pas la forme attendue (on repasse alors par la page de recherche classique).
 */
export function parseJsonResults(data, base, allowedHosts, archived = false, tutors = false) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.results)) return null;
  const rows = [];
  for (const r of data.results) {
    if (!r || typeof r !== 'object') continue;
    const id = /^\d+$/.test(String(r.name ?? '')) ? String(r.name) : /\/users\/(\d+)/.exec(String(r.abspath || ''))?.[1];
    if (!id) continue;
    if (r.is_patient === false && !tutors) continue; // tuteurs : seulement dans leur groupe, et signalés comme tels
    let url = null;
    try {
      const link = r.js_link ? new URL(r.js_link, base) : null;
      if (link) url = safeProfileUrl(`${link.origin}/ang/#!/users/${id}/profile`, base, allowedHosts);
    } catch { /* lien illisible */ }
    if (!url) url = safeProfileUrl(`${base}/ang/#!/users/${id}/profile`, base, allowedHosts);
    if (!url) continue;
    const state = (Array.isArray(r.icons) ? r.icons : []).map((i) => clean(i?.title)).find((x) => /dossier/i.test(x)) || '';
    const rdvs = (Array.isArray(r.rdvs) ? r.rdvs : []).map(rdvTitle).filter(Boolean);
    const unpaid = r.unpaid == null || r.unpaid === false ? '' : clean(String(r.unpaid));
    rows.push({
      id, url, nom: clean(r.lastname), prenom: clean(r.firstname), birth: clean(r.birthday || ''), mobile: '',
      city: clean(r.address_town || ''),
      etat: tutors ? TUTOR_STATE : archived ? ARCHIVED_STATE : /ouvert/i.test(state) ? OPEN_STATE : /clos/i.test(state) ? CLOSED_STATE : '',
      rdv: rdvs[0] || '', rdvs, solde: unpaid,
    });
  }
  return rows;
}

/** Hôtes dont le moteur rapide a échoué pendant cette session : on n'y revient pas (page classique directement). */
const jsonUnavailable = new Set();

async function fetchJsonGroup(base, query, group, { timeoutMs = SEARCH_TIMEOUT_MS, allowedHosts, signal } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  if (signal?.aborted) ctrl.abort();
  signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
  try {
    let res;
    const url = buildJsonSearchUrl(base, query, group);
    try {
      res = await fetch(url, {
        credentials: 'include', cache: 'no-store', redirect: 'follow', signal: ctrl.signal,
        headers: { Accept: 'application/json, text/plain, */*' },
      });
    } catch {
      throw new SearchError(ctrl.signal.aborted ? 'timeout' : 'network');
    }
    if (res.status === 401 || res.status === 403) throw new SearchError('login', res.status);
    if (!res.ok) throw new SearchError('http', res.status);
    let text;
    try { text = await res.text(); } catch { throw new SearchError(ctrl.signal.aborted ? 'timeout' : 'network'); }
    let data = null;
    try { data = JSON.parse(text); } catch { /* page HTML : connexion ou format inattendu */ }
    if (!data) {
      if (isLoginResponse(res, url, text)) throw new SearchError('login');
      throw new SearchError('format');
    }
    const rows = parseJsonResults(data, base, allowedHosts, group === 'archives', group === 'tuteurs');
    if (!rows) throw new SearchError('format');
    return rows;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 4.0.0 : recherche par le moteur rapide d'OA (JSON, environ cinq fois plus rapide et quarante fois plus léger
 * que la page de recherche). Dossiers en cours et archivés interrogés en parallèle.
 */
export async function fetchSearchJson(base, query, opts = {}) {
  const lists = await Promise.all(JSON_GROUPS.map((g) => fetchJsonGroup(base, query, g, opts)));
  const rows = mergeRows(...lists);
  // Aucun dossier pour un numéro : c'est peut-être celui d'un parent ou tuteur (fiche « Tuteur » d'OA).
  const isPhone = typeof query === 'string' || Boolean(query?.phone);
  if (rows.length || !isPhone) return rows;
  return fetchJsonGroup(base, query, 'tuteurs', opts).catch(() => []);
}

/* ───────────── Patients du jour (4.0.0) ───────────── */

/** Adresse de la liste des patients attendus aujourd'hui (celle du sélecteur « Patients du jour » d'OA). */
export const buildTodayUrl = (base) => `${base}/planning/calendar/;today_patient_json_view`;

/**
 * 4.0.0 : réponse d'OA → [{ id, url, name, age, at }] triés par heure de rendez-vous. Seuls le nom affiché,
 * l'âge et l'heure sont repris : jamais les observations ni les commentaires du rendez-vous. null si la forme
 * est inattendue.
 */
export function parseToday(data, base, allowedHosts) {
  if (!data || !Array.isArray(data.today_patients)) return null;
  const out = [];
  for (const p of data.today_patients) {
    const id = /^\d+$/.test(String(p?.name ?? '')) ? String(p.name) : null;
    if (!id) continue;
    let url = null;
    try {
      const link = p.rdv?.js_link ? new URL(p.rdv.js_link, base) : null;
      if (link) url = safeProfileUrl(`${link.origin}/ang/#!/users/${id}/profile`, base, allowedHosts);
    } catch { /* lien illisible */ }
    url ||= safeProfileUrl(`${base}/ang/#!/users/${id}/profile`, base, allowedHosts);
    if (!url) continue;
    const at = Date.parse(p.rdv?.dtime || '');
    out.push({ id, url, name: clean(p.value), age: clean(p.age), at: Number.isNaN(at) ? null : at });
  }
  return out.sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}

/** 4.0.0 : patients attendus aujourd'hui (session OA de l'utilisateur ; rien n'est conservé). */
export async function fetchToday(base, { timeoutMs = SEARCH_TIMEOUT_MS, allowedHosts } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const url = buildTodayUrl(base);
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', signal: ctrl.signal, headers: { Accept: 'application/json, */*' } });
    if (res.status === 401 || res.status === 403) throw new SearchError('login', res.status);
    if (!res.ok) throw new SearchError('http', res.status);
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* page de connexion */ }
    const list = data && parseToday(data, base, allowedHosts);
    if (!list) throw new SearchError(data || !isLoginResponse(res, url, text) ? 'format' : 'login');
    return list;
  } catch (e) {
    if (e instanceof SearchError) throw e;
    throw new SearchError(ctrl.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

/** Pour les tests : oublie les hôtes dont le moteur rapide a échoué. */
export function resetSearchEngine() { jsonUnavailable.clear(); }

/**
 * Une requête de recherche, avec la session de l'utilisateur. 4.0.0 : moteur rapide d'abord ; s'il n'existe pas
 * ou répond dans un format inattendu (autre version d'OA), page de recherche classique, comme avant.
 * Une session expirée, une coupure réseau ou une recherche abandonnée ne déclenchent pas ce secours.
 */
export async function fetchSearch(base, phone, opts = {}) {
  if (!opts.classic && !jsonUnavailable.has(base) && jsonQueryText(phone)) {
    try {
      return await fetchSearchJson(base, phone, opts);
    } catch (e) {
      if (!(e instanceof SearchError) || !['http', 'format'].includes(e.kind)) throw e;
      jsonUnavailable.add(base);
    }
  }
  return fetchClassic(base, phone, opts);
}

/** Page de recherche classique d'OA (HTML). */
async function fetchClassic(base, phone, opts = {}) {
  // Si OA répond par une erreur HTTP à la requête complète, on retente avec la requête minimale.
  try {
    return await fetchOnce(base, phone, opts);
  } catch (e) {
    if (e instanceof SearchError && e.kind === 'http') return fetchOnce(base, phone, { ...opts, minimal: true });
    throw e;
  }
}

async function fetchOnce(base, phone, { timeoutMs = SEARCH_TIMEOUT_MS, minimal = false, allowedHosts, signal } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  // 3.6.0 : signal (facultatif) de l'appelant ; une recherche dépassée par la frappe est abandonnée.
  if (signal?.aborted) ctrl.abort();
  signal?.addEventListener('abort', () => ctrl.abort(), { once: true });
  try {
    let res;
    const url = buildSearchUrl(base, phone, minimal);
    try {
      res = await fetch(url, {
        credentials: 'include', cache: 'no-store', redirect: 'follow', signal: ctrl.signal,
        headers: { Accept: 'text/html' },
      });
    } catch {
      throw new SearchError(ctrl.signal.aborted ? 'timeout' : 'network');
    }
    if (res.status === 401 || res.status === 403) throw new SearchError('login', res.status);
    if (!res.ok) throw new SearchError('http', res.status);
    let text;
    try { text = await res.text(); } catch { throw new SearchError(ctrl.signal.aborted ? 'timeout' : 'network'); }
    const parsed = parseResults(text, base, allowedHosts);
    if (!parsed.ok) {
      throw new SearchError(parsed.reason === 'login' || isLoginResponse(res, url, text) ? 'login' : 'format');
    }
    return parsed.rows;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Interroge TOUTES les variantes du numéro (E.164 et national) en parallèle et fusionne par identifiant :
 * un dossier enregistré dans l'autre forme ne doit pas être oublié (fratries). `search` est injectable pour les tests.
 * Une erreur n'est remontée que si elle prive du résultat (aucune ligne trouvée par les autres variantes).
 */
export async function searchAll(base, candidates, search = fetchSearch, opts = {}) {
  const results = await Promise.allSettled(candidates.map((c) => search(base, c, opts)));
  const rows = mergeRows(...results.filter((r) => r.status === 'fulfilled').map((r) => r.value));
  const failed = results.find((r) => r.status === 'rejected');
  if (!rows.length && failed) throw failed.reason;
  return rows;
}

/**
 * 3.6.0 : recherche par nom et/ou date de naissance (même chemin que la recherche d'un numéro : OA seulement,
 * session de l'utilisateur). Le nom est cherché tel quel et sans accents. Si plusieurs mots ne donnent rien
 * (ordre inversé, accent manquant…), chaque mot est cherché seul, du plus long au plus court (trois au plus),
 * et les résultats du premier qui répond sont filtrés ici sur tous les mots, sans tenir compte des accents.
 */
export async function searchByQuery(base, q, search = fetchSearch, opts = {}) {
  const variants = q.title ? [...new Set([q.title, foldText(q.title)])] : [''];
  const rows = await searchAll(base, variants.map((title) => ({ title, birthday: q.birthday })), search, opts);
  const words = q.title.split(' ').filter(Boolean);
  if (rows.length || words.length < 2) return rows;
  const folded = words.map(foldText);
  const matches = (r) => { const name = foldText(`${r.prenom} ${r.nom}`); return folded.every((w) => name.includes(w)); };
  for (const word of [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, 3)) {
    const wide = await searchAll(base, [{ title: word, birthday: q.birthday }], search, opts);
    if (wide.length) return wide.filter(matches);
  }
  return [];
}

/* ───────────── Dates ───────────── */

/** « 12/03/1985 » ou « 1985-03-12 » → âge en années (null si illisible). */
export function ageFrom(birth, today = new Date()) {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(birth) || /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
  if (!m) return null;
  const [d, mo, y] = m[1].length === 4 ? [+m[3], +m[2], +m[1]] : [+m[1], +m[2], +m[3]];
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d)) age--;
  return age >= 0 && age < 130 ? age : null;
}

/** Montant à régler : retourne le texte si non nul, sinon ''. */
export function outstanding(text) {
  const t = clean(text);
  if (!t) return '';
  const n = parseFloat(t.replace(/[^\d,.-]/g, '').replace(',', '.'));
  return Number.isNaN(n) ? t : n === 0 ? '' : t;
}

/* ───────────── Dates et classement ───────────── */

const MONTHS = { janvier: 0, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, aout: 7, septembre: 8, octobre: 9, novembre: 10, decembre: 11 };
const foldWord = (w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.$/, '');

/**
 * Première date d'un texte d'OA, sinon null. Formats reconnus :
 * « 28/10/2026 », « 28/10/2026 10:15 », « Mercredi 28 Octobre 2026 à 10:15 (Dans 2 jours.) », « 1er mars 2027 ».
 * L'heure est conservée quand elle est donnée.
 */
export function parseDateFr(text) {
  const s = String(text || '');
  let y; let mo; let d; let hh = 0; let mm = 0;
  let m = /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D{1,4}(\d{1,2})[:h](\d{2}))?/.exec(s);
  if (m) { d = +m[1]; mo = +m[2] - 1; y = +m[3]; if (m[4]) { hh = +m[4]; mm = +m[5]; } } else {
    m = /(\d{1,2})(?:er)?\s+([A-Za-zÀ-ÿ.]+)\s+(\d{4})(?:\s+(?:à|a|-)?\s*(\d{1,2})[:h](\d{2}))?/.exec(s);
    if (!m || MONTHS[foldWord(m[2])] === undefined) return null;
    d = +m[1]; mo = MONTHS[foldWord(m[2])]; y = +m[3]; if (m[4]) { hh = +m[4]; mm = +m[5]; }
  }
  const date = new Date(y, mo, d, hh, mm);
  return Number.isNaN(date.getTime()) || date.getDate() !== d ? null : date;
}

/** Vrai si le texte d'OA indique une heure. */
const hasTime = (text) => /\d{1,2}[:h]\d{2}/.test(String(text || ''));

const dayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** « aujourd'hui », « demain », « dans 5 jours », « dans 3 semaines », « dans 2 mois », « il y a 3 jours »… */
export function relativeDay(date, locale = 'fr-BE', today = new Date()) {
  const days = Math.round((dayOf(date) - dayOf(today)) / 86400000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(days) < 14) return rtf.format(days, 'day');
  if (Math.abs(days) < 60) return rtf.format(Math.round(days / 7), 'week');
  return rtf.format(Math.round(days / 30.44), 'month');
}

/**
 * RDV mis en forme pour l'affichage, dans la langue de l'interface :
 * { date: « mer. 28 oct. 2026 », time: « 10:15 » | '', rel: « dans 2 jours », days: 2 } ;
 * { raw } si la date est illisible (le texte d'OA est alors affiché tel quel).
 */
export function formatRdv(text, locale = 'fr-BE', today = new Date()) {
  const d = parseDateFr(text);
  if (!d) return { raw: String(text || '').trim() };
  return {
    date: d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    time: hasTime(text) ? d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '',
    rel: relativeDay(d, locale, today),
    days: Math.round((dayOf(d) - dayOf(today)) / 86400000),
    at: hasTime(text) ? d.getTime() : null,
  };
}

/**
 * 3.6.0 : délai jusqu'à un RDV du jour, à la minute : « dans 20 min », « dans 2 h », « il y a 10 min ».
 * Moins d'une minute d'écart : « maintenant ».
 */
export function minutesText(at, locale = 'fr-BE', now = Date.now()) {
  const min = Math.round((at - now) / 60000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (min === 0) return rtf.format(0, 'second');
  if (Math.abs(min) < 90) return rtf.format(min, 'minute');
  return rtf.format(Math.round(min / 60), 'hour');
}

/** Premier RDV d'aujourd'hui parmi ceux d'un dossier : { text, at } (at : null sans heure), sinon null. */
export function todayRdv(rdvs, today = new Date()) {
  for (const text of rdvs || []) {
    const d = parseDateFr(text);
    if (d && d.toDateString() === today.toDateString()) return { text, at: hasTime(text) ? d.getTime() : null };
  }
  return null;
}

export const isArchived = (r) => /archiv|ferm|clos/i.test(r.etat || '');

export function isToday(text, today = new Date()) {
  const d = parseDateFr(text);
  return !!d && d.toDateString() === today.toDateString();
}

/**
 * Dossier le plus probable : ouvert, avec un RDV aujourd'hui ou à venir, strictement plus proche que
 * celui de tous les autres (sinon on ne désigne personne : une fratrie peut avoir le même jour).
 */
export function likelyId(rows, today = new Date()) {
  if (rows.length < 2) return null;
  const start = dayOf(today);
  // Comparaison au jour près : deux RDV le même jour (fratrie) ne désignent personne, même à des heures différentes.
  const scored = rows
    .filter((r) => !isArchived(r))
    .map((r) => { const d = parseDateFr(r.rdv); return { id: r.id, t: d ? dayOf(d) : undefined }; })
    .filter((x) => x.t !== undefined && x.t >= start)
    .sort((a, b) => a.t - b.t);
  if (!scored.length) return null;
  return scored.length === 1 || scored[0].t < scored[1].t ? scored[0].id : null;
}

/** Tri stable : dossiers ouverts d'abord, puis prochain RDV le plus proche, puis ceux à régler. */
export function rankRows(rows) {
  const key = (r) => [
    isArchived(r) ? 1 : 0,
    parseDateFr(r.rdv) ? 0 : 1,
    parseDateFr(r.rdv)?.getTime() ?? 0,
    outstanding(r.solde) ? 0 : 1,
  ];
  return rows
    .map((r, i) => ({ r, i, k: key(r) }))
    .sort((a, b) => { for (let j = 0; j < 4; j++) if (a.k[j] !== b.k[j]) return a.k[j] - b.k[j]; return a.i - b.i; })
    .map((x) => x.r);
}

/** Diagnostic : la page de recherche d'OA est-elle accessible avec la session en cours ? */
export async function checkOA(base, timeoutMs = SEARCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const url = buildSearchPageUrl(base);
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', signal: ctrl.signal });
    if (res.status === 401 || res.status === 403) return 'login';
    if (!res.ok) return 'http';
    const text = await res.text();
    const parsed = parseResults(text, base);
    if (parsed.ok) return 'ok';
    return isLoginResponse(res, url, text) ? 'login' : parsed.reason;
  } catch {
    return ctrl.signal.aborted ? 'timeout' : 'network';
  } finally {
    clearTimeout(timer);
  }
}
