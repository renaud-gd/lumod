/*!
 * Lumod — outil de développement (non livré) : géométrie des logos de modules (Fiche appelant, Copier, Vigilance clinique).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Redessinés en vectoriel d'après les PNG d'origine (Logos/originaux/), mesurés au pixel dans leur repère
// 1024 × 1024 (même cadrage que l'original). Formes simples uniquement (cercles, rectangles arrondis, traits
// à bouts ronds) : aucun bitmap, fond transparent. La pastille verte est celle du logo Lumod (tools/logo.mjs).
// Variantes : color (logo complet) et mono (currentColor, simplifiée pour 14–16 px).
import { peanutPath, sparklePath, HANDSET } from './logo.mjs';

const BRAND = { teal: '#0f798c', green: '#44d59e', white: '#ffffff' };
const f1 = (n) => +n.toFixed(1);
const rrect = (x, y, w, h, r) => `M${f1(x + r)} ${f1(y)}H${f1(x + w - r)}A${r} ${r} 0 0 1 ${f1(x + w)} ${f1(y + r)}V${f1(y + h - r)}A${r} ${r} 0 0 1 ${f1(x + w - r)} ${f1(y + h)}H${f1(x + r)}A${r} ${r} 0 0 1 ${f1(x)} ${f1(y + h - r)}V${f1(y + r)}A${r} ${r} 0 0 1 ${f1(x + r)} ${f1(y)}Z`;
const circle = (cx, cy, r) => `M${f1(cx - r)} ${f1(cy)}a${r} ${r} 0 1 0 ${f1(2 * r)} 0a${r} ${r} 0 1 0 ${f1(-2 * r)} 0Z`;
/** Arc (trait) de centre c, rayon r, de l'angle a0 à a1 (degrés, sens horaire à l'écran). */
const arc = (cx, cy, r, a0, a1) => {
  const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)].map(f1);
  const [x0, y0] = p(a0); const [x1, y1] = p(a1);
  return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
const svg = (body, { size = 1024, title, viewBox = '0 0 1024 1024' } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}">`
  + `<!-- Lumod — ${title}. © 2026 Renaud Godefroid. Tous droits réservés. -->${body}</svg>`;

/* ---------- Fiche appelant : carte patient (silhouette + lignes) et pastille d'appel avec ondes. ---------- */
const AP = {
  palette: { dark: '#0c6273', teal: '#16798b', green: BRAND.green, white: BRAND.white },
  outer: { x: 166, y: 166, s: 692, r: 90 },
  inset: 39,
  big: { cx: 726.5, cy: 300, r: 81 },
  knob: { cx: 807, cy: 201, r: 38.5 },
  neck: 34,
  ring: 33, // contour blanc autour de la pastille
  halo: 25, // anneau foncé autour du contour blanc (dans la carte)
  waves: { cx: 809, cy: 198.5, arcs: [[76.4, -97, 16.5], [131.5, -94, 13.5]], w: 31.5 }, // [rayon, angle début, angle fin]
  head: { cx: 369.5, cy: 328.5, r: 51, w: 41 },
  shoulders: { cx: 369.5, cy: 522, r: 91.5, w: 41, lift: 7 },
  bars: [[532, 492, 767], [257, 601, 767], [257, 707, 562]], // x0, y (haut), x1 ; hauteur 40
};
function appelantColor() {
  const g = AP; const o = g.outer; const i = g.inset;
  const card = rrect(o.x, o.y, o.s, o.s, o.r);
  const dot = peanutPath(g.big, g.knob, g.neck);
  const ring = peanutPath({ ...g.big, r: g.big.r + g.ring }, { ...g.knob, r: g.knob.r + g.ring }, g.neck + g.ring);
  const s = g.shoulders; const sa = 180 + s.lift; const sb = 360 - s.lift;
  const bars = g.bars.map(([x0, y, x1]) => rrect(x0, y, x1 - x0, 40, 20)).join('');
  return svg(`<defs><clipPath id="apc"><path d="${card}"/></clipPath></defs>`
    + `<path d="${card}" fill="${g.palette.dark}"/>`
    + `<path d="${rrect(o.x + i, o.y + i, o.s - 2 * i, o.s - 2 * i, o.r - i)}" fill="${g.palette.teal}"/>`
    + `<g fill="none" stroke="${g.palette.white}" stroke-linecap="round">`
    + `<circle cx="${g.head.cx}" cy="${g.head.cy}" r="${g.head.r}" stroke-width="${g.head.w}"/>`
    + `<path d="${arc(s.cx, s.cy, s.r, sa, sb)}" stroke-width="${s.w}"/></g>`
    + `<path d="${bars}" fill="${g.palette.white}"/>`
    + `<g clip-path="url(#apc)"><circle cx="${g.big.cx}" cy="${g.big.cy}" r="${g.big.r + g.ring + g.halo}" fill="${g.palette.dark}"/><path d="${ring}" fill="${g.palette.white}"/></g>`
    + `<path d="${dot}" fill="${g.palette.green}"/>`
    + `<g fill="none" stroke="${g.palette.green}" stroke-width="${g.waves.w}" stroke-linecap="round">${g.waves.arcs.map(([r, a0, a1]) => `<path d="${arc(g.waves.cx, g.waves.cy, r, a0, a1)}"/>`).join('')}</g>`,
  { title: 'logo Fiche appelant' });
}

