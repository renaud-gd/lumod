/*!
 * Lumod — Fiche appelant : blocs propres au module (recherche manuelle, lien du softphone, tests, diagnostic).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import '../../vendor/libphonenumber-max.js'; // avant core/phone.js : numéros de tous les pays
import '../../core/phone.js';
import { h, markRanges } from '../../core/ui/dom.js';
import { button, settingRow, banner, copyText } from '../../core/ui/components.js';
import { t, lang } from '../../core/i18n.js';
import { hostOf } from '../../core/config.js';
import { version } from '../../core/constants.js';
import { OFFICIAL_HOSTS } from './module.js';
import {
  checkOA, liveQuery, parseQuery, searchByQuery, rankRows, highlightRanges, ageFrom, todayRdv, minutesText, formatRdv,
  buildSearchUrl, SearchError, fetchToday,
} from './oa.js';

const P = globalThis.LumodPhone;
/** Position dans les actions rapides du popup (plus petit = plus haut). */
export const POPUP_ORDER = 0;
const DEFAULT_VARIABLE = 'XXXXXX';

/** Lien officiel à coller dans le softphone, avec la variable de config.txt (ou XXXXXX). */
export const softphoneLink = (config) => `https://${OFFICIAL_HOSTS[0]}/?phone=${config?.values?.softphone_variable || DEFAULT_VARIABLE}`;

/** Adresse de la page de recherche pour une saisie MANUELLE : « manual=1 » = pas un appel, donc aucun rappel VoIP. */
export const manualLookupUrl = (phone) => chrome.runtime.getURL(`modules/caller-file/lookup.html?phone=${encodeURIComponent(phone)}&manual=1`);

/** 4.0.0 : « Vous n'êtes pas connecté à OrthoADVANCE » suivi d'un lien pour se connecter. */
function loginMsg(base) {
  const a = h('a', { href: buildSearchUrl(base, ''), target: '_blank', rel: 'noopener noreferrer', text: t('mod_callerFile_signIn') });
  a.addEventListener('click', async (ev) => { ev.preventDefault(); await chrome.tabs.create({ url: a.href }); window.close(); });
  return h('p', { class: 'pop-res__msg', role: 'status' }, h('span', {}, `${t('mod_callerFile_err_login_title')}. `, a));
}

const POPUP_MAX = 8; // dossiers affichés dans le popup ; au-delà, « Voir tout dans OrthoADVANCE »
const LIVE_DELAY = 250; // 4.0.0 : moteur rapide d'OA, la liste peut suivre la frappe de plus près
const LIVE_DELAY_SHORT_YEAR = 1200; // « 14/08/20 » peut encore devenir « 14/08/2004 »

/** Une ligne compacte du popup : nom (lettres cherchées en évidence), naissance et âge, RDV du jour ou suivant. */
function popupRow(r, hl, locale) {
  const words = hl.words.length ? hl.words : null;
  const mark = (text) => markRanges(text, words ? highlightRanges(text, words) : []);
  const age = ageFrom(r.birth);
  const birthText = r.birth ? (age === null ? r.birth : t('mod_callerFile_birthAge', r.birth, String(age))) : '';
  const k = hl.birth && r.birth ? birthText.indexOf(r.birth) : -1;
  const today = todayRdv(r.rdvs);
  const next = !today && r.rdv ? formatRdv(r.rdv, locale) : null;
  const tag = today
    ? h('span', { class: 'badge badge--now', text: today.at ? `${t('mod_callerFile_todayNow')} · ${minutesText(today.at, locale)}` : t('mod_callerFile_todayNow') })
    : next?.date && next.days >= 0 ? h('span', { class: 'pop-row__next', text: t('mod_callerFile_popupNext', next.date) }) : null;
  const a = h('a', { class: 'pop-row', href: r.url, target: '_blank', rel: 'noopener noreferrer' },
    h('span', { class: 'pop-row__name' }, h('strong', {}, mark(r.nom)), r.prenom ? h('span', {}, mark(r.prenom)) : null),
    h('span', { class: 'pop-row__sub' },
      birthText ? h('span', {}, markRanges(birthText, k === -1 ? [] : [[k, k + r.birth.length]])) : null, tag));
  // Ouvre le dossier dans un nouvel onglet puis ferme le popup (recherche manuelle : ni rappel VoIP ni bandeau).
  a.addEventListener('click', async (ev) => {
    if (ev.button) return;
    ev.preventDefault();
    await chrome.tabs.create({ url: r.url });
    window.close();
  });
  return h('li', {}, a);
}

