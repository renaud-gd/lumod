/*!
 * Lumod — page d'options : Général, un onglet par module (généré), Apparence, Confidentialité, Import/Export, À propos.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Enregistrement automatique à chaque modification, avec une confirmation discrète.
import '../vendor/libphonenumber-max.js'; // liste des pays du réglage « Numéros copiés sans indicatif »
import { MODULES } from '../core/registry.js';
import { AUTHOR, APP_NAME, version } from '../core/constants.js';
import { initPage } from '../core/ui/theme.js';
import { h, icon, moduleIcon, send, fetchStatus } from '../core/ui/dom.js';
import { switchEl, choiceEl, settingRow, banner, button, confirmButton, createNotifier } from '../core/ui/components.js';
import { renderSettings } from '../core/ui/schema-form.js';
import { configBanner, configDetails } from '../core/ui/config-view.js';
import { troubleshootingBlock } from '../core/ui/diag-view.js';
import { configEditor } from '../core/ui/config-editor.js';
import { CORE_SCHEMA } from '../core/settings.js';
import { exportPayload, importToPatch, ImportError } from '../core/migrations.js';
import { store, getModule, setModule, resetModule, setCore, getAllForExport, applyImport } from '../core/storage.js';
import { t, lang } from '../core/i18n.js';

const $ = (id) => document.getElementById(id);
const notify = createNotifier();
let st = null;
let lastWrite = 0;

const field = (key) => CORE_SCHEMA.find((f) => f.key === key);
/** À appeler AVANT d'écrire : la page n'a pas à se redessiner pour ses propres modifications. */
const mine = () => { lastWrite = Date.now(); };
const saved = () => { lastWrite = Date.now(); notify(t('common_saved')); };

const SECTIONS = [
  { id: 'general', label: 'opt_general', icon: 'home' },
  ...MODULES.map((m) => ({ id: `mod-${m.id}`, label: m.name, module: m })),
  { id: 'appearance', label: 'opt_appearance', icon: 'palette' },
  { id: 'technical', label: 'opt_technical', icon: 'settings' },
  { id: 'privacy', label: 'opt_privacy', icon: 'shield' },
  { id: 'transfer', label: 'opt_transfer', icon: 'transfer' },
  { id: 'about', label: 'opt_about', icon: 'info' },
];

const card = (title, ...body) => h('section', { class: 'card opt-card' }, title ? h('h2', { class: 'opt-card__title', text: title }) : null, ...body);

/* ───────────── Sections ───────────── */

/** Configuration à faire : config.txt absent, vide ou en erreur (sinon, comme en 3.0.0, rien n'est demandé). */
// Après le premier enregistrement depuis l'écran de configuration, il reste affiché (avec sa confirmation)
// jusqu'au prochain chargement de la page.
let justConfigured = false;
let editorOpen = false; // « Modifier les adresses » déplié dans Technique
const setupNeeded = () => st.config.state !== 'ok' || justConfigured;
const editor = () => configEditor({ modules: MODULES, notify, onApplied: (next) => { if (setupNeeded()) justConfigured = true; st = next; renderAll(); } });

function generalPanel() {
  const legacy = st.legacy?.['caller-file'];
  const setup = setupNeeded()
    ? card(t('cfg_setup_title'),
      h('p', { class: 'muted', text: t(st.config.state === 'ok' ? 'cfg_setup_done' : st.config.state === 'invalid' ? 'cfg_setup_invalid' : 'cfg_setup_intro') }),
      configBanner(st, MODULES),
      legacy ? banner({ kind: 'info', title: t('cfg_legacyTitle'), items: Object.entries(legacy).map(([k, v]) => h('span', {}, h('code', { text: k }), ` : ${v}`)) }) : null,
      editor())
    : null;
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_general') }), h('p', { class: 'muted', text: t('opt_general_intro') })),
    card(null, settingRow({
      label: t('core_enabled'), help: t('core_enabled_help'),
      control: (id) => switchEl({ checked: st.core.enabled, labelledBy: id, size: 'lg', onChange: async (on) => { mine(); st = await send('core:set-enabled', { enabled: on }); saved(); renderAll(); } }),
    })),
    setup,
    card(null, settingRow({
      label: t(field('copyNational').label), help: t(field('copyNational').help),
      control: (id) => countrySelect({ value: st.core.copyNational, labelledBy: id, onChange: async (v) => { mine(); await setCore({ copyNational: v }); saved(); } }),
    })),
    card(t('opt_modules'), h('div', { class: `mod-cards${st.core.enabled ? '' : ' is-dim'}` }, ...MODULES.map(moduleCard))),
  ];
}

const FREQUENT_COUNTRIES = ['BE', 'FR', 'NL', 'LU', 'DE'];