/* ---------- Copier : deux feuilles (coin plié, étincelle) sur une feuille du dessous, pastille Lumod. ---------- */
// Toutes les feuilles ont la même couleur : les séparations sont des traits blancs (34) limités aux feuilles.
const S = 32; // la pastille reprend exactement celle du logo Lumod (repère 32 → 1024)
const LUMOD_DOT = { a: { cx: 22.69 * S, cy: 9.34 * S, r: 2.55 * S }, b: { cx: 27.09 * S, cy: 4.38 * S, r: 2.8 * S }, neck: 1.17 * S, ring: 1.0 * S };
const CP = {
  palette: { teal: BRAND.teal, green: BRAND.green, white: BRAND.white },
  under: [132, 235, 733, 920, 96], // feuille du dessous : x0, y0, x1, y1, rayon
  back: [318, 102, 900, 755, 94], // feuille de derrière
  gap: 34,
  notch: 44, // encoche arrondie de la feuille du dessous, en bas à droite
  // Feuille de devant : haut 235, coin plié sur la diagonale y = x − 264, droite 678 (rayon 81), bas 799, gauche 259 (rayon 71).
  front: { top: 235, diag: 264, right: 678, bottom: 799, left: 259, rBR: 81, rBL: 71, jTop: 716 },
  fold: { x: 496.5, y: 422.5, r: 94, w: 33 },
  sparkle: { cx: 453, cy: 520.5, r: 95.5 },
};
function copierColor() {
  const g = CP; const h = g.gap / 2; const f = g.front;
  const box = ([x0, y0, x1, y1, r]) => rrect(x0, y0, x1 - x0, y1 - y0, r);
  const sheets = box(g.under) + box(g.back);
  // Sous la feuille de derrière : sa séparation avec la feuille du dessous (pointe en bas à droite).
  // Trait de séparation autour de la feuille de devant (décalé de h vers l'extérieur), du coin plié jusqu'au « J » en bas à gauche.
  const T = f.top - h; const R = f.right + h; const B = f.bottom + h; const L = f.left - h;
  const d = f.diag + h * Math.SQRT2; // diagonale décalée : y = x − d
  const rbr = f.rBR + h; const rbl = f.rBL + h;
  const sep = `M${g.back[0] - 40} ${T}H${f1(T + d)}L${R} ${f1(R - d)}V${B - rbr}A${rbr} ${rbr} 0 0 1 ${R - rbr} ${B}H${L + rbl}A${rbl} ${rbl} 0 0 1 ${L} ${B - rbl}V${f.jTop}`;
  const fo = g.fold;
  const fold = `M${fo.x} ${T}V${fo.y - fo.r}A${fo.r} ${fo.r} 0 0 0 ${fo.x + fo.r} ${fo.y}H${R}`;
  const dot = peanutPath(LUMOD_DOT.a, LUMOD_DOT.b, LUMOD_DOT.neck);
  const ring = peanutPath({ ...LUMOD_DOT.a, r: LUMOD_DOT.a.r + LUMOD_DOT.ring }, { ...LUMOD_DOT.b, r: LUMOD_DOT.b.r + LUMOD_DOT.ring }, LUMOD_DOT.neck + LUMOD_DOT.ring);
  // Feuille de devant repeinte par-dessus les séparations (son bord gauche rejoint la feuille du dessous au-dessus du « J »).
  const frontPath = `M${g.under[0]} ${f.top}H${f.top + f.diag}L${f.right} ${f.right - f.diag}V${f.bottom - f.rBR}A${f.rBR} ${f.rBR} 0 0 1 ${f.right - f.rBR} ${f.bottom}H${f.left + f.rBL}A${f.rBL} ${f.rBL} 0 0 1 ${f.left} ${f.bottom - f.rBL}V${f.jTop}H${g.under[0]}Z`;
  const W = g.palette.white;
  return svg(`<defs><clipPath id="cpc"><path d="${sheets}"/></clipPath></defs>`
    + `<path d="${sheets}" fill="${g.palette.teal}"/>`
    + `<g clip-path="url(#cpc)">`
    + `<g fill="none" stroke="${W}" stroke-width="${g.gap}"><path d="${sep}"/><path d="M${R} ${g.back[3] + h}H${g.under[2] + 10}"/></g>`
    + `<path d="M${R - 60} ${g.back[3]}H${g.under[2] + 1}V${B + h - g.notch}A${g.notch} ${g.notch} 0 0 1 ${g.under[2] + 1 - g.notch} ${B + h}H${R - 60}Z" fill="${W}"/>`
    + `<path d="${frontPath}" fill="${g.palette.teal}"/>`
    + `<path d="${fold}" fill="none" stroke="${W}" stroke-width="${fo.w}"/><path d="${ring}" fill="${W}"/></g>`
    + `<path d="${sparklePath(g.sparkle.cx, g.sparkle.cy, g.sparkle.r)}" fill="${W}"/>`
    + `<path d="${dot}" fill="${g.palette.green}"/>`,
  { title: 'logo Copier' });
}

