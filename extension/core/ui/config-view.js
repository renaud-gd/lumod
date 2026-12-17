/*!
 * Lumod — affichage de l'état de config.txt (bandeau d'aide, détails) commun au popup et aux options.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { h } from './dom.js';
import { banner, button } from './components.js';
import { t } from '../i18n.js';

/** Problème lisible : « Ligne 3 — oa_url (http://…) : l'adresse doit commencer par https:// ». */
export function problemText(p) {
  const reason = t(`cfg_err_${p.code}`);
  const key = p.key ? `${p.key}${p.value ? ` (${p.value})` : ''} : ` : '';
  return p.line ? t('cfg_problemLine', String(p.line), `${key}${reason}`) : `${key}${reason}`;
}

/** Noms des modules qui ont besoin d'une clé. */
const usersOf = (key, modules) => modules
  .filter((m) => (m.config || []).some((c) => c.key === key) || (m.needsOaHosts && key === 'oa_url'))
  .map((m) => t(m.name)).join(', ');

/**
 * Bandeau d'aide si un module activé attend sa configuration ; null sinon.
 * st : réponse de core:status ; modules : registre.
 */
export function configBanner(st, modules, { onReload, onSetup } = {}) {
  const waiting = modules.filter((m) => st.status[m.id]?.enabled && !st.status[m.id]?.ready);
  if (!st.core.enabled || !waiting.length) return null;
  const cfg = st.config;
  const items = [];
  const seen = new Set(); // une même adresse manquante n'est citée qu'une fois, quel que soit le nombre de modules
  for (const m of waiting) {
    for (const k of st.status[m.id].missing) {
      if (seen.has(k)) continue;
      seen.add(k);
      items.push(h('span', {}, h('code', { text: k }), ` — ${t('cfg_keyMissing', usersOf(k, modules))}`));
    }
    for (const k of st.status[m.id].invalid) {
      if (seen.has(k)) continue;
      seen.add(k);
      const p = cfg.problems.find((x) => x.key === k && x.severity === 'error');
      items.push(h('span', {}, h('code', { text: k }), ` — ${p ? problemText(p) : t('cfg_err_badUrl')}`));
    }
  }
  for (const p of cfg.problems.filter((x) => x.severity === 'error' && !x.key)) items.push(h('span', { text: problemText(p) }));
  const legacy = st.legacy?.['caller-file']?.baseUrl;
  if (legacy && waiting.some((m) => st.status[m.id].missing.includes('oa_url'))) items.push(h('span', {}, t('cfg_legacyHint'), ' ', h('code', { text: `oa_url = ${legacy}` })));
  const title = cfg.state === 'invalid' ? t('cfg_bannerInvalid') : t('cfg_bannerMissing');
  return banner({
    kind: 'warn', title, items,
    actions: [
      onSetup ? button(t('cfg_setup_btn'), { kind: 'primary', iconName: 'settings', onClick: onSetup }) : null,
      onReload ? button(t('cfg_reload'), { iconName: 'refresh', onClick: onReload }) : null,
    ].filter(Boolean),
  });
}

const HOST_STATE = {
  valid: ['badge--ok', 'cfg_host_valid'],
  invalid: ['badge--warn', 'cfg_host_invalid'],
  ignored: ['badge--off', 'cfg_host_ignored'],
  absent: ['badge--off', 'cfg_host_absent'],
  derived: ['badge', 'cfg_host_derived'],
};

/** Liste des hôtes OrthoADVANCE détectés dans config.txt (domaine seul) avec leur état. */
export function hostsList(st, { compact = false } = {}) {
  const entries = st.config.entries || [];
  const rows = entries.map((e) => {
    const [cls, key] = HOST_STATE[e.status] || HOST_STATE.absent;
    const reason = e.status === 'invalid' ? ` — ${t(`cfg_err_${e.code}`)}` : e.status === 'ignored' ? ` — ${t('cfg_host_ignored_help')}` : '';
    return h('li', { class: `host host--${e.status}` },
      h('span', { class: `badge ${cls}`, text: t(key) }),
      h('code', { class: 'host__key', text: e.key }),
      e.value ? h('span', { class: 'mono host__value', text: e.value }) : null,
      reason && !compact ? h('span', { class: 'host__reason', text: reason }) : null);
  });
  const valid = entries.filter((e) => e.status === 'valid' || e.status === 'derived').length;
  return h('div', { class: 'hosts' },
    h('p', { class: 'hosts__summary' }, h('strong', { text: t('cfg_hosts_title') }), ' ', h('span', { class: 'muted', text: t('cfg_hosts_count', String(valid)) })),
    h('ul', { class: 'hosts__list' }, rows));
}

/** Détails pour la page d'options > Général. */
export function configDetails(st, modules) {
  const cfg = st.config;
  const stateBadge = { ok: ['badge--ok', 'cfg_state_ok'], missing: ['badge--warn', 'cfg_state_missing'], empty: ['badge--warn', 'cfg_state_empty'], invalid: ['badge--warn', 'cfg_state_invalid'] }[cfg.state];
  const when = new Date(cfg.readAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
  const rows = [];
  const seen = new Set(['oa_url', 'oa_front_url', 'oa_front2_url']);
  for (const mod of modules) {
    for (const d of mod.config || []) {
      if (seen.has(d.key)) continue;
      seen.add(d.key);
      const v = cfg.values[d.key];
      const shown = v === undefined ? null : Array.isArray(v) ? v : [v];
      rows.push(h('tr', {},
        h('th', { scope: 'row' }, h('code', { text: d.key })),
        h('td', {}, shown ? shown.map((x) => h('div', { class: 'mono cfg-value', text: x })) : h('span', { class: 'muted', text: t(d.required ? 'cfg_valueMissingRequired' : 'cfg_valueMissingOptional') }),
          cfg.derived[d.key] ? h('span', { class: 'badge', text: t('cfg_derived') }) : null),
        h('td', { class: 'muted', text: t(d.description) })));
    }
  }
  return h('div', { class: 'stack' },
    h('p', {}, h('span', { class: `badge ${stateBadge[0]}`, text: t(stateBadge[1]) }), ' ', h('span', { class: 'muted', text: t('cfg_readAt', when) })),
    cfg.source ? h('p', { class: 'muted', text: t(cfg.source === 'chrome' ? 'cfg_source_chrome' : 'cfg_source_file') }) : null,
    hostsList(st),
    rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'cfg-table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: t('cfg_colKey') }), h('th', { scope: 'col', text: t('cfg_colValue') }), h('th', { scope: 'col', text: t('cfg_colUse') }))),
      h('tbody', {}, rows))) : null,
    cfg.problems.length ? h('ul', { class: 'problems' }, cfg.problems.map((p) => h('li', { class: p.severity, text: problemText(p) }))) : null);
}
