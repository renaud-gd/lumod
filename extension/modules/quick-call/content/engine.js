/*!
 * Lumod — Appel rapide, script de page : moteur de détection et de placement des boutons.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Repris à l'identique d'Appel rapide 2.0.1 : parcours incrémental de la page (budget de 8 ms par tranche),
// suivi des modifications (MutationObserver), boutons en ligne, boutons flottants dans les zones éditables,
// liens tel: existants, masquage à l'impression. L'icône garde toujours les couleurs du logo (jamais celles de la page).
(() => {
  'use strict';
  const QC = (globalThis.__lumodQC ??= {});
  if (QC.Engine) return;
  const P = globalThis.LumodPhone;

  const IGNORED = new Set([
    "script",
    "style",
    "noscript",
    "textarea",
    "input",
    "select",
    "option",
    "code",
    "pre",
    "svg",
    "canvas",
    "iframe",
    "button",
    "template",
    "object",
    "embed",
    "audio",
    "video",
    "head",
    "title",
    "meta",
    "link",
    "math"
  ]);
  const MAX_ENTRIES = 600;
  /** Coordonnées du patient dans OrthoADVANCE (interface classique et nouvelle version). */
  const CONTACT_BLOCKS = ".user-coordonnees, [class*='coordonnee'], [class*='user-contact'], [class*='patient-contact']";
  const MAX_BLOCK_CHARS = 4e4;
  const MAX_NODES_PER_ROOT = 25e4;
  const ID_LABEL = /\b(?:BCE|KBO|TVA|BTW|VAT|SIRET|SIREN|NISS|INSZ|INAMI|RIZIV|IBAN|BIC|entreprise|ondernemings\w*|n°\s*national|registre\s+national|rijksregister\w*)\b/gi;
  const PHONE_LABEL = /\b(?:t[ée]l[ée]?(?:phone)?|tel|gsm|portable|mobile?|fax|phone|telefoon|tél)\b/gi;
  /** Formes d'identifiants (chiffres par groupe, séparateur) : BCE/KBO 0xxx.xxx.xxx, NISS yy.mm.dd-xxx.cc, INAMI 1-xxxxx-xx-xxx. */
  const ID_SHAPES = [/^[01]\d{3}\.\d{3}\.\d{3}$/, /^\d{2}\.\d{2}\.\d{2}[-.\s]\d{3}[.\s]\d{2}$/, /^\d-\d{5}-\d{2}-\d{3}$/];
  const PUNCT_ONLY = /^[\s.,;:!?)\]}»"'”’…\-–—/]*$/;
  /** Vrai si le dernier libellé avant le numéro est un libellé d'identifiant, sans nombre ni libellé de téléphone après lui. */
  function labelledAsId(ctx) {
    let id = -1;
    let idEnd = -1;
    for (const m of ctx.matchAll(ID_LABEL)) { id = m.index; idEnd = m.index + m[0].length; }
    if (id < 0) return false;
    let phone = -1;
    for (const m of ctx.matchAll(PHONE_LABEL)) phone = m.index;
    if (phone > id) return false;
    const between = ctx.slice(idEnd).replace(/\bBE\b/gi, "");
    return !/\d/.test(between);
  }
  QC.Engine = class Engine {
    constructor(settings) {
      this.settings = settings;
    }
    settings;
    entries = [];
    byBlock = new Map();
    hostMap = new WeakMap();
    ownNodes = new WeakSet();
    lastText = new WeakMap();
    inlineCache = new WeakMap();
    roots = new Set();
    jobs = [];
    blocks = new Set();
    links = new Set();
    observer = null;
    themeObserver = null;
    timer;
    pumping = false;
    printing = false;
    floatTimer;
    running = false;
    cost = [];
    listeners = [];
    // ---------------------------------------------------------------- cycle de vie
    start() {
      if (this.running) return;
      this.running = true;
      const body = document.body ?? document.documentElement;
      this.observer = new MutationObserver((records) => this.onMutations(records));
      this.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      this.themeObserver = new MutationObserver(() => this.onThemeChange());
      this.themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "data-bs-theme", "data-mode"]
      });
      if (document.body)
        this.themeObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ["class", "style", "data-theme"]
        });
      const stop = (ev) => {
        const entry = this.hostMap.get(ev.target);
        if (!entry) return;
        ev.stopImmediatePropagation();
        if (ev.type !== "contextmenu" && ev.type !== "keydown" && ev.type !== "keyup") ev.preventDefault();
      };
      for (const type of [
        "mousedown",
        "mouseup",
        "pointerdown",
        "pointerup",
        "dblclick",
        "auxclick",
        "touchstart",
        "touchend",
        "contextmenu",
        "keydown",
        "keyup"
      ]) {
        this.listen(window, type, stop, { capture: true, passive: false });
      }
      this.listen(
        window,
        "click",
        (ev) => {
          const entry = this.hostMap.get(ev.target);
          if (!entry) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          void QC.activate(
            entry.e164,
            this.settings,
            ev.shiftKey ? (ev.ctrlKey || ev.metaKey ? "intl" : "auto") : null,
            () => entry.host.getBoundingClientRect(),
            (text) => entry.handle?.flashCopied(text),
            () => entry.handle?.flashCalling()
          );
        },
        true
      );
      // Mac : Ctrl + clic ouvre le menu contextuel au lieu d'un clic ; Ctrl + Maj + clic copie donc aussi avec l'indicatif.
      this.listen(
        window,
        "contextmenu",
        (ev) => {
          const entry = this.hostMap.get(ev.target);
          if (!entry || !QC.IS_MAC || !ev.ctrlKey || !ev.shiftKey) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          void QC.activate(entry.e164, this.settings, "intl", () => entry.host.getBoundingClientRect(), (text) => entry.handle?.flashCopied(text), () => entry.handle?.flashCalling());
        },
        true
      );
      const placeAll = () => this.placeFloatingSoon();
      this.listen(window, "scroll", placeAll, { capture: true, passive: true });
      this.listen(window, "resize", placeAll, { passive: true });
      this.listen(window, "beforeprint", () => this.setPrinting(true), false);
      this.listen(window, "afterprint", () => this.setPrinting(false), false);
      const mq = window.matchMedia("print");
      this.listen(
        mq,
        "change",
        ((e) => this.setPrinting(e.matches)),
        false
      );
      const dark = window.matchMedia("(prefers-color-scheme: dark)");
      this.listen(dark, "change", () => this.onThemeChange(), false);
      this.floatTimer = window.setInterval(() => this.placeFloating(), 700);
      this.queueRoot(body);
    }
    stop() {
      if (!this.running) return;
      this.running = false;
      this.observer?.disconnect();
      this.themeObserver?.disconnect();
      for (const [target, type, fn, opts] of this.listeners) target.removeEventListener(type, fn, opts);
      this.listeners = [];
      clearTimeout(this.timer);
      clearInterval(this.floatTimer);
      this.roots.clear();
      this.jobs = [];
      this.blocks.clear();
      this.links.clear();
      for (const e of [...this.entries].reverse()) this.removeEntry(e);
      this.byBlock.clear();
      this.lastText = new WeakMap();
    }
    /** Nouveaux réglages : on recrée tout (taille, protocole, options) sans toucher à l'état des pages. */
    applySettings(next) {
      this.settings = next;
      if (!this.running) return;
      for (const e of [...this.entries].reverse()) this.removeEntry(e);
      this.byBlock.clear();
      this.lastText = new WeakMap();
      this.queueRoot(document.body ?? document.documentElement);
    }
    get count() {
      return this.entries.length;
    }
    listen(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      this.listeners.push([target, type, fn, opts]);
    }
    // ---------------------------------------------------------------- file d'attente
    isInline(el) {
      let v = this.inlineCache.get(el);
      if (v === void 0) {
        const d = getComputedStyle(el).display;
        v = d.startsWith("inline") || d === "contents";
        this.inlineCache.set(el, v);
      }
      return v;
    }
    ignored(el) {
      return IGNORED.has(el.localName) || QC.isOwnHost(el) || QC.isOverlay(el);
    }
    blockOf(node) {
      let el = node.nodeType === 1 ? node : node.parentElement;
      const top = document.body ?? document.documentElement;
      while (el && el !== top && el !== document.documentElement && this.isInline(el)) el = el.parentElement;
      return el;
    }
    /** True si le noeud est dans une zone ignorée (script, code, bouton…). */
    inIgnored(node) {
      for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) {
        if (this.ignored(el)) return true;
      }
      return false;
    }
    queueRoot(node) {
      if (!this.running || this.ownNodes.has(node) || node.nodeType === 1 && QC.isOwnHost(node))
        return;
      this.roots.add(node);
      this.schedule(60);
    }
    onMutations(records) {
      for (const r of records) {
        if (r.type === "characterData") {
          if (!this.ownNodes.has(r.target)) this.queueBlockOf(r.target);
          continue;
        }
        let foreign = false;
        for (const n of r.addedNodes) {
          if (this.ownNodes.has(n) || n.nodeType === 1 && (QC.isOwnHost(n) || QC.isOverlay(n))) continue;
          foreign = true;
          if (n.nodeType === 1) this.queueRoot(n);
          else if (n.nodeType === 3) this.queueBlockOf(n);
        }
        if (foreign || r.removedNodes.length) this.queueBlockOf(r.target);
      }
      this.schedule(this.backoff());
    }
    queueBlockOf(node) {
      if (!node.isConnected || this.inIgnored(node)) return;
      const b = this.blockOf(node);
      if (b) this.blocks.add(b);
      this.schedule(this.backoff());
    }
    backoff() {
      const now = performance.now();
      this.cost = this.cost.filter((t0) => now - t0 < 1e4);
      return this.cost.length > 40 ? 1500 : 150;
    }
    schedule(delay) {
      if (this.timer !== void 0 || this.pumping) return;
      this.timer = window.setTimeout(() => {
        this.timer = void 0;
        this.pump();
      }, delay);
    }
    pump() {
      if (!this.running) return;
      this.pumping = true;
      const t0 = performance.now();
      this.inlineCache = new WeakMap();
      const budget = 8;
      const fresh = () => performance.now() - t0 < budget;
      while (fresh() && (this.roots.size || this.jobs.length)) {
        if (!this.jobs.length) {
          const root2 = this.roots.values().next().value;
          this.roots.delete(root2);
          if (root2.isConnected && !this.inIgnored(root2))
            this.jobs.push({ walker: this.makeWalker(root2), visited: 0 });
          if (root2.isConnected) this.queueLinks(root2);
          continue;
        }
        const job = this.jobs[0];
        let done = false;
        while (fresh()) {
          const n = job.walker.nextNode();
          if (!n || ++job.visited > MAX_NODES_PER_ROOT) {
            done = true;
            break;
          }
          const b = this.blockOf(n);
          if (b) this.blocks.add(b);
        }
        if (done) this.jobs.shift();
      }
      while (fresh() && this.blocks.size) {
        const b = this.blocks.values().next().value;
        this.blocks.delete(b);
        this.scanBlock(b);
      }
      if (!this.roots.size && !this.jobs.length && !this.blocks.size) {
        for (const a of this.links) this.scanLink(a);
        this.links.clear();
        this.prune();
        this.placeFloating();
      }
      this.cost.push(t0);
      this.pumping = false;
      if (this.roots.size || this.jobs.length || this.blocks.size) {
        const next = () => {
          this.timer = void 0;
          this.pump();
        };
        this.timer = window.setTimeout(next, 16);
      }
    }
    makeWalker(root2) {
      return document.createTreeWalker(root2, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => {
          if (n.nodeType === 1)
            return this.ignored(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
          return /\d/.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      });
    }
    queueLinks(root2) {
      const el = root2.nodeType === 1 ? root2 : root2.parentElement;
      if (!el) return;
      const sel = 'a[href^="tel:" i], a[href^="callto:" i]';
      const own = el.closest(sel);
      if (own) this.links.add(own);
      el.querySelectorAll(sel).forEach((a) => this.links.add(a));
    }
    // ---------------------------------------------------------------- analyse d'un bloc
    aggregate(block) {
      let text = "";
      const segs = [];
      const walk = (el) => {
        for (let c2 = el.firstChild; c2 && text.length < MAX_BLOCK_CHARS; c2 = c2.nextSibling) {
          if (c2.nodeType === 3) {
            const d = c2.data;
            if (d) {
              segs.push({ node: c2, start: text.length, end: text.length + d.length });
              text += d;
            }
          } else if (c2.nodeType === 1) {
            const e = c2;
            if (QC.isOwnHost(e) || QC.isOverlay(e)) continue;
            if (e.localName === "wbr") continue;
            if (e.localName === "br" || this.ignored(e) || !this.isInline(e)) {
              text += "\n";
              continue;
            }
            walk(e);
          }
        }
      };
      walk(block);
      return { text, segs };
    }
    valid(e) {
      if (!e.host.isConnected || !e.block.isConnected) return false;
      if (e.kind === "link")
        return !!e.link?.isConnected && P.fromHref(e.link.getAttribute("href") ?? "") === e.e164;
      return e.slices.every((s) => s.node.isConnected && s.node.data.slice(s.start, s.end) === s.text);
    }
    scanBlock(block) {
      if (!block.isConnected || this.inIgnored(block)) {
        this.removeBlock(block);
        return;
      }
      const existing = this.byBlock.get(block) ?? [];
      const broken = existing.some((e) => !this.valid(e));
      let { text, segs } = this.aggregate(block);
      if (!broken && this.lastText.get(block) === text) return;
      if (existing.length) {
        this.removeBlock(block);
        ({ text, segs } = this.aggregate(block));
      }
      this.lastText.set(block, text);
      if (!/\d/.test(text)) return;
      const matches = P.findAll(text);
      const near = this.settings.flagIncomplete ? P.findNearMisses(text) : [];
      const items = [
        ...matches.map((m) => ({ ...m, near: false })),
        ...near.map((m) => ({ ...m, e164: "", near: true }))
      ].sort((a, b) => a.start - b.start);
      for (const m of items) {
        if (this.entries.length >= MAX_ENTRIES) break;
        if (!m.near && this.isIdentifier(block, text, m.start, m.raw)) continue;
        const covered = segs.filter((s) => s.end > m.start && s.start < m.end);
        if (!covered.length) continue;
        const first = covered[0];
        const last = covered[covered.length - 1];
        const editor = this.editorOf(last.node);
        const ctx = last.node.parentElement ?? block;
        const slices = covered.map((s) => {
          const a = Math.max(m.start, s.start) - s.start;
          const b = Math.min(m.end, s.end) - s.start;
          return { node: s.node, start: a, end: b, text: s.node.data.slice(a, b) };
        });
        if (m.near) {
          if (!editor) this.placeInline(block, ctx, last, segs, m.end - last.start, slices, "", true);
          continue;
        }
        this.dropLinkDuplicate(block, m.e164);
        if (editor)
          this.placeFloating1(
            block,
            ctx,
            editor,
            first,
            last,
            m.start - first.start,
            m.end - last.start,
            slices,
            m.e164
          );
        else if (!this.redundant(ctx, m.e164)) {
          this.placeInline(block, ctx, last, segs, m.end - last.start, slices, m.e164, false);
          this.keepOnlyInContact(ctx, m.e164);
        }
      }
    }
    // ------------------------------------------------- 4.0.0 : un seul bouton par numéro de la fiche
    /** Vrai si l'élément est dans les coordonnées du patient (colonne de gauche ou en-tête de la fiche). */
    inContact(el) {
      if (!el?.closest) return false;
      if (el.closest(CONTACT_BLOCKS)) return true;
      // Composants d'OrthoADVANCE nommés d'après les coordonnées (ex. <oa-user-area-coordonnees-vertical>).
      for (let a = el; a && a !== document.body; a = a.parentElement) if (/COORDONNEE|CONTACT-INFO/.test(a.tagName)) return true;
      return false;
    }
    /**
     * Un numéro déjà présent dans les coordonnées du patient n'a pas d'autre bouton sur la page (historique des
     * appels, notes, etc.) : le bouton reste là où sont toutes les coordonnées. Ailleurs, rien ne change.
     */
    redundant(ctx, e164) {
      if (this.inContact(ctx)) return false;
      return this.entries.some((e) => e.e164 === e164 && e.kind !== "dot" && e.host.isConnected && this.inContact(e.ctx));
    }
    /** Bouton placé dans les coordonnées : les boutons du même numéro placés plus tôt ailleurs sont retirés. */
    keepOnlyInContact(ctx, e164) {
      if (!this.inContact(ctx)) return;
      for (const e of this.entries.filter((x) => x.e164 === e164 && (x.kind === "inline" || x.kind === "link") && !this.inContact(x.ctx)).reverse()) this.removeEntry(e);
    }
    /**
     * Numéro d'entreprise (BCE/KBO, TVA), NISS, INAMI… : pas un téléphone. Trois indices :
     *  - la forme (0412.345.678 = numéro BCE, jamais un téléphone belge écrit ainsi) ;
     *  - « BE » collé devant (numéro de TVA) ;
     *  - un libellé BCE/TVA/NISS… juste avant, sans autre nombre ni libellé de téléphone entre les deux. Le texte
     *    qui précède est cherché aussi dans les éléments voisins (cellule de tableau, PDF affiché dans la page
     *    où chaque morceau de texte est un bloc séparé).
     */
    isIdentifier(block, text, start, raw) {
      if (raw.startsWith("+")) return false;
      const shape = raw.trim();
      if (ID_SHAPES.some((re) => re.test(shape))) return true;
      const before = text.slice(Math.max(0, start - 60), start);
      if (/\bBE[\s.]?$/i.test(before)) return true;
      if (labelledAsId(before)) return true;
      if (before.replace(/[\s:.\-–]/g, "").length >= 3) return false; // texte propre au bloc, sans libellé d'identifiant
      return labelledAsId(`${this.precedingText(block, 80)} ${before}`);
    }
    /** Texte qui précède un bloc dans la page (éléments précédents, puis ceux du parent), au plus n caractères. */
    precedingText(block, n) {
      let out = "";
      let el = block;
      for (let depth = 0; el && depth < 3 && out.length < n; depth++, el = el.parentElement) {
        for (let s = el.previousSibling; s && out.length < n; s = s.previousSibling) {
          if (s.nodeType !== 1 && s.nodeType !== 3) continue;
          if (s.nodeType === 1 && QC.isOwnHost(s)) continue;
          out = `${s.textContent ?? ""} ${out}`;
        }
      }
      return out.replace(/\s+/g, " ").slice(-n);
    }
    editorOf(node) {
      const el = node.parentElement;
      if (!el || !el.isContentEditable) return void 0;
      let cur = el;
      while (cur) {
        const v = cur.getAttribute("contenteditable");
        if (v !== null && v.toLowerCase() !== "false") return cur;
        cur = cur.parentElement;
      }
      return el;
    }
    metrics(ctx) {
      const fs = parseFloat(getComputedStyle(ctx).fontSize) || 14;
      const f = QC.SIZE_FACTOR[this.settings.buttonSize];
      const size = Math.min(28 * f, Math.max(18 * f, fs * 1.5 * f));
      return { size: Math.round(size * 2) / 2, fontSize: fs };
    }
    label(e164) {
      return QC.t("mod_quickCall_callTo", P.format(e164));
    }
    register(e) {
      this.entries.push(e);
      const list = this.byBlock.get(e.block) ?? [];
      list.push(e);
      this.byBlock.set(e.block, list);
      this.hostMap.set(e.host, e);
      if (this.printing) e.host.style.setProperty("display", "none", "important");
    }
    placeInline(block, ctx, last, segs, localEnd, slices, e164, dot) {
      const m = this.metrics(ctx);
      const style = { ...m };
      let handle;
      let host2;
      if (dot) host2 = QC.createDot(QC.t("mod_quickCall_incomplete"), style);
      else {
        handle = QC.createCallButton(e164, this.label(e164), style);
        host2 = handle.host;
      }
      const node = last.node;
      const tail = node.data.slice(localEnd);
      let split;
      if (tail && !PUNCT_ONLY.test(tail)) {
        const headData = node.data.slice(0, localEnd);
        const rest = node.splitText(localEnd);
        this.ownNodes.add(rest);
        split = { head: node, tail: rest, headData };
        const at = segs.indexOf(last);
        const cut = last.start + localEnd;
        segs.splice(at, 1, { node, start: last.start, end: cut }, { node: rest, start: cut, end: last.end });
      }
      let ref = node;
      while (ref.parentNode && ref.parentNode !== block && ref.parentNode.nodeType === 1 && this.trailing(ref))
        ref = ref.parentNode;
      // Numéro écrit dans un lien d'appel de la page : le bouton se place juste après le lien, jamais dedans.
      const anchor = node.parentElement?.closest("a[href]");
      if (anchor && (anchor === block || block.contains(anchor)) && this.trailingIn(node, anchor)) anchor.after(host2);
      else ref.parentNode?.insertBefore(host2, ref.nextSibling);
      const entry = { kind: dot ? "dot" : "inline", e164, block, ctx, host: host2, handle, slices, split };
      this.register(entry);
    }
    /** Vrai si plus rien de significatif ne suit ce noeud jusqu'à la fin de l'élément « root ». */
    trailingIn(node, root) {
      for (let n = node; n && n !== root; n = n.parentNode) if (!this.trailing(n)) return false;
      return true;
    }
    /** Vrai si plus rien de significatif ne suit ce noeud dans son parent. */
    trailing(n) {
      for (let s = n.nextSibling; s; s = s.nextSibling) {
        if (s.nodeType === 8) continue;
        if (s.nodeType === 3) {
          if (/\S/.test(s.data)) return false;
          continue;
        }
        if (s.nodeType === 1 && QC.isOwnHost(s)) continue;
        return false;
      }
      return true;
    }
    placeFloating1(block, ctx, editor, first, last, a, b, slices, e164) {
      const range = document.createRange();
      range.setStart(first.node, a);
      range.setEnd(last.node, b);
      const m = this.metrics(ctx);
      const handle = QC.createCallButton(e164, this.label(e164), { ...m, floating: true });
      handle.host.style.setProperty("display", "none", "important");
      (document.body ?? document.documentElement).appendChild(handle.host);
      this.ownNodes.add(handle.host);
      this.register({ kind: "floating", e164, block, ctx, host: handle.host, handle, slices, range, editor });
      this.placeFloatingSoon();
    }
    // ---------------------------------------------------------------- liens tel: existants
    scanLink(a) {
      if (!a.isConnected || this.inIgnored(a)) return;
      const e164 = P.fromHref(a.getAttribute("href") ?? "");
      if (!e164) return;
      // Lien réduit à une icône : c'est déjà un bouton d'appel de la page (ex. « Appeler » d'OrthoADVANCE bêta).
      if (!(a.textContent ?? "").trim()) return;
      if (P.findAll(a.textContent ?? "").length) return;
      const block = this.blockOf(a);
      if (!block) return;
      const same = this.byBlock.get(block)?.some((e) => e.e164 === e164 && e.kind !== "dot");
      if (same || this.entries.some((e) => e.link === a)) return;
      if (this.redundant(a, e164)) return;
      if (this.entries.length >= MAX_ENTRIES) return;
      const m = this.metrics(a);
      const handle = QC.createCallButton(e164, this.label(e164), { ...m });
      a.parentNode?.insertBefore(handle.host, a.nextSibling);
      this.register({ kind: "link", e164, block, ctx: a, host: handle.host, handle, slices: [], link: a });
      this.keepOnlyInContact(a, e164);
    }
    dropLinkDuplicate(block, e164) {
      const dup = this.byBlock.get(block)?.find((e) => e.kind === "link" && e.e164 === e164);
      if (dup) this.removeEntry(dup);
    }
    // ---------------------------------------------------------------- retrait
    removeBlock(block) {
      const list = this.byBlock.get(block);
      if (!list) return;
      for (const e of [...list].reverse()) this.removeEntry(e);
    }
    removeEntry(e) {
      e.host.remove();
      this.entries = this.entries.filter((x) => x !== e);
      const list = this.byBlock.get(e.block);
      if (list) {
        const rest = list.filter((x) => x !== e);
        if (rest.length) this.byBlock.set(e.block, rest);
        else this.byBlock.delete(e.block);
      }
      if (e.split) {
        const { head, tail, headData } = e.split;
        if (tail.isConnected) {
          if (head.isConnected && head.data === headData) head.data = head.data + tail.data;
          tail.remove();
        }
      }
      e.range?.detach();
    }
    /** Supprime les boutons orphelins (texte modifié ou supprimé). */
    prune() {
      const dead = this.entries.filter((e) => !this.valid(e));
      for (const e of dead.reverse()) {
        this.removeEntry(e);
        this.lastText.delete(e.block);
        if (e.block.isConnected) this.blocks.add(e.block);
      }
      for (const b of [...this.byBlock.keys()]) if (!b.isConnected) this.removeBlock(b);
      if (this.blocks.size) this.schedule(16);
    }
    // ---------------------------------------------------------------- boutons flottants (éditeurs)
    placeFloatingSoon() {
      if (this.entries.some((e) => e.kind === "floating")) requestAnimationFrame(() => this.placeFloating());
    }
    /** Repositionne les boutons flottants ; masque ceux dont le numéro est caché (modale, défilement, hors fenêtre). */
    placeFloating() {
      for (const e of this.entries) {
        if (e.kind !== "floating" || !e.range || !e.editor) continue;
        const hide = () => e.host.style.setProperty("display", "none", "important");
        if (this.printing || !e.editor.isConnected) return hide();
        const rects = e.range.getClientRects();
        const r = rects[rects.length - 1];
        if (!r || r.width === 0 && r.height === 0) return hide();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        let visible = cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight;
        for (let el = e.editor; visible && el && el !== document.documentElement; el = el.parentElement) {
          const cs = getComputedStyle(el);
          if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
          const b = el.getBoundingClientRect();
          if (cx < b.left || cx > b.right || cy < b.top || cy > b.bottom) visible = false;
        }
        if (visible) {
          const rootNode = e.editor.getRootNode();
          const scope = rootNode instanceof ShadowRoot ? rootNode : document;
          const hit = scope.elementFromPoint(cx, cy);
          visible = !!hit && (hit === e.editor || e.editor.contains(hit));
        }
        if (!visible) {
          hide();
          continue;
        }
        const size = parseFloat(e.host.style.width) || 20;
        const left = Math.min(window.innerWidth - size - 2, r.right + 3);
        e.host.style.setProperty("left", `${Math.round(left)}px`, "important");
        e.host.style.setProperty("top", `${Math.round(cy - size / 2)}px`, "important");
        e.host.style.setProperty("display", "inline-flex", "important");
      }
    }
    // ---------------------------------------------------------------- impression, thème
    setPrinting(on) {
      this.printing = on;
      for (const e of this.entries) {
        if (e.kind === "floating") continue;
        e.host.style.setProperty("display", on ? "none" : "inline-flex", "important");
      }
      if (!on) this.placeFloating();
      else
        for (const e of this.entries)
          if (e.kind === "floating") e.host.style.setProperty("display", "none", "important");
    }
    themeTimer;
    onThemeChange() {
      clearTimeout(this.themeTimer);
      this.themeTimer = window.setTimeout(() => {
          for (const e of this.entries) {
          if (!e.ctx.isConnected) continue;
          const m = this.metrics(e.ctx);
          QC.styleHost(e.host, { ...m, floating: e.kind === "floating" });
          if (this.printing) e.host.style.setProperty("display", "none", "important");
        }
      }, 250);
    }
  };
})();