/**
 * 4.0.0 : « Patients du jour » sous la recherche du popup (pliable). Les rendez-vous à venir d'abord visibles ;
 * ceux déjà passés restent accessibles en grisé. Rien n'est conservé : la liste est relue à chaque ouverture.
 */
function todayBlock(base, allowedHosts, locale, open) {
  const list = h('ul', { class: 'pop-rows pop-today__list', role: 'list' });
  const count = h('span', { class: 'pop-today__count' });
  const body = h('div', { class: 'pop-today__body' }, h('p', { class: 'pop-res__msg', role: 'status' },
    h('span', { class: 'spinner spinner--sm', 'aria-hidden': 'true' }), h('span', { text: t('mod_callerFile_todayLoading') })));
  const details = h('details', { class: 'pop-today', ...(open ? { open: '' } : {}) },
    h('summary', { class: 'pop-today__sum' }, h('span', { text: t('mod_callerFile_todayTitle') }), count), body);
  const time = (at) => (at ? new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '');
  fetchToday(base, { allowedHosts }).then((rows) => {
    count.textContent = String(rows.length);
    if (!rows.length) return body.replaceChildren(h('p', { class: 'pop-res__msg', text: t('mod_callerFile_todayNone') }));
    const now = Date.now() - 15 * 60000; // un rendez-vous commencé il y a moins d'un quart d'heure reste « à venir »
    list.replaceChildren(...rows.map((r) => {
      const past = r.at !== null && r.at < now;
      const a = h('a', { class: `pop-row pop-row--today${past ? ' pop-row--past' : ''}`, href: r.url, target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'pop-row__time mono', text: time(r.at) }),
        h('span', { class: 'pop-row__name' }, h('strong', { text: r.name })),
        r.age ? h('span', { class: 'pop-row__age', text: r.age }) : null);
      a.addEventListener('click', async (ev) => { if (ev.button) return; ev.preventDefault(); await chrome.tabs.create({ url: r.url }); window.close(); });
      return h('li', {}, a);
    }));
    body.replaceChildren(list);
    const next = list.querySelector('.pop-row--today:not(.pop-row--past)');
    if (next && details.open) requestAnimationFrame(() => next.scrollIntoView({ block: 'nearest' }));
  }).catch((e) => {
    count.textContent = '';
    body.replaceChildren(e?.kind === 'login' ? loginMsg(base) : h('p', { class: 'pop-res__msg', text: t('mod_callerFile_todayError') }));
  });
  return details;
}

/**
 * Popup : un numéro (comme avant : page de l'appelant), ou 3.6.0 un nom ou une date de naissance, avec ou sans
 * « / » : les dossiers s'affichent dessous au fil de la frappe (après une courte pause). Recherche envoyée
 * uniquement à OrthoADVANCE, avec la session de l'utilisateur ; rien n'est enregistré.
 */
