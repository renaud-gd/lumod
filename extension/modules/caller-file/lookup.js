/*!
 * Lumod — Fiche appelant : lit le numéro, interroge OrthoADVANCE, puis ouvre la fiche, la liste ou un message.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Repris de Fiche appelant 1.6.1. Aucune donnée de patient n'est écrite dans un stockage ni journalisée :
// elle reste en mémoire de la page. Si le module, Lumod ou la configuration ne le permettent pas, la page
// l'explique sans lancer de recherche.
import '../../vendor/libphonenumber-max.js'; // avant core/phone.js : numéros de tous les pays
import '../../core/phone.js';
import '../../core/content/oa-page.js';
import '../patient-copy/copy-icon.js';
import '../patient-copy/copy-button.js';
import { MODULES } from '../../core/registry.js';
import { initPage } from '../../core/ui/theme.js';
import { h, icon, flagSvg, send, fetchStatus, markRanges } from '../../core/ui/dom.js';
import { button, copyText } from '../../core/ui/components.js';
import { configBanner } from '../../core/ui/config-view.js';
import { t, lang, countryName } from '../../core/i18n.js';
import { hostOf } from '../../core/config.js';
import {
  readPhoneParam, searchAll, buildSearchUrl, buildSearchPageUrl, buildCreateUrl, buildContactUrl, ageFrom, outstanding, SearchError,
  rankRows, isArchived, formatRdv, likelyId, minutesText, todayRdv, parseQuery, liveQuery, searchByQuery, highlightRanges, OPEN_STATE, CLOSED_STATE, ARCHIVED_STATE, TUTOR_STATE,
} from './oa.js';

const P = globalThis.LumodPhone;
const MOD = MODULES.find((m) => m.id === 'caller-file');
const LOCALE = { fr: 'fr-BE', nl: 'nl-BE', en: 'en-GB' }[lang()];
const app = document.getElementById('app');
let st;
let settings;
let copySettings = null; // réglages du module « Copie du patient » s'il est actif
let base;
let front;
let allowedHosts = [];
let phone = null;
let runId = 0;

const sameTab = () => settings.openIn === 'same';

function numberLine() {
  const d = P.describe(phone);
  const caption = [d.country ? countryName(d.country) : null, d.kind ? t(`kind_${d.kind}`) : null].filter(Boolean).join(' · ');
  return h('span', { class: 'caller' },
    h('span', { class: 'numline' }, flagSvg(P.flagCountry(phone)), h('span', { class: 'mono', text: shown() })),
    caption ? h('span', { class: 'caller__caption', text: caption }) : null);
}

function show(layout, ...nodes) {
  app.replaceChildren(...nodes.flat().filter(Boolean));
  app.classList.toggle('lk-card--center', layout === 'center');
  app.setAttribute('aria-busy', 'false');
}

/** Numéro affiché : sans indicatif s'il est du pays choisi dans les options (« 0470 12 34 56 »), sinon international. */
const shown = () => P.copyText(phone, st.core.copyNational);

const statusIcon = (kind, name) => h('div', { class: `status-icon status-icon--${kind}`, 'aria-hidden': 'true' }, icon(name, { size: 26 }));

const searchLink = (url, primary, inSameTab) => h('a', {
  class: `btn${primary ? ' btn--primary' : ''}`, href: url, ...(inSameTab ? {} : { target: '_blank' }), rel: 'noopener noreferrer',
}, icon('external', { size: 16 }), h('span', { text: t('mod_callerFile_openSearch') }));

/** 4.0.0 : « Se connecter à OrthoADVANCE » (OA renvoie la recherche vers sa page de connexion). */
const loginLink = () => h('a', { class: 'btn btn--primary', href: buildSearchUrl(base, phone), target: '_blank', rel: 'noopener noreferrer' },
  icon('external', { size: 16 }), h('span', { text: t('mod_callerFile_signIn') }));

/** « Copier le numéro » : sans indicatif pour le pays choisi dans les options ; Maj + clic : avec l'indicatif. */
function copyButton() {
  const btn = button(t('mod_callerFile_copyNumber'), { iconName: 'copy' });
  btn.title = t('mod_callerFile_copyNumberHint');
  btn.dataset.shortcut = 'copy';
  btn.addEventListener('click', async (ev) => {
    const text = P.copyText(phone, st.core.copyNational, ev.shiftKey);
    if (!(await copyText(text))) return;
    btn.querySelector('span').textContent = t('mod_callerFile_copied', text);
    setTimeout(() => { btn.querySelector('span').textContent = t('mod_callerFile_copyNumber'); }, 2000);
  });
  return btn;
}

