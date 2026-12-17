/*!
 * Lumod — éditeur des adresses du cabinet (options) : vérification à la frappe, enregistrement dans Chrome.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Les adresses sont enregistrées dans Chrome (chrome.storage.sync, au format de config.txt) : elles survivent
// aux mises à jour et Chrome les recopie sur les postes connectés au même compte Google. Pré-remplissage : les
// adresses enregistrées, sinon config.txt (installation depuis un dossier), sinon le modèle commenté.
// « Importer config.txt » reprend un fichier existant ; « Télécharger » et « Copier » en gardent une copie.
import { h, icon, send } from './dom.js';
import { banner, button, confirmButton } from './components.js';
import { t } from '../i18n.js';
import { CONFIG_FILE, CONFIG_EXAMPLE_FILE } from '../constants.js';
import { DERIVERS, collectDeclarations } from '../config.js';
import { EDITABLE_KEYS, rawValues, checkDraft, updateConfigText, detectFromUrls } from '../config-writer.js';

const readExtFile = (name) => fetch(chrome.runtime.getURL(name), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
/** Taille maximale d'un fichier importé (un config.txt fait quelques centaines d'octets). */
const IMPORT_MAX = 7000;

let instance = null;

/**
 * Carte de l'éditeur (créée une fois par page : la saisie survit aux redessins des options).
 * onApplied(status) est appelé après un enregistrement relu par Lumod.
 */
