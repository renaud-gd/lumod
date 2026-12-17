/*!
 * Lumod — utilitaires téléphone : détection dans un texte, normalisation E.164, mise en forme.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Fichier « classique » (aucun export) pour être chargé tel quel par les scripts de contenu.
// Les modules ES (service worker, pages, tests) l'importent pour son effet : `import './phone.js'`,
// puis lisent globalThis.LumodPhone. Fonctions pures, sans DOM ni stockage.
//
// 3.5.0 : la mise en forme, la forme nationale et « fixe ou portable » s'appuient sur libphonenumber-js
// (extension/vendor/libphonenumber-max.js, chargé AVANT ce fichier) pour tous les pays ; sans elle, ou pour un
// numéro qu'elle ne reconnaît pas, les règles d'origine (Belgique, France et quelques voisins) s'appliquent.
//
// Deux niveaux d'exigence, voulus :
//  - findAll(texte) : détection STRICTE dans le texte d'une page (évite les faux positifs) ;
//  - normalize(valeur) : lecture SOUPLE d'une valeur unique reçue du softphone (tel:, sip:, « + » perdu…).
(() => {
  'use strict';
  if (globalThis.LumodPhone) return;

  /* ───────────── Détection stricte dans un texte (reprise d'Appel rapide 2.0.1) ───────────── */

  const SPACE = '[ \\u00a0\\u202f\\u2009\\t]';
  const SEP = `(?:${SPACE}[\\/\\-]${SPACE}|[ \\u00a0\\u202f\\u2009.\\-\\/])`;
  const RUN = new RegExp(`(?<![\\w+@\\/])\\+?\\d(?:\\d|${SEP}(?=\\(0\\)|\\d)|\\(0\\)){6,28}(?![\\w@])`, 'g');
  // Indicatifs acceptés derrière « 00 » sans « + » (sinon « 00 » est trop souvent un fragment de date ou d'heure).
  const CC = new Set([
    '1', '7', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49',
    '351', '352', '353', '354', '355', '356', '357', '358', '359', '370', '371', '372', '380', '381', '385', '386',
    '420', '421', '212', '213', '216', '90', '961', '971', '972',
  ]);
  const knownCC = (d) => CC.has(d.slice(0, 1)) || CC.has(d.slice(0, 2)) || CC.has(d.slice(0, 3));
  // Signatures de groupes (longueur de chaque bloc de chiffres) admises pour un numéro national.
  const BE_MOBILE_SIGS = new Set(['10', '4,2,2,2', '4,3,3', '4,6']);
  const FR_SIGS = new Set(['2,2,2,2,2', '10']);
  const BE_FIXED_SIGS = new Set(['9', '3,2,2,2', '2,3,2,2', '2,7', '3,6', '3,3,3', '4,2,3', '4,5']);

  /** Lecture stricte d'un fragment de texte ; E.164 ou null. */
  function normalizeStrict(raw) {
    const s = raw.replace(/\(0\)/g, ' ');
    const plus = s.trim().startsWith('+');
    const groups = s.replace(/^\s*\+/, '').split(/\D+/).filter(Boolean);
    let d = groups.join('');
    if (!d) return null;
    if (plus || d.startsWith('00')) {
      if (!plus) {
        d = d.slice(2);
        if (d.length < 9 || !knownCC(d)) return null;
      }
      if (d.length < 8 || d.length > 15 || d[0] === '0') return null;
      if (d.startsWith('32')) {
        let n = d.slice(2);
        if (n[0] === '0') n = n.slice(1);
        return n.length >= 8 && n.length <= 9 && n[0] !== '0' ? '+32' + n : null;
      }
      if (d.startsWith('33')) {
        let n = d.slice(2);
        if (n[0] === '0') n = n.slice(1);
        return n.length === 9 && n[0] !== '0' ? '+33' + n : null;
      }
      return '+' + d;
    }
    if (d[0] !== '0' || d[1] === '0') return null;
    const sig = groups.map((g) => g.length).join(',');
    if (d.length === 10) {
      if (/^04[5-9]/.test(d) && BE_MOBILE_SIGS.has(sig)) return '+32' + d.slice(1);
      if (FR_SIGS.has(sig) || (d[1] === '8' && sig === '4,2,2,2')) return '+33' + d.slice(1);
      return null;
    }
    if (d.length === 9 && BE_FIXED_SIGS.has(sig)) return '+32' + d.slice(1);
    return null;
  }

  /** Cherche le plus long numéro valide dans une suite de chiffres, puis recommence à gauche et à droite. */
  function scanRun(text, runStart, out) {
    const toks = [];
    const re = /\(0\)|\d+/g;
    let m;
    while ((m = re.exec(text))) if (m[0] !== '(0)') toks.push({ s: m.index, e: m.index + m[0].length });
    const n = toks.length;
    if (!n || n > 16) return;
    for (let len = n; len >= 1; len--) {
      for (let i = 0; i + len <= n; i++) {
        const first = toks[i];
        const last = toks[i + len - 1];
        const s = i === 0 && text[0] === '+' ? 0 : first.s;
        const raw = text.slice(s, last.e);
        const e164 = normalizeStrict(raw);
        if (e164) {
          out.push({ start: runStart + s, end: runStart + last.e, raw, e164 });
          scanRun(text.slice(0, first.s), runStart, out);
          scanRun(text.slice(last.e), runStart + last.e, out);
          return;
        }
      }
    }
  }

  // Zones jamais lues comme des téléphones : IBAN, TVA/BCE, identifiants libellés, dates et heures.
  const MASKS = [
    /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g,
    /\b(?:BE|FR|NL|LU)[ ]?0?\d{3}[. ]\d{3}[. ]\d{3}\b/g,
    /\b(?:TVA|BTW|VAT|BCE|KBO|SIRET|SIREN|IBAN|BIC|NISS|INSZ|INAMI|RIZIV|entreprise|ondernemingsnummer)\b[^\d\n]{0,12}[\d. ]{9,24}/gi,
    // « 12:00 - 2026-10-22 13:10 » ne doit jamais devenir un « 00 » international.
    /(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g,
    /(?<!\d)\d{1,2}[./-]\d{1,2}[./-]\d{4}(?!\d)/g,
    /(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?!\d)/g,
  ];

  function maskedRanges(text) {
    const ranges = [];
    for (const re of MASKS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) ranges.push([m.index, m.index + m[0].length]);
    }
    return ranges;
  }

  /** Tous les numéros d'un texte : [{ start, end, raw, e164 }], triés par position. */
  function findAll(text) {
    if (text.length < 7 || !/\d/.test(text)) return [];
    const out = [];
    const masks = maskedRanges(text);
    RUN.lastIndex = 0;
    let m;
    while ((m = RUN.exec(text))) {
      const runStart = m.index;
      const runEnd = runStart + m[0].length;
      let from = runStart;
      for (const [a, b] of masks.filter(([a2, b2]) => runStart < b2 && runEnd > a2).sort((x, y) => x[0] - y[0])) {
        if (a > from) scanRun(text.slice(from, a), from, out);
        from = Math.max(from, b);
      }
      if (from < runEnd) scanRun(text.slice(from, runEnd), from, out);
    }
    return out.sort((a, b) => a.start - b.start);
  }

  /** Suites qui ressemblent presque à un numéro (un chiffre de trop ou de moins) : [{ start, end, raw }]. */
  function findNearMisses(text) {
    const found = findAll(text);
    const masks = maskedRanges(text);
    const out = [];
    const re = new RegExp(`(?<![\\w+@\\/])0\\d(?:\\d|${SEP}(?=\\d))+(?![\\w@])`, 'g');
    let m;
    while ((m = re.exec(text))) {
      const start = m.index;
      const end = start + m[0].length;
      const digits = m[0].replace(/\D/g, '');
      const hasSep = /\D/.test(m[0]);
      if (!hasSep || (digits.length !== 9 && digits.length !== 11)) continue;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      if (masks.some(([a, b]) => start < b && end > a)) continue;
      if (/^0\d[/.-]\d{2}[/.-]\d{2,4}$/.test(m[0])) continue;
      if (digits[1] === '0') continue;
      out.push({ start, end, raw: m[0] });
    }
    return out;
  }

  /* ───────────── Mise en forme et liens ───────────── */

  const FORMAT_CODES = ['352', '351', '353', '212', '213', '216', '32', '33', '31', '49', '41', '44', '34', '39', '40', '43', '48', '30', '90', '1'];
  const chunk = (s, size) => (s.match(new RegExp(`.{1,${size}}`, 'g')) ?? []).join(' ');

  /* ───────────── Base de numéros de tous les pays (libphonenumber-js) ───────────── */

  /** Numéro analysé par la base, ou null (base absente, numéro invalide). */
  function parsed(e164) {
    const L = globalThis.libphonenumber;
    if (!L || !/^\+[1-9]\d{5,14}$/.test(e164 || '')) return null;
    try {
      const p = L.parsePhoneNumber(e164);
      return p?.isValid() ? p : null;
    } catch {
      return null;
    }
  }

  /** « +32470123456 » → « +32 470 12 34 56 » ; « +212612345678 » → « +212 6 12 34 56 78 ». */
  // Belgique et France : règles d'origine, éprouvées (« +33 8 17 86 44 68 ») ; autres pays : la base.
  function format(e164) {
    const p = countryOf(e164) ? null : parsed(e164);
    if (p) return p.formatInternational();
    const d = e164.replace(/^\+/, '');
    const cc = FORMAT_CODES.find((c) => d.startsWith(c)) ?? d.slice(0, 2);
    const n = d.slice(cc.length);
    let rest;
    if (cc === '32') {
      if (n.length === 9) rest = `${n.slice(0, 3)} ${chunk(n.slice(3), 2)}`;
      else if (n.length === 8 && n.startsWith('800')) rest = `800 ${n.slice(3, 5)} ${n.slice(5)}`;
      else if (n.length === 8 && '2349'.includes(n[0])) rest = `${n[0]} ${n.slice(1, 4)} ${chunk(n.slice(4), 2)}`;
      else rest = chunk(n, 2);
    } else if (cc === '33') {
      rest = `${n[0]} ${chunk(n.slice(1), 2)}`;
    } else if (n.length === 9) {
      rest = `${n.slice(0, 2)} ${n.slice(2, 5)} ${chunk(n.slice(5), 2)}`;
    } else {
      rest = chunk(n, 3);
    }
    return `+${cc} ${rest}`;
  }

  function toHref(e164, protocol = 'tel') {
    return `${protocol}:${e164}`;
  }

  /** Numéro d'un lien « tel: » / « callto: » existant ; E.164 ou null. */
  function fromHref(href) {
    const m = /^(?:tel|callto):\s*(.+)$/i.exec(href.trim());
    if (!m) return null;
    let v = decodeURIComponent(m[1]).split(/[;?,]/)[0].replace(/[\s.\-()/]/g, '');
    if (v.startsWith('00')) v = '+' + v.slice(2);
    if (/^\+\d{8,15}$/.test(v)) return v;
    const found = findAll(decodeURIComponent(m[1]));
    return found.length === 1 ? found[0].e164 : null;
  }

  /* ───────────── Lecture souple d'une valeur reçue du softphone (reprise de Fiche appelant 1.6.1) ───────────── */

  const DEFAULT_REGION = 'BE';
  /** Pays où l'on écrit un zéro de tronc après l'indicatif (« +31 (0)6… »). */
  const TRUNK = ['31', '41', '43', '44', '49'];
  const NATIONAL_COUNTRIES = { 32: 'BE', 33: 'FR' };
  const CODES = { 32: 'BE', 33: 'FR', 31: 'NL', 49: 'DE', 352: 'LU', 44: 'GB', 39: 'IT', 34: 'ES', 41: 'CH' };

  /**
   * Répare et nettoie la forme brute reçue de la téléphonie. Retourne des chiffres avec un éventuel « + »
   * initial, ou '' si la valeur contient des lettres (anonyme, marqueur non substitué…).
   */
  function preprocess(raw) {
    let s = String(raw ?? '').normalize('NFKC');
    // URI téléphonique éventuelle : tel:+32…;phone-context=…  ou  sip:+32…@hôte
    s = s.replace(/^\s*(tel|sip|sips|callto):/i, '').split(/[@;?,]/)[0];
    // Une espace en tête suivie d'un chiffre 1-9 = un « + » non encodé converti en espace.
    const lostPlus = /^\s+[1-9]/.test(s);
    s = s.trim();
    if (/[a-z]/i.test(s)) return '';
    s = s.replace(/(\d)\s*\(0\)/g, '$1');
    s = s.replace(/[^\d+]/g, '');
    const hadPlus = s.startsWith('+');
    s = s.replace(/\+/g, '');
    if (hadPlus || lostPlus) return s ? '+' + s : '';
    if (s.startsWith('00')) return '+' + s.slice(2);
    // « 32xxxxxxxxx » / « 33xxxxxxxxx » sans « + » (le national commence par 0, donc pas d'ambiguïté).
    if (/^32[1-9]\d{7,8}$/.test(s) || /^33[1-9]\d{8}$/.test(s)) return '+' + s;
    // Autres pays reconnus sans « + », longueur compatible avec un E.164 complet.
    if (/^[1-9]/.test(s) && s.length >= 10 && s.length <= 15 && (CODES[s.slice(0, 3)] || CODES[s.slice(0, 2)])) return '+' + s;
    return s;
  }

  /** Valide la partie abonné selon le pays ; E.164 ou null. */
  function build(cc, sub, strict = false) {
    sub = sub.replace(/^0+/, '');
    if (cc === '32') {
      if (/^[1-9]\d{7}$/.test(sub) || /^4[5-9]\d{7}$/.test(sub)) return '+32' + sub;
      // Numéro international (+32) d'allure inhabituelle : on le garde (au pire, aucun résultat).
      return !strict && /^[1-9]\d{7,8}$/.test(sub) ? '+32' + sub : null;
    }
    if (cc === '33') return /^[1-9]\d{8}$/.test(sub) ? '+33' + sub : null;
    if (TRUNK.includes(cc)) sub = sub.replace(/^0+/, '');
    const all = cc + sub;
    return all.length >= 8 && all.length <= 15 ? '+' + all : null;
  }

  /** Normalise une valeur unique vers E.164 (+32470123456) ; null si masquée, vide ou invalide. */
  function normalize(raw, region = DEFAULT_REGION) {
    const p = preprocess(raw);
    if (!p) return null;
    if (p.startsWith('+')) {
      const d = p.slice(1).replace(/^0{2}/, '');
      if (!/^[1-9]\d+$/.test(d)) return null;
      for (const cc of ['32', '33']) if (d.startsWith(cc)) return build(cc, d.slice(2));
      const cc = TRUNK.find((c) => d.startsWith(c));
      if (cc) return build(cc, d.slice(2));
      return d.length >= 8 && d.length <= 15 ? '+' + d : null;
    }
    if (p.startsWith('0')) {
      const be = build('32', p.slice(1), true);
      const fr = build('33', p.slice(1), true);
      return region === 'FR' ? fr || be : be || fr;
    }
    return null;
  }

  const isBlank = (raw) => String(raw ?? '').trim() === '';

  /** Classe la valeur brute : { status: 'ok' | 'absent' | 'masked', e164 }. */
  function classify(raw) {
    if (raw === null || raw === undefined || isBlank(raw)) return { status: 'absent', e164: null };
    const e164 = normalize(raw);
    return e164 ? { status: 'ok', e164 } : { status: 'masked', e164: null };
  }

  /** Pays à numéro national (BE/FR) d'un E.164, sinon null. */
  function countryOf(e164) {
    const m = /^\+(\d{2})/.exec(e164 || '');
    return (m && NATIONAL_COUNTRIES[m[1]]) || null;
  }

  /** Forme nationale (0470123456) pour BE/FR, sinon null. */
  function toNational(e164) {
    return countryOf(e164) ? '0' + e164.slice(3) : null;
  }

  /** Forme nationale mise en forme (« 0470 12 34 56 », « 06 12345678 », « 621 123 456 »), sinon null. */
  function formatNational(e164) {
    if (countryOf(e164)) return '0' + format(e164).replace(/^\+\d+ /, '');
    return parsed(e164)?.formatNational() || null;
  }

  /** Forme nationale en chiffres seuls (« 0470123456 », « 0612345678 » pour le Maroc), sinon null. */
  function nationalDigits(e164) {
    return formatNational(e164)?.replace(/\D/g, '') || null;
  }

  /** Pays d'un numéro (code ISO à deux lettres : BE, MA, TR…), sinon null. */
  function regionOf(e164) {
    return parsed(e164)?.country || countryCode(e164);
  }

  /**
   * Texte copié d'un numéro : sans indicatif s'il est du pays choisi (« BE », « MA »… ; « none » = jamais),
   * avec indicatif sinon ou si withCode (Maj sur la fiche appelant, Ctrl + Maj sur les pages).
   */
  function copyText(e164, national, withCode = false) {
    if (!withCode && national && national !== 'none' && regionOf(e164) === national) return formatNational(e164) || format(e164);
    return format(e164);
  }

  /** Variantes à interroger, dans l'ordre : E.164 puis national. */
  function searchCandidates(e164) {
    const nat = toNational(e164);
    return nat ? [e164, nat] : [e164];
  }

  /** Pays reconnu (BE, FR, NL, DE, LU, GB, IT, ES, CH) d'un E.164, sinon null. */
  function countryCode(e164) {
    const d = (e164 || '').slice(1);
    return CODES[d.slice(0, 3)] || CODES[d.slice(0, 2)] || null;
  }

  const KINDS = { MOBILE: 'mobile', FIXED_LINE: 'fixed' };

  /** { country: 'BE' | 'MA' | … | null, kind: 'mobile' | 'fixed' | null } — libellés traduits par l'interface. */
  function describe(e164) {
    const rough = describeRough(e164);
    const p = parsed(e164);
    return p ? { country: p.country || rough.country, kind: KINDS[p.getType()] || rough.kind } : rough;
  }

  /** Règles d'origine (quelques pays voisins), quand la base ne reconnaît pas le numéro. */
  function describeRough(e164) {
    const c = countryCode(e164);
    if (!c) return { country: null, kind: null };
    const sub = e164.slice(1 + Object.keys(CODES).find((k) => CODES[k] === c).length);
    let kind = null;
    if (c === 'BE') kind = /^4[5-9]\d{7}$/.test(sub) ? 'mobile' : 'fixed';
    else if (c === 'FR') kind = /^[67]/.test(sub) ? 'mobile' : 'fixed';
    else if (c === 'NL') kind = sub[0] === '6' ? 'mobile' : 'fixed';
    else if (c === 'DE') kind = /^1[5-7]/.test(sub) ? 'mobile' : 'fixed';
    else if (c === 'LU') kind = sub[0] === '6' ? 'mobile' : 'fixed';
    return { country: c, kind };
  }

  /** Pays dont on affiche le drapeau. */
  const flagCountry = (e164) => countryOf(e164) || regionOf(e164);

  globalThis.LumodPhone = Object.freeze({
    findAll, findNearMisses, normalizeStrict, format, toHref, fromHref,
    preprocess, normalize, classify, countryOf, toNational, formatNational, nationalDigits, regionOf, copyText, searchCandidates, countryCode, describe, flagCountry,
  });
})();