/* ───────────── États sans recherche ───────────── */

/** Lumod éteint, module éteint ou configuration incomplète. */
function renderInactive() {
  const s = st.status[MOD.id];
  if (!st.core.enabled || !s.enabled) {
    const lumodOff = !st.core.enabled;
    const reactivate = button(t('mod_callerFile_reactivate'), {
      kind: 'primary', iconName: 'power',
      onClick: async () => {
        st = await send('core:set-enabled', lumodOff ? { enabled: true } : { module: MOD.id, enabled: true });
        start();
      },
    });
    show('center', statusIcon('off', 'power'),
      h('h1', { class: 'title', text: t(lumodOff ? 'mod_callerFile_lumodOffTitle' : 'mod_callerFile_moduleOffTitle') }),
      h('p', { class: 'lead', text: t('mod_callerFile_offText') }),
      h('div', { class: 'actions' }, reactivate));
  } else {
    show('center', statusIcon('warn', 'alert'),
      h('h1', { class: 'title', text: t('mod_callerFile_configTitle') }),
      configBanner(st, [MOD], { onReload: async () => { st = await send('core:reload-config'); start(); } }),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '../../pages/options.html#general' }, icon('settings', { size: 16 }), h('span', { text: t('popup_options') }))));
  }
  app.focus();
}

function renderUnreadable(status) {
  const absent = status === 'absent';
  show('center', statusIcon('warn', 'alert'),
    h('h1', { class: 'title', text: t(absent ? 'mod_callerFile_absentTitle' : 'mod_callerFile_maskedTitle') }),
    h('p', { class: 'lead', text: t(absent ? 'mod_callerFile_absentText' : 'mod_callerFile_maskedText') }),
    h('div', { class: 'actions' }, searchLink(buildSearchPageUrl(base), true, sameTab())));
  app.focus();
}

function renderLoading() {
  show('center', numberLine(),
    h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), h('span', { text: t('mod_callerFile_loading') })));
  app.setAttribute('aria-busy', 'true');
}

const CREATE_LABELS = { patient: 'mod_callerFile_createFile', correspondant: 'mod_callerFile_createCorrespondant', contact: 'mod_callerFile_createContact' };

/**
 * « Créer un dossier / un correspondant / un contact » : le service worker ouvre la page de création d'OA
 * et y inscrit le numéro (champ choisi selon la fiche et le type de numéro, voir background.js).
 */
function createButton(kind) {
  if (kind !== 'contact' && !front) return null;
  const href = kind === 'contact' ? buildContactUrl(base) : buildCreateUrl(front, kind);
  const a = h('a', { class: `btn${kind === 'patient' ? ' btn--primary' : ''}`, href, rel: 'noopener noreferrer', ...(sameTab() ? {} : { target: '_blank' }) },
    icon(kind === 'patient' ? 'arrow' : 'plus', { size: 16 }), h('span', { text: t(CREATE_LABELS[kind]) }));
  if (kind === 'patient') a.dataset.shortcut = 'create';
  a.addEventListener('click', async (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button) return; // clic modifié : comportement natif
    ev.preventDefault();
    const r = await send('caller-file:create-dossier', { phone, kind, newTab: !sameTab() });
    if (!r?.ok) location.assign(a.href); // repli : ouverture simple, sans pré-remplissage
  });
  return a;
}

/* ───────────── 3.6.0 : recherche par nom ou date de naissance ───────────── */

let lastQuery = ''; // texte de la dernière recherche (mémoire de la page seulement)
let queryTimer = 0;
let queryCtrl = null; // recherche en cours, abandonnée dès que le texte change
let queryId = 0;
const LIVE_DELAY = 450; // pause de frappe avant de chercher (évite une requête par lettre)
const LIVE_DELAY_SHORT_YEAR = 1200; // « 14/08/20 » peut encore devenir « 14/08/2004 »

/**
 * Zone « Chercher par nom ou date de naissance ». Les résultats s'affichent dessous au fil de la frappe
 * (dès trois lettres ou une date complète, avec ou sans « / ») ; Entrée ou « Chercher » cherche tout de suite.
 */