/* ---------- Vigilance clinique : bouclier (deux tons) avec point d'exclamation, ondes, pastille Lumod. ---------- */
// Contours du bouclier relevés par rayons depuis (511.5 ; 520), tous les 6°, moitié gauche (symétrique) :
// bord extérieur, bord extérieur de la bande rose, bord intérieur. Lissés par une spline (Catmull-Rom → Bézier).
const SHIELD_HALF = {"outer":[[511.5,869],[475.5,861],[442.5,844],[412,826],[383.5,807.5],[356.5,788],[332,767],[309,745],[287.5,721.5],[268.5,696.5],[251.5,670],[237,642.5],[225,613],[215.5,583],[209,552],[205,520],[204,487.5],[204,454.5],[204,420],[204,383],[204,342.5],[212,302.5],[237.5,273.5],[277,259.5],[315.5,250],[349,239],[380.5,226],[411.5,212],[442.5,196],[475.5,177.5],[511.5,170]],"pink":[[511.5,843.5],[478.5,833.5],[448,817.5],[420,801.5],[394,783.5],[370,765.5],[347,746.5],[325.5,726.5],[306.5,704.5],[289.5,681.5],[273.5,657.5],[260.5,632],[249.5,605],[240.5,577.5],[234.5,549],[230.5,520],[229.5,490.5],[229.5,460],[229.5,428.5],[229.5,394.5],[229.5,357],[233.5,318],[257.5,291.5],[296.5,281.5],[331,271.5],[362,261.5],[391,249.5],[419.5,237],[448,222.5],[478.5,205.5],[511.5,195.5]],"inner":[[511.5,811.5],[482,799.5],[455.5,784.5],[430.5,769.5],[407.5,753.5],[386,737.5],[365.5,720.5],[347,702.5],[330.5,683],[315.5,662.5],[301,641.5],[289.5,619],[279.5,595.5],[271.5,571],[266.5,546],[262.5,520],[261.5,493.5],[261.5,467],[261.5,438.5],[261.5,408.5],[261.5,375.5],[261.5,338],[286.5,317.5],[321,308.5],[351,299.5],[378.5,289.5],[404.5,279.5],[429.5,267.5],[455.5,255.5],[482,240.5],[511.5,227.5]]};
const VG = {
  palette: { left: '#f86053', right: '#e45044', pink: '#fabdb8', white: BRAND.white, green: BRAND.green },
  axis: 511.5,
  // Ondes : [centre x, centre y, rayon, angle début, angle fin] ; épaisseur 21, bouts ronds.
  waves: [[499.5, 517, 429, -26.5, 69.1], [499.5, 517, 382.4, -19.6, 65], [523.5, 517, 429, 110.9, 206.5], [523.5, 517, 382.4, 115, 199.6],
    [511.5, 494.5, 393.4, -119.4, -60.6], [511.5, 494.5, 360.7, -129.8, -63.4]],
  waveW: 21,
  bar: { top: [511.5, 380, 38], bottom: [511.5, 550, 22] },
  point: [511.6, 636, 36.5],
  block: { x0: 355, x1: 451, y0: 460, y1: 566, slant: 9, rOut: 25, rIn: 4 }, // bloc gauche ; le droit est symétrique
};
/** Contour fermé lisse passant par les points (Catmull-Rom centripète simplifiée → Bézier cubiques). */
function smoothClosed(pts) {
  const n = pts.length; let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]; const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return `${d}Z`;
}
/** Moitié gauche (du bas vers le haut) + son miroir → contour complet. */
const fullShield = (half) => smoothClosed([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [f1(2 * VG.axis - x), y])]);
/** Enveloppe de deux cercles alignés verticalement (barre effilée du point d'exclamation). */
function taper([cx, y1, r1], [, y2, r2]) {
  const d = y2 - y1; const s = (r1 - r2) / d; const c = Math.sqrt(1 - s * s); // angle des tangentes
  const t1 = [r1 * c, y1 + r1 * s]; const t2 = [r2 * c, y2 + r2 * s];
  return `M${f1(cx - t1[0])} ${f1(t1[1])}A${r1} ${r1} 0 1 1 ${f1(cx + t1[0])} ${f1(t1[1])}L${f1(cx + t2[0])} ${f1(t2[1])}A${r2} ${r2} 0 0 1 ${f1(cx - t2[0])} ${f1(t2[1])}Z`;
}
function blockPath(mirror) {
  const b = VG.block; const m = (x) => (mirror ? f1(2 * VG.axis - x) : x); const sw = mirror ? 0 : 1;
  // Coins extérieurs arrondis (rOut), bord intérieur incliné parallèle à la barre (coins rIn).
  return `M${m(b.x0 + b.rOut)} ${b.y0}H${m(b.x1 - b.rIn)}Q${m(b.x1)} ${b.y0} ${m(b.x1 + 0.4)} ${b.y0 + b.rIn}L${m(b.x1 + b.slant - 0.4)} ${b.y1 - b.rIn}Q${m(b.x1 + b.slant)} ${b.y1} ${m(b.x1 + b.slant - b.rIn)} ${b.y1}`
    + `H${m(b.x0 + b.rOut)}A${b.rOut} ${b.rOut} 0 0 ${sw} ${m(b.x0)} ${b.y1 - b.rOut}V${b.y0 + b.rOut}A${b.rOut} ${b.rOut} 0 0 ${sw} ${m(b.x0 + b.rOut)} ${b.y0}Z`;
}
function vigilanceColor() {
  const g = VG; const P = g.palette;
  const outer = fullShield(SHIELD_HALF.outer); const pink = fullShield(SHIELD_HALF.pink); const inner = fullShield(SHIELD_HALF.inner);
  const dot = peanutPath(LUMOD_DOT.a, LUMOD_DOT.b, LUMOD_DOT.neck);
  const ring = peanutPath({ ...LUMOD_DOT.a, r: LUMOD_DOT.a.r + LUMOD_DOT.ring }, { ...LUMOD_DOT.b, r: LUMOD_DOT.b.r + LUMOD_DOT.ring }, LUMOD_DOT.neck + LUMOD_DOT.ring);
  const twoTone = (d) => `<path d="${d}" fill="${P.right}"/><path d="${d}" fill="${P.left}" clip-path="url(#vgl)"/>`;
  return svg(`<defs><clipPath id="vgl"><rect width="${g.axis}" height="1024"/></clipPath><clipPath id="vgs"><path d="${outer}"/></clipPath>`
    + `<mask id="vgm"><rect width="1024" height="1024" fill="#fff"/><path d="${ring}" fill="#000"/></mask></defs>`
    + `<g mask="url(#vgm)" fill="none" stroke="${P.pink}" stroke-width="${g.waveW}" stroke-linecap="round">${g.waves.map(([cx, cy, r, a0, a1]) => `<path d="${arc(cx, cy, r, a0, a1)}"/>`).join('')}</g>`
    + twoTone(outer) + `<path d="${pink}" fill="${P.pink}"/>` + twoTone(inner)
    + `<g fill="${P.white}"><path d="${taper(g.bar.top, g.bar.bottom)}"/><circle cx="${g.point[0]}" cy="${g.point[1]}" r="${g.point[2]}"/><path d="${blockPath(false)}"/><path d="${blockPath(true)}"/></g>`
    + `<path d="${ring}" fill="${P.white}" clip-path="url(#vgs)"/><path d="${dot}" fill="${P.green}"/>`,
  { title: 'logo Vigilance clinique' });
}

