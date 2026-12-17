/*!
 * Lumod — outil de développement (non livré) : trace le combiné de logo-appel.png en tracé vectoriel.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Contour du combiné blanc (suivi de bord), simplifié (Ramer-Douglas-Peucker) puis lissé en courbes de Bézier
// (Catmull-Rom). Résultat dans le repère 32 × 32 du logo. Exécuté une fois ; le tracé est recopié dans logo.mjs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function traceHandset({ eps = 0.035 } = {}) {
  const im = readPng(path.resolve(ROOT, '..', 'logo-appel.png'));
  const W = im.width; const S = 32 / W;
  const cx = 15.97 / S; const cy = 16.53 / S; const R = 13.28 / S;
  const dot = { x: 22.69 / S, y: 9.34 / S, r: 3.9 / S };
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= W) return false;
    if (Math.hypot(x - cx, y - cy) > R - 6 || Math.hypot(x - dot.x, y - dot.y) < dot.r) return false;
    const [r, g, b] = im.px(x, y); return r > 170 && g > 170 && b > 170;
  };
  // Point de départ : premier pixel du combiné en balayant depuis le haut au centre de la boîte mesurée.
  let sx = Math.round(11 / S); let sy = 0; while (!inside(sx, sy)) sy++;
  // Suivi de bord de Moore (sens horaire).
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const pts = [[sx, sy]]; let x = sx; let y = sy; let back = 6;
  for (let guard = 0; guard < 200000; guard++) {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const d = (back + 1 + k) % 8; const nx = x + dirs[d][0]; const ny = y + dirs[d][1];
      if (inside(nx, ny)) { back = (d + 4) % 8; x = nx; y = ny; found = true; break; }
    }
    if (!found || (x === sx && y === sy)) break;
    pts.push([x, y]);
  }
  const Q = pts.map(([px, py]) => [(px + 0.5) * S, (py + 0.5) * S]);
  // Lissage du contour pixelisé (moyenne glissante circulaire) avant simplification.
  const k = 6;
  const P = Q.map((_, i) => { let sx2 = 0; let sy2 = 0; for (let j = -k; j <= k; j++) { const q = Q[(i + j + Q.length) % Q.length]; sx2 += q[0]; sy2 += q[1]; } return [sx2 / (2 * k + 1), sy2 / (2 * k + 1)]; });
  // Départ du tracé sur la partie la plus droite du contour (pas sur un arrondi) : la jointure reste invisible.
  const curv = (i) => { const a = P[(i - 8 + P.length) % P.length]; const b = P[i]; const c = P[(i + 8) % P.length]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])); };
  let flat = 0; for (let i = 0; i < P.length; i++) if (curv(i) < curv(flat)) flat = i;
  P.push(...P.splice(0, flat));
  // Simplification Ramer-Douglas-Peucker (fermée : deux moitiés).
  const rdp = (a, e) => {
    if (a.length < 3) return a;
    const [x1, y1] = a[0]; const [x2, y2] = a[a.length - 1]; const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    let best = 0; let idx = 0;
    for (let i = 1; i < a.length - 1; i++) { const d = Math.abs((y2 - y1) * a[i][0] - (x2 - x1) * a[i][1] + x2 * y1 - y2 * x1) / L; if (d > best) { best = d; idx = i; } }
    return best > e ? [...rdp(a.slice(0, idx + 1), e).slice(0, -1), ...rdp(a.slice(idx), e)] : [a[0], a[a.length - 1]];
  };
  const half = Math.floor(P.length / 2);
  const simp = [...rdp(P.slice(0, half + 1), eps).slice(0, -1), ...rdp([...P.slice(half), P[0]], eps).slice(0, -1)];
  // Lissage Catmull-Rom → Bézier cubiques.
  const n = simp.length; const f = (v) => +v.toFixed(2);
  let d = `M${f(simp[0][0])} ${f(simp[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = simp[(i - 1 + n) % n]; const p1 = simp[i]; const p2 = simp[(i + 1) % n]; const p3 = simp[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return { d: `${d}Z`, points: n, raw: P.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = traceHandset();
  console.log(`${r.raw} points de bord → ${r.points} points simplifiés`);
  console.log(r.d);
}
