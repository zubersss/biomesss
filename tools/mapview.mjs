// Draws a map from above (shaded relief, each material in its own colour) and prints a few facts about it.
// Usage: node tools/mapview.mjs <place> [out.png] [x0 z0 x1 z1]   (the last four cut out a part, in metres)
import zlib from 'node:zlib';
import fs from 'node:fs';
const [id = 'desert', out = 'map.png', X0, Z0, X1, Z1] = process.argv.slice(2);
const place = await import(`../src/world/places/${id}.js`);
const { n, size } = place.meta, cell = size / n;
const t0 = Date.now();
const m = place.generate(n, size, 7, () => {});
const ms = Date.now() - t0;
const top = k => m.ground[k] + m.layers[k * 4] + m.layers[k * 4 + 1] + (m.ice ? m.ice[k] : 0);
const i0 = X0 ? Math.floor(+X0 / cell) : 0, j0 = Z0 ? Math.floor(+Z0 / cell) : 0, i1 = X1 ? Math.ceil(+X1 / cell) : n, j1 = Z1 ? Math.ceil(+Z1 / cell) : n;
const w = i1 - i0, h = j1 - j0, px = Buffer.alloc((w * 3 + 1) * h);
const sun = place.meta.sky ? place.meta.sky.sunDir : [0.55, 0.42, 0.42], sl = Math.hypot(...sun);
let lo = 1e9, hi = -1e9, steepSand = 0, sandVol = 0, waterVol = 0, maxSandSlope = 0;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const k = j * n + i, t = top(k); lo = Math.min(lo, t); hi = Math.max(hi, t);
  sandVol += m.layers[k * 4] * cell * cell; waterVol += m.layers[k * 4 + 3] * cell * cell;
  if (i > 0 && j > 0 && i < n - 1 && j < n - 1 && m.layers[k * 4] > 0.3) {
    const s = Math.max(Math.abs(top(k + 1) - t), Math.abs(top(k - 1) - t), Math.abs(top(k + n) - t), Math.abs(top(k - n) - t)) / cell;
    if (s > 0.62) steepSand++; if (s > maxSandSlope && m.layers[k * 4] > 1) maxSandSlope = s;
  }
}
for (let j = j0; j < j1; j++) {
  const row = (j - j0) * (w * 3 + 1); px[row] = 0;
  for (let i = i0; i < i1; i++) {
    const k = j * n + i, ic = Math.min(n - 2, Math.max(1, i)), jc = Math.min(n - 2, Math.max(1, j)), kc = jc * n + ic;
    const gx = (top(kc + 1) - top(kc - 1)) / (2 * cell), gz = (top(kc + n) - top(kc - n)) / (2 * cell);
    const nl = Math.hypot(gx, 1, gz), light = Math.max(0, (-gx * sun[0] + sun[1] - gz * sun[2]) / (nl * sl));
    const sand = m.layers[k * 4], water = m.layers[k * 4 + 3], fuel = m.soil[k * 4], palms = m.soil[k * 4 + 3];
    const P = m.paint ? [m.paint[k * 4] / 255, m.paint[k * 4 + 1] / 255, m.paint[k * 4 + 2] / 255] : [m.soil[k * 4 + 1], 0, 0];
    let c = [0.55, 0.50, 0.45];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    c = mix(c, [0.62, 0.40, 0.30], P[0]); c = mix(c, [0.60, 0.56, 0.50], P[1]); c = mix(c, [0.80, 0.76, 0.68], P[2]);
    c = mix(c, [0.93, 0.74, 0.46], Math.min(1, sand * 3));
    c = mix(c, [0.55, 0.62, 0.25], Math.min(1, fuel)); c = mix(c, [0.10, 0.40, 0.15], Math.min(1, palms));
    c = mix(c, [0.93, 0.95, 0.98], Math.min(1, m.layers[k * 4 + 1] * 4)); if (m.ice && m.ice[k] > 0) c = mix(c, [0.55, 0.78, 0.92], 0.8);
    const sh = 0.35 + 1.0 * light;
    c = [c[0] * sh, c[1] * sh, c[2] * sh];
    if (water > 0.01) c = mix(c, [0.05, 0.35, 0.55], Math.min(1, 0.5 + water * 0.3));
    for (let q = 0; q < 3; q++) px[row + 1 + (i - i0) * 3 + q] = Math.max(0, Math.min(255, Math.round(Math.pow(Math.min(1, c[q]), 1 / 2.2) * 255)));
  }
}
const crcT = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
const at = (x, z) => { const k = Math.floor(z / cell) * n + Math.floor(x / cell); return { ground: +m.ground[k].toFixed(1), sand: +m.layers[k * 4].toFixed(2), water: +m.layers[k * 4 + 3].toFixed(2) }; };
console.log(JSON.stringify({ place: id, builtInMs: ms, heights: [+lo.toFixed(1), +hi.toFixed(1)], sand_m3: Math.round(sandVol), water_m3: Math.round(waterVol),
  snow_m3: Math.round(m.layers.reduce((t, v, i) => i % 4 === 1 ? t + v : t, 0) * cell * cell), plants: m.plants ? m.plants.kinds.map(q => q.name + ' ' + [...q.chunks].filter((v, i) => i % 4 === 1).reduce((a, b) => a + b, 0)).join(', ') : '',
  sandCellsSteeperThanItHolds: steepSand, steepestDeepSand: +maxSandSlope.toFixed(2), start: at(...place.meta.start), sources: m.sources, out }));
