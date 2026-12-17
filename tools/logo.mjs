/*!
 * Lumod — outil de développement (non livré) : géométrie du logo Lumod et du logo d'appel (source unique).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Mesurée au pixel sur logo-source.png et logo-appel.png (repère 32 × 32) :
//  - disque bleu-turquoise : centre (15.97 ; 16.53), rayon 13.28 ;
//  - étincelle : centre (16 ; 16), demi-envergure 7.97, épaisseur des branches mesurée (profil ci-dessous) ;
//  - pastille verte : deux disques (22.69 ; 9.34) r 2.55 et (27.09 ; 4.38) r 2.8, reliés par un col de 2.34 ;
//  - contour blanc de 1.0 autour de la pastille, uniquement là où elle entame le disque (ailleurs : fond).
// « full » pour 48 px et plus ; « small » pour 16 et 32 px (étincelle épaissie, pastille unique agrandie).

export const DISK = { cx: 15.97, cy: 16.53, r: 13.28 };
const DOT_A = { cx: 22.69, cy: 9.34, r: 2.55 };
const DOT_B = { cx: 27.09, cy: 4.38, r: 2.8 };
const NECK_HALF = 1.17;
const RING = 1.0;

export const COLORS = {
  on: { disk: '#0f798c', mark: '#ffffff', dot: '#44d59e', ring: '#ffffff' },
  off: { disk: '#8f9a9e', mark: '#ffffff', dot: '#c4cbce', ring: '#ffffff' },
};
export const NOTICE = { fill: '#d93025', ring: '#ffffff' };

const f2 = (n) => +n.toFixed(2);

const poly = (pts) => `M${pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L')}Z`;

/** Points d'un arc de cercle (centre c, rayon r) de l'angle a0 à a1 (radians, sens donné par le signe de a1 − a0). */
function arcPts(c, r, a0, a1, step = 0.12) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step));
  return Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * (i / n); return [c.x + r * Math.cos(t), c.y + r * Math.sin(t)]; });
}
const ang = (c, p) => Math.atan2(p.y - c.y, p.x - c.x);
/** Écart angulaire de a0 vers a1 dans le sens choisi (+1 horaire écran, −1 anti-horaire). */
const sweep = (a0, a1, dir) => { let d = a1 - a0; while (dir > 0 && d < 0) d += 2 * Math.PI; while (dir < 0 && d > 0) d -= 2 * Math.PI; return d; };

/** Contour « deux disques reliés » (raccords concaves tangents), col de demi-largeur neckHalf. */
export function peanutPath(a, b, neckHalf) {
  const dx = b.cx - a.cx; const dy = b.cy - a.cy; const d = Math.hypot(dx, dy);
  const ux = dx / d; const uy = dy / d; const nx = -uy; const ny = ux;
  const fillet = (rf) => {
    const ra = a.r + rf; const rb = b.r + rf;
    const t = (d * d + ra * ra - rb * rb) / (2 * d);
    return { t, h: Math.sqrt(Math.max(0, ra * ra - t * t)) };
  };
  // Rayon du raccord tel que le col (distance du centre du raccord à l'axe, moins son rayon) vaille neckHalf.
  let lo = 0.05; let hi = 50;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; const { h } = fillet(m); if (h - m > neckHalf) hi = m; else lo = m; }
  const rf = (lo + hi) / 2; const { t, h } = fillet(rf);
  const A = { x: a.cx, y: a.cy }; const B = { x: b.cx, y: b.cy };
  const side = (s) => {
    const F = { x: a.cx + ux * t + nx * h * s, y: a.cy + uy * t + ny * h * s };
    const ta = { x: A.x + (F.x - A.x) * a.r / (a.r + rf), y: A.y + (F.y - A.y) * a.r / (a.r + rf) };
    const tb = { x: B.x + (F.x - B.x) * b.r / (b.r + rf), y: B.y + (F.y - B.y) * b.r / (b.r + rf) };
    return { F, ta, tb };
  };
  const p = side(1); const q = side(-1);
  // Arc de raccord : le plus court autour de F.
  const short = (c, r, from, to) => { const a0 = ang(c, from); let dd = ang(c, to) - a0; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI; return arcPts(c, r, a0, a0 + dd); };
  // Grand arc autour d'un disque : celui dont le milieu s'éloigne de l'autre disque.
  const outer = (c, r, from, to, away) => {
    const a0 = ang(c, from); const a1 = ang(c, to);
    for (const dir of [1, -1]) {
      const dd = sweep(a0, a1, dir); const mid = a0 + dd / 2;
      if (Math.cos(mid) * away.x + Math.sin(mid) * away.y > 0) return arcPts(c, r, a0, a0 + dd);
    }
    return arcPts(c, r, a0, a1);
  };
  const pts = [
    ...short(p.F, rf, p.ta, p.tb),
    ...outer(B, b.r, p.tb, q.tb, { x: ux, y: uy }),
    ...short(q.F, rf, q.tb, q.ta),
    ...outer(A, a.r, q.ta, p.ta, { x: -ux, y: -uy }),
  ];
  return poly(pts);
}