function searchBox() {
  const input = h('input', {
    class: 'input', type: 'search', id: 'lk-query', name: 'q', value: lastQuery, autocomplete: 'off', spellcheck: 'false',
    placeholder: t('mod_callerFile_queryPh'), 'aria-controls': 'lk-qres',
  });
  input.addEventListener('input', () => scheduleQuery(input.value));
  return h('form', { class: 'lk-query', role: 'search', onsubmit: (ev) => { ev.preventDefault(); runQuery(input.value); } },
    h('label', { class: 'lk-query__label', for: 'lk-query', text: t('mod_callerFile_queryLabel') }),
    h('div', { class: 'inline-form' }, input, button(t('mod_callerFile_querySearch'), { kind: 'primary', iconName: 'search', type: 'submit' })),
    h('div', { class: 'lk-qres', id: 'lk-qres', 'aria-live': 'polite' }));
}

/** Contenu sous la zone de recherche : un message, ou des dossiers. */
function queryResults(...nodes) {
  app.querySelector('#lk-qres')?.replaceChildren(...nodes.filter(Boolean));
}
const queryMsg = (text, busy = false) => h('p', { class: 'lk-query__msg', role: 'status' },
  busy ? h('span', { class: 'spinner spinner--sm', 'aria-hidden': 'true' }) : null, h('span', { text }));

function stopQuery() {
  clearTimeout(queryTimer);
  queryCtrl?.abort();
  queryCtrl = null;
  queryId++;
}

/** Frappe dans la zone : recherche après une courte pause, seulement si le texte est exploitable. */
function scheduleQuery(text) {
  clearTimeout(queryTimer);
  const live = liveQuery(text);
  if (live.state === 'empty') { stopQuery(); lastQuery = ''; return queryResults(); }
  if (live.state === 'wait') return;
  queryTimer = setTimeout(() => runQuery(text, live), live.slow ? LIVE_DELAY_SHORT_YEAR : LIVE_DELAY);
}

/** Recherche dans OrthoADVANCE (même chemin que la recherche du numéro) ; résultats sous la zone. */
async function runQuery(text, live = liveQuery(text)) {
  stopQuery();
  lastQuery = String(text || '').trim();
  const q = live.state === 'ok' ? live.q : parseQuery(lastQuery);
  if (live.state === 'invalid') return queryResults(queryMsg(t('mod_callerFile_queryBadDate')));
  if (!q) return queryResults(queryMsg(t('mod_callerFile_queryInvalid')));
  const mine = queryId;
  const ctrl = (queryCtrl = new AbortController());
  const box = app.querySelector('#lk-qres');
  // Les dossiers déjà affichés restent visibles pendant la recherche suivante : pas de clignotement.
  box?.querySelector('.lk-query__msg')?.remove();
  box?.prepend(queryMsg(t('mod_callerFile_queryLoading', lastQuery), true));
  try {
    const rows = await searchByQuery(base, q, undefined, { allowedHosts, signal: ctrl.signal });
    if (mine !== queryId) return;
    queryCtrl = null;
    indexRows(rows);
    if (!rows.length) return queryResults(queryMsg(t('mod_callerFile_queryNone', lastQuery)));
    const ranked = rankRows(rows);
    const hl = { words: q.title.split(' ').filter(Boolean), birth: Boolean(q.birthday) };
    queryResults(
      h('p', { class: 'lk-qres__count' }, h('strong', { text: t(ranked.length === 1 ? 'mod_callerFile_foundOne' : 'mod_callerFile_foundMany', String(ranked.length)) })),
      h('ul', { class: 'rows', role: 'list' }, ranked.map((r, i) => dossierRow(r, i, null, hl))),
      h('div', { class: 'actions' }, searchLink(buildSearchUrl(base, q), false, sameTab())));
  } catch (e) {
    if (mine !== queryId) return;
    queryCtrl = null;
    queryResults(queryMsg(t(e instanceof SearchError && e.kind === 'login' ? 'mod_callerFile_err_login_title' : 'mod_callerFile_queryError')));
  }
}

