/*!
 * Lumod — Appel rapide : icône du bouton d'appel (source vectorielle unique, redessinée d'après logo-appel.png).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Disque bleu-turquoise, combiné blanc, pastille verte reliée en haut à droite avec contour blanc.
// Géométrie mesurée au pixel sur le logo fourni (voir tools/logo.mjs). Deux dessins : « full » (22 px et plus)
// et « small » (moins de 22 px : pastille unique agrandie, combiné épaissi). Fond transparent.
// Utilisé par le script de page (DOM), par le popup et les options, et par tools/make-call-icons.mjs (PNG).
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.CALL_ICON) return;

  // Combiné tracé sur logo-appel.png (tools/trace-handset.mjs), identique au logo fourni.
  const HANDSET = 'M12.34 8.8C12.71 9.23 13.81 10.51 14.17 10.95C14.53 11.4 14.42 11.32 14.48 11.48C14.54 11.65 14.55 11.79 14.53 11.95C14.52 12.11 14.45 12.31 14.38 12.45C14.31 12.59 14.34 12.56 14.11 12.8C13.87 13.04 13.18 13.67 12.97 13.89C12.75 14.11 12.85 14.05 12.82 14.14C12.78 14.23 12.76 14.32 12.77 14.42C12.77 14.52 12.78 14.6 12.84 14.73C12.91 14.86 12.99 14.97 13.16 15.2C13.33 15.43 13.61 15.8 13.87 16.11C14.13 16.42 14.46 16.78 14.7 17.05C14.95 17.31 15.07 17.43 15.36 17.7C15.65 17.97 16.13 18.4 16.45 18.67C16.78 18.93 17.09 19.18 17.3 19.31C17.5 19.44 17.57 19.42 17.67 19.44C17.78 19.46 17.84 19.44 17.92 19.42C18.01 19.4 17.93 19.51 18.17 19.3C18.41 19.09 19.1 18.38 19.36 18.15C19.61 17.92 19.56 17.97 19.7 17.91C19.84 17.85 20.04 17.79 20.2 17.78C20.36 17.76 20.54 17.8 20.67 17.85C20.81 17.89 20.84 17.91 21.02 18.03C21.19 18.15 21.29 18.25 21.7 18.59C22.11 18.94 23.14 19.79 23.48 20.1C23.83 20.41 23.71 20.33 23.78 20.45C23.86 20.57 23.9 20.7 23.94 20.83C23.97 20.95 23.98 21.08 23.97 21.2C23.97 21.32 23.94 21.44 23.9 21.55C23.86 21.66 24.02 21.55 23.73 21.86C23.45 22.17 22.51 23.1 22.17 23.4C21.84 23.7 21.91 23.59 21.73 23.68C21.56 23.76 21.35 23.84 21.14 23.89C20.93 23.94 20.66 23.97 20.48 23.98C20.31 24 20.25 23.98 20.11 23.96C19.97 23.94 19.81 23.92 19.64 23.88C19.47 23.83 19.54 23.9 19.11 23.69C18.68 23.47 17.73 23 17.05 22.59C16.36 22.17 15.61 21.65 15.02 21.2C14.42 20.75 13.95 20.35 13.45 19.89C12.95 19.43 12.48 18.96 12.01 18.42C11.53 17.89 11.04 17.28 10.6 16.67C10.16 16.07 9.76 15.43 9.38 14.8C9.01 14.16 8.58 13.29 8.37 12.86C8.16 12.43 8.18 12.43 8.13 12.23C8.07 12.04 8.06 11.86 8.05 11.7C8.04 11.54 8.04 11.41 8.06 11.27C8.08 11.12 8.11 10.97 8.15 10.83C8.2 10.68 8.25 10.54 8.32 10.39C8.4 10.24 8.5 10.08 8.59 9.95C8.69 9.82 8.63 9.87 8.89 9.62C9.15 9.36 9.85 8.69 10.14 8.44C10.43 8.19 10.46 8.19 10.61 8.12C10.76 8.05 10.89 8.02 11.05 8.02C11.21 8.02 11.43 8.07 11.58 8.12C11.73 8.18 11.83 8.25 11.95 8.37C12.08 8.48 11.97 8.37 12.34 8.8Z';
  const CHECK = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';

  /** Couleurs par état (palette du logo fourni ; jamais celles de la page). */
  const STATES = {
    normal: { disk: '#0f798c', dot: '#44d59e', ring: '#ffffff', glyph: '#ffffff' },
    hover: { disk: '#1a94aa', dot: '#44d59e', ring: '#ffffff', glyph: '#ffffff' },
    disabled: { disk: '#9aa6aa', dot: '#c6cdd0', ring: '#ffffff', glyph: '#ffffff' },
    calling: { disk: '#44d59e', dot: '#0f798c', ring: '#ffffff', glyph: '#ffffff' },
  };

  // Disque, pastille (deux disques reliés) et son contour blanc — limité au disque, comme sur le logo.
  // <géométrie> (générée par tools/sync-call-geometry.mjs depuis tools/logo.mjs — ne pas modifier à la main)
  const GEOMETRY = {"full":{"disk":{"cx":15.97,"cy":16.53,"r":13.28},"ring":"M26.22 8.98L26.22 8.9L26.22 8.82L26.24 8.74L26.26 8.66L26.3 8.58L26.34 8.51L26.39 8.44L26.44 8.38L26.51 8.33L26.58 8.28L26.65 8.24L26.73 8.21L26.81 8.19L26.89 8.18L26.97 8.18L26.97 8.18L27.43 8.17L27.87 8.1L28.31 7.98L28.73 7.81L29.13 7.59L29.5 7.32L29.83 7.01L30.12 6.67L30.37 6.29L30.58 5.89L30.73 5.46L30.84 5.02L30.89 4.57L30.88 4.12L30.82 3.67L30.71 3.23L30.55 2.8L30.34 2.4L30.08 2.03L29.78 1.69L29.44 1.39L29.07 1.13L28.66 0.92L28.24 0.76L27.8 0.65L27.35 0.59L26.9 0.58L26.45 0.63L26.01 0.74L25.58 0.89L25.18 1.1L24.8 1.35L24.46 1.64L24.15 1.98L23.88 2.34L23.66 2.74L23.49 3.16L23.37 3.6L23.3 4.04L23.29 4.5L23.33 4.95L23.33 4.95L23.34 5.03L23.34 5.11L23.33 5.2L23.31 5.28L23.28 5.35L23.24 5.43L23.19 5.5L23.14 5.56L23.08 5.62L23.01 5.67L22.94 5.71L22.87 5.74L22.79 5.77L22.71 5.78L22.62 5.79L22.62 5.79L22.2 5.82L21.78 5.91L21.38 6.04L20.99 6.22L20.63 6.45L20.3 6.71L20 7.02L19.75 7.36L19.53 7.72L19.36 8.11L19.24 8.52L19.16 8.94L19.14 9.36L19.17 9.79L19.25 10.2L19.37 10.61L19.55 11L19.77 11.36L20.03 11.69L20.33 12L20.67 12.26L21.03 12.48L21.42 12.65L21.82 12.78L22.24 12.86L22.67 12.89L23.09 12.87L23.51 12.79L23.92 12.67L24.31 12.5L24.67 12.28L25.01 12.03L25.32 11.73L25.58 11.4L25.81 11.04L25.99 10.65L26.12 10.25L26.21 9.83L26.24 9.41L26.22 8.98Z","dot":"M25.23 9.08L25.22 8.89L25.23 8.69L25.27 8.5L25.33 8.31L25.4 8.13L25.5 7.96L25.62 7.8L25.75 7.66L25.9 7.53L26.07 7.42L26.24 7.33L26.42 7.26L26.61 7.21L26.81 7.18L27 7.18L27 7.18L27.34 7.17L27.67 7.12L27.99 7.03L28.3 6.91L28.59 6.74L28.86 6.55L29.11 6.32L29.32 6.07L29.51 5.79L29.66 5.49L29.77 5.18L29.85 4.85L29.89 4.52L29.88 4.19L29.84 3.85L29.76 3.53L29.64 3.22L29.48 2.92L29.29 2.65L29.07 2.4L28.82 2.18L28.55 1.99L28.25 1.83L27.94 1.71L27.61 1.63L27.28 1.59L26.95 1.58L26.62 1.62L26.29 1.7L25.98 1.81L25.68 1.96L25.4 2.15L25.15 2.36L24.92 2.61L24.73 2.88L24.56 3.17L24.44 3.48L24.35 3.8L24.3 4.13L24.29 4.47L24.32 4.8L24.32 4.8L24.34 4.99L24.34 5.19L24.31 5.39L24.26 5.58L24.19 5.76L24.1 5.93L23.99 6.1L23.87 6.25L23.72 6.38L23.57 6.5L23.4 6.6L23.22 6.68L23.03 6.74L22.84 6.78L22.64 6.79L22.64 6.79L22.34 6.81L22.04 6.87L21.75 6.97L21.47 7.1L21.21 7.26L20.97 7.45L20.76 7.67L20.58 7.92L20.42 8.18L20.3 8.46L20.21 8.75L20.16 9.05L20.14 9.36L20.16 9.66L20.22 9.96L20.31 10.25L20.43 10.53L20.59 10.79L20.78 11.03L21 11.25L21.24 11.44L21.5 11.59L21.78 11.72L22.07 11.81L22.37 11.87L22.67 11.89L22.98 11.87L23.28 11.82L23.57 11.73L23.85 11.61L24.11 11.46L24.36 11.27L24.58 11.06L24.77 10.82L24.93 10.56L25.06 10.28L25.15 9.99L25.22 9.69L25.24 9.39L25.23 9.08Z","glyph":{"transform":"","stroke":0}},"small":{"disk":{"cx":15.97,"cy":16.53,"r":13.28},"ring":"M19.5 6.8a5.7 5.7 0 1 0 11.4 0a5.7 5.7 0 1 0 -11.4 0Z","dot":"M20.9 6.8a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0 -8.6 0Z","glyph":{"transform":"translate(-1.1 -0.8) scale(1.07)","stroke":1.3}}};
  // </géométrie>

  const variantFor = (px) => (px < 22 ? 'small' : 'full');
  let uid = 0;

  /** SVG en texte, couleurs fixes (fichiers .svg et PNG générés). */
  function toSvgString(variant, state = 'normal', { size = 32 } = {}) {
    const g = GEOMETRY[variant]; const c = STATES[state]; const id = `lc${++uid}`;
    const disk = (fill) => `<circle cx="${g.disk.cx}" cy="${g.disk.cy}" r="${g.disk.r}" fill="${fill}"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">`
      + `<defs><clipPath id="${id}">${disk('#000')}</clipPath></defs>${disk(c.disk)}`
      + `<path d="${g.ring}" fill="${c.ring}" clip-path="url(#${id})"/><path d="${g.dot}" fill="${c.dot}"/>`
      + `<path d="${HANDSET}"${g.glyph.transform ? ` transform="${g.glyph.transform}"` : ''} fill="${c.glyph}" stroke="${c.glyph}" stroke-width="${g.glyph.stroke}" stroke-linejoin="round"/></svg>`;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

  /** SVG en DOM, couleurs pilotées par CSS (classes ci-disk, ci-ring, ci-dot, ci-glyph) pour les états. */
  function buildSvg(variant) {
    const g = GEOMETRY[variant]; const id = `lumod-ci-${++uid}`;
    const svg = el('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false', class: `ci ci--${variant}` });
    const clip = el('clipPath', { id });
    clip.appendChild(el('circle', { cx: g.disk.cx, cy: g.disk.cy, r: g.disk.r }));
    const defs = el('defs', {});
    defs.appendChild(clip);
    svg.append(
      defs,
      el('circle', { class: 'ci-disk', cx: g.disk.cx, cy: g.disk.cy, r: g.disk.r }),
      el('path', { class: 'ci-ring', d: g.ring, 'clip-path': `url(#${id})` }),
      el('path', { class: 'ci-dot', d: g.dot }),
      el('path', { class: 'ci-glyph', d: HANDSET, ...(g.glyph.transform ? { transform: g.glyph.transform } : {}), 'stroke-width': g.glyph.stroke, 'stroke-linejoin': 'round' }),
      // Coche affichée après Maj + clic (numéro copié), dans la boîte du combiné.
      el('path', { class: 'ci-check', d: CHECK, transform: 'translate(6.4 6.4) scale(.8)' }),
    );
    return svg;
  }

  /** Feuille de style des états (normal, survol, désactivé, appel en cours, copié), pour un Shadow DOM. */
  const CSS = `
.ci{display:block;width:100%;height:100%;overflow:visible}
.ci-disk{fill:${STATES.normal.disk};transition:fill 140ms ease}
.ci-ring{fill:${STATES.normal.ring}}
.ci-dot{fill:${STATES.normal.dot};transition:fill 140ms ease}
.ci-glyph{fill:${STATES.normal.glyph};stroke:${STATES.normal.glyph}}
.ci-check{fill:${STATES.normal.glyph};display:none}
:hover>.ci .ci-disk{fill:${STATES.hover.disk}}
[data-state=calling]>.ci .ci-disk{fill:${STATES.calling.disk}}
[data-state=calling]>.ci .ci-dot{fill:${STATES.calling.dot}}
[data-state=copied]>.ci .ci-glyph{display:none}
[data-state=copied]>.ci .ci-check{display:block}
[aria-disabled=true]>.ci .ci-disk{fill:${STATES.disabled.disk}}
[aria-disabled=true]>.ci .ci-dot{fill:${STATES.disabled.dot}}
@media (prefers-reduced-motion:reduce){.ci-disk,.ci-dot{transition:none}}
`;

  QC.CALL_ICON = Object.freeze({ STATES, GEOMETRY, CSS, variantFor, toSvgString, buildSvg });
})();
