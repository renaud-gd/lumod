/*!
 * Lumod — tests de bout en bout : onglet « fiche » réutilisé, premier plan, règle des fenêtres (softphone simulé).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le softphone est simulé comme le fait le système : Chrome reçoit l'adresse appelant.lumod et l'ouvre dans un
// nouvel onglet (chrome.tabs.create) ou une nouvelle fenêtre (chrome.windows.create), sans page d'origine.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepareExtension, launch, storeSet, waitUntil } from './helpers.mjs';
import { startFakeOa } from './fake-oa.mjs';

const ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
const APP = 'exemple-app.orthoadvance.com';
const F1 = 'exemple-front1.orthoadvance.com';
const F2 = 'exemple-front2.orthoadvance.com';
const CONFIG = `oa_url = https://${APP}\noa_front_url = https://${F1}\noa_front2_url = https://${F2}\n`;
const MEMO = 'caller-file.ficheTab';
let oa;
before(async () => { oa = await startFakeOa(); });
after(async () => { await oa?.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function session(settings = {}) {
  const s = await launch(prepareExtension({ config: CONFIG }), { args: oa.chromeArgs });
  const ctl = await s.ctx.newPage();
  await ctl.goto(`chrome-extension://${ID}/pages/options.html`);
  await waitUntil(ctl, () => chrome.declarativeNetRequest.getDynamicRules().then((r) => r.some((x) => x.id === 1000)));
  if (Object.keys(settings).length) await storeSet(ctl, { 'mod.caller-file': settings });
  s.ctl = ctl;
  /** Onglets et fenêtres vus par l'extension. */
  s.state = () => ctl.evaluate(async () => ({
    windows: (await chrome.windows.getAll({ populate: true })).map((w) => ({ id: w.id, type: w.type, state: w.state, focused: w.focused, tabs: w.tabs.map((t) => ({ id: t.id, url: t.url || t.pendingUrl, active: t.active })) })),
    memo: (await chrome.storage.session.get('caller-file.ficheTab'))['caller-file.ficheTab'] || null,
  }));
  /**
   * Simule le softphone ; mesure le délai jusqu'à l'état final : l'appel affiché dans l'onglet « fiche » mémorisé,
   * actif (sauf réglage contraire), et l'onglet du softphone fermé s'il n'est pas celui-là.
   */
  s.call = (phone, { newWindow = false, expectActive = true } = {}) => ctl.evaluate(async ({ phone: ph, newWindow: nw, id, expectActive: act }) => {
    const url = `https://appelant.lumod/?phone=${encodeURIComponent(ph)}`;
    const want = `chrome-extension://${id}/modules/caller-file/lookup.html?phone=${encodeURIComponent(ph)}`;
    const t0 = performance.now();
    const created = nw ? (await chrome.windows.create({ url, focused: true })).tabs[0] : await chrome.tabs.create({ url, active: true });
    for (;;) {
      const memo = (await chrome.storage.session.get('caller-file.ficheTab'))['caller-file.ficheTab'];
      const shown = memo && await chrome.tabs.get(memo.tabId).catch(() => null);
      const startGone = memo?.tabId === created.id || !(await chrome.tabs.get(created.id).catch(() => null));
      const shownUrl = shown && (shown.pendingUrl || shown.url);
      if (shown && shownUrl === want && (!act || shown.active) && startGone) return { createdId: created.id, shownId: shown.id, ms: Math.round(performance.now() - t0) };
      if (performance.now() - t0 > 5000) return { createdId: created.id, shownId: null, ms: null };
      await new Promise((r) => setTimeout(r, 5));
    }
  }, { phone, newWindow, id: ID, expectActive });
  return s;
}
/** Page Playwright de l'onglet « fiche » : la recherche, ou déjà la fiche OA si un seul dossier a été ouvert directement. */
async function fichePage(s) {
  for (let i = 0; i < 60; i++) {
    const p = s.ctx.pages().find((x) => x !== s.ctl && (x.url().includes('/caller-file/lookup.html') || /orthoadvance\.com\/users\//.test(x.url())));
    if (p) return p;
    await sleep(50);
  }
  throw new Error('onglet « fiche » introuvable');
}
const lookupTabs = (st) => st.windows.flatMap((w) => w.tabs).filter((t) => (t.url || '').includes('/caller-file/lookup.html'));

test('1er appel : nouvel onglet au premier plan dans la fenêtre de travail ; 2e appel : même onglet, activé, onglet de départ fermé', async () => {
  const s = await session();
  try {
    const first = await s.call('+32470000000');
    assert.ok(first.shownId, 'premier appel affiché');
    assert.equal(first.shownId, first.createdId, 'premier appel : l\'onglet du softphone devient l\'onglet « fiche »');
    let st = await s.state();
    assert.equal(st.memo.tabId, first.createdId);
    const work = st.windows.find((w) => w.tabs.some((t) => t.id === first.createdId)).id;

    const second = await s.call('+32470000005');
    assert.equal(second.shownId, first.createdId, 'deuxième appel : l\'onglet mémorisé est réutilisé');
    await sleep(300);
    st = await s.state();
    assert.ok(!st.windows.flatMap((w) => w.tabs).some((t) => t.id === second.createdId), 'onglet du softphone fermé');
    assert.equal(lookupTabs(st).length, 1, 'aucune accumulation d\'onglets');
    assert.equal(st.windows.find((w) => w.id === work).tabs.find((t) => t.id === first.createdId).active, true);
    console.log(`  délai mesuré (requête du softphone → onglet réutilisé affiché et actif) : ${second.ms} ms`);
    assert.ok(second.ms < 1000, `délai ${second.ms} ms`);
  } finally {
    await s.close();
  }
});

test('softphone qui ouvre une NOUVELLE FENÊTRE : appel ramené dans la fenêtre de travail, fenêtre vide fermée', async () => {
  const s = await session();
  try {
    const before = (await s.state()).windows.length;
    const first = await s.call('+32470000000', { newWindow: true });
    assert.ok(first.shownId);
    await sleep(400);
    let st = await s.state();
    assert.equal(st.windows.length, before, 'aucune fenêtre en trop (onglet déplacé, fenêtre vide fermée)');
    const work = st.windows.find((w) => w.tabs.some((t) => t.id === first.shownId));
    assert.ok(work.tabs.some((t) => (t.url || '').includes('/pages/options.html')), 'dans la fenêtre de travail habituelle');
    // Deuxième appel, encore dans une nouvelle fenêtre : réutilisation, fenêtre fermée.
    const second = await s.call('+32470000005', { newWindow: true });
    assert.equal(second.shownId, first.shownId);
    await sleep(400);
    st = await s.state();
    assert.equal(st.windows.length, before);
  } finally {
    await s.close();
  }
});

test('dernière fenêtre jamais fermée ; onglet mémorisé fermé entre-temps : retour au comportement normal', async () => {
  const s = await session();
  try {
    const first = await s.call('+32470000000');
    await s.ctl.evaluate((id) => chrome.tabs.remove(id), first.shownId);
    const second = await s.call('+32470000005');
    assert.equal(second.shownId, second.createdId, 'nouvel onglet utilisé');
    const st = await s.state();
    assert.equal(st.memo.tabId, second.createdId);
    assert.ok(st.windows.length >= 1);
  } finally {
    await s.close();
  }
});

test('plusieurs fenêtres : la fenêtre de l\'onglet « fiche » est choisie et passe au premier plan ; fenêtre réduite restaurée', async () => {
  const s = await session();
  try {
    const first = await s.call('+32470000000');
    let st = await s.state();
    const ficheWin = st.windows.find((w) => w.tabs.some((t) => t.id === first.shownId)).id;
    // Une autre fenêtre normale passe au premier plan (travail ailleurs), puis la fenêtre « fiche » est réduite.
    const other = await s.ctl.evaluate(() => chrome.windows.create({ url: 'about:blank', focused: true }).then((w) => w.id));
    await s.ctl.evaluate((id) => chrome.windows.update(id, { state: 'minimized' }).catch(() => null), ficheWin);
    const second = await s.call('+32470000005');
    assert.equal(second.shownId, first.shownId, 'onglet « fiche » réutilisé dans sa fenêtre');
    st = await s.state();
    const w = st.windows.find((x) => x.id === ficheWin);
    assert.notEqual(w.state, 'minimized', 'fenêtre restaurée');
    assert.ok(st.windows.some((x) => x.id === other), 'l\'autre fenêtre n\'est pas fermée');
  } finally {
    await s.close();
  }
});

test('modifications non enregistrées : navigation refusée → nouvel onglet au premier plan, rien n\'est perdu', async () => {
  const s = await session();
  try {
    const first = await s.call('+32470000000');
    // L'onglet « fiche » affiche une page OA avec des modifications non enregistrées.
    const fiche = await fichePage(s);
    await fiche.goto(`https://${F1}/fiche?v=1&bu=1`);
    await fiche.locator('#native-btn').click(); // activation utilisateur (exigée par Chrome pour « Quitter la page ? »)
    // L'utilisateur répond « Rester sur la page » à la question de Chrome.
    let asked = 0;
    fiche.on('dialog', async (d) => { if (d.type() === 'beforeunload') { asked++; await d.dismiss(); } });
    const second = await s.call('+32470000005');
    assert.ok(second.shownId, 'appel affiché');
    await sleep(2000);
    const st = await s.state();
    assert.equal(asked, 1, 'Chrome a demandé « Quitter la page ? »');
    assert.ok(st.windows.flatMap((w) => w.tabs).some((t) => t.id === first.shownId && (t.url || '').includes('/fiche?v=1&bu=1')), 'la page modifiée est intacte');
    assert.notEqual(st.memo.tabId, first.shownId, 'un nouvel onglet est devenu l\'onglet « fiche »');
    // 3.1.2 : l'onglet du softphone n'est fermé qu'une fois l'appel confirmé ailleurs ; ici il affiche l'appel.
    assert.equal(st.memo.tabId, second.createdId, 'l\'appel s\'affiche dans l\'onglet ouvert par le softphone');
    assert.ok(lookupTabs(st).some((t) => t.id === st.memo.tabId));
  } finally {
    await s.close();
  }
});

test('onglet non ouvert par Lumod jamais réutilisé ; fiche front1 puis front2 dans le même onglet réutilisé', async () => {
  const s = await session();
  try {
    const mine = await s.ctx.newPage();
    await mine.goto(`https://${F1}/fiche?v=1`);
    const first = await s.call('+32470000000');
    assert.notEqual(first.shownId, undefined);
    assert.ok(mine.url().includes('/fiche?v=1'), 'mon onglet de travail OA n\'est pas touché');
    const fiche = await fichePage(s);
    await fiche.goto(`https://${F1}/fiche?v=1`);
    let call = await s.call('+32470000005');
    assert.equal(call.shownId, first.shownId, 'réutilisé depuis front1');
    await fiche.goto(`https://${F2}/fiche?v=2`);
    call = await s.call('+32470000000');
    assert.equal(call.shownId, first.shownId, 'réutilisé depuis front2');
    assert.ok(mine.url().includes('/fiche?v=1'));
  } finally {
    await s.close();
  }
});

test('deux appels rapprochés : un seul onglet « fiche », le dernier appel affiché, onglets de départ fermés', async () => {
  const s = await session();
  try {
    const first = await s.call('+32470000000');
    const [a, b] = await s.ctl.evaluate(async () => Promise.all([
      chrome.tabs.create({ url: 'https://appelant.lumod/?phone=%2B32470000005', active: true }).then((t) => t.id),
      chrome.tabs.create({ url: 'https://appelant.lumod/?phone=%2B32470000002', active: true }).then((t) => t.id),
    ]));
    await sleep(1500);
    const st = await s.state();
    const ids = st.windows.flatMap((w) => w.tabs).map((t) => t.id);
    assert.ok(!ids.includes(a) && !ids.includes(b), 'onglets de départ fermés');
    assert.equal(lookupTabs(st).length + st.windows.flatMap((w) => w.tabs).filter((t) => /\/users\/\d+\/profile/.test(t.url || '')).length, 1);
    assert.equal(st.memo.tabId, first.shownId);
  } finally {
    await s.close();
  }
});

test('réglage « mettre au premier plan » désactivé : onglet réutilisé sans être forcé au premier plan', async () => {
  const s = await session({ bringToFront: false });
  try {
    const first = await s.call('+32470000000', { expectActive: false });
    const st0 = await s.state();
    const ficheId = st0.memo.tabId;
    await s.ctl.bringToFront();
    await s.ctl.evaluate(() => chrome.tabs.getCurrent().then((t) => chrome.tabs.update(t.id, { active: true })));
    await s.ctl.evaluate(() => chrome.tabs.create({ url: 'https://appelant.lumod/?phone=%2B32470000005', active: false }));
    await sleep(1200);
    const st = await s.state();
    const fiche = st.windows.flatMap((w) => w.tabs).find((t) => t.id === ficheId);
    assert.ok((fiche.url || '').includes('32470000005'), 'appel chargé dans l\'onglet « fiche »');
    assert.equal(fiche.active, false, 'pas forcé au premier plan');
    void first;
  } finally {
    await s.close();
  }
});

test('réglage « ouvrir un nouvel onglet » : jamais de réutilisation, toujours dans la fenêtre de travail', async () => {
  const s = await session({ reuseTab: 'new' });
  try {
    const first = await s.call('+32470000000');
    const second = await s.call('+32470000005', { newWindow: true });
    assert.notEqual(second.shownId, first.shownId);
    await sleep(400);
    const st = await s.state();
    const winOf = (id) => st.windows.find((w) => w.tabs.some((t) => t.id === id))?.id;
    assert.equal(winOf(second.shownId), winOf(first.shownId), 'même fenêtre de travail');
    assert.equal(lookupTabs(st).length, 2);
  } finally {
    await s.close();
  }
});

test('rappel VoIP avec réutilisation de l\'onglet : exactement un rappel par appel', async () => {
  const s = await session({ notifyOa: true, internalNumber: '101' });
  try {
    oa.reset();
    await s.call('+32470000000');
    await sleep(500);
    assert.deepEqual(oa.state.callbacks.map((c) => c.phone), ['+32470000000'], 'premier appel : un rappel');
    await s.call('+32470000005');
    await sleep(800);
    assert.deepEqual(oa.state.callbacks.map((c) => c.phone), ['+32470000000', '+32470000005'], 'deuxième appel (onglet réutilisé) : un seul rappel de plus');
  } finally {
    await s.close();
  }
});