/** Étincelle mesurée : demi-épaisseur des branches h(f) = (a/f − b·f)·R le long de chaque branche, bout arrondi. */
export function sparklePath(cx, cy, R, thicken = 1) {
  const a = 0.0792 * thicken; const b = 0.0346 * thicken;
  const hw = (f) => a / f - b * f;
  const fStar = Math.sqrt(a / (1 + b)); // rencontre de deux branches voisines
  const capR = hw(1) * R;
  const fEnd = 1 - capR / R; // le bout arrondi (demi-cercle) termine la branche exactement à R
  const N = 36;
  const fs = Array.from({ length: N + 1 }, (_, i) => fEnd - (fEnd - fStar) * (i / N) ** 1.5);
  // Quadrant de la branche +x vers la branche −y (vers le haut à l'écran) : bord de +x puis bord de −y.
  const quad = [...fs.map((f) => [f * R, -hw(f) * R]), ...fs.slice().reverse().map((f) => [hw(f) * R, -f * R])];
  const rot = ([x, y], k) => [[x, y], [y, -x], [-x, -y], [-y, x]][k]; // quart de tour vers le haut à chaque k
  const pts = [];
  for (let k = 0; k < 4; k++) {
    // Bout arrondi de la branche k (demi-cercle), puis le quadrant suivant.
    const capC = rot([fEnd * R, 0], k);
    const base = Math.atan2(rot([1, 0], k)[1], rot([1, 0], k)[0]);
    pts.push(...arcPts({ x: cx + capC[0], y: cy + capC[1] }, capR, base + Math.PI / 2, base - Math.PI / 2, 0.2).map(([x, y]) => [x, y]));
    pts.push(...quad.map((p) => rot(p, k)).map(([x, y]) => [cx + x, cy + y]));
  }
  return poly(pts);
}

/** Combiné tracé sur logo-appel.png (tools/trace-handset.mjs) ; épaissi dans le dessin des petites tailles. */
export const HANDSET = {
  d: 'M12.34 8.8C12.71 9.23 13.81 10.51 14.17 10.95C14.53 11.4 14.42 11.32 14.48 11.48C14.54 11.65 14.55 11.79 14.53 11.95C14.52 12.11 14.45 12.31 14.38 12.45C14.31 12.59 14.34 12.56 14.11 12.8C13.87 13.04 13.18 13.67 12.97 13.89C12.75 14.11 12.85 14.05 12.82 14.14C12.78 14.23 12.76 14.32 12.77 14.42C12.77 14.52 12.78 14.6 12.84 14.73C12.91 14.86 12.99 14.97 13.16 15.2C13.33 15.43 13.61 15.8 13.87 16.11C14.13 16.42 14.46 16.78 14.7 17.05C14.95 17.31 15.07 17.43 15.36 17.7C15.65 17.97 16.13 18.4 16.45 18.67C16.78 18.93 17.09 19.18 17.3 19.31C17.5 19.44 17.57 19.42 17.67 19.44C17.78 19.46 17.84 19.44 17.92 19.42C18.01 19.4 17.93 19.51 18.17 19.3C18.41 19.09 19.1 18.38 19.36 18.15C19.61 17.92 19.56 17.97 19.7 17.91C19.84 17.85 20.04 17.79 20.2 17.78C20.36 17.76 20.54 17.8 20.67 17.85C20.81 17.89 20.84 17.91 21.02 18.03C21.19 18.15 21.29 18.25 21.7 18.59C22.11 18.94 23.14 19.79 23.48 20.1C23.83 20.41 23.71 20.33 23.78 20.45C23.86 20.57 23.9 20.7 23.94 20.83C23.97 20.95 23.98 21.08 23.97 21.2C23.97 21.32 23.94 21.44 23.9 21.55C23.86 21.66 24.02 21.55 23.73 21.86C23.45 22.17 22.51 23.1 22.17 23.4C21.84 23.7 21.91 23.59 21.73 23.68C21.56 23.76 21.35 23.84 21.14 23.89C20.93 23.94 20.66 23.97 20.48 23.98C20.31 24 20.25 23.98 20.11 23.96C19.97 23.94 19.81 23.92 19.64 23.88C19.47 23.83 19.54 23.9 19.11 23.69C18.68 23.47 17.73 23 17.05 22.59C16.36 22.17 15.61 21.65 15.02 21.2C14.42 20.75 13.95 20.35 13.45 19.89C12.95 19.43 12.48 18.96 12.01 18.42C11.53 17.89 11.04 17.28 10.6 16.67C10.16 16.07 9.76 15.43 9.38 14.8C9.01 14.16 8.58 13.29 8.37 12.86C8.16 12.43 8.18 12.43 8.13 12.23C8.07 12.04 8.06 11.86 8.05 11.7C8.04 11.54 8.04 11.41 8.06 11.27C8.08 11.12 8.11 10.97 8.15 10.83C8.2 10.68 8.25 10.54 8.32 10.39C8.4 10.24 8.5 10.08 8.59 9.95C8.69 9.82 8.63 9.87 8.89 9.62C9.15 9.36 9.85 8.69 10.14 8.44C10.43 8.19 10.46 8.19 10.61 8.12C10.76 8.05 10.89 8.02 11.05 8.02C11.21 8.02 11.43 8.07 11.58 8.12C11.73 8.18 11.83 8.25 11.95 8.37C12.08 8.48 11.97 8.37 12.34 8.8Z',
  full: { transform: '', stroke: 0 },
  small: { transform: 'translate(-1.1 -0.8) scale(1.07)', stroke: 1.3 },
};