export function renderPopup({ status, config, settings = {} }) {
  if (!status.active) return null;
  const locale = { fr: 'fr-BE', nl: 'nl-BE', en: 'en-GB' }[lang()];
  const base = config?.values?.oa_url?.[0];
  const allowedHosts = base ? [...new Set([...(config.hosts || []).map((x) => x.host), ...(config.values.oa_front_url || []).map(hostOf), hostOf(base)])] : [];
  const input = h('input', {
    class: 'input', id: 'cf-phone', type: 'text', autocomplete: 'off', spellcheck: 'false',
    placeholder: t('mod_callerFile_popupPh'), 'aria-describedby': 'cf-err', 'aria-controls': 'cf-res',
  });
  const err = h('p', { class: 'field-error', id: 'cf-err', role: 'alert' });
  const res = h('div', { class: 'pop-res', id: 'cf-res', 'aria-live': 'polite' });
  const form = h('form', { class: 'quick', 'aria-labelledby': 'cf-title' },
    h('h2', { class: 'quick__title', id: 'cf-title', text: t('mod_callerFile_manualTitle') }),
    h('label', { class: 'sr-only', for: 'cf-phone', text: t('mod_callerFile_popupLabel') }),
    h('div', { class: 'inline-form' }, input, button(t('mod_callerFile_manualSubmit'), { kind: 'primary', type: 'submit', iconName: 'search' })),
    err, res,
    base && settings.popupToday !== false ? todayBlock(base, allowedHosts, locale, settings.popupTodayOpen !== false) : null);

  let timer = 0;
  let ctrl = null;
  let id = 0;
  const stop = () => { clearTimeout(timer); ctrl?.abort(); ctrl = null; id++; };
  const msg = (text, busy = false) => h('p', { class: 'pop-res__msg', role: 'status' },
    busy ? h('span', { class: 'spinner spinner--sm', 'aria-hidden': 'true' }) : null, h('span', { text }));
  const isPhone = (raw) => P.classify(raw).status === 'ok';

  async function search(raw, live) {
    stop();
    const q = live.state === 'ok' ? live.q : parseQuery(raw);
    if (live.state === 'invalid') return res.replaceChildren(msg(t('mod_callerFile_queryBadDate')));
    if (!q || !base) return res.replaceChildren(msg(t('mod_callerFile_popupInvalid')));
    const mine = id;
    const c = (ctrl = new AbortController());
    res.querySelector('.pop-res__msg')?.remove();
    res.prepend(msg(t('mod_callerFile_queryLoading', raw), true));
    try {
      const rows = await searchByQuery(base, q, undefined, { allowedHosts, signal: c.signal });
      if (mine !== id) return;
      ctrl = null;
      if (!rows.length) return res.replaceChildren(msg(t('mod_callerFile_queryNone', raw)));
      const ranked = rankRows(rows);
      const hl = { words: q.title.split(' ').filter(Boolean), birth: Boolean(q.birthday) };
      const all = h('a', { class: 'pop-res__all', href: buildSearchUrl(base, q), target: '_blank', rel: 'noopener noreferrer',
        text: ranked.length > POPUP_MAX ? t('mod_callerFile_popupAll', String(ranked.length)) : t('mod_callerFile_openSearch') });
      all.addEventListener('click', async (ev) => { ev.preventDefault(); await chrome.tabs.create({ url: all.href }); window.close(); });
      res.replaceChildren(
        h('ul', { class: 'pop-rows', role: 'list' }, ranked.slice(0, POPUP_MAX).map((r) => popupRow(r, hl, locale))),
        all);
    } catch (e) {
      if (mine !== id) return;
      ctrl = null;
      res.replaceChildren(e instanceof SearchError && e.kind === 'login' ? loginMsg(base) : msg(t('mod_callerFile_queryError')));
    }
  }

  input.addEventListener('input', () => {
    err.textContent = '';
    input.removeAttribute('aria-invalid');
    clearTimeout(timer);
    const raw = input.value.trim();
    // Un numéro de téléphone : recherche classique à la validation, pas de liste ici.
    if (!raw || isPhone(raw)) { stop(); return res.replaceChildren(); }
    const live = liveQuery(raw);
    if (live.state === 'wait') return;
    timer = setTimeout(() => search(raw, live), live.slow ? LIVE_DELAY_SHORT_YEAR : LIVE_DELAY);
  });
  // ↓ descend dans les dossiers trouvés ; ↑ / ↓ s'y déplacent ; ↑ sur le premier remonte dans la zone.
  form.addEventListener('keydown', (ev) => {
    // 4.0.0 : Échap efface d'abord la saisie (un second Échap ferme la fenêtre, comme d'habitude).
    if (ev.key === 'Escape' && document.activeElement === input && input.value) {
      ev.preventDefault();
      input.value = '';
      input.dispatchEvent(new Event('input'));
      return;
    }
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    // 4.0.0 : les patients du jour (dépliés) suivent les dossiers trouvés dans le même parcours au clavier.
    const rows = [...form.querySelectorAll('.pop-res a.pop-row, .pop-today[open] a.pop-row')];
    if (!rows.length) return;
    const cur = rows.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') (cur === -1 ? rows[0] : rows[Math.min(rows.length - 1, cur + 1)]).focus();
    else if (cur <= 0) input.focus();
    else rows[cur - 1].focus();
    ev.preventDefault();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (isPhone(raw)) {
      await chrome.tabs.create({ url: manualLookupUrl(raw) });
      return window.close();
    }
    const live = liveQuery(raw);
    if (live.state === 'empty' || (live.state !== 'ok' && live.state !== 'invalid' && !parseQuery(raw))) {
      err.textContent = t('mod_callerFile_popupInvalid');
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    search(raw, live);
  });
  // 4.0.0 : on peut taper tout de suite à l'ouverture de la fenêtre, sans cliquer dans le champ.
  requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) input.focus({ preventScroll: true }); });
  return form;
}