function renderNone() {
  show('center', statusIcon('neutral', 'search'),
    h('h1', { class: 'title', text: t('mod_callerFile_noneTitle', shown()) }),
    h('p', { class: 'lead', text: t('mod_callerFile_noneText') }),
    searchBox(),
    h('div', { class: 'actions' }, createButton('patient'), createButton('correspondant'), createButton('contact')),
    h('div', { class: 'actions' }, searchLink(buildSearchUrl(base, phone), false, sameTab()), copyButton()),
    h('p', { class: 'hint', text: t(P.describe(phone).kind === 'fixed' ? 'mod_callerFile_createHintFixed' : 'mod_callerFile_createHint') }),
    front ? null : h('p', { class: 'hint', text: t('mod_callerFile_noFront') }),
    h('p', { class: 'hint', text: t(front ? 'mod_callerFile_noneKeys' : 'mod_callerFile_noneKeysNoFront') }));
  app.focus();
}

function renderError(kind, status) {
  const known = ['login', 'timeout', 'network', 'http', 'format'].includes(kind) ? kind : 'format';
  const retry = button(t('mod_callerFile_retry'), { iconName: 'refresh', onClick: run });
  // 4.0.0 : le numéro reste copiable quoi qu'il arrive (réglages de copie habituels), même sans OA.
  const login = known === 'login';
  show('center', numberLine(), statusIcon(login ? 'warn' : 'error', login ? 'lock' : 'alert'),
    h('h1', { class: 'title', text: t(`mod_callerFile_err_${known}_title`) }),
    h('p', { class: 'lead', text: t(`mod_callerFile_err_${known}_text`) }),
    status ? h('p', { class: 'hint', text: t('mod_callerFile_errCode', String(status)) }) : null,
    h('div', { class: 'actions' }, login ? loginLink() : searchLink(buildSearchUrl(base, phone), true, false), copyButton(), retry),
    login ? h('p', { class: 'hint', text: t('mod_callerFile_err_login_hint') }) : null);
  app.focus();
  if (kind === 'login') {
    // L'utilisateur se connecte dans un autre onglet puis revient ici : on relance une seule fois.
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onBack);
      run();
    };
    document.addEventListener('visibilitychange', onBack);
  }
}

/* ───────────── Liste ───────────── */

const initials = (r) => ((r.prenom[0] || '') + (r.nom[0] || '')).toUpperCase() || '?';
const etatText = (e) => ({ [OPEN_STATE]: t('mod_callerFile_stateOpen'), [CLOSED_STATE]: t('mod_callerFile_stateClosed'), [ARCHIVED_STATE]: t('mod_callerFile_stateArchived'), [TUTOR_STATE]: t('mod_callerFile_stateTutor') })[e] || e;

/** 3.6.0 : « Aujourd'hui · dans 20 min », remis à jour chaque minute tant que la page est ouverte. */
const todayText = (at) => `${t('mod_callerFile_todayNow')} · ${minutesText(at, LOCALE)}`;
setInterval(() => {
  for (const el of app.querySelectorAll('[data-at]')) el.textContent = todayText(Number(el.dataset.at));
}, 30000);

/** Délai du RDV : pastille (style des badges) aujourd'hui et dans les 7 jours, texte discret au-delà. */
function rdvRel(f) {
  if (f.days === 0 && f.at) return h('span', { class: 'rdv__rel badge badge--now', 'data-at': String(f.at), text: todayText(f.at) });
  const soon = f.days >= 0 && f.days <= 7;
  if (!soon) return h('span', { class: 'rdv__rel', text: f.rel });
  const text = f.rel.charAt(0).toLocaleUpperCase(LOCALE) + f.rel.slice(1);
  return h('span', { class: `rdv__rel badge${f.days === 0 ? ' badge--today' : ''}`, text });
}

/** Un RDV : date courte, heure, et délai relatif (« après-demain ») ; texte d'OA brut s'il est illisible. */
function rdvBlock(rdv) {
  const f = formatRdv(rdv, LOCALE);
  if (f.raw !== undefined) return h('span', { class: 'rdv' }, icon('calendar', { size: 15 }), h('span', { class: 'rdv__main', text: f.raw }));
  return h('span', { class: 'rdv' }, icon('calendar', { size: 15 }),
    h('span', { class: 'rdv__main' }, h('strong', { text: f.date }), f.time ? ` · ${f.time}` : ''),
    rdvRel(f));
}

