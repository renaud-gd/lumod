/*!
 * Lumod — diagnostic anonymisé d'une page OrthoADVANCE (structure seulement, presse-papiers uniquement).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Lancé UNIQUEMENT par un clic sur « Copier un diagnostic de la page ». Décrit la structure du bandeau patient
// et de la zone des alertes cliniques (balises, id, classes, attributs data-* et aria-*, imbrication), sans
// qu'aucun texte de la page ne sorte tel quel : majuscule → A, minuscule → a, chiffre → 9, ponctuation et
// longueur gardées. Rien n'est envoyé nulle part : le texte est remis à la page de Lumod, qui le copie.

/** Anonymise un texte : lettres → A/a, chiffres → 9 (ponctuation, espaces et longueur conservés). */
export function anonymize(text) {
  return String(text ?? '').replace(/\p{Lu}/gu, 'A').replace(/\p{Ll}/gu, 'a').replace(/\p{Lo}|\p{Lt}|\p{Lm}/gu, 'a').replace(/\p{Nd}/gu, '9');
}

/** Adresse anonymisée : type d'hôte (application, front1, front2) + chemin sans aucun numéro (→ 9999). */
export function anonymizeUrl(url, role) {
  try {
    const u = new URL(url);
    const mask = (s) => s.replace(/\d+/g, '9999').replace(/[^/#!?&=._-]+/g, (seg) => (/^[a-z][a-z-]*$/i.test(seg) && seg.length <= 24 ? seg : anonymize(seg)));
    return `https://[${role || 'hôte'}]${mask(u.pathname)}${u.search ? `?${anonymize(u.search.slice(1))}` : ''}${mask(u.hash)}`;
  } catch {
    return '[adresse illisible]';
  }
}

/**
 * Fonction INJECTÉE dans la page (autonome : aucune variable extérieure). Retourne le texte de structure
 * anonymisé des zones utiles (bandeau, âge/date, alertes).
 */
export function collectStructure() {
  const anon = (t) => String(t ?? '').replace(/\p{Lu}/gu, 'A').replace(/\p{Ll}/gu, 'a').replace(/\p{Lo}|\p{Lt}|\p{Lm}/gu, 'a').replace(/\p{Nd}/gu, '9');
  const keepRaw = new Set(['role', 'type']);
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const desc = (el) => {
    const id = el.id ? `#${el.id.replace(/\d/g, '9')}` : '';
    const cls = [...el.classList].map((c) => `.${c.replace(/\d{5,}/g, (d) => '9'.repeat(d.length))}`).join(''); // longs nombres masqués (numéros de dossier)
    const attrs = [...el.attributes]
      .filter((a) => /^(data-|aria-)/.test(a.name) || ['title', 'alt', 'value', 'href', 'role', 'type', 'name', 'placeholder'].includes(a.name))
      .filter((a) => !a.name.startsWith('data-lumod'))
      .map((a) => ` ${a.name}="${keepRaw.has(a.name) ? a.value.replace(/\d/g, '9') : anon(a.value)}"`).join('');
    return `<${el.localName}${id}${cls}${attrs}>`;
  };
  const ownText = (el) => clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' '));
  let budget = 600;
  const dump = (el, depth, maxDepth, out) => {
    if (budget-- <= 0) { out.push(`${'  '.repeat(depth)}…`); return; }
    if (el.hasAttribute?.('data-lumod-copy') || el.hasAttribute?.('data-lumod-alerts')) { out.push(`${'  '.repeat(depth)}[élément ajouté par Lumod]`); return; }
    const txt = ownText(el);
    out.push(`${'  '.repeat(depth)}${desc(el)}${txt ? ` « ${anon(txt.slice(0, 80))} »` : ''}`);
    if (depth >= maxDepth) { if (el.children.length) out.push(`${'  '.repeat(depth + 1)}… (${el.children.length} enfant(s))`); return; }
    for (const c of el.children) if (!['SCRIPT', 'STYLE', 'svg'].includes(c.tagName)) dump(c, depth + 1, maxDepth, out);
  };
  const ancestorOf = (el, levels) => { let a = el; for (let i = 0; i < levels && a.parentElement && a.parentElement !== document.body; i++) a = a.parentElement; return a; };
  const AGE = /\d+\s*(?:ans?|mois|jours?|semaines?)\b[^()]*\([^()]*\)/i;

  const zones = [];
  const add = (label, el, up = 4, down = 7) => { if (el && !zones.some((z) => z.el === el)) zones.push({ label, el: ancestorOf(el, up), down }); };
  add('Bandeau v1 (#profile-top-bar)', document.querySelector('#profile-top-bar'), 1);
  add('Bandeau v2 (app-user-profile-bar)', document.querySelector('app-user-profile-bar'), 1);
  const ageEl = [...document.querySelectorAll('a, span, div')].find((e) => AGE.test(clean(e.textContent)) && clean(e.textContent).length < 80 && ![...e.children].some((c) => AGE.test(clean(c.textContent))));
  add('Texte âge/date (4 niveaux autour)', ageEl, 4, 8);
  add('Alertes v1 (oa-user-profile-clinique-display-alerts)', document.querySelector('oa-user-profile-clinique-display-alerts'), 2);
  add('Alertes v2 (app-user-edit-alertes)', document.querySelector('app-user-edit-alertes'), 2);
  const alertTitle = [...document.querySelectorAll('label, span, div, h1, h2, h3, h4, legend, th')].find((e) => /^alertes?(\s+cliniques?)?\s*:?$/i.test(clean(e.textContent)));
  add('Zone titrée « Alertes » (secours)', alertTitle, 3);

  const lines = [];
  if (!zones.length) lines.push('Aucune zone reconnue (ni bandeau, ni texte âge/date, ni alertes).');
  for (const z of zones) {
    lines.push('', `== ${z.label}`);
    dump(z.el, 0, z.down, lines);
  }
  return { lines };
}

/** Exécute le diagnostic dans l'onglet et assemble le texte final (en-tête anonymisé + structure). */
export async function runDiagnostic(tab, { version, role, hostCounts, now = new Date() }) {
  const results = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: collectStructure });
  const lastWord = (title) => (String(title || '').trim().split(/\s+/).pop() || '').replace(/[^\p{L}\d]/gu, '');
  const head = [
    'Diagnostic Lumod (anonymisé — structure seulement, aucun texte de la page)',
    `Version de Lumod : ${version}`,
    `Date : ${now.toISOString().slice(0, 10)}`,
    `Page : ${anonymizeUrl(tab.url, role)}`,
    `Vue (dernier mot du titre) : ${lastWord(tab.title) || '—'}`,
    `Configuration des hôtes : ${Object.entries(hostCounts).map(([k, n]) => `${k} = ${n} valide(s)`).join(' ; ')}`,
  ];
  const body = [];
  results.forEach((r, i) => {
    if (!r?.result) return;
    body.push('', `##### Cadre ${i === 0 ? 'principal' : `n° ${i}`}`, ...r.result.lines);
  });
  return [...head, ...body].join('\n');
}
