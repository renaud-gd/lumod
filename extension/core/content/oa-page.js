/*!
 * Lumod — scripts de page : repérage du bandeau patient d'OrthoADVANCE, lecture du nom et de la date de naissance.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Fichier « classique » partagé par les modules qui agissent sur la fiche patient (Fiche appelant, Vigilance
// clinique) : globalThis.LumodOA. Fonctions de lecture pures (testées) + repérage DOM. Jamais la couleur du
// bandeau ; jamais de motif d'adresse strict. Aucune valeur lue n'est stockée ni journalisée.
//
//  Version 1 (interface classique, front1) : oa-user-profile-top > #profile-top-bar ; nom a.user-title ;
//    #profile-top-bar-age contient le lien « sexe » (enumerate-value) puis le lien « âge (date) ».
//  Version 2 (bêta « Pro2 », front2) : app-user-profile-bar > div.profile-top-bar > div.profile-top-bar-infos ;
//    nom span.user-title ; span.profile-top-bar-age contient agi-enumerate-value puis span.age.
//  Secours : un élément .user-title et, tout près, un texte « … ans/mois/jours … (jour mois année) ».
(() => {
  'use strict';
  if (globalThis.LumodOA) return;

  const MONTHS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12 };
  const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pad = (n) => String(n).padStart(2, '0');
  const clean = (s) => String(s ?? '').replace(/[\s  ]+/g, ' ').trim();

  /** Date réelle (refuse le 30 février) au format JJ/MM/AAAA, ou null. */
  function validDate(d, m, y) {
    if (!(y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    const t = new Date(y, m - 1, d);
    return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? `${pad(d)}/${pad(m)}/${y}` : null;
  }

  /** Une date seule : « 9 Janvier 1985 », « 1er août 1990 », « 09/01/1985 », « 1985-01-09 » → JJ/MM/AAAA ou null. */
  function normalizeDate(text) {
    const s = clean(text);
    let m = /^(\d{1,2})(?:er)?\s+([A-Za-zÀ-ÿ]+)\.?\s+(\d{4})$/.exec(s);
    if (m) { const mo = MONTHS[fold(m[2])]; return mo ? validDate(+m[1], mo, +m[3]) : null; }
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
    if (m) return validDate(+m[1], +m[2], +m[3]);
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) return validDate(+m[3], +m[2], +m[1]);
    return null;
  }

  /**
   * Date de naissance d'un texte « âge (date) » : seulement ce qui est ENTRE PARENTHÈSES, jamais l'âge.
   * « 39 ans et 9 mois (9 Janvier 1985) » → « 09/01/1985 ». null si absente, multiple ou illisible.
   */
  function birthDateFrom(text) {
    const groups = [...clean(text).matchAll(/\(([^()]*)\)/g)].map((m) => normalizeDate(m[1])).filter(Boolean);
    return groups.length === 1 ? groups[0] : null;
  }

  /** Texte ressemblant à « N ans … (date) », « N mois (date) », « N jours (date) ». */
  const AGE_TEXT = /\d+\s*(?:ans?|mois|jours?|semaines?)\b[^()]*\([^()]*\d{4}[^()]*\)/i;

  const CIVILITY = /^(?:mme|mmes|madame|mlle|mlles|melle|mademoiselle|m|mr|mrs|ms|monsieur|messieurs|dr|docteur|pr|professeur|me|maître|maitre)\.?(?=\s)/i;

  /**
   * « Mme Prénom NOM » → « Prénom NOM » (civilité retirée, prénoms et noms composés conservés tels quels).
   * null si le résultat n'est pas sûr (moins de deux mots, chiffres, texte anormalement long).
   */
  function cleanName(text) {
    let s = clean(text);
    for (let i = 0; i < 2 && CIVILITY.test(s); i++) s = s.replace(CIVILITY, '').trim();
    if (!s || s.length > 120 || /\d|[()@<>/\\|]/.test(s)) return null;
    const words = s.split(' ');
    if (words.length < 2 || !words.every((w) => /\p{L}/u.test(w))) return null;
    return s;
  }

  const isUpper = (w) => /\p{L}/u.test(w) && w === w.toLocaleUpperCase() && w !== w.toLocaleLowerCase();
  const isLower = (w) => w === w.toLocaleLowerCase() && w !== w.toLocaleUpperCase();
  /** « DE LA TOUR » → « De La Tour », « O'BRIEN » → « O'Brien », « DUPONT-DURAND » → « Dupont-Durand ». */
  const capitalized = (s) => s.toLocaleLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, sep, c) => sep + c.toLocaleUpperCase());

  /**
   * Sépare « Prénom NOM » lu d'un seul bloc : le nom est la suite de mots en MAJUSCULES à la fin, avec les
   * particules en minuscules juste avant (« Léa de la TOUR »). { first, last }, ou null si la séparation n'est pas
   * sûre (tout en majuscules, nom sans majuscules, mot en majuscules dans le prénom).
   */
  function splitName(name) {
    const words = String(name ?? '').split(' ');
    let i = words.length;
    while (i > 0 && isUpper(words[i - 1])) i--;
    if (i === words.length || i === 0) return null;
    while (i > 1 && isLower(words[i - 1])) i--;
    const first = words.slice(0, i);
    if (first.some(isUpper)) return null;
    return { first: first.join(' '), last: words.slice(i).join(' ') };
  }

  /**
   * Formes copiées du nom : { name: « Exemple Léa » (nom seul), nameWithDate: « EXEMPLE Léa » (avec la date) }.
   * Séparation incertaine : le texte d'OrthoADVANCE tel quel, plutôt qu'une inversion fausse.
   */
  function copyNames({ first, last }) {
    return { name: `${capitalized(last)} ${first}`, nameWithDate: `${last.toLocaleUpperCase()} ${first}` };
  }

  /** Texte visible d'un élément sans les icônes (gâteau d'anniversaire…). */
  const textOf = (el) => clean(el?.textContent);

  /**
   * Bandeau patient de la page : { version: 1 | 2 | 'fallback', bar, nameEl, ageEl, slot, before }
   * où le bouton Copier s'insère dans « slot » juste avant « before ». null si aucun bandeau sûr.
   */
  function findPatientBar(root = document) {
    // Version 1 : #profile-top-bar (dans oa-user-profile-top).
    const v1 = root.querySelector('#profile-top-bar');
    if (v1) {
      const block = v1.querySelector('#profile-top-bar-age');
      const nameEl = v1.querySelector('a.user-title, .user-title');
      // Lien « âge (date) » : celui dont le texte a cette forme, sinon le lien qui suit le symbole du sexe
      // (la date peut être illisible : le nom reste alors copiable).
      const links = block ? [...block.children].filter((c) => c.matches?.('a')) : [];
      const ageLink = links.find((c) => AGE_TEXT.test(textOf(c))) || links.find((c) => !c.querySelector('enumerate-value') && textOf(c));
      if (block && ageLink) return { version: 1, bar: v1, nameEl, ageEl: ageLink, slot: block, before: ageLink };
    }
    // Version 2 : app-user-profile-bar > .profile-top-bar > .profile-top-bar-infos.
    const v2 = root.querySelector('app-user-profile-bar');
    if (v2) {
      const infos = v2.querySelector('.profile-top-bar .profile-top-bar-infos') || v2;
      const block = infos.querySelector('span.profile-top-bar-age, .profile-top-bar-age');
      const age = block?.querySelector('span.age, .age');
      const nameEl = infos.querySelector('span.user-title, .user-title');
      if (block && age) return { version: 2, bar: v2, nameEl, ageEl: age, slot: block, before: age };
    }
    // Secours : un nom (.user-title) et, à quelques niveaux, un élément dont le texte est « âge (date) ».
    for (const nameEl of root.querySelectorAll('.user-title')) {
      let scope = nameEl.parentElement;
      for (let up = 0; scope && up < 4; up++, scope = scope.parentElement) {
        const candidates = [...scope.querySelectorAll('a, span, div')].filter((e) => e !== nameEl && !e.contains(nameEl) && AGE_TEXT.test(textOf(e)) && textOf(e).length < 80);
        const age = candidates.find((e) => ![...e.children].some((c) => AGE_TEXT.test(textOf(c))));
        if (age?.parentElement) return { version: 'fallback', bar: scope, nameEl, ageEl: age, slot: age.parentElement, before: age };
      }
    }
    return null;
  }

  /** Identité lisible du bandeau : { name, nameWithDate, birth } (null pour ce qui n'est pas sûr). */
  function readIdentity(found) {
    if (!found) return { name: null, nameWithDate: null, birth: null };
    const raw = found.nameEl ? cleanName(found.nameEl.textContent) : null;
    const parts = splitName(raw);
    const names = parts ? copyNames(parts) : { name: raw, nameWithDate: raw };
    return { ...names, birth: birthDateFrom(textOf(found.ageEl)) };
  }

  /** Vue de la fiche : 'beta' (interface Pro2), 'secretariat' ou 'clinique' (dernier mot du titre de l'onglet). */
  function viewOf(doc = document) {
    if (doc.querySelector('app-user-profile-bar') || /pro2\s*$/i.test(doc.title)) return 'beta';
    return /secr[ée]tariat\s*$/i.test(doc.title) ? 'secretariat' : 'clinique';
  }

  globalThis.LumodOA = Object.freeze({ normalizeDate, birthDateFrom, cleanName, splitName, copyNames, findPatientBar, readIdentity, viewOf, AGE_TEXT });
})();
