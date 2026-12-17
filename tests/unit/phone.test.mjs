/*!
 * Lumod — tests unitaires : utilitaires téléphone fusionnés.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../../extension/vendor/libphonenumber-max.js';
import '../../extension/core/phone.js';

const P = globalThis.LumodPhone;
const golden = JSON.parse(fs.readFileSync(new URL('../fixtures/golden-phone.json', import.meta.url), 'utf8'));

test('différentiel : détection dans un texte identique à Appel rapide 2.0.1', () => {
  let n = 0;
  for (const { t, found, near } of golden.texts) {
    assert.deepEqual(P.findAll(t), found, t);
    assert.deepEqual(P.findNearMisses(t), near, t);
    n++;
  }
  assert.ok(n > 4000);
});

test('différentiel : lecture du softphone identique à Fiche appelant 1.6.1', () => {
  for (const row of golden.values) {
    const v = row.v && typeof row.v === 'object' ? undefined : row.v;
    assert.deepEqual(P.classify(v), row.classify, String(v));
    assert.equal(P.preprocess(v), row.pre, String(v));
    if (row.cands) assert.deepEqual(P.searchCandidates(row.classify.e164), row.cands);
  }
});

test('différentiel : liens tel:/callto: et mise en forme identiques à Appel rapide 2.0.1', () => {
  for (const { h, r } of golden.hrefs) {
    let got;
    try { got = P.fromHref(h); } catch { got = 'throws'; }
    assert.equal(got, r, h);
  }
  // 3.5.0 : seuls BE et FR gardent les règles d'origine ; les autres pays suivent la base (test suivant).
  for (const { e, f } of golden.formats) if (P.countryOf(e)) assert.equal(P.format(e), f, e);
});

test('3.5.0 : tous les pays via la base (mise en forme, forme nationale, fixe ou portable)', () => {
  assert.ok(globalThis.libphonenumber, 'base chargée avant core/phone.js');
  const cases = [
    ['+212612345678', '+212 6 12 34 56 78', '06 12 34 56 78', 'MA', 'mobile'],
    ['+905321234567', '+90 532 123 45 67', '0532 123 45 67', 'TR', 'mobile'],
    ['+352621123456', '+352 621 123 456', '621 123 456', 'LU', 'mobile'],
    ['+31612345678', '+31 6 12345678', '06 12345678', 'NL', 'mobile'],
    ['+31201234567', '+31 20 123 4567', '020 123 4567', 'NL', 'fixed'],
    ['+4915123456789', '+49 1512 3456789', '01512 3456789', 'DE', 'mobile'],
  ];
  for (const [e, intl, nat, country, kind] of cases) {
    assert.equal(P.format(e), intl, e);
    assert.equal(P.formatNational(e), nat, e);
    assert.deepEqual(P.describe(e), { country, kind }, e);
  }
  // Numéro que la base ne reconnaît pas : règles d'origine, sans erreur.
  assert.equal(P.format('+999123456789'), '+99 912 345 678 9');
  assert.equal(P.formatNational('+999123456789'), null);
});

test('mise en forme BE/FR identique entre les deux versions d\'origine (écart E4 limité aux autres pays)', () => {
  for (const row of golden.values) {
    if (!row.faFormat || !['BE', 'FR'].includes(row.faFormat.country)) continue;
    const e = row.classify.e164;
    const sub = e.slice(3);
    // Seules différences connues pour BE : numéros 0800 et longueurs atypiques (+32 hors 8-9 chiffres usuels).
    if (e.startsWith('+32') && (sub.startsWith('800') || (sub.length !== 9 && !'2349'.includes(sub[0])))) continue;
    assert.equal(P.format(e), row.faFormat.text, e);
  }
});

test('describe : pays et type en codes (libellés traduits par l\'interface)', () => {
  const names = { BE: 'Belgique', FR: 'France', NL: 'Pays-Bas', DE: 'Allemagne', LU: 'Luxembourg', GB: 'Royaume-Uni', IT: 'Italie', ES: 'Espagne', CH: 'Suisse' };
  const kinds = { mobile: 'Mobile', fixed: 'Fixe' };
  for (const row of golden.values) {
    if (!row.describe) continue;
    const d = P.describe(row.classify.e164);
    if (!P.countryOf(row.classify.e164)) continue; // 3.5.0 : autres pays décrits par la base (test « tous les pays »)
    assert.equal(d.country ? names[d.country] : null, row.describe.country);
    assert.equal(d.kind ? kinds[d.kind] : null, row.describe.kind);
  }
});

test('cas documentés : softphone', () => {
  const ok = {
    '+32470123456': '+32470123456', ' 32470123456': '+32470123456', '0032 470 12 34 56': '+32470123456',
    '+32 (0)470 12 34 56': '+32470123456', '+0032470123456': '+32470123456', '0470/12.34.56': '+32470123456',
    '02 123 45 67': '+3221234567', '+33 6 12 34 56 78': '+33612345678', '0033612345678': '+33612345678',
    '0612345678': '+33612345678', 'tel:+32470123456;phone-context=x': '+32470123456',
    'sip:+32470123456@sip.exemple.test': '+32470123456', '+31 (0)6 12345678': '+31612345678',
    '+352 (0)621 123 456': '+352621123456',
  };
  for (const [raw, e] of Object.entries(ok)) assert.deepEqual(P.classify(raw), { status: 'ok', e164: e }, raw);
  for (const raw of ['anonymous', 'Anonyme', '{number}', 'XXXXXX', '%s', '1234', '+32 12']) assert.equal(P.classify(raw).status, 'masked', raw);
  for (const raw of ['', '   ', null, undefined]) assert.equal(P.classify(raw).status, 'absent');
  // Un national 04x ambigu (BE/FR) : 045-049 = mobile belge, 040-044 = français.
  assert.equal(P.normalize('0412345678'), '+33412345678');
  assert.equal(P.normalize('0456123456'), '+32456123456');
});

test('cas documentés : page web (masques et faux positifs)', () => {
  assert.deepEqual(P.findAll('12:00 - 2026-10-22 13:10'), []);
  assert.deepEqual(P.findAll('IBAN BE71 0961 2345 6769'), []);
  assert.deepEqual(P.findAll('TVA BE 0123.456.789'), []);
  assert.deepEqual(P.findAll('Appelez le 0470 12 34 56 ou le 02 123 45 67.').map((m) => m.e164), ['+32470123456', '+3221234567']);
  assert.deepEqual(P.findNearMisses('Appelez le 0470 12 34 5').map((m) => m.raw), ['0470 12 34 5']);
  assert.equal(P.format('+32470123456'), '+32 470 12 34 56');
  assert.equal(P.format('+3221234567'), '+32 2 123 45 67');
  assert.equal(P.toHref('+32470123456', 'callto'), 'callto:+32470123456');
});

test('3.4.0 : copie sans indicatif pour le pays choisi, avec indicatif sinon', () => {
  assert.equal(P.formatNational('+32470123456'), '0470 12 34 56');
  assert.equal(P.formatNational('+3221234567'), '02 123 45 67');
  assert.equal(P.formatNational('+3271123456'), '071 12 34 56');
  assert.equal(P.formatNational('+33612345678'), '06 12 34 56 78');
  assert.equal(P.formatNational('+31612345678'), '06 12345678');
  assert.equal(P.copyText('+32470123456', 'BE'), '0470 12 34 56');
  assert.equal(P.copyText('+32470123456', 'BE', true), '+32 470 12 34 56');
  assert.equal(P.copyText('+33612345678', 'BE'), '+33 6 12 34 56 78', 'numéro étranger : toujours l\'indicatif');
  assert.equal(P.copyText('+33612345678', 'FR'), '06 12 34 56 78');
  assert.equal(P.copyText('+32470123456', 'none'), '+32 470 12 34 56');
  assert.equal(P.copyText('+31612345678', 'BE'), '+31 6 12345678');
  assert.equal(P.copyText('+212612345678', 'MA'), '06 12 34 56 78', '3.5.0 : n\'importe quel pays');
});

test('drapeau et forme nationale', () => {
  assert.equal(P.flagCountry('+32470123456'), 'BE');
  assert.equal(P.flagCountry('+31612345678'), 'NL');
  assert.equal(P.flagCountry('+12025550100'), 'US');
  assert.equal(P.toNational('+33612345678'), '0612345678');
  assert.deepEqual(P.searchCandidates('+31612345678'), ['+31612345678']);
});