/** Tous les RDV à venir du dossier, dans l'ordre d'OA (le prochain en premier). */
function rdvList(r) {
  const rdvs = r.rdvs || (r.rdv ? [r.rdv] : []);
  if (!rdvs.length) return h('span', { class: 'rdv rdv--none', text: t('mod_callerFile_noAppt') });
  if (rdvs.length === 1) return h('span', { class: 'rdv-list', title: t('mod_callerFile_nextAppt') }, rdvBlock(rdvs[0]));
  return h('span', { class: 'rdv-list', title: t('mod_callerFile_appts', String(rdvs.length)) }, rdvs.map(rdvBlock));
}

/** Bouton Copier d'une ligne : « Nom Prénom », « NOM Prénom - JJ/MM/AAAA » ; nom et prénom sont séparés dans les résultats d'OA. */
function rowCopyButton(r) {
  if (!copySettings) return null; // module « Copie du patient » éteint
  const OA = globalThis.LumodOA;
  const readable = OA.cleanName(`${r.prenom} ${r.nom}`);
  const names = readable && r.prenom && r.nom ? OA.copyNames({ first: r.prenom, last: r.nom }) : { name: readable, nameWithDate: readable };
  const data = { ...names, birth: OA.normalizeDate(r.birth) };
  if (!data.name && !data.birth) return null;
  const btn = globalThis.LumodCopy.create({ label: 'liste', size: 20, getData: () => data, actions: { click: copySettings.copyClick, shift: copySettings.copyShift, ctrlShift: copySettings.copyCtrlShift } });
  btn.host.classList.add('row-copy');
  return btn.host;
}

/** 3.6.0 : texte avec les lettres cherchées mises en évidence (« <mark>Dup</mark>ont ») ; sans mots : texte brut. */
const marked = (text, words) => markRanges(text, words?.length ? highlightRanges(text, words) : []);

/** « 09/01/2016 · 10 ans » ; date cherchée (recherche par date de naissance) mise en évidence. */
function birthLine(birth, age, highlight) {
  const text = age === null ? birth : t('mod_callerFile_birthAge', birth, String(age));
  const k = highlight ? text.indexOf(birth) : -1;
  if (k === -1) return h('span', { text });
  return h('span', {}, markRanges(text, [[k, k + birth.length]]));
}

