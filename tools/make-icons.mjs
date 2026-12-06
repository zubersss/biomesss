// Draws the home-screen icons (site/icon-192.png, site/icon-512.png) from nothing but arithmetic: a dusk sky, a low
// sun, two ranges of hills. Run once (node tools/make-icons.mjs); the pictures are committed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
};
function icon(n) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  const top = [0x1b, 0x27, 0x44], low = [0xf0, 0x9a, 0x4a], sun = [0xff, 0xe2, 0x9a], far = [0x3b, 0x4a, 0x5e], near = [0x14, 0x17, 0x1c];
  for (let j = 0; j < n; j++) {
    raw[j * (n * 3 + 1)] = 0;
    for (let i = 0; i < n; i++) {
      // four samples a pixel, so the edges are smooth
      let r = 0, g = 0, b = 0;
      for (let s = 0; s < 4; s++) {
        const x = (i + 0.25 + 0.5 * (s & 1)) / n, y = (j + 0.25 + 0.5 * (s >> 1)) / n;
        const t = ss(0.08, 0.70, y);
        let c = [mix(top[0], low[0], t * t), mix(top[1], low[1], t * t), mix(top[2], low[2], t * t)];
        const d = Math.hypot(x - 0.60, y - 0.52);
        const glow = Math.exp(-d * 7) * 0.55, disc = 1 - ss(0.105, 0.115, d);
        c = c.map((v, k) => mix(Math.min(255, v + glow * (sun[k] - v)), sun[k], disc));
        const h1 = 0.60 + 0.045 * Math.sin(x * 7.0 + 0.6) + 0.025 * Math.sin(x * 17.0 + 2.0);
        if (y > h1) c = far;
        const h2 = 0.74 + 0.05 * Math.sin(x * 4.2 + 2.4) + 0.02 * Math.sin(x * 11.0);
        if (y > h2) c = near;
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = j * (n * 3 + 1) + 1 + i * 3;
      raw[o] = Math.round(r / 4); raw[o + 1] = Math.round(g / 4); raw[o + 2] = Math.round(b / 4);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [192, 512]) { const f = path.join(root, 'site', `icon-${n}.png`); fs.writeFileSync(f, icon(n)); console.log(f, fs.statSync(f).size, 'bytes'); }