/** Liste des pays (noms dans la langue de l'interface) : « Aucun », pays voisins, puis tous les autres par ordre alphabétique. */
function countrySelect({ value, labelledBy, onChange }) {
  const names = new Intl.DisplayNames([lang()], { type: 'region' });
  const name = (c) => { try { return names.of(c); } catch { return c; } };
  const all = (globalThis.libphonenumber?.getCountries() || FREQUENT_COUNTRIES).filter((c) => !FREQUENT_COUNTRIES.includes(c));
  const opt = (c) => h('option', { value: c, text: name(c) });
  const sel = h('select', { class: 'input input--select', 'aria-labelledby': labelledBy },
    h('option', { value: 'none', text: t('core_copyNational_none') }),
    h('optgroup', { label: t('core_copyNational_frequent') }, ...FREQUENT_COUNTRIES.map(opt)),
    h('optgroup', { label: t('core_copyNational_others') }, ...all.map((c) => [c, name(c)]).sort((a, b) => a[1].localeCompare(b[1], lang())).map(([c]) => opt(c))));
  sel.value = value;
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

/** Carte d'un module (Général) : nom, rôle, état, interrupteur et accès à ses réglages. */
function moduleCard(mod) {
  const s = st.status[mod.id];
  const nameId = `gen-${mod.id}-name`;
  return h('div', { class: 'mod-card' },
    h('span', { class: 'mod-card__icon' }, moduleIcon(mod, { size: mod.iconColor ? 32 : 22 })),
    h('div', { class: 'mod-card__body' },
      h('div', { class: 'mod-card__head' }, h('strong', { class: 'mod-card__name', id: nameId, text: t(mod.name) }),
        s.enabled && !s.ready ? h('span', { class: 'badge badge--warn', text: t('popup_paused') }) : null),
      h('p', { class: 'mod-card__desc', text: t(mod.description) }),
      h('a', { class: 'mod-card__link', href: `#mod-${mod.id}` }, icon('settings', { size: 14 }), h('span', { text: t('opt_settings') }))),
    switchEl({ checked: s.enabled, labelledBy: nameId, onChange: async (on) => { mine(); st = await send('core:set-enabled', { module: mod.id, enabled: on }); saved(); renderAll(); } }));
}

/** Technique : configuration du cabinet, outils de chaque module, dépannage, mode débogage (rien à toucher en temps normal). */
async function technicalPanel() {
  const reload = async () => { st = await send('core:reload-config'); notify(t('cfg_reloaded')); renderAll(); };
  const moduleCards = [];
  for (const mod of MODULES) {
    const ui = mod.ui ? await import(chrome.runtime.getURL(mod.ui)).catch(() => null) : null;
    if (!ui?.renderTechnical) continue;
    const node = await ui.renderTechnical({ mod, settings: await getModule(mod), status: st.status[mod.id], config: st.config, notify, send });
    if (node) moduleCards.push(h('section', { class: 'card opt-card' },
      h('h2', { class: 'opt-card__title opt-card__title--icon' }, moduleIcon(mod, { size: mod.iconColor ? 22 : 18 }), h('span', { text: t(mod.name) })), node));
  }
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_technical') }), h('p', { class: 'muted', text: t('opt_technical_intro') })),
    card(t('cfg_title'),
      h('p', { class: 'muted', text: t('cfg_intro') }),
      configDetails(st, MODULES),
      h('div', { class: 'actions' }, button(t('cfg_reload'), { iconName: 'refresh', onClick: reload })),
      setupNeeded() ? null : h('details', { class: 'cfg-ed__wrap', open: editorOpen, ontoggle: (e) => { editorOpen = e.currentTarget.open; } }, h('summary', { text: t('cfg_ed_title') }), editor())),
    ...moduleCards,
    card(t('diag_title'), troubleshootingBlock(notify)),
    card(t('opt_advanced'), settingRow({
      label: t(field('debug').label), help: t(field('debug').help),
      control: (id) => switchEl({ checked: st.core.debug, labelledBy: id, onChange: async (v) => { mine(); await setCore({ debug: v }); saved(); } }),
    })),
  ];
}