/** Ligne d'un dossier ; hl (recherche par nom ou date) : { words, birth } à mettre en évidence. */
function dossierRow(r, i, likely, hl = null) {
  const age = ageFrom(r.birth);
  const due = outstanding(r.solde);
  const open = r.etat === OPEN_STATE;
  const tags = [
    r.etat ? h('span', { class: `badge ${open ? 'badge--ok' : isArchived(r) ? 'badge--off' : ''}` }, open ? icon('check', { size: 13 }) : null, h('span', { text: etatText(r.etat) })) : null,
    due ? h('span', { class: 'badge badge--warn', text: t('mod_callerFile_due', due) }) : null,
  ].filter(Boolean);
  // La ligne entière ouvre la fiche (lien étendu à toute la ligne) ; le bouton Copier reste cliquable au-dessus.
  const link = h('a', {
    class: 'row-link__a', href: r.url, ...(sameTab() ? {} : { target: '_blank' }), rel: 'noopener noreferrer',
    onclick: () => announceToday(r.url), onauxclick: () => announceToday(r.url),
  },
    h('strong', {}, marked(r.nom, hl?.words)), r.prenom ? h('span', {}, marked(r.prenom, hl?.words)) : null);
  return h('li', { class: `row-link${r.id === likely ? ' row-link--likely' : ''}` },
    h('span', { class: 'row-link__idx', 'aria-hidden': 'true', text: i < 9 ? String(i + 1) : '' }),
    h('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(r) }),
    h('span', { class: 'row-link__ident' },
      h('span', { class: 'row-link__name' }, link, r.id === likely ? h('span', { class: 'badge badge--likely', text: t('mod_callerFile_likely') }) : null),
      r.birth ? h('span', { class: 'row-link__sub' }, rowCopyButton(r), birthLine(r.birth, age, hl?.birth)) : null),
    h('span', { class: 'row-link__info' }, rdvList(r), tags.length ? h('span', { class: 'row-link__tags' }, tags) : null),
    h('span', { class: 'row-link__go', 'aria-hidden': 'true' }, h('span', { text: t('mod_callerFile_open') }), icon('arrow', { size: 16 })));
}

/** En-tête de la liste : numéro de l'appelant en grand, pays, type et nombre de dossiers. */
function listHeader(count) {
  const d = P.describe(phone);
  const meta = [d.country ? countryName(d.country) : null, d.kind ? t(`kind_${d.kind}`) : null].filter(Boolean).join(' · ');
  return h('header', { class: 'lk-head' },
    h('h1', { class: 'lk-head__number' }, flagSvg(P.flagCountry(phone)), h('span', { class: 'mono', text: shown() })),
    h('p', { class: 'lk-head__meta' }, meta ? h('span', { text: `${meta} · ` }) : null,
      h('strong', { text: t(count === 1 ? 'mod_callerFile_foundOne' : 'mod_callerFile_foundMany', String(count)) })));
}

/** Liste des dossiers du numéro de l'appelant. */
function renderList(rows) {
  const likely = likelyId(rows);
  show('left',
    listHeader(rows.length),
    h('ul', { class: 'rows', role: 'list' }, rows.map((r, i) => dossierRow(r, i, likely))),
    h('div', { class: 'lk-bar' },
      h('div', { class: 'actions' }, searchLink(buildSearchUrl(base, phone), false, sameTab()), copyButton()),
      h('p', { class: 'hint lk-bar__hint', text: t('mod_callerFile_listHint') })));
  app.querySelector('a.row-link__a')?.focus();
}

/* ───────────── Ouverture ───────────── */

/**
 * 3.6.0 : dossier ouvert depuis la fiche appelant avec un RDV aujourd'hui → le service worker affiche un petit
 * bandeau sur la fiche d'OA (jamais quand on ouvre le dossier autrement). Rien n'est enregistré.
 */
const rowsByUrl = new Map();
function indexRows(rows) {
  rowsByUrl.clear();
  for (const r of rows) rowsByUrl.set(r.url, r);
}
function announceToday(url) {
  const r = rowsByUrl.get(url);
  const today = r && settings.todayBanner ? todayRdv(r.rdvs) : null;
  if (!today) return Promise.resolve();
  const f = formatRdv(today.text, LOCALE);
  return send('caller-file:today-banner', {
    url, at: today.at, locale: LOCALE,
    title: f.time ? t('mod_callerFile_todayAt', f.time) : t('mod_callerFile_todayAppt'), close: t('mod_callerFile_todayClose'),
  });
}

function openDossier(url) {
  announceToday(url);
  if (sameTab()) location.assign(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

async function openDirect(url) {
  await announceToday(url);
  if (sameTab()) {
    location.replace(url);
    return;
  }
  const created = await chrome.tabs.create({ url });
  // Le nouvel onglet devient l'onglet « fiche » réutilisé au prochain appel.
  if (created?.id !== undefined) await send('caller-file:fiche-tab', { tabId: created.id });
  const tab = await chrome.tabs.getCurrent();
  if (tab?.id) chrome.tabs.remove(tab.id);
}

async function run() {
  const mine = ++runId;
  renderLoading();
  try {
    const rows = await searchAll(base, P.searchCandidates(phone), undefined, { allowedHosts });
    if (mine !== runId) return;
    indexRows(rows);
    if (rows.length === 0) return renderNone();
    if (rows.length === 1 && settings.openDirect) await openDirect(rows[0].url);
    else renderList(rankRows(rows));
  } catch (e) {
    if (mine !== runId) return;
    renderError(e instanceof SearchError ? e.kind : 'network', e?.status);
  }
}

document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  // 3.6.0 : ↓ dans la zone de recherche descend dans les dossiers trouvés.
  if (ev.target.id === 'lk-query' && ev.key === 'ArrowDown') {
    const first = app.querySelector('#lk-qres a.row-link__a');
    if (first) { first.focus(); ev.preventDefault(); }
    return;
  }
  // 3.5.0 : C copie le numéro (Maj + C : avec l'indicatif), N crée un dossier ; jamais pendant une saisie.
  if (ev.target.closest?.('input, textarea, select, [contenteditable]') || ev.repeat) return;
  const key = ev.key.toLowerCase();
  // 3.6.0 : R place le curseur dans « Chercher par nom ou date de naissance ».
  if (key === 'r' && app.querySelector('#lk-query')) {
    ev.preventDefault();
    app.querySelector('#lk-query').focus();
    return;
  }
  if (key === 'c' || key === 'n') {
    const el = app.querySelector(`[data-shortcut="${key === 'c' ? 'copy' : 'create'}"]`);
    if (!el) return;
    ev.preventDefault();
    if (key === 'c') el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: ev.shiftKey }));
    else el.click();
    return;
  }
  const rows = [...app.querySelectorAll('a.row-link__a')];
  if (!rows.length) return;
  const cur = rows.indexOf(document.activeElement);
  if (ev.key === 'ArrowDown') { rows[Math.min(rows.length - 1, cur + 1)].focus(); ev.preventDefault(); }
  else if (ev.key === 'ArrowUp' && cur === 0 && rows[0].closest('#lk-qres')) { app.querySelector('#lk-query').focus(); ev.preventDefault(); }
  else if (ev.key === 'ArrowUp') { rows[Math.max(0, cur - 1)].focus(); ev.preventDefault(); }
  else if (ev.key === 'Home') { rows[0].focus(); ev.preventDefault(); }
  else if (ev.key === 'End') { rows[rows.length - 1].focus(); ev.preventDefault(); }
  else if (/^[1-9]$/.test(ev.key) && rows[+ev.key - 1]) { openDossier(rows[+ev.key - 1].href); ev.preventDefault(); }
});

