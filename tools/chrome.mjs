/*!
 * Lumod — outil de développement (non livré) : lancement de Chromium avec l'extension chargée.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

/** Chromium à utiliser : LUMOD_CHROME, sinon le plus récent du cache Playwright (Chrome for Testing accepte --load-extension). */
export function chromePath() {
  if (process.env.LUMOD_CHROME) return process.env.LUMOD_CHROME;
  const cache = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  const dirs = fs.existsSync(cache) ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]) : [];
  for (const d of dirs) {
    for (const rel of [
      'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
      'chrome-linux/chrome',
    ]) {
      const p = path.join(cache, d, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined; // Playwright choisira son propre navigateur
}

/** Contexte persistant avec l'extension ; retourne { ctx, sw, extensionId, close }. */
export async function launchWithExtension(extDir, { args = [], headless = true, userDataDir } = {}) {
  const dir = userDataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'lumod-profile-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless,
    executablePath: chromePath(),
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--no-proxy-server', ...args],
  });
  const isExt = (w) => w.url().startsWith('chrome-extension://');
  let sw = ctx.serviceWorkers().find(isExt);
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { predicate: isExt, timeout: 15000 });
  const extensionId = new URL(sw.url()).host;
  return { ctx, sw, extensionId, userDataDir: dir, close: () => ctx.close() };
}

/**
 * Attend que fn(arg), évaluée dans une page ou un service worker, soit vraie (fn peut rendre une promesse).
 * À utiliser à la place de page.waitForFunction pour les appels chrome.* : waitForFunction n'attend pas les
 * promesses (une promesse est « vraie » tout de suite), donc l'attente s'arrêterait sans rien vérifier.
 */
export async function waitUntil(target, fn, arg, { timeout = 15000 } = {}) {
  const end = Date.now() + timeout;
  let error = null;
  for (;;) {
    try {
      if (await target.evaluate(fn, arg)) return;
      error = null;
    } catch (e) {
      error = e; // page en cours de chargement ou service worker qui redémarre : on réessaie
    }
    if (Date.now() >= end) throw new Error(`délai dépassé : ${fn}${error ? ` (${error.message})` : ''}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}