async function modulePanel(mod) {
  const s = st.status[mod.id];
  const settings = await getModule(mod);
  const nameId = `opt-${mod.id}-title`;
  const ui = mod.ui ? await import(chrome.runtime.getURL(mod.ui)).catch(() => null) : null;
  const extraBox = h('div');
  const fillExtra = async (current) => {
    const node = await ui?.renderOptions?.({ mod, settings: current, status: s, config: st.config, notify, send });
    extraBox.replaceChildren(...(node ? [node] : []));
    return !!node;
  };
  const hasExtra = await fillExtra(settings);
  // Les blocs propres au module (avertissements, aperçu) suivent les réglages modifiés.
  const onChange = async (key, value) => { mine(); const next = await setModule(mod, { [key]: value }); saved(); await fillExtra(next); };
  let state;
  if (!st.core.enabled) state = banner({ kind: 'info', text: t('opt_modLumodOff') });
  else if (s.enabled && !s.ready) state = configBanner(st, [mod]);
  return [
    h('header', { class: 'opt-head opt-head--module' },
      h('span', { class: 'opt-head__icon' }, moduleIcon(mod, { size: mod.iconColor ? 44 : 28 })),
      h('div', { class: 'opt-head__text' }, h('h1', { id: nameId, text: t(mod.name) }), h('p', { class: 'muted', text: t(mod.description) })),
      switchEl({ checked: s.enabled, labelledBy: nameId, size: 'lg', onChange: async (on) => { mine(); st = await send('core:set-enabled', { module: mod.id, enabled: on }); saved(); renderAll(); } })),
    state,
    (mod.settings || []).some((f) => !f.internal) ? card(t('opt_settings'), ...renderSettings(mod, settings, onChange)) : null,
    hasExtra ? card(t('opt_tools'), extraBox) : null,
    h('div', { class: 'actions actions--end' }, confirmButton(t('opt_resetModule'), t('common_confirm'), async () => {
      mine();
      await resetModule(mod);
      saved();
      renderAll();
    }, { kind: '', iconName: 'refresh' })),
  ];
}

function appearancePanel() {
  const f = field('theme');
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_appearance') })),
    card(null, settingRow({
      label: t(f.label), help: t(f.help),
      control: (id) => choiceEl({ options: f.options, value: st.core.theme, labelledBy: id, onChange: async (v) => { mine(); await setCore({ theme: v }); saved(); } }),
    })),
  ];
}

function privacyPanel() {
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_privacy') })),
    card(null,
      h('ul', { class: 'bullets' }, ['privacy_short1', 'privacy_short2', 'privacy_short3', 'privacy_short4', 'privacy_short5', 'privacy_short6'].map((k) => h('li', { text: t(k) }))),
      h('div', { class: 'actions' },
        h('a', { class: 'btn btn--primary', href: 'legal.html', target: '_blank', rel: 'noopener' }, icon('shield', { size: 16 }), h('span', { text: t('opt_readLegal') })),
        // 4.0.0 : la même politique sur le site de Lumod (adresse donnée au Chrome Web Store).
        h('a', { class: 'btn', href: `${AUTHOR.site}confidentialite.html`, target: '_blank', rel: 'noopener noreferrer' }, icon('external', { size: 16 }), h('span', { text: t('opt_privacyOnline') })))),
  ];
}

function transferPanel() {
  const report = h('div', { class: 'stack', 'aria-live': 'polite' });
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const current = await getAllForExport(MODULES);
      const { source, patch, ignored } = importToPatch(await file.text(), current, MODULES);
      lastWrite = Date.now();
      await applyImport(patch);
      if (patch['lumod.configText'] !== undefined) await send('core:reload-config');
      report.replaceChildren(banner({
        kind: 'ok', title: t('opt_imported', t(`opt_importSource_${source.replace('-', '_')}`)),
        items: ignored.map((i) => h('span', {}, h('code', { text: i.key }), ` — ${t(`opt_importIgnored_${i.reason}`)}`)),
      }));
      notify(t('opt_importDone'));
      st = await fetchStatus();
      renderAll({ keep: 'transfer' });
    } catch (e) {
      report.replaceChildren(banner({ kind: 'error', text: t(e instanceof ImportError && e.code === 'json' ? 'opt_importJson' : 'opt_importInvalid') }));
    }
  });
  const doExport = async () => {
    const body = JSON.stringify(exportPayload(await getAllForExport(MODULES), MODULES, version()), null, 2);
    const a = h('a', { href: URL.createObjectURL(new Blob([body], { type: 'application/json' })), download: 'lumod-reglages.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify(t('opt_exported'));
  };
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_transfer') })),
    card(null,
      settingRow({ label: t('opt_export'), help: t('opt_export_help'), control: button(t('opt_exportBtn'), { iconName: 'transfer', onClick: doExport }) }),
      settingRow({ label: t('opt_import'), help: t('opt_import_help'), control: h('div', {}, button(t('opt_importBtn'), { iconName: 'transfer', onClick: () => fileInput.click() }), fileInput) }),
      report),
  ];
}