let notified = false;

async function start() {
  if (!st?.status) {
    // Service worker injoignable (extension en cours de rechargement) : message clair plutôt qu'une page vide.
    show('center', statusIcon('error', 'alert'), h('h1', { class: 'title', text: t('mod_callerFile_noStatusTitle') }),
      h('p', { class: 'lead', text: t('mod_callerFile_noStatusText') }),
      h('div', { class: 'actions' }, button(t('mod_callerFile_retry'), { kind: 'primary', iconName: 'refresh', onClick: () => location.reload() })));
    return;
  }
  if (!st.status[MOD.id]?.active) return renderInactive();
  settings = st.modules[MOD.id];
  copySettings = st.status['patient-copy']?.active ? st.modules['patient-copy'] : null;
  // Hôtes : source unique (core/config.js). Recherche sur le premier serveur oa_url ; « Créer un dossier » sur
  // la première adresse front1 (front2 n'est pas utilisé pour cela) ; fiches acceptées sur tout hôte configuré.
  base = st.config.values.oa_url[0];
  front = st.config.values.oa_front_url?.[0] || null;
  allowedHosts = [...new Set([...st.config.hosts.map((x) => x.host), ...(st.config.values.oa_front_url || []).map(hostOf), hostOf(base)])];
  const raw = readPhoneParam(location.search);
  // Diagnostic : forme brute reçue de la téléphonie, en mode débogage seulement (console, jamais stockée).
  if (st.core?.debug) console.debug('[Lumod:caller-file] numéro reçu (forme brute) :', JSON.stringify(raw));
  const c = P.classify(raw);
  if (c.status !== 'ok') return renderUnreadable(c.status);
  phone = c.e164;
  // Rappel VoIP : en arrière-plan, une seule fois par appel (jamais au rechargement, au retour arrière ni
  // pour une recherche manuelle). Le service worker l'envoie : il survit à la redirection vers la fiche.
  const navType = performance.getEntriesByType('navigation')[0]?.type;
  const manual = new URLSearchParams(location.search).get('manual') === '1';
  if (!notified && settings.notifyOa && settings.internalNumber && !manual && (navType === 'navigate' || navType === undefined)) {
    notified = true;
    send('caller-file:notify-oa', { phone });
  }
  await run();
}

async function main() {
  // Appel du softphone (pas une recherche manuelle, ni un rechargement) : avant tout, demander où l'afficher.
  // Si l'onglet « fiche » mémorisé est réutilisé, cet onglet-ci est fermé et n'affiche rien.
  const navType = performance.getEntriesByType('navigation')[0]?.type;
  const manual = new URLSearchParams(location.search).get('manual') === '1';
  if (!manual && (navType === 'navigate' || navType === undefined)) {
    const r = await send('caller-file:route-call');
    if (r && r.run === false) return;
  }
  await initPage();
  st = await fetchStatus();
  await start();
}

main();