/** Géométrie complète d'une variante : disque, pastille (forme + contour), étincelle. */
export function geometry(variant) {
  if (variant === 'small') {
    const dot = { cx: 25.2, cy: 6.8, r: 4.3 };
    return {
      disk: DISK,
      dot: `M${dot.cx - dot.r} ${dot.cy}a${dot.r} ${dot.r} 0 1 0 ${dot.r * 2} 0a${dot.r} ${dot.r} 0 1 0 ${-dot.r * 2} 0Z`,
      ring: `M${f2(dot.cx - dot.r - 1.4)} ${dot.cy}a${f2(dot.r + 1.4)} ${f2(dot.r + 1.4)} 0 1 0 ${f2((dot.r + 1.4) * 2)} 0a${f2(dot.r + 1.4)} ${f2(dot.r + 1.4)} 0 1 0 ${f2(-(dot.r + 1.4) * 2)} 0Z`,
      mark: sparklePath(16, 16.3, 8.6, 1.55),
    };
  }
  return {
    disk: DISK,
    dot: peanutPath(DOT_A, DOT_B, NECK_HALF),
    ring: peanutPath({ ...DOT_A, r: DOT_A.r + RING }, { ...DOT_B, r: DOT_B.r + RING }, NECK_HALF + RING),
    mark: sparklePath(16, 16, 7.97),
  };
}

export const variantFor = (px) => (px <= 32 ? 'small' : 'full');

let uid = 0;
/** SVG du logo Lumod. kind : on | off | notice | mono (blanc, étincelle et contour évidés, pour fond foncé). */
export function logoSvg(variant, kind = 'on', { size = 32, comment = true } = {}) {
  const g = geometry(variant);
  const id = `lm${++uid}`;
  const head = comment ? '<!-- Lumod — logo. © 2026 Renaud Godefroid. Tous droits réservés. -->' : '';
  const disk = (fill, extra = '') => `<circle cx="${g.disk.cx}" cy="${g.disk.cy}" r="${g.disk.r}" fill="${fill}"${extra}/>`;
  const clip = `<clipPath id="${id}d">${disk('#000')}</clipPath>`;
  let body;
  if (kind === 'mono') {
    body = `<defs>${clip}<mask id="${id}m"><rect width="32" height="32" fill="#fff"/><path d="${g.ring}" fill="#000"/><path d="${g.mark}" fill="#000"/></mask></defs>`
      + `${disk('#fff', ` mask="url(#${id}m)"`)}<path d="${g.dot}" fill="#fff"/>`;
  } else {
    const c = COLORS[kind === 'off' ? 'off' : 'on'];
    body = `<defs>${clip}</defs>${disk(c.disk)}<path d="${g.ring}" fill="${c.ring}" clip-path="url(#${id}d)"/><path d="${g.dot}" fill="${c.dot}"/><path d="${g.mark}" fill="${c.mark}"/>`;
    // Notification : petite pastille rouge en bas à droite, sans recouvrir l'étincelle.
    if (kind === 'notice') body += `<circle cx="26.2" cy="26.2" r="5.4" fill="${NOTICE.ring}"/><circle cx="26.2" cy="26.2" r="4" fill="${NOTICE.fill}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">${head}${body}</svg>`;
}
