/*!
 * Lumod — construction d'éléments et icônes (jamais d'innerHTML).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** h('div', { class: 'x', onclick: fn }, 'texte', enfant). Attributs false/null/undefined ignorés. */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

/** text découpé en nœuds : plages [début, fin[ dans <mark class="hl"> (lettres cherchées), le reste en texte brut. */
export function markRanges(text, ranges) {
  const src = String(text ?? '');
  if (!ranges?.length) return [src];
  const out = [];
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a > pos) out.push(src.slice(pos, a));
    out.push(h('mark', { class: 'hl', text: src.slice(a, b) }));
    pos = b;
  }
  if (pos < src.length) out.push(src.slice(pos));
  return out;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

// Icônes au trait (24×24, épaisseur 2), dessinées pour Lumod.
const PATHS = {
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68 1.65 1.65 0 0 0 10 3.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  palette: 'M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.3-4-7.7-9-7.7zM7.5 12.5h.01M9.5 8h.01M14.5 8h.01',
  shield: 'M12 3 4 6v6c0 4.6 3.4 8.2 8 9 4.6-.8 8-4.4 8-9V6z',
  transfer: 'M7 4v12M3 12l4 4 4-4M17 20V8M13 12l4-4 4 4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  copy: 'M9 9h10v12H9zM5 15H4V3h12v1',
  check: 'M5 12.5 10 17l9-10',
  alert: 'M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z',
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  power: 'M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0',
  keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
  play: 'M8 5v14l11-7z',
};

export function icon(name, { size = 18, cls = 'icon' } = {}) {
  return svg('svg', { viewBox: '0 0 24 24', width: String(size), height: String(size), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: cls },
    svg('path', { d: PATHS[name] || PATHS.info }));
}

/**
 * Icône SVG d'un module (fichier déclaré). Monochrome : teintée par la couleur du texte (masque CSS).
 * En couleur (iconColor) : affichée telle quelle, avec la version simplifiée (iconSmall) sous 22 px.
 */
export function moduleIcon(mod, { size = 22 } = {}) {
  if (mod.iconColor) {
    const file = size < 22 && mod.iconSmall ? mod.iconSmall : mod.icon;
    return h('img', { class: 'mod-icon mod-icon--color', src: chrome.runtime.getURL(file), width: String(size), height: String(size), alt: '' });
  }
  const url = chrome.runtime.getURL(mod.icon);
  return h('span', { class: 'mod-icon', 'aria-hidden': 'true', style: { width: `${size}px`, height: `${size}px`, maskImage: `url("${url}")`, webkitMaskImage: `url("${url}")` } });
}

/** Petit drapeau SVG (les émojis de drapeau ne s'affichent pas sous Windows). */
export function flagSvg(country) {
  const flags = {
    BE: { dir: 'v', c: ['#000000', '#FAE042', '#ED2939'] },
    FR: { dir: 'v', c: ['#0055A4', '#FFFFFF', '#EF4135'] },
    IT: { dir: 'v', c: ['#009246', '#FFFFFF', '#CE2B37'] },
    NL: { dir: 'h', c: ['#AE1C28', '#FFFFFF', '#21468B'] },
    DE: { dir: 'h', c: ['#000000', '#DD0000', '#FFCE00'] },
    LU: { dir: 'h', c: ['#ED2939', '#FFFFFF', '#00A1DE'] },
  }[country];
  if (!flags) return null;
  const el = svg('svg', { viewBox: '0 0 3 2', width: '24', height: '16', class: 'flag', 'aria-hidden': 'true', focusable: 'false' });
  flags.c.forEach((fill, i) => el.append(flags.dir === 'v'
    ? svg('rect', { x: i, y: 0, width: 1, height: 2, fill })
    : svg('rect', { x: 0, y: (i * 2) / 3, width: 3, height: 2 / 3, fill })));
  return el;
}

/** Message au service worker (null si indisponible). */
export async function send(type, payload = {}) {
  try {
    return await chrome.runtime.sendMessage({ type, ...payload });
  } catch {
    return null;
  }
}

/** État complet de Lumod ; réessaie quelques fois si le service worker est en train de démarrer. */
export async function fetchStatus(type = 'core:status', payload = {}) {
  for (let i = 0; i < 20; i++) {
    const r = await send(type, payload);
    if (r?.core) return r;
    await new Promise((res) => setTimeout(res, 150));
  }
  return null;
}
