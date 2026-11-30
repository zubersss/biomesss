var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/world/places/test.js
var test_exports = {};
__export(test_exports, {
  generate: () => generate,
  meta: () => meta
});

// src/world/noise.js
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 668265261) ^ Math.imul(iy, 374761393) ^ Math.imul(seed, 2654435761);
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  return (h ^ h >>> 16) >>> 0;
}
var fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) {
  switch (h & 7) {
    case 0:
      return x + y;
    case 1:
      return x - y;
    case 2:
      return -x + y;
    case 3:
      return -x - y;
    case 4:
      return x * 1.4142;
    case 5:
      return -x * 1.4142;
    case 6:
      return y * 1.4142;
    default:
      return -y * 1.4142;
  }
}
function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fade(fx), v = fade(fy);
  const a = grad(hash2(ix, iy, seed), fx, fy), b = grad(hash2(ix + 1, iy, seed), fx - 1, fy);
  const c = grad(hash2(ix, iy + 1, seed), fx, fy - 1), d = grad(hash2(ix + 1, iy + 1, seed), fx - 1, fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
function fbm(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    s += a * noise2(x * f, y * f, seed + i * 131);
    f *= lac;
    a *= gain;
  }
  return s;
}
function ridged(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2) {
  let s = 0, a = 0.5, f = 1, w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x * f, y * f, seed + i * 197));
    n *= n;
    s += n * a * w;
    w = Math.min(1, Math.max(0, n * 1.6));
    f *= lac;
    a *= gain;
  }
  return s;
}
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// src/world/places/test.js
var meta = {
  id: "test",
  name: "Test ground",
  size: 3072,
  n: 1024,
  seaLevel: 0,
  start: [1536, 1500],
  startYaw: 0.6,
  wind: [3, 1],
  // prevailing wind, m/s (x, z)
  airTemp: 12,
  // deg C at sea level
  snowLine: 170
  // m
};
function generate(n, size, seed, progress) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);
  const soil = new Float32Array(n * n * 4);
  const cx = size / 2, cz = size / 2;
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
      const k = j * n + i;
      const dx = (x - cx) / (size * 0.5), dz = (z - cz) / (size * 0.5);
      const rim = Math.max(Math.abs(dx), Math.abs(dz)) * 0.55 + Math.hypot(dx, dz) * 0.45;
      const coast = fbm(x / 420, z / 420, 4, seed + 11) * 0.12;
      const land = smooth(0.97 + coast, 0.7 + coast, rim);
      let h = -14 + land * 34 + fbm(x / 560, z / 560, 5, seed) * 30 * land + fbm(x / 90, z / 90, 4, seed + 5) * 4 * land;
      const mx = x - 1536, mz = z - 560, md = Math.hypot(mx * 0.9, mz * 1.15);
      const mt = smooth(620, 0, md);
      const rock = ridged(x / 380, z / 380, 5, seed + 21);
      h += mt * mt * (110 + rock * 260) + mt * 20;
      const bx = x - 1470, bz = z - 1580, bd = Math.hypot(bx, bz);
      const lipDir = Math.max(0, (bx * 0.7071 + bz * 0.7071) / (bd + 1));
      h += -smooth(62, 22, bd) * 6.5 + smooth(48, 66, bd) * smooth(98, 66, bd) * 2.6 * (1 - lipDir * lipDir * lipDir * 0.85);
      const ch = Math.abs((bx - bz) * 0.7071);
      const along = (bx + bz) * 0.7071;
      if (along > 60) h -= smooth(20, 5, ch) * 3.2 * smooth(60, 110, along) * smooth(1400, 900, along);
      const lx = x - 620, lz = z - 1500, ld = Math.hypot(lx * 1, lz * 0.75);
      h -= smooth(260, 90, ld) * 16;
      const sx = Math.abs(z - (1500 + Math.sin(x / 130) * 40));
      if (x < 520) h -= smooth(22, 5, sx) * 5 * smooth(520, 420, x);
      const dune = smooth(1900, 2150, x) * smooth(3e3, 2750, x) * smooth(700, 950, z) * smooth(2900, 2600, z);
      let sand = 0;
      if (dune > 0) {
        h = h * (1 - dune * 0.85) + 9 * dune * 0.85;
        const warp = fbm(x / 300, z / 300, 3, seed + 31) * 140;
        const ph = (x * 0.94 + z * 0.34 + warp) / 150;
        const saw = ph - Math.floor(ph);
        const profile = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28;
        sand = dune * (0.6 + profile * profile * (9 + fbm(x / 500, z / 500, 2, seed + 37) * 6));
        const rb = Math.abs(z - (1750 + Math.sin(x / 210) * 160));
        const bed = smooth(46, 14, rb);
        sand *= 1 - bed * 0.92;
        h -= bed * 2.2 * dune;
      }
      sand += smooth(6, 0.5, Math.abs(h - 1.2)) * 1.2 * smooth(0, 0.3, land);
      const snow = smooth(meta.snowLine - 25, meta.snowLine + 40, h + noise2(x / 60, z / 60, seed + 41) * 14) * (1.2 + mt * 1.6);
      const gx = x - 900, gz = z - 2250, gd = Math.hypot(gx, gz * 1.1);
      const meadow = smooth(640, 380, gd) * smooth(2, 5, h) * (1 - dune);
      const grove = meadow * smooth(0, 0.25, fbm(x / 140, z / 140, 3, seed + 51) + 0.08) * smooth(520, 320, gd);
      const grass = Math.max(meadow * 0.75, smooth(3, 8, h) * smooth(150, 110, h) * (1 - dune) * 0.35 * (0.6 + 0.4 * noise2(x / 45, z / 45, seed + 53)));
      const leaves = grove * (0.06 + 0.05 * Math.max(0, noise2(x / 22, z / 22, seed + 55)));
      let water = Math.max(0, meta.seaLevel - h);
      if (ld < 300 && h < 6.5) water = Math.max(water, 6.5 - h);
      ground[k] = h;
      layers[k * 4] = Math.max(0, sand);
      layers[k * 4 + 1] = Math.max(0, snow);
      layers[k * 4 + 2] = Math.max(0, leaves);
      layers[k * 4 + 3] = water;
      const steep = Math.min(1, mt * mt * 1.4 + (h > 120 ? 0.3 : 0));
      soil[k * 4] = Math.min(1, grass + grove * 0.6) * (snow > 0.05 ? 0 : 1);
      soil[k * 4 + 1] = steep;
      soil[k * 4 + 2] = water > 0 ? 1 : smooth(4, 0, h) * 0.6;
      soil[k * 4 + 3] = grove;
    }
  }
  const sources = [{ x: 760, z: 1380, rate: 0.9, radius: 9 }];
  return { ground, layers, soil, sources };
}