export function configEditor({ modules, notify, onApplied }) {
  if (instance) return instance.node;
  const descriptions = new Map(collectDeclarations(modules).map((d) => [d.key, d.description]));
  const draft = Object.fromEntries(EDITABLE_KEYS.map((k) => [k.key, ['']]));
  const fields = new Map(); // clé → { list, rows: [{ input, error }] }
  const status = h('div', { class: 'stack', 'aria-live': 'polite' });
  const preview = h('pre', { class: 'cfg-ed__preview mono' });
  const saveBtn = button(t('cfg_ed_save'), { kind: 'primary', iconName: 'check', onClick: () => save() });
  const fileInput = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true });
  const importBtn = button(t('cfg_ed_import'), { iconName: 'transfer', onClick: () => fileInput.click() });
  const downloadBtn = button(t('cfg_ed_download'), { iconName: 'arrow', onClick: () => download() });
  const copyBtn = button(t('cfg_ed_copyText'), { iconName: 'copy', onClick: () => copyText() });
  const detectBtn = button(t('cfg_ed_detect'), { iconName: 'search', onClick: () => detect(true) });
  let base = null; // texte en vigueur (ou modèle) au moment de l'ouverture : commentaires et ordre conservés
  let source = null; // 'chrome' | 'file' | null

  const textNow = (from) => updateConfigText(from ?? base ?? '', checkDraft(draft).values);

  function ifEmptyHint(key) {
    const first = checkDraft(draft).values.oa_url?.[0];
    const d = key === 'oa_front_url' ? DERIVERS.oaFrontFromApp({ oa_url: first ? [first] : [] }) : key === 'oa_front2_url' ? DERIVERS.oaFront2FromApp({ oa_url: first ? [first] : [] }) : key === 'oa_callback_url' ? DERIVERS.oaCallbackFromApp({ oa_url: first ? [first] : [] }) : null;
    return d ? t('cfg_ed_ifEmpty', d[0]) : '';
  }

  /** Met à jour erreurs, indications, aperçu et boutons, sans redessiner les champs (le curseur reste en place). */
  function refresh() {
    const { errors, ok } = checkDraft(draft);
    for (const [key, f] of fields) {
      const errs = errors[key] || [];
      f.rows.forEach((row, i) => {
        const e = errs.find((x) => x.index === i);
        row.input.setAttribute('aria-invalid', String(!!e));
        row.error.textContent = e ? t(`cfg_err_${e.code}`) : '';
        row.error.hidden = !e;
      });
      if (f.hint) {
        const empty = draft[key].every((v) => !String(v ?? '').trim());
        f.hint.textContent = empty ? ifEmptyHint(key) : '';
        f.hint.hidden = !f.hint.textContent;
      }
    }
    preview.textContent = textNow();
    for (const b of [saveBtn, downloadBtn, copyBtn]) b.disabled = !ok;
    // 4.0.0 : une erreur dans un réglage avancé (ou une adresse principale saisie là) ne reste jamais cachée.
    const simpleEmpty = !simpleInput.value.trim();
    if (Object.entries(errors).some(([k, e]) => e?.length && (k !== 'oa_url' || !simpleEmpty))) advanced.open = true;
  }

  function addRow(key, value, { focus = false } = {}) {
    const k = EDITABLE_KEYS.find((x) => x.key === key);
    const f = fields.get(key);
    const index = f.rows.length;
    const errId = `cfg-ed-${key}-${index}-err`;
    const input = h('input', {
      class: 'input mono', type: 'text', value, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off',
      placeholder: k.validate === 'oaOrigin' ? 'https://….orthoadvance.com' : k.key === 'softphone_variable' ? '$CALLINGNUMBER' : 'https://….orthoadvance.com/…{numero}…{poste}',
      'aria-labelledby': `cfg-ed-${key}-label`, 'aria-describedby': errId, 'data-key': key,
    });
    input.addEventListener('input', () => { draft[key][fields.get(key).rows.indexOf(row)] = input.value; refresh(); });
    const error = h('p', { class: 'field-error', id: errId, hidden: true });
    const remove = k.multiple ? h('button', { type: 'button', class: 'btn btn--quiet btn--icon', title: t('cfg_ed_remove'), 'aria-label': t('cfg_ed_remove'), onclick: () => {
      const i = f.rows.indexOf(row);
      if (f.rows.length === 1) { input.value = ''; draft[key][0] = ''; refresh(); input.focus(); return; }
      f.rows.splice(i, 1); draft[key].splice(i, 1); wrap.remove(); refresh();
      f.rows[Math.max(0, i - 1)].input.focus();
    } }, icon('trash', { size: 16 })) : null;
    const wrap = h('div', { class: 'cfg-ed__row' }, h('div', { class: 'cfg-ed__line' }, input, remove), error);
    const row = { input, error, wrap };
    f.rows.push(row);
    draft[key][index] = value;
    f.list.append(wrap);
    if (focus) input.focus();
  }

  function fieldBlock(k) {
    const list = h('div', { class: 'cfg-ed__rows' });
    const hint = k.key === 'oa_front_url' || k.key === 'oa_front2_url' || k.key === 'oa_callback_url' ? h('p', { class: 'muted cfg-ed__hint', hidden: true }) : null;
    fields.set(k.key, { list, rows: [], hint });
    draft[k.key] = [];
    return h('div', { class: 'cfg-ed__field' },
      h('div', { class: 'cfg-ed__label', id: `cfg-ed-${k.key}-label` }, h('strong', { text: t(`cfg_ed_lbl_${k.key}`) }), ' ', h('code', { text: k.key }),
        k.required ? h('span', { class: 'badge', text: t('cfg_ed_required') }) : null),
      h('p', { class: 'row__help', text: t(descriptions.get(k.key) || '') }),
      list, hint,
      k.multiple ? h('button', { type: 'button', class: 'btn btn--quiet cfg-ed__add', onclick: () => { addRow(k.key, '', { focus: true }); refresh(); } }, h('span', { text: t('cfg_ed_add') })) : null);
  }

  /** Remplace toutes les valeurs d'un champ (une ligne vide si aucune). */
  function setField(key, values) {
    const f = fields.get(key);
    f.list.replaceChildren(); f.rows.length = 0; draft[key] = [];
    for (const v of values.length ? values : ['']) addRow(key, v);
  }

  /**
   * 4.0.0 : une seule adresse suffit. N'importe quelle page OrthoADVANCE du cabinet (application, interface
   * classique ou nouvelle version, avec ou sans chemin) : Lumod en déduit le serveur et les deux interfaces.
   */
  const simpleInput = h('input', {
    class: 'input mono', id: 'cfg-ed-simple', type: 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off',
    placeholder: 'https://….orthoadvance.com', 'aria-describedby': 'cfg-ed-simple-msg',
  });
  const simpleMsg = h('p', { class: 'muted cfg-ed__hint', id: 'cfg-ed-simple-msg' });
  function applySimple(value, { quiet = false } = {}) {
    const raw = String(value || '').trim();
    if (!raw) { simpleMsg.textContent = ''; simpleInput.removeAttribute('aria-invalid'); return false; }
    const found = detectFromUrls([/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`]);
    if (!found) {
      simpleInput.setAttribute('aria-invalid', 'true');
      simpleMsg.className = 'field-error';
      simpleMsg.textContent = t('cfg_ed_simpleBad');
      return false;
    }
    simpleInput.removeAttribute('aria-invalid');
    simpleMsg.className = 'muted cfg-ed__hint';
    simpleMsg.textContent = t('cfg_ed_simpleOk', found.values.oa_url[0].replace('https://', ''), found.values.oa_front_url[0].replace('https://', ''), found.values.oa_front2_url[0].replace('https://', ''));
    // Les trois adresses sont remplies, visibles dans « Réglages avancés » et enregistrées telles quelles.
    setField('oa_url', found.values.oa_url);
    setField('oa_front_url', found.values.oa_front_url);
    setField('oa_front2_url', found.values.oa_front2_url);
    if (!quiet) refresh();
    return found;
  }
  simpleInput.addEventListener('input', () => applySimple(simpleInput.value));
  /** Message « Reconnu : … » pour une adresse déjà enregistrée (sans toucher aux champs). */
  function applySimpleMessage(app) {
    const found = detectFromUrls([app]);
    if (!found) return;
    simpleMsg.className = 'muted cfg-ed__hint';
    simpleMsg.textContent = t('cfg_ed_simpleOk', found.values.oa_url[0].replace('https://', ''), found.values.oa_front_url[0].replace('https://', ''), found.values.oa_front2_url[0].replace('https://', ''));
  }
  const advanced = h('details', { class: 'cfg-ed__details cfg-ed__advanced' }, h('summary', { text: t('cfg_ed_advanced') }));

  function show(kind, title, text, actions = []) { status.replaceChildren(banner({ kind, title, text, actions })); }

  /** Remplit les champs à partir d'un texte au format config.txt (null : champs vides). */
  function fill(text) {
    const raw = text === null ? {} : rawValues(text);
    for (const k of EDITABLE_KEYS) {
      const f = fields.get(k.key);
      f.list.replaceChildren(); f.rows.length = 0; draft[k.key] = [];
      for (const v of raw[k.key]?.length ? raw[k.key] : ['']) addRow(k.key, v);
    }
    refresh();
  }

  async function load() {
    const current = await send('core:config-text').catch(() => null);
    source = current?.source ?? null;
    base = current?.text ?? (await readExtFile(CONFIG_EXAMPLE_FILE)) ?? '';
    fill(current?.text ?? null);
    const app = checkDraft(draft).values.oa_url?.[0] || '';
    simpleInput.value = app;
    // Interfaces absentes du texte enregistré : affichées remplies (celles que Lumod utilise déjà).
    const derived = { oa_front_url: DERIVERS.oaFrontFromApp({ oa_url: app ? [app] : [] }), oa_front2_url: DERIVERS.oaFront2FromApp({ oa_url: app ? [app] : [] }) };
    for (const [k, v] of Object.entries(derived)) if (v && !draft[k]?.some((x) => String(x ?? '').trim())) setField(k, v);
    if (app) applySimpleMessage(app);
    // Réglages avancés ouverts seulement s'ils sortent de l'ordinaire (adresses inhabituelles, softphone, rappel).
    const unusual = (k) => draft[k]?.some((x) => String(x ?? '').trim() && x !== derived[k]?.[0]);
    advanced.open = unusual('oa_front_url') || unusual('oa_front2_url') || ['softphone_variable', 'oa_callback_url'].some((k) => draft[k]?.some((v) => String(v ?? '').trim()));
    refresh();
    clearRow.hidden = source !== 'chrome';
    if (source === null && !(await detect(false))) show('info', t('cfg_ed_newFile'), t('cfg_ed_newFileText'));
    else if (source === 'file') show('info', t('cfg_ed_fromFile'), t('cfg_ed_fromFileText'));
  }

  /**
   * 4.0.0 : détection automatique. Lit l'adresse des onglets OrthoADVANCE déjà ouverts (rien d'autre) et en
   * déduit l'application, l'interface classique et la nouvelle version. Les champs sont remplis ; rien n'est
   * enregistré tant que l'utilisateur n'a pas cliqué sur Enregistrer.
   */
  async function detect(manual) {
    let urls = [];
    try { urls = (await chrome.tabs.query({ url: 'https://*.orthoadvance.com/*' })).map((x) => x.url).filter(Boolean); } catch { urls = []; }
    const found = detectFromUrls(urls);
    if (!found) {
      if (manual) show('info', t('cfg_ed_detectNone'), t('cfg_ed_detectNoneText'));
      return false;
    }
    simpleInput.value = found.values.oa_url[0];
    applySimple(simpleInput.value);
    show('ok', t('cfg_ed_detected', found.prefix), t('cfg_ed_detectedText'));
    return true;
  }

  async function save() {
    if (!checkDraft(draft).ok) return;
    const text = textNow();
    const r = await send('core:save-config', { text }).catch(() => null);
    if (!r?.ok) {
      show('error', t('cfg_ed_failed'), t(r?.reason === 'tooLong' ? 'cfg_ed_tooLong' : 'cfg_ed_failedText'), [button(t('cfg_ed_download'), { iconName: 'arrow', onClick: () => download() })]);
      return;
    }
    base = text; source = 'chrome';
    clearRow.hidden = false;
    show('ok', t('cfg_ed_applied'), t('cfg_ed_appliedText'));
    notify(t('cfg_ed_applied'));
    onApplied?.(r);
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    let text = null;
    try { if (file.size <= IMPORT_MAX) text = await file.text(); } catch { text = null; }
    const raw = text === null ? null : rawValues(text);
    if (!raw || !Object.values(raw).some((v) => v.length)) { show('error', t('cfg_ed_importFailed'), t('cfg_ed_importFailedText')); return; }
    base = text;
    fill(text);
    show('info', t('cfg_ed_imported'), t('cfg_ed_importedText', file.name));
  });

  function download() {
    const blob = new Blob([textNow()], { type: 'text/plain;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: CONFIG_FILE, hidden: true });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    show('info', t('cfg_ed_downloaded'), t('cfg_ed_downloadedText'));
  }

  async function copyText() {
    try { await navigator.clipboard.writeText(textNow()); notify(t('cfg_ed_copied')); } catch { notify(t('cfg_ed_copyFailed'), 'error'); }
  }

  /** Retire les adresses enregistrées dans Chrome (sur tous les postes synchronisés). */
  const clearBtn = confirmButton(t('cfg_ed_clear'), t('common_confirm'), async () => {
    const r = await send('core:clear-config').catch(() => null);
    if (!r?.ok) return;
    notify(t('cfg_ed_cleared'));
    instance = null; // l'éditeur sera recréé avec l'état actuel
    onApplied?.(r);
  }, { kind: '', iconName: 'trash' });
  const clearRow = h('div', { class: 'actions actions--end', hidden: true }, clearBtn);

  const node = h('div', { class: 'cfg-ed stack' },
    h('p', { class: 'muted', text: t('cfg_ed_intro') }),
    h('div', { class: 'cfg-ed__field cfg-ed__simple' },
      h('label', { class: 'cfg-ed__label', for: 'cfg-ed-simple' }, h('strong', { text: t('cfg_ed_simpleLabel') })),
      h('p', { class: 'row__help', text: t('cfg_ed_simpleHelp') }),
      h('div', { class: 'cfg-ed__line' }, simpleInput, detectBtn), simpleMsg),
    advanced,
    h('details', { class: 'cfg-ed__details' }, h('summary', { text: t('cfg_ed_preview') }), preview),
    h('div', { class: 'actions' }, saveBtn, importBtn, fileInput, downloadBtn, copyBtn),
    h('p', { class: 'muted cfg-ed__note', text: t('cfg_ed_howTo') }),
    status,
    clearRow);
  advanced.append(...EDITABLE_KEYS.map(fieldBlock));
  instance = { node };
  load();
  return node;
}
