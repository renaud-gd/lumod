/*!
 * Lumod — outil de développement (non livré) : rendu d'un SVG en PNG transparent à une taille exacte.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Rendu par <canvas> (et non par capture d'écran) : taille exacte au pixel, fond transparent garanti.
import { chromium } from 'playwright';
import { chromePath } from './chrome.mjs';

export async function withRenderer(fn) {
  const browser = await chromium.launch({ executablePath: chromePath() });
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  const render = async (svg, size) => {
    const b64 = await page.evaluate(async ({ svg: s, size: n }) => {
      const img = new Image();
      img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(s)))}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = n; c.height = n;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, n, n);
      return c.toDataURL('image/png').split(',')[1];
    }, { svg, size });
    return Buffer.from(b64, 'base64');
  };
  try {
    return await fn(render);
  } finally {
    await browser.close();
  }
}