/** Options › Fiche appelant : seulement l'avertissement utile (rappel VoIP activé sans numéro de poste). */
export function renderOptions({ settings }) {
  if (settings.notifyOa && !/^[0-9+*#]{1,20}$/.test(settings.internalNumber || '')) return banner({ kind: 'warn', text: t('mod_callerFile_notifyNoPoste') });
  return null;
}

/** Options › Technique : lien du softphone, test du rappel VoIP, test de la recherche, diagnostic. */
export function renderTechnical({ settings, config, status, notify, send }) {
  const link = softphoneLink(config);
  const copyBtn = button(t('mod_callerFile_copyLink'), {
    kind: 'primary', iconName: 'copy',
    onClick: async () => notify(t(await copyText(link) ? 'mod_callerFile_linkCopied' : 'common_copyFailed'), 'ok'),
  });
  const linkBlock = h('div', { class: 'panel' },
    h('h3', { class: 'panel__title', text: t('mod_callerFile_linkTitle') }),
    h('div', { class: 'copyrow' }, h('code', { class: 'copyrow__code', id: 'cf-link', text: link }), copyBtn),
    h('ol', { class: 'steps' },
      h('li', { text: t('mod_callerFile_linkStep1') }),
      h('li', { text: t('mod_callerFile_linkStep2') }),
      h('li', { text: t('mod_callerFile_linkStep3') })),
    config?.values?.softphone_variable ? null : h('p', { class: 'hint', text: t('mod_callerFile_linkVariableHint') }));

  const blocks = [linkBlock];

  // Tester le rappel : envoie réellement la requête au poste réglé.
  const cbInput = h('input', { class: 'input', type: 'text', inputmode: 'tel', autocomplete: 'off', placeholder: t('mod_callerFile_phonePlaceholder'), 'aria-label': t('mod_callerFile_testCallbackLabel') });
  const cbOut = h('p', { class: 'result', role: 'status', 'aria-live': 'polite' });
  const cbRaw = h('pre', { class: 'raw' });
  const cbDetails = h('details', { hidden: true }, h('summary', { text: t('mod_callerFile_testCallbackRaw') }), cbRaw);
  const cbForm = h('form', { class: 'inline-form' }, cbInput, button(t('mod_callerFile_testCallbackBtn'), { type: 'submit', iconName: 'play', disabled: !status.active }));
  cbForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = P.classify(cbInput.value.trim());
    cbOut.textContent = t('mod_callerFile_testCallbackSending');
    cbDetails.hidden = true;
    const r = (await send('caller-file:test-callback', { phone: c.status === 'ok' ? c.e164 : '' })) || { sent: false, reason: 'error' };
    if (!r.sent) {
      cbOut.textContent = t({ number: 'mod_callerFile_cbReasonNumber', poste: 'mod_callerFile_cbReasonPoste', config: 'mod_callerFile_cbReasonConfig', inactive: 'mod_callerFile_cbReasonInactive' }[r.reason] || 'mod_callerFile_cbReasonError');
      return;
    }
    cbOut.textContent = r.ok ? t('mod_callerFile_cbSent', r.status) : r.status ? t('mod_callerFile_cbFailedCode', r.status) : t(r.error === 'timeout' ? 'mod_callerFile_cbTimeout' : 'mod_callerFile_cbUnreachable');
    if (r.body) { cbRaw.textContent = r.body; cbDetails.hidden = false; }
  });
  blocks.push(settingRow({ label: t('mod_callerFile_testCallback'), help: t('mod_callerFile_testCallback_help'), control: h('div', { class: 'stack' }, cbForm, cbOut, cbDetails) }));

  // Tester la recherche comme le softphone : passe par le lien, donc par la redirection.
  const tInput = h('input', { class: 'input', type: 'text', inputmode: 'tel', autocomplete: 'off', placeholder: t('mod_callerFile_phonePlaceholder'), 'aria-label': t('mod_callerFile_testSearchLabel') });
  const rawPlus = h('input', { type: 'checkbox', id: 'cf-rawplus' });
  const tForm = h('form', { class: 'inline-form' }, tInput, button(t('mod_callerFile_testSearchBtn'), { type: 'submit', iconName: 'search' }));
  tForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = tInput.value.trim();
    const q = rawPlus.checked ? v.replace(/ /g, '%20') : encodeURIComponent(v);
    chrome.tabs.create({ url: `https://${OFFICIAL_HOSTS[0]}/?phone=${q}` });
  });
  blocks.push(settingRow({
    label: t('mod_callerFile_testSearch'), help: t('mod_callerFile_testSearch_help'),
    control: h('div', { class: 'stack' }, tForm, h('label', { class: 'check', for: 'cf-rawplus' }, rawPlus, h('span', { text: t('mod_callerFile_rawPlus') }))),
  }));

  // Diagnostic : règle de redirection, session OA, version.
  const diag = h('ul', { class: 'diag', 'aria-live': 'polite' });
  const line = (ok, text) => h('li', { class: ok ? 'ok' : 'ko' }, h('span', { class: 'badge ' + (ok ? 'badge--ok' : 'badge--warn'), text: t(ok ? 'common_ok' : 'common_problem') }), h('span', { text }));
  const run = async () => {
    diag.replaceChildren(h('li', { text: t('mod_callerFile_diagRunning') }));
    const rules = await chrome.declarativeNetRequest.getDynamicRules();
    const ruleOk = rules.some((r) => r.condition?.regexFilter?.includes(OFFICIAL_HOSTS[0].replace('.', '\\.')));
    const base = config?.values?.oa_url?.[0];
    const oa = base ? await checkOA(base) : 'config';
    diag.replaceChildren(
      line(ruleOk, t(ruleOk ? 'mod_callerFile_diagRuleOk' : 'mod_callerFile_diagRuleKo')),
      line(oa === 'ok', t(`mod_callerFile_diagOa_${oa}`)),
      line(true, t('mod_callerFile_diagVersion', version())),
    );
  };
  blocks.push(settingRow({ label: t('mod_callerFile_diag'), help: t('mod_callerFile_diag_help'), control: button(t('mod_callerFile_diagBtn'), { iconName: 'refresh', onClick: run }), extra: diag }));

  return h('div', { class: 'stack-lg' }, blocks);
}