// src/world/places/lab.js
var lab_exports = {};
__export(lab_exports, {
  generate: () => generate2,
  meta: () => meta2
});
var meta2 = {
  id: "lab",
  name: "Lab",
  size: 768,
  n: 256,
  seaLevel: 0,
  start: [384, 420],
  startYaw: 0,
  wind: [3, 1],
  airTemp: 12,
  snowLine: 60
};
function generate2(n, size, seed, progress) {
  const cell = size / n;
  const ground = new Float32Array(n * n), layers = new Float32Array(n * n * 4), soil = new Float32Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
    const dx = (x - size / 2) / (size / 2), dz = (z - size / 2) / (size / 2);
    const land = smooth(0.97, 0.78, Math.max(Math.abs(dx), Math.abs(dz)));
    let h = -8 + land * 16 + fbm(x / 160, z / 160, 4, seed) * 5 * land;
    const bx = x - 200, bz = z - 200, bd = Math.hypot(bx, bz);
    const lipDir = Math.max(0, (bx + bz) * 0.7071 / (bd + 1));
    h += -smooth(40, 14, bd) * 5 + smooth(30, 42, bd) * smooth(62, 42, bd) * 2.2 * (1 - lipDir * lipDir * lipDir * 0.85);
    const along = (bx + bz) * 0.7071, across = Math.abs((bx - bz) * 0.7071);
    if (along > 38) h -= smooth(14, 4, across) * 2.6 * smooth(38, 70, along) * smooth(330, 240, along);
    const md = Math.hypot(x - 384, (z - 150) * 1.2), mt = smooth(150, 0, md);
    h += mt * mt * 95 + mt * 6;
    const dune = smooth(520, 580, x) * smooth(740, 700, x) * smooth(120, 180, z) * smooth(660, 600, z);
    let sand = 0;
    if (dune > 0) {
      h = h * (1 - dune * 0.85) + 7 * dune * 0.85;
      const ph = (x * 0.94 + z * 0.34 + fbm(x / 200, z / 200, 2, seed + 31) * 60) / 75, saw = ph - Math.floor(ph);
      const profile = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28;
      sand = dune * (0.5 + profile * profile * 8);
    }
    sand += smooth(4, 0.4, Math.abs(h - 1)) * 0.8 * smooth(0, 0.3, land);
    const snow = smooth(meta2.snowLine - 12, meta2.snowLine + 20, h + noise2(x / 40, z / 40, seed + 41) * 6) * (1 + mt * 1.5);
    const gd = Math.hypot(x - 200, z - 540);
    const meadow = smooth(170, 110, gd) * smooth(1.5, 4, h);
    const grove = meadow * smooth(0, 0.25, fbm(x / 60, z / 60, 3, seed + 51) + 0.1);
    const pd = Math.hypot(x - 420, z - 640);
    h -= smooth(60, 20, pd) * 5 * (1 - dune);
    let water = Math.max(0, meta2.seaLevel - h);
    if (pd < 70 && h < 4.4) water = Math.max(water, 4.4 - h);
    ground[k] = h;
    layers[k * 4] = Math.max(0, sand);
    layers[k * 4 + 1] = Math.max(0, snow);
    layers[k * 4 + 2] = grove * 0.07;
    layers[k * 4 + 3] = water;
    soil[k * 4] = Math.max(meadow * 0.8, smooth(2, 5, h) * smooth(70, 50, h) * (1 - dune) * 0.3) * (snow > 0.05 ? 0 : 1);
    soil[k * 4 + 1] = mt * mt;
    soil[k * 4 + 2] = water > 0 ? 1 : 0;
    soil[k * 4 + 3] = grove;
  }
  return { ground, layers, soil, sources: [] };
}

// src/workers/mapgen.worker.js
var places = { test: test_exports, lab: lab_exports };
self.onmessage = (e) => {
  const { id, seed = 7 } = e.data;
  const place = places[id];
  if (!place) {
    self.postMessage({ error: "unknown place " + id });
    return;
  }
  const { n, size } = place.meta;
  const t0 = performance.now();
  const out = place.generate(n, size, seed, (f) => self.postMessage({ progress: f }));
  self.postMessage(
    { done: true, meta: place.meta, ms: performance.now() - t0, ...out },
    [out.ground.buffer, out.layers.buffer, out.soil.buffer]
  );
};