function aboutPanel() {
  return [
    h('header', { class: 'opt-head' }, h('h1', { text: t('opt_about') })),
    card(null,
      h('div', { class: 'about-id' }, h('img', { src: '../icons/lumod.svg', width: '64', height: '64', alt: '' }),
        h('div', {}, h('p', { class: 'about-id__name', text: APP_NAME }), h('p', { class: 'muted', text: t('common_version', version()) }), h('p', { class: 'muted', text: t('about_tagline') }))),
      h('p', { text: t('about_by', AUTHOR.name) }),
      h('dl', { class: 'contact' },
        h('dt', { text: t('about_contact') }),
        h('dd', {}, h('a', { href: `mailto:${AUTHOR.email}`, text: AUTHOR.email })),
        h('dd', { class: 'muted', text: t('about_country') })),
      h('p', { class: 'muted', text: t('about_independent') }),
      h('p', { class: 'muted', text: t('legal_terms_aid') }),
      h('p', { class: 'muted', text: t('about_sync') }),
      h('p', { class: 'muted small', text: t('about_thirdParty') }),
      h('p', { class: 'small', text: `${AUTHOR.copyright} · ${t('about_license', AUTHOR.license)}` }),
      h('p', {}, h('a', { href: AUTHOR.source, target: '_blank', rel: 'noopener noreferrer', text: t('about_source') }),
        ' · ', h('a', { href: AUTHOR.site, target: '_blank', rel: 'noopener noreferrer', text: t('about_site') })),
      h('p', {}, h('a', { href: 'legal.html', target: '_blank', rel: 'noopener', text: t('popup_privacy') }))),
  ];
}

/* ───────────── Onglets ───────────── */

let current = 'general';

function selectTab(id, focus = false) {
  if (!SECTIONS.some((s) => s.id === id)) id = 'general';
  current = id;
  for (const s of SECTIONS) {
    const tab = $(`tab-${s.id}`);
    const panel = $(`panel-${s.id}`);
    const on = s.id === id;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    panel.hidden = !on;
  }
  if (focus) $(`tab-${id}`).focus();
  if (location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
}

function buildNav() {
  const nav = $('nav');
  const panels = $('panels');
  for (const s of SECTIONS) {
    const tab = h('button', {
      type: 'button', role: 'tab', id: `tab-${s.id}`, class: 'opt-nav__tab', 'aria-controls': `panel-${s.id}`, 'aria-selected': 'false',
      onclick: () => selectTab(s.id),
    }, s.module ? moduleIcon(s.module, { size: s.module.iconColor ? 22 : 18 }) : icon(s.icon), h('span', { text: t(s.label) }), h('span', { class: 'opt-nav__badge', id: `badge-${s.id}` }));
    nav.append(tab);
    panels.append(h('section', { role: 'tabpanel', id: `panel-${s.id}`, class: 'opt-panel', 'aria-labelledby': `tab-${s.id}`, tabindex: '-1', hidden: true }));
  }
  nav.addEventListener('keydown', (e) => {
    const i = SECTIONS.findIndex((s) => s.id === current);
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); selectTab(SECTIONS[(i + d + SECTIONS.length) % SECTIONS.length].id, true); }
    if (e.key === 'Home') { e.preventDefault(); selectTab(SECTIONS[0].id, true); }
    if (e.key === 'End') { e.preventDefault(); selectTab(SECTIONS[SECTIONS.length - 1].id, true); }
  });
  window.addEventListener('hashchange', () => selectTab(location.hash.slice(1)));
}

/** Redessine les sections ; « keep » garde une section telle quelle (ex. compte rendu d'import). */
async function renderAll({ keep } = {}) {
  if (!st) st = await fetchStatus();
  if (!st?.core) return;
  const render = {
    general: generalPanel, technical: technicalPanel, appearance: appearancePanel, privacy: privacyPanel, transfer: transferPanel, about: aboutPanel,
  };
  for (const s of SECTIONS) {
    if (s.id !== keep) {
      const nodes = s.module ? await modulePanel(s.module) : await render[s.id]();
      $(`panel-${s.id}`).replaceChildren(...nodes.filter(Boolean));
    }
    const badge = $(`badge-${s.id}`);
    const ms = s.module && st.status[s.module.id];
    badge.textContent = ms ? (ms.enabled && !ms.ready ? t('popup_paused') : !ms.enabled ? t('common_off') : '') : '';
    badge.hidden = !badge.textContent;
  }
}

async function main() {
  await initPage();
  $('version').textContent = t('common_version', version());
  buildNav();
  st = await fetchStatus();
  await renderAll();
  selectTab(location.hash.slice(1) || 'general');
  let pending;
  store.onChanged((changes) => {
    // Réglages ou adresses modifiés sur un autre poste (synchronisation Chrome) ou dans une autre page.
    const keys = Object.keys(changes);
    if (!keys.some((k) => k === 'core' || k.startsWith('mod.') || k === 'lumod.configText')) return;
    if (Date.now() - lastWrite < 600) return; // modification faite ici : déjà affichée
    clearTimeout(pending);
    pending = setTimeout(async () => { st = await fetchStatus(); renderAll(); }, keys.includes('lumod.configText') ? 400 : 120);
  });
}

main();
