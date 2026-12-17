/*!
 * Lumod — outil de développement (non livré) : lecture minimale de PNG (8 bits, RGB/RGBA) et écriture en RGB 24 bits.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

/** { width, height, px(x, y) → [r, g, b, a] } */
export function readPng(file) {
  const b = fs.readFileSync(file);
  let p = 8; let w; let h; let ct; const idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p); const type = b.toString('ascii', p + 4, p + 8); const d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error('8 bits seulement'); }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 4 ? 2 : 1;
  const raw = zlib.inflateSync(Buffer.concat(idat)); const stride = w * bpp; const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0; const up = y ? px[(y - 1) * stride + x] : 0; const c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      let v = raw[y * (stride + 1) + 1 + x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const pp = a + up - c; const pa = Math.abs(pp - a); const pb = Math.abs(pp - up); const pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      px[y * stride + x] = v & 255;
    }
  }
  return {
    width: w, height: h,
    px(x, y) {
      const i = y * stride + x * bpp;
      if (bpp >= 3) return [px[i], px[i + 1], px[i + 2], bpp === 4 ? px[i + 3] : 255];
      return [px[i], px[i], px[i], bpp === 2 ? px[i + 1] : 255];
    },
  };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/**
 * Réécrit un PNG en RGB 24 bits, sans transparence (exigé par le Chrome Web Store pour les captures et la vignette).
 * Les pixels transparents sont posés sur un fond blanc.
 */
export function toRgbPng(src, dest = src) {
  const img = readPng(src);
  const rows = [];
  for (let y = 0; y < img.height; y++) {
    const row = Buffer.alloc(1 + img.width * 3);
    for (let x = 0; x < img.width; x++) {
      const [r, g, b, a] = img.px(x, y);
      const k = a / 255;
      row[1 + x * 3] = Math.round(r * k + 255 * (1 - k));
      row[2 + x * 3] = Math.round(g * k + 255 * (1 - k));
      row[3 + x * 3] = Math.round(b * k + 255 * (1 - k));
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.width, 0); ihdr.writeUInt32BE(img.height, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(dest, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

/** { width, height, colorType } d'un PNG (2 = RGB, 6 = RGBA). */
export function pngInfo(file) {
  const b = fs.readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bitDepth: b[24], colorType: b[25] };
}