/* ---------- Variantes réduites (en couleurs, < 22 px) : détails fins retirés, cadrage resserré. ---------- */
function appelantSmall() {
  const g = AP; const o = g.outer; const i = g.inset; const card = rrect(o.x, o.y, o.s, o.s, o.r);
  const dot = { cx: 760, cy: 262, r: 112 }; const s = g.shoulders;
  const bars = [[532, 482, 767], [257, 601, 767], [257, 720, 600]].map(([x0, y, x1]) => rrect(x0, y, x1 - x0, 62, 31)).join('');
  return svg(`<defs><clipPath id="aps"><path d="${card}"/></clipPath></defs><path d="${card}" fill="${g.palette.dark}"/>`
    + `<path d="${rrect(o.x + i, o.y + i, o.s - 2 * i, o.s - 2 * i, o.r - i)}" fill="${g.palette.teal}"/>`
    + `<g fill="none" stroke="${g.palette.white}" stroke-linecap="round"><circle cx="${g.head.cx}" cy="${g.head.cy - 6}" r="44" stroke-width="62"/>`
    + `<path d="${arc(s.cx, s.cy, s.r, 180 + s.lift, 360 - s.lift)}" stroke-width="62"/></g><path d="${bars}" fill="${g.palette.white}"/>`
    + `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r + 52}" fill="${g.palette.white}" clip-path="url(#aps)"/><circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${g.palette.green}"/>`,
  { title: 'logo Fiche appelant (petites tailles)', viewBox: '150 110 760 760' });
}
function vigilanceSmall() {
  const g = VG; const P = g.palette; const outer = fullShield(SHIELD_HALF.outer);
  const dot = { cx: 760, cy: 262, r: 112 };
  return svg(`<defs><clipPath id="vgsl"><rect width="${g.axis}" height="1024"/></clipPath><clipPath id="vgss"><path d="${outer}"/></clipPath></defs>`
    + `<path d="${outer}" fill="${P.right}"/><path d="${outer}" fill="${P.left}" clip-path="url(#vgsl)"/>`
    + `<g fill="${P.white}"><path d="${taper([511.5, 370, 56], [511.5, 560, 34])}"/><circle cx="511.5" cy="680" r="52"/></g>`
    + `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r + 52}" fill="${P.white}" clip-path="url(#vgss)"/><circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${P.green}"/>`,
  { title: 'logo Vigilance clinique (petites tailles)', viewBox: '150 110 760 760' });
}

