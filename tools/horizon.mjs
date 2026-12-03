// Draws what a place's coarse world looks like from a spot in it, in seconds (no browser): the land the game draws
// beyond its window, ray-cast column by column from the coarse map as the game packs it (packWorld), each material
// in roughly its colour, lit by the place's sun and hazed by its fog. For working on the world's big shapes.
// Usage: node tools/horizon.mjs <place> [out.png] [x,z | start] [heights=2,300,1000] [yaw=startYaw] [pitch=0.05] [fov=1.6]
//   one strip per height (metres above the ground), stacked; x,z in world metres. Pitch > 0 looks down.
import zlib from 'node:zlib';
import fs from 'node:fs';
import { buildView } from '../src/world/build.js';
import { view, WORLD } from '../src/world/region.js';
import { packWorld } from '../src/world/stream.js';
const [id = 'prairie', out = 'horizon.png', at = 'start', hs = '2,300,1000', yawA, pitchA = '0.05', fovA = '1.6'] = process.argv.slice(2);
const place = await import(`../src/world/places/${id}.js`), meta = place.meta;
const t0 = Date.now();
const m = buildView(place, view(0, 0, 1024, WORLD / 1024), 7, 0, true);
const ms = Date.now() - t0;
const pw = packWorld(m), n = pw.n, cell = WORLD / n, f = new Float32Array(pw.data.buffer), u = pw.data;
const [ex, ez] = at === 'start' ? [meta.home[0] + meta.start[0], meta.home[1] + meta.start[1]] : at.split(',').map(Number);
const yaw0 = yawA !== undefined ? +yawA : meta.startYaw || 0, pitch = +pitchA, fov = +fovA;
const sky = meta.sky || {}, sun = sky.sunDir || [0.5, 0.5, 0.5], sl = Math.hypot(...sun);
const fog = sky.fog || [0.8, 0.85, 0.9, 0.00015], pal = meta.palette || {};
const P = (k, d) => pal[k] || d;
// per cell: the colour of what lies there, lit
const H = new Float32Array(n * n), COL = new Float32Array(n * n * 3);
// (the second number is the water's code, see stream.js shoreCode: its depth over water, 8192 + thickness over lake
// ice, minus the distance to the water over land; decoded as farlight.js waterOn does)
const depthOf = code => code > 4096 ? 0 : Math.max(code, 0), iceOn = code => code > 4096;
for (let k = 0; k < n * n; k++) H[k] = f[k * 4] + depthOf(f[k * 4 + 1]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const k = j * n + i, a = u[k * 4 + 2], b = u[k * 4 + 3], by = (v, s) => ((v >>> s) & 255) / 255;
  const sand = by(a, 0), snow = by(a, 8), grow = by(a, 16), canopy = by(a, 24), rock = by(b, 0), gravel = by(b, 8), tall = by(b, 16), green = by(b, 24);
  const ic = Math.min(n - 2, Math.max(1, i)), jc = Math.min(n - 2, Math.max(1, j)), kc = jc * n + ic;
  const gx = (H[kc + 1] - H[kc - 1]) / (2 * cell), gz = (H[kc + n] - H[kc - n]) / (2 * cell), slope = Math.hypot(gx, gz);
  let c = mix(P('earthDark', [0.3, 0.25, 0.2]), P('earthLight', [0.45, 0.4, 0.3]), 0.5);
  c = mix(c, mix(P('gravelDark', [0.4, 0.4, 0.4]), P('gravelLight', [0.5, 0.5, 0.5]), 0.5), gravel);
  const rk = Math.max(rock, Math.min(1, Math.max(0, (slope - 0.95) / 0.35)));
  c = mix(c, mix(P('rockDark', [0.3, 0.3, 0.3]), P('rockLight', [0.5, 0.5, 0.5]), 0.5), rk);
  c = mix(c, mix(P('turfDry', [0.5, 0.45, 0.25]), P('turfGreen', [0.2, 0.3, 0.1]), green), Math.min(1, grow * 1.3) * (0.5 + 0.5 * green) * (1 - rk));
  c = mix(c, mix(P('sandDark', [0.7, 0.55, 0.35]), P('sandLight', [0.85, 0.7, 0.5]), 0.5), Math.min(1, Math.max(0, (sand - 0.015) / 0.185)));
  c = mix(c, [0.1, 0.16, 0.07], canopy * 0.9);
  c = mix(c, mix([0.55, 0.5, 0.25], [0.25, 0.35, 0.1], green), tall * 0.5);
  c = mix(c, [0.93, 0.95, 0.98], Math.min(1, snow / 0.12) * (1 - 0.6 * Math.min(1, Math.max(0, (slope - 0.8) / 0.6))));
  const nl = Math.hypot(gx, 1, gz), light = Math.max(0, (-gx * sun[0] + sun[1] - gz * sun[2]) / (nl * sl));
  let sh = 0.35 + 0.9 * light;
  if (iceOn(f[k * 4 + 1])) c = [0.80, 0.87, 0.93];
  else if (depthOf(f[k * 4 + 1]) > 0.05) { c = [0.10, 0.25, 0.38]; sh = 1; }
  COL[k * 3] = c[0] * sh; COL[k * 3 + 1] = c[1] * sh; COL[k * 3 + 2] = c[2] * sh;
}
const bil = (A, ch, x, z, q) => {
  let fx = x / cell - 0.5, fz = z / cell - 0.5; fx = Math.max(0, Math.min(n - 1.001, fx)); fz = Math.max(0, Math.min(n - 1.001, fz));
  const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = (j * n + i) * ch + q;
  return A[k] + (A[k + ch] - A[k]) * a + (A[k + n * ch] - A[k] + (A[k + n * ch + ch] - A[k + n * ch] - A[k + ch] + A[k]) * a) * b;
};
const W = 1200, SH = 300, heights = hs.split(',').map(Number), Hh = SH * heights.length;
const px = Buffer.alloc((W * 3 + 1) * Hh);
const focal = (W / 2) / Math.tan(fov / 2);
const skyC = (y) => { const t = Math.max(0, Math.min(1, y)); return mix(sky.skyHorizon || [0.85, 0.85, 0.9], sky.skyTop || [0.3, 0.5, 0.8], Math.pow(t, 0.6)); };
const g = 1 / 2.2;
heights.forEach((hgt, s) => {
  const eh = bil(H, 1, ex, ez, 0) + hgt;
  const hor = SH / 2 - Math.tan(pitch) * focal;          // the horizon's row (pitch down: it rises)
  for (let col = 0; col < W; col++) {
    const a = yaw0 + Math.atan((col - W / 2) / focal), dx = Math.sin(a), dz = -Math.cos(a), cf = Math.cos(a - yaw0);
    let ymax = SH;            // rows below this are drawn
    const rowC = new Float32Array(SH * 3).fill(-1);
    for (let d = 15; d < 32000 && ymax > 0; d += Math.max(4, d * 0.004)) {
      const x = ex + dx * d, z = ez + dz * d;
      if (x < 0 || z < 0 || x > WORLD || z > WORLD) break;
      const h = bil(H, 1, x, z, 0), y = hor + (eh - h) / (d * cf) * focal;
      if (y < ymax) {
        // (the haze as the game's airAmt has it: thinning with height over hazeHeight, from hazeFloor)
        const HH = sky.hazeHeight || 260, kk = (h - eh) / HH, ff = Math.abs(kk) > 0.01 ? (1 - Math.exp(-kk)) / kk : 1 - kk * 0.5;
        const hz = 1 - Math.exp(-fog[3] * d * Math.exp(-Math.max(eh - (sky.hazeFloor || 0), -HH) / HH) * ff);
        const c = [0, 1, 2].map(q => bil(COL, 3, x, z, q) * (1 - hz) + fog[q] * hz);
        for (let r = Math.max(0, Math.floor(y)); r < ymax; r++) rowC.set(c, r * 3);
        ymax = Math.max(0, Math.floor(y));
      }
    }
    for (let r = 0; r < SH; r++) {
      let c = rowC[r * 3] < 0 ? skyC((hor - r) / SH * 2) : [rowC[r * 3], rowC[r * 3 + 1], rowC[r * 3 + 2]];
      const o = (s * SH + r) * (W * 3 + 1) + 1 + col * 3;
      for (let q = 0; q < 3; q++) px[o + q] = Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, Math.min(1, c[q])), g) * 255)));
    }
  }
});
const crcT = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(Hh, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
console.log(JSON.stringify({ place: id, builtInMs: ms, eye: [ex, ez], heights, yaw: yaw0, out }));