/* ---------- Variantes monochromes (currentColor) pour 14–16 px : formes pleines, évidements par masque. ---------- */
// Repère 24 × 24 (les traits tombent sur des demi-pixels à 16 et 24 px).
const mono = (id, title, shapes, holes) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">`
  + `<!-- Lumod — ${title} (monochrome, couleur du texte). © 2026 Renaud Godefroid. Tous droits réservés. -->`
  + `<defs><mask id="${id}"><rect width="24" height="24" fill="#fff"/>${holes}</mask></defs>`
  + `<g fill="currentColor" mask="url(#${id})">${shapes}</g></svg>`;
const star = (cx, cy, r) => sparklePath(cx, cy, r, 1.35);
export const MONO = {
  copier: () => mono('mcp', 'logo Copier',
    `<path d="${rrect(8.5, 2.5, 13, 13, 3)}"/><path d="${rrect(2.5, 8.5, 13, 13, 3)}"/>`,
    `<path d="${rrect(0.9, 6.9, 16.2, 16.2, 4.4)}" fill="none" stroke="#000" stroke-width="1.6"/><path d="${star(9, 15, 3.6)}" fill="#000"/>`),
  appelant: () => mono('map', 'logo Fiche appelant',
    `<path d="${rrect(1.5, 5, 17, 17, 3.5)}"/><circle cx="18.6" cy="5.4" r="2.6"/><path d="${arc(18.6, 5.4, 5.1, -100, 12)}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
    `<circle cx="18.6" cy="5.4" r="4" fill="#000"/><circle cx="18.6" cy="5.4" r="2.6" fill="#fff"/><circle cx="7" cy="11" r="2.2" fill="#000"/><path d="M3.6 17.6a3.4 3.4 0 0 1 6.8 0z" fill="#000"/>`
    + `<path d="${rrect(11.6, 13.3, 4.8, 1.8, 0.9)}${rrect(3.6, 18.6, 12.8, 1.8, 0.9)}" fill="#000"/>`),
  vigilance: () => {
    // Bouclier : contour extérieur mesuré, ramené au repère 24 (marge 1).
    const k = 22 / (869 - 169.8); const tx = (x) => f1((x - VG.axis) * k * 1.04 + 12); const ty = (y) => f1((y - 169.8) * k + 1);
    const pts = SHIELD_HALF.outer.map(([x, y]) => [tx(x), ty(y)]);
    const d = smoothClosed([...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [f1(24 - x), y])]);
    return mono('mvg', 'logo Vigilance clinique', `<path d="${d}"/>`,
      `<path d="${taper([12, 7.2, 1.75], [12, 13.4, 1.05])}" fill="#000"/><circle cx="12" cy="17.2" r="1.6" fill="#000"/>`);
  },
  appel: () => {
    // Disque du bouton d'appel et combiné évidé (combiné : Material Symbols, Apache 2.0).
    const k = 24 / 32;
    return mono('mal', 'logo Appel', `<circle cx="12" cy="12" r="11"/>`,
      `<path d="${HANDSET.d}" fill="#000" transform="translate(${f1(12 - 16 * k * 1.25)} ${f1(12 - 16 * k * 1.25)}) scale(${f1(k * 1.25)})"/>`);
  },
};

export const LOGOS = {
  vigilance: { palette: VG.palette, color: vigilanceColor, small: vigilanceSmall, mono: MONO.vigilance },
  copier: { palette: CP.palette, color: copierColor, mono: MONO.copier },
  appelant: { palette: AP.palette, color: appelantColor, small: appelantSmall, mono: MONO.appelant },
};
