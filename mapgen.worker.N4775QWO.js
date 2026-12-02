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
var rand01 = (i, seed = 0) => hash2(i, i * 7 + 3, seed) / 4294967296;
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

// src/world/giants.js
function giantField(fields, x, z, wobble) {
  for (const f of fields) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d > f.r + 30) continue;
    const dd = d + wobble * 9;
    return [f.kind, smooth(f.r, f.r * 0.85, dd), smooth(f.r + 16, f.r + 3, dd)];
  }
  return null;
}

// src/world/places/lab.js
var GIANTS = [{ kind: 1, x: 130, z: 600, r: 26 }, { kind: 2, x: 270, z: 600, r: 26 }, { kind: 3, x: 200, z: 468, r: 26 }];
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
  const bloom = new Uint8Array(n * n);
  const bloomKind = new Uint8Array(n * n);
  const tall = new Uint8Array(n * n);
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
    bloom[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * meadow * (0.35 + 0.65 * smooth(-0.2, 0.2, fbm(x / 40, z / 40, 3, seed + 61))));
    tall[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * 0.8 * smooth(0, 0.2, meadow) * smooth(0.95, 0.6, meadow));
    const gf = water > 0 || snow > 0.05 || meadow < 0.5 ? null : giantField(GIANTS, x, z, noise2(x / 20, z / 20, seed + 63));
    if (gf) {
      if (gf[1] > 0.02) {
        bloom[k] = Math.round(255 * gf[1]);
        bloomKind[k] = gf[0];
      } else bloom[k] = Math.round(bloom[k] * (1 - gf[2]));
    }
  }
  return { ground, layers, soil, sources: [], bloom, bloomKind, tall };
}

// src/world/places/desert.js
var desert_exports = {};
__export(desert_exports, {
  WADI: () => WADI,
  generate: () => generate3,
  meta: () => meta3
});

// src/world/scatter.js
var CHUNK = 96;
function scatter(n, size, kinds) {
  const cell = size / n, perRow = Math.ceil(size / CHUNK);
  const all = [], out = [];
  let first = 0;
  for (const kind of kinds) {
    const buckets = /* @__PURE__ */ new Map();
    const g = Math.floor(size / kind.spacing);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) {
      const id = j * g + i;
      const x = (i + rand01(id, kind.seed)) * kind.spacing, z = (j + rand01(id, kind.seed + 1)) * kind.spacing;
      const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
      const d = kind.of(k);
      if (d <= 0 || rand01(id, kind.seed + 2) > d) continue;
      const own = rand01(id, kind.seed + 3);
      const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
      let b = buckets.get(c);
      if (!b) {
        b = [];
        buckets.set(c, b);
      }
      b.push(x, z, kind.size[0] + (kind.size[1] - kind.size[0]) * rand01(id, kind.seed + 4) * (0.5 + 0.5 * d), own);
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b2) => a[0] - b2[0])) {
      chunks.push(first, b.length / 4, (c % perRow + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const v of b) all.push(v);
      first += b.length / 4;
    }
    out.push({ name: kind.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds: out, chunk: CHUNK };
}

// src/world/line.js
function curve(P) {
  const out = [];
  let s = 0, px = P[0][0], pz = P[0][1];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 16; k++) {
      const t = k / 16, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3);
      const z = 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3);
      s += Math.hypot(x - px, z - pz);
      px = x;
      pz = z;
      out.push(x, z, s);
    }
  }
  return out;
}
function nearLine(pts, size, cn) {
  const cstep = size / (cn - 1), dist = new Float32Array(cn * cn), along = new Float32Array(cn * cn);
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
    const x = i * cstep, z = j * cstep;
    let best = 1e9, s = 0;
    for (let k = 0; k < pts.length; k += 3) {
      const d = (x - pts[k]) * (x - pts[k]) + (z - pts[k + 1]) * (z - pts[k + 1]);
      if (d < best) {
        best = d;
        s = pts[k + 2];
      }
    }
    dist[j * cn + i] = Math.sqrt(best);
    along[j * cn + i] = s;
  }
  return [dist, along];
}
function carve(n, cell, ground, pts, o) {
  const { from = 0, to = Infinity, half, bank, depth, side, fall = 5e-4, water = null, atLeast = null } = o;
  const size = n * cell, step = cell * 0.5;
  const cellOf = (x, z) => Math.min(n - 1, Math.max(0, Math.floor(z / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / cell)));
  const X = [], Z = [], S = [];
  along: for (let k = 0; k + 3 < pts.length; k += 3) {
    const s0 = pts[k + 2], s1 = pts[k + 5];
    if (s1 < from || s0 > to) continue;
    const m = Math.max(1, Math.ceil((s1 - s0) / step));
    for (let q = 0; q < m; q++) {
      const t = q / m, s = s0 + (s1 - s0) * t;
      if (s < from || s > to) continue;
      const x = pts[k] + (pts[k + 3] - pts[k]) * t, z = pts[k + 1] + (pts[k + 4] - pts[k + 1]) * t;
      if (x < 0 || z < 0 || x > size || z > size) {
        if (X.length) break along;
        continue;
      }
      X.push(x);
      Z.push(z);
      S.push(s);
    }
  }
  if (X.length < 2) return { cells: new Int32Array(0), dist: new Float32Array(0), level: new Float32Array(0), along: new Float32Array(0) };
  const P = new Float32Array(X.length);
  let lvl = Infinity, left = -Infinity;
  for (let i = 0; i < X.length; i++) {
    const ds = i ? S[i] - S[i - 1] : 0;
    const deep = depth * smooth(0, 30, S[i] - left);
    const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
    let dry = Infinity, pond = Infinity;
    for (let w = -half; w <= half + 0.01; w += Math.max(half / 2, 0.5)) {
      const x = X[i] - nz / nl * w, z = Z[i] + nx / nl * w, k = cellOf(x, z);
      const dw = water ? water(k) : 0;
      if (dw > 0) pond = Math.min(pond, ground[k] + dw);
      else dry = Math.min(dry, ground[k] - deep);
    }
    const standing = pond < Infinity;
    if (standing) left = S[i];
    lvl = Math.min(standing ? lvl : lvl - fall * ds, standing ? pond : dry);
    if (atLeast) lvl = Math.max(lvl, atLeast(S[i]));
    P[i] = lvl;
  }
  const reach = new Float32Array(X.length);
  for (let i = 0; i < X.length; i++) {
    const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
    for (const way of [-1, 1]) {
      let d = half + bank;
      for (; d < 60; d += step) {
        const k = cellOf(X[i] - nz / nl * d * way, Z[i] + nx / nl * d * way);
        if (P[i] + depth + side * (d - half - bank) >= ground[k]) break;
      }
      reach[i] = Math.max(reach[i], d + cell);
    }
  }
  const N = n * n, best = new Float32Array(N).fill(Infinity), which = new Float32Array(N), list = [];
  for (let i = 0; i + 1 < X.length; i += 2) {
    let R = 0;
    for (let q = Math.max(0, i - 3); q <= Math.min(X.length - 1, i + 3); q++) R = Math.max(R, reach[q]);
    const r = Math.ceil(R / cell) + 1, ci = Math.floor(X[i] / cell), cj = Math.floor(Z[i] / cell);
    for (let j = Math.max(0, cj - r); j <= Math.min(n - 1, cj + r); j++) for (let ii = Math.max(0, ci - r); ii <= Math.min(n - 1, ci + r); ii++) {
      const x = (ii + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + ii;
      for (let q = i; q < Math.min(i + 2, X.length - 1); q++) {
        const qx = X[q], qz = Z[q], ux = X[q + 1] - qx, uz = Z[q + 1] - qz, ul = ux * ux + uz * uz || 1;
        const t = Math.min(1, Math.max(0, ((x - qx) * ux + (z - qz) * uz) / ul));
        const d = Math.hypot(x - qx - ux * t, z - qz - uz * t);
        if (d > R || d >= best[k]) continue;
        if (best[k] === Infinity) list.push(k);
        best[k] = d;
        which[k] = q + Math.min(t, 0.999);
      }
    }
  }
  const cells = Int32Array.from(list), dist = new Float32Array(list.length), level = new Float32Array(list.length), along = new Float32Array(list.length);
  for (let c = 0; c < list.length; c++) {
    const k = list[c], q = Math.floor(which[k]), t = which[k] - q, d = best[k];
    dist[c] = d;
    level[c] = P[q] + (P[q + 1] - P[q]) * t;
    along[c] = S[q] + (S[q + 1] - S[q]) * t;
    if (water && water(k) > 0) continue;
    const want = level[c] + depth * smooth(half, half + bank, d) + side * Math.max(0, d - half - bank);
    if (ground[k] > want) ground[k] = want;
  }
  return { cells, dist, level, along };
}

// src/world/settle.js
function settle(n, cell, ground, layers, which, tan) {
  const N = n * n, T = tan * cell, list = new Int32Array(N), queued = new Uint8Array(N);
  let head = 0, count = 0, lowered = 0, taken = 0;
  const add = (k) => {
    if (queued[k] || layers[k * 4 + which] <= 0) return;
    queued[k] = 1;
    list[(head + count) % N] = k;
    count++;
  };
  for (let k = 0; k < N; k++) add(k);
  while (count > 0) {
    const k = list[head];
    head = (head + 1) % N;
    count--;
    queued[k] = 0;
    const i = k % n, j = (k - i) / n, own = layers[k * 4 + which];
    let low = Infinity;
    if (i > 0) low = Math.min(low, ground[k - 1] + layers[k * 4 - 4] + layers[k * 4 - 3]);
    if (i < n - 1) low = Math.min(low, ground[k + 1] + layers[k * 4 + 4] + layers[k * 4 + 5]);
    if (j > 0) low = Math.min(low, ground[k - n] + layers[(k - n) * 4] + layers[(k - n) * 4 + 1]);
    if (j < n - 1) low = Math.min(low, ground[k + n] + layers[(k + n) * 4] + layers[(k + n) * 4 + 1]);
    const most = low + T - (ground[k] + layers[k * 4] + layers[k * 4 + 1] - own);
    if (own <= most + 1e-4) continue;
    const now = Math.max(0, most);
    layers[k * 4 + which] = now;
    lowered++;
    taken += (own - now) * cell * cell;
    if (i > 0) add(k - 1);
    if (i < n - 1) add(k + 1);
    if (j > 0) add(k - n);
    if (j < n - 1) add(k + n);
  }
  return { lowered, taken };
}
function drain(n, cell, ground, layers, ice, bed, fall = 1e-3) {
  const top = (k) => ground[k] + layers[k * 4] + layers[k * 4 + 1] + (ice ? ice[k] : 0) + (bed[k] === 2 ? layers[k * 4 + 3] : 0);
  let size = 0, cap = 4096, hk = new Int32Array(cap), hv = new Float64Array(cap);
  const push = (v, k) => {
    if (size === cap) {
      cap *= 2;
      const a = new Int32Array(cap);
      a.set(hk);
      hk = a;
      const b = new Float64Array(cap);
      b.set(hv);
      hv = b;
    }
    let c = size++;
    while (c > 0) {
      const p = c - 1 >> 1;
      if (hv[p] <= v) break;
      hk[c] = hk[p];
      hv[c] = hv[p];
      c = p;
    }
    hk[c] = k;
    hv[c] = v;
  };
  const pop = () => {
    const k = hk[0], ek = hk[--size], ev = hv[size];
    let c = 0;
    for (; ; ) {
      const l = 2 * c + 1, r = l + 1;
      let s = -1, sv = ev;
      if (l < size && hv[l] < sv) {
        s = l;
        sv = hv[l];
      }
      if (r < size && hv[r] < sv) {
        s = r;
      }
      if (s < 0) break;
      hk[c] = hk[s];
      hv[c] = hv[s];
      c = s;
    }
    hk[c] = ek;
    hv[c] = ev;
    return k;
  };
  const seen = new Uint8Array(n * n);
  let raised = 0, filled = 0, total = 0;
  for (let k = 0; k < n * n; k++) {
    if (bed[k] === 2) {
      seen[k] = 1;
      push(top(k), k);
    } else if (bed[k] === 1) total++;
  }
  let reached = 0;
  while (size > 0) {
    const k = pop(), h = top(k) + fall, i = k % n;
    const nb = [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, k >= n ? k - n : -1, k < n * n - n ? k + n : -1];
    for (const q of nb) {
      if (q < 0 || seen[q] || bed[q] !== 1) continue;
      seen[q] = 1;
      reached++;
      const t = top(q);
      if (t < h) {
        ground[q] += h - t;
        raised++;
        filled += (h - t) * cell * cell;
      }
      push(top(q), q);
    }
  }
  return { raised, filled, stranded: total - reached };
}

// src/world/places/desert.js
var meta3 = {
  id: "desert",
  name: "Dune desert",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  start: [734, 2236],
  startYaw: 0.82,
  // on the rock above the oasis
  wind: [6, 1.7],
  // prevailing wind, m/s (x, z): from the west-north-west. Under what lifts sand on the flat
  // (7 m/s) but for the strongest gusts, so that it streams off the windward slopes and crests,
  // where the air speeds up, while the plain between lies still
  airTemp: 33,
  snowLine: 6e3,
  look: "desert",
  devils: true,
  // late afternoon: a low sun in the west-north-west, so the slip faces stand in shade
  sky: { sunDir: [-0.8, 0.36, -0.3], sunColor: [1, 0.76, 0.5, 2.5], skyTop: [0.09, 0.26, 0.66], skyMid: [0.56, 0.7, 0.82], skyHorizon: [1, 0.66, 0.36], fog: [0.95, 0.66, 0.42, 17e-5], hazeHeight: 200, hazeFloor: 18, exposure: 0.44, leaf: [0.16, 0.24, 0.06, 0.22] },
  // leaf: torn palm fronds are green, a few straw
  weather: { cloudiness: 0.16, humidity: 0.3, gust: 0.3, shed: 0 },
  // shed: how readily crowns drop leaves in a calm (palms do not)
  // none grow here by themselves; these are what the bloom power brings up: a desert after rain (poppy orange,
  // sand verbena purple, desert marigold yellow), and bunch grass, dry and pale
  flowers: { colors: [[1, 0.52, 0.08], [0.62, 0.3, 0.78], [1, 0.86, 0.16]], centre: [0.42, 0.26, 0.06], stem: [0.3, 0.36, 0.16], cup: 0.35, head: 0.1, height: 0.4 },
  grass: { green: [0.3, 0.34, 0.12], dry: [0.7, 0.6, 0.34] }
};
var WADI = [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
var OASIS = [900, 2080];
var PLAYA = [2350, 2440];
var STAR = [1960, 1240];
var MESA = [1560, 660];
var BUTTES = [[640, 1930, 58, 46], [548, 2046, 36, 30], [730, 2240, 46, 27], [2640, 1690, 64, 56], [1250, 1150, 34, 26]];
function terrace(w, steps) {
  const t = Math.min(0.9999, Math.max(0, w)) * steps, f = Math.floor(t), r = t - f;
  return (f + smooth(0.3, 0.62, r) * 0.9 + r * 0.1) / steps;
}
function generate3(n, size, seed, progress, info) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);
  const soil = new Float32Array(n * n * 4);
  const paint = new Uint8Array(n * n * 4);
  const veg = new Uint8Array(n * n * 6);
  const damp = new Uint8Array(n * n);
  const bed01 = new Uint8Array(n * n);
  const wl = Math.hypot(meta3.wind[0], meta3.wind[1]), wx = meta3.wind[0] / wl, wz = meta3.wind[1] / wl;
  const ws = curve(WADI), wlen = ws[ws.length - 1];
  const cn = 257, cstep = size / (cn - 1), [wd, wa] = nearLine(ws, size, cn);
  const hx = ws[3] - ws[0], hz = ws[4] - ws[1], hl = Math.hypot(hx, hz), headX = hx / hl, headZ = hz / hl;
  const coarse = (a, x, z) => {
    const fx = Math.min(cn - 1.001, Math.max(0, x / cstep)), fz = Math.min(cn - 1.001, Math.max(0, z / cstep)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * cn + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + cn] - a[k] + (a[k + cn + 1] - a[k + cn] - a[k + 1] + a[k]) * u) * v;
  };
  const slow = (scale, octaves, sd) => {
    const a = new Float32Array(cn * cn);
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) a[j * cn + i] = fbm(i * cstep / scale, j * cstep / scale, octaves, sd);
    return (x, z) => coarse(a, x, z);
  };
  const nFloor = slow(620, 4, seed), nRimA = slow(520, 3, seed + 11), nTop = slow(500, 3, seed + 19), nPlaya = slow(170, 3, seed + 47);
  const nErg = slow(760, 3, seed + 61), nWarp = slow(430, 3, seed + 63), nLife = slow(900, 2, seed + 69), nGully = slow(200, 2, seed + 15), nBend = slow(330, 2, seed + 77);
  const nThorn = slow(72, 2, seed + 87);
  const MOUTH = 400;
  const fallBasin = 20.4 / (wlen - MOUTH);
  const bedAt = (s) => 33 - fallBasin * (s - MOUTH) + (s < MOUTH ? 24 * Math.pow((MOUTH - s) / MOUTH, 1.6) : 0);
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const dx = (x - size / 2) / (size / 2), dz = (z - size / 2) / (size / 2);
      const dWadi = coarse(wd, x, z), s0 = coarse(wa, x, z);
      const sWadi = s0 < 30 ? Math.min(s0, (x - ws[0]) * headX + (z - ws[1]) * headZ) : s0;
      const tilt = (x - 300 + (z - 600)) / 4300;
      let h = 33 - 19 * Math.min(1, Math.max(0, tilt)) + nFloor(x, z) * 9 + fbm(x / 140, z / 140, 3, seed + 3) * 1.6;
      let rock = 0, gravel = 0, mud = 0;
      if (sWadi < MOUTH + 40 && dWadi < 230) h += smooth(230, 110, dWadi) * smooth(MOUTH + 40, MOUTH - 60, sWadi) * Math.max(0, bedAt(sWadi) + 1 - h);
      const rim = (Math.max(Math.abs(dx), Math.abs(dz)) * 0.42 + Math.hypot(dx, dz) * 0.58) * (size / 2);
      let edge = size / 2 - rim + 110 + nRimA(x, z) * 330;
      if (edge < 470) edge += fbm(x / 90, z / 90, 3, seed + 13) * 30;
      let wall = smooth(330, 150, edge);
      const canyon = sWadi < MOUTH + 120 ? smooth(22 + 30 * smooth(MOUTH - 80, MOUTH + 120, sWadi), 95 + 60 * smooth(MOUTH - 80, MOUTH + 120, sWadi), dWadi) : 1;
      wall *= canyon;
      if (wall > 0) {
        const gully = 1 - 0.16 * smooth(0.35, 0.7, noise2(x / 55 + nGully(x, z) * 3, z / 55, seed + 17)) * smooth(0, 0.5, wall);
        const top = 96 + nTop(x, z) * 22;
        h += terrace(wall * gully, 3) * top + wall * 6;
        rock = Math.max(rock, smooth(0.02, 0.2, wall));
      }
      {
        const mx = x - MESA[0], mz = z - MESA[1], md0 = Math.hypot(mx * 0.72, mz * 1.15);
        if (md0 < 230) {
          const w = smooth(175, 70, md0 + fbm(x / 110, z / 110, 3, seed + 23) * 34);
          if (w > 0) {
            h += terrace(w, 2) * 78 + w * 4;
            rock = Math.max(rock, smooth(0.03, 0.25, w));
          }
        }
        for (const b of BUTTES) {
          const bd0 = Math.hypot(x - b[0], z - b[1]);
          if (bd0 > b[2] * 1.5) continue;
          const bw = smooth(b[2], b[2] * 0.3, bd0 + fbm(x / 40, z / 40, 3, seed + 29) * b[2] * 0.3);
          if (bw > 0) {
            h += terrace(bw, 2) * b[3] + bw * 3;
            rock = Math.max(rock, smooth(0.04, 0.3, bw));
          }
        }
      }
      const od0 = Math.hypot(x - OASIS[0], z - OASIS[1]), od = od0 < 420 ? od0 + fbm(x / 60, z / 60, 2, seed + 41) * 12 : od0;
      const oasis = smooth(340, 160, od);
      h = h * (1 - oasis * (1 - rock)) + 24.2 * oasis * (1 - rock);
      h -= smooth(96, 18, od) * 4.6;
      h += smooth(140, 104, od) * smooth(72, 104, od) * 0.7;
      const pd = Math.hypot(x - PLAYA[0], (z - PLAYA[1]) * 1.25) + nPlaya(x, z) * 70;
      const playa = smooth(330, 215, pd);
      h = h * (1 - playa) + (12.5 - 0.5 * smooth(260, 0, pd)) * playa;
      mud = playa;
      const hw = 15 + 9 * smooth(MOUTH, MOUTH + 600, sWadi) + noise2(sWadi / 90, 3.7, seed + 51) * 5;
      const bed = bedAt(sWadi);
      const inWadi = smooth(hw + 70, hw + 8, dWadi) * (1 - playa);
      const cut = bed + 3.3 * smooth(hw - 2, hw + 9, dWadi) + 0.25 * noise2(x / 14, z / 14, seed + 53) * smooth(hw - 2, hw + 4, dWadi);
      if (inWadi > 0) {
        const hc = Math.min(h, cut + (1 - inWadi) * 6);
        h = h * (1 - inWadi) + hc * inWadi;
      }
      const bedMask = smooth(hw + 6, hw - 4, dWadi) * (1 - playa);
      bed01[k] = playa >= 0.5 ? 2 : bedMask > 0.5 ? 1 : 0;
      gravel = Math.max(bedMask, smooth(0, 0.5, inWadi) * 0.45 * (1 - playa));
      rock *= 1 - bedMask;
      const flatRock = 1 - smooth(0.05, 0.5, rock);
      const keep = flatRock * (1 - playa) * (1 - smooth(hw + 90, hw + 20, dWadi)) * (1 - smooth(300, 185, od));
      const erg = smooth(-0.13, 0.16, nErg(x, z) + 0.07) * keep * smooth(150, 420, edge);
      const acr0 = -x * wz + z * wx;
      const warp = nWarp(x, z) * 210 + fbm(x / 120, z / 120, 2, seed + 65) * 24 + Math.sin(acr0 / 105 + nBend(x, z) * 7) * 26;
      const lambda = 178;
      const ph = (x * wx + z * wz + warp) / lambda, saw = ph - Math.floor(ph);
      const profile = saw < 0.75 ? Math.pow(saw / 0.75, 1.35) : (1 - saw) / 0.25;
      const acr = acr0 / 300;
      const life = smooth(-0.35, 0.45, noise2(acr + Math.floor(ph) * 7.31, Math.floor(ph) * 3.17, seed + 67) + nLife(x, z) * 0.8);
      let sand = erg * (0.9 + profile * (4 + 17 * life));
      const ph2 = (x * wx + z * wz + warp * 0.6 + fbm(x / 70, z / 70, 2, seed + 71) * 16) / 46, saw2 = ph2 - Math.floor(ph2);
      sand += erg * (saw2 < 0.72 ? saw2 / 0.72 : (1 - saw2) / 0.28) * 1.5 * smooth(0, 0.5, profile) * (1 - smooth(0.8, 1, profile));
      {
        const sx = x - STAR[0], sz = z - STAR[1], sd = Math.hypot(sx, sz), th = Math.atan2(sz, sx);
        const arms = 1 - 0.34 * Math.cos(3 * th + 0.7 + sd / 260) - 0.08 * Math.cos(5 * th);
        const upw = Math.max(0, -(sx * wx + sz * wz) / Math.max(sd, 1));
        const star = Math.max(0, 1 - sd * arms / (205 * (1 + 1.6 * upw * upw)));
        sand = Math.max(sand, keep * 62 * Math.pow(star, 1.15) + sand * (1 - star));
      }
      sand = Math.max(sand, keep * (0.25 + 0.3 * Math.max(0, fbm(x / 95, z / 95, 3, seed + 73) + 0.3)));
      sand += smooth(0, 0.25, rock) * smooth(0.6, 0.25, rock) * 2.2;
      sand = sand * (1 - bedMask * 0.93) * (1 - playa) + smooth(1, 0.55, playa) * playa * 0.2;
      sand *= 1 - smooth(75, 40, od) * 0.8;
      if (rock > 0.5) sand *= smooth(0.95, 0.5, rock) * 0.5;
      const patch = fbm(x / 34, z / 34, 3, seed + 81);
      const lush = smooth(270, 120, od) * smooth(48, 64, od);
      const grass = lush * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      const scrub = smooth(hw - 3, hw + 6, dWadi) * smooth(hw + 60, hw + 16, dWadi) * smooth(0.02, 0.32, patch + 0.12) * (1 - playa) * (sWadi > MOUTH - 150 ? 1 : 0) * 0.7;
      const tufts = smooth(0.26, 0.42, fbm(x / 21, z / 21, 2, seed + 83)) * smooth(1.2, 0.35, sand) * flatRock * (1 - playa) * 0.28;
      const palms = smooth(52, 68, od) * smooth(250, 120, od) * smooth(-0.22, 0.14, fbm(x / 48, z / 48, 2, seed + 85) + 0.08) + smooth(hw + 40, hw + 10, dWadi) * smooth(hw - 2, hw + 8, dWadi) * smooth(MOUTH + 760, MOUTH + 260, sWadi) * smooth(MOUTH - 120, MOUTH + 20, sWadi) * smooth(-0.1, 0.3, patch) * 0.8;
      const thorn = (smooth(hw + 170, hw + 50, dWadi) * smooth(hw + 6, hw + 24, dWadi) * (sWadi > MOUTH - 100 ? 0.7 : 0) + smooth(600, 320, od) * smooth(170, 250, od) * 0.65) * smooth(0, 0.34, nThorn(x, z) + 0.12) * smooth(1.6, 0.6, sand) * flatRock * (1 - playa);
      const aloe = smooth(0.18, 0.4, fbm(x / 26, z / 26, 2, seed + 89)) * Math.min(1, smooth(0.02, 0.2, rock) * smooth(0.6, 0.3, rock) + gravel * 0.5 + 0.22 * smooth(0.8, 0.3, sand) * flatRock) * (1 - playa) * (1 - bedMask);
      const reed = smooth(104, 86, od) * smooth(56, 70, od) * (0.5 + 0.5 * smooth(-0.3, 0.2, patch));
      const fuel = Math.min(1, Math.max(grass * 0.9, scrub, tufts, aloe * 0.3, reed * 0.5)) * (1 - smooth(0.3, 0.6, rock));
      let water = 0;
      if (od < 110 && h < meta3.poolLevel) water = meta3.poolLevel - h;
      const wetHere = water > 0 ? 1 : 0.8 * smooth(2.5, 0.3, h - meta3.poolLevel) * smooth(200, 100, od);
      damp[k] = Math.round(255 * wetHere);
      ground[k] = h;
      layers[k * 4] = Math.max(0, sand);
      layers[k * 4 + 3] = water;
      soil[k * 4] = water > 0 ? 0 : fuel;
      soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(palms, thorn * 0.55));
      const dry = water > 0 || rock > 0.4 ? 0 : 1;
      veg[k * 6] = Math.round(255 * Math.min(1, palms) * dry);
      veg[k * 6 + 1] = Math.round(255 * Math.min(1, scrub * 1.4) * dry);
      veg[k * 6 + 2] = Math.round(255 * Math.min(1, Math.max(grass * 0.9, tufts * 0.09)) * dry);
      veg[k * 6 + 3] = Math.round(255 * Math.min(1, thorn) * dry);
      veg[k * 6 + 4] = Math.round(255 * Math.min(1, aloe) * dry);
      veg[k * 6 + 5] = Math.round(255 * Math.min(1, reed) * (water > 0.45 || rock > 0.4 ? 0 : 1));
      paint[k * 4] = Math.round(255 * rock);
      paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 2] = Math.round(255 * mud);
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, lush * (0.6 + 0.4 * smooth(-0.2, 0.4, patch)) + palms * 0.5));
    }
  }
  settle(n, cell, ground, layers, 0, 0.6);
  drain(n, cell, ground, layers, null, bed01);
  if (info) info.beds = { wadi: bed01 };
  const sources = [{ x: OASIS[0], z: OASIS[1], rate: 0.035, radius: 14, level: meta3.poolLevel }];
  const plants = scatter(n, size, [
    { name: "palm", spacing: 7, of: (k) => veg[k * 6] / 255 * 0.85, size: [0.6, 1.4], seed: seed + 101 },
    { name: "thorn", spacing: 15, of: (k) => veg[k * 6 + 3] / 255 * 0.8, size: [0.7, 1.35], seed: seed + 107 },
    { name: "scrub", spacing: 3.4, of: (k) => veg[k * 6 + 1] / 255, size: [0.7, 1.6], seed: seed + 103 },
    { name: "aloe", spacing: 3.6, of: (k) => veg[k * 6 + 4] / 255 * 0.8, size: [0.7, 1.7], seed: seed + 109 },
    { name: "reed", spacing: 1.25, of: (k) => veg[k * 6 + 5] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: "grass", spacing: 1.25, of: (k) => veg[k * 6 + 2] / 255, size: [0.75, 1.5], seed: seed + 105 }
  ]);
  return { ground, layers, soil, paint, sources, plants, damp };
}
meta3.poolLevel = 22.9;

// src/world/places/snow.js
var snow_exports = {};
__export(snow_exports, {
  VALLEY: () => VALLEY,
  generate: () => generate4,
  meta: () => meta4
});
var meta4 = {
  id: "snow",
  name: "Snow mountain",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  start: [1404, 1716],
  startYaw: 0.72,
  // on the moraine below the lake (on the bank of the frozen creek), looking up the valley to the peak
  wind: [4.5, 1],
  // prevailing wind, m/s (x, z): from the west. Under the 5 m/s that moves loose snow on the
  // flat but for the gusts, so that it smokes off the ridges and windward slopes, where the air
  // speeds up, while the valley floor lies still
  airTemp: 5,
  snowLine: 70,
  // +5 degrees at height nought, freezing from 70 m up
  look: "snow",
  lakeLevel: 121,
  // a cold bright afternoon: the sun in the west-south-west, the valley floor in light, long blue shadows
  sky: {
    sunDir: [-0.7, 0.5, 0.42],
    sunColor: [1, 0.9, 0.78, 2.3],
    skyTop: [0.1, 0.27, 0.62],
    skyMid: [0.5, 0.68, 0.88],
    skyHorizon: [0.92, 0.8, 0.74],
    fog: [0.8, 0.86, 0.94, 22e-5],
    hazeHeight: 320,
    hazeFloor: 30,
    exposure: 0.42,
    leaf: [0.1, 0.17, 0.1, 0.15],
    dust: [0.94, 0.96, 1]
  },
  weather: { cloudiness: 0.5, humidity: 0.8, gust: 0.35, shed: 0 },
  // the colours of the bare land here (see the palette in the frame's numbers): granite, scree, cold turf
  palette: {
    rockDark: [0.2, 0.21, 0.23],
    rockLight: [0.42, 0.43, 0.45],
    rockPale: [0.58, 0.58, 0.58],
    banding: 0.25,
    earthDark: [0.17, 0.15, 0.12],
    earthLight: [0.3, 0.27, 0.22],
    sandDark: [0.42, 0.38, 0.32],
    sandLight: [0.58, 0.54, 0.46],
    gravelDark: [0.26, 0.26, 0.27],
    gravelLight: [0.44, 0.44, 0.45],
    turfDry: [0.36, 0.33, 0.18],
    turfGreen: [0.14, 0.22, 0.09]
  },
  // none grow here by themselves; these are what the bloom power brings up: alpine flowers (gentian blue, white,
  // alpenrose pink), and short mountain grass
  flowers: { colors: [[0.16, 0.3, 0.92], [0.97, 0.97, 0.95], [0.92, 0.36, 0.56]], centre: [0.9, 0.74, 0.2], stem: [0.16, 0.3, 0.12], cup: 0.45, head: 0.08, height: 0.28 },
  grass: { green: [0.14, 0.28, 0.08], dry: [0.46, 0.44, 0.22] }
};
var VALLEY = [[2420, 560], [2160, 800], [1900, 1080], [1660, 1340], [1500, 1560], [1340, 1790], [1150, 2060], [930, 2330], [700, 2600], [440, 2860], [150, 3110]];
var LAKE = [1560, 1470];
var PEAK = [2620, 420];
function generate4(n, size, seed, progress, info) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);
  const soil = new Float32Array(n * n * 4);
  const paint = new Uint8Array(n * n * 4);
  const ice = new Float32Array(n * n);
  const veg = new Uint8Array(n * n * 3);
  const damp = new Uint8Array(n * n);
  const wl = Math.hypot(meta4.wind[0], meta4.wind[1]), wx = meta4.wind[0] / wl, wz = meta4.wind[1] / wl;
  const lapse = meta4.airTemp / meta4.snowLine;
  const vs = curve(VALLEY), vlen = vs[vs.length - 1];
  const cn = 257, cstep = size / (cn - 1), [vd, va] = nearLine(vs, size, cn);
  const coarse = (a, x, z) => {
    const fx = Math.min(cn - 1.001, Math.max(0, x / cstep)), fz = Math.min(cn - 1.001, Math.max(0, z / cstep)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * cn + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + cn] - a[k] + (a[k + cn + 1] - a[k + cn] - a[k + 1] + a[k]) * u) * v;
  };
  const slow = (scale, octaves, sd, rid) => {
    const a = new Float32Array(cn * cn);
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) a[j * cn + i] = rid ? ridged(i * cstep / scale, j * cstep / scale, octaves, sd) : fbm(i * cstep / scale, j * cstep / scale, octaves, sd);
    return (x, z) => coarse(a, x, z);
  };
  const nRidge = slow(900, 5, seed + 3, true), nBig = slow(1100, 3, seed + 5), nWide = slow(300, 3, seed + 7);
  let sLake = 0;
  {
    let best = 1e9;
    for (let k = 0; k < vs.length; k += 3) {
      const d = Math.hypot(vs[k] - LAKE[0], vs[k + 1] - LAKE[1]);
      if (d < best) {
        best = d;
        sLake = vs[k + 2];
      }
    }
  }
  const floorAt = (s) => {
    const head = 250 - (250 - 124) * smooth(0, sLake - 150, s);
    const below = 113 - (113 - 18) * smooth(sLake + 190, vlen - 250, s);
    return s < sLake + 150 ? head : below + (124 - 113) * (1 - smooth(sLake + 150, sLake + 230, s));
  };
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n * 0.6);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const d = coarse(vd, x, z), s = coarse(va, x, z);
      const fl = floorAt(s);
      const half = 150 + 60 * smooth(0, vlen * 0.5, s) + nWide(x, z) * 45;
      const t = Math.max(0, d - half * 0.5) / 900;
      const wall = 300 * (1 - Math.exp(-t * 1.8)) + 60 * t;
      const pk = Math.hypot(x - PEAK[0], z - PEAK[1]);
      const horn = 170 * Math.pow(Math.max(0, 1 - pk / 900), 1.6) + 60 * Math.max(0, 1 - pk / 260);
      const rough = (nRidge(x, z) * 330 + nBig(x, z) * 90) * smooth(0.04, 0.5, t) + fbm(x / 110, z / 110, 4, seed + 9) * 16 * smooth(0, 0.4, t) + fbm(x / 34, z / 34, 3, seed + 11) * 3.5 * smooth(0.02, 0.3, t);
      let h = fl + wall + horn * smooth(0, 0.5, t) + rough;
      if (h > fl) h = fl + 700 * (1 - Math.exp(-(h - fl) / 700));
      h += fbm(x / 60, z / 60, 3, seed + 13) * 2.2 * (1 - smooth(0, 0.2, t));
      const mo = Math.abs(s - (sLake + 150));
      h += 11 * smooth(70, 0, mo) * (1 - smooth(0, 0.5, t)) * (1 - 0.75 * smooth(26, 8, d));
      const ld = Math.hypot((x - LAKE[0]) * 0.8, (z - LAKE[1]) * 1.15) + fbm(x / 90, z / 90, 3, seed + 15) * 30;
      h -= smooth(175, 50, ld) * 7.5 * (1 - smooth(0, 0.25, t));
      ground[k] = h;
    }
  }
  const sBed = sLake + 160;
  const bed = carve(n, cell, ground, vs, { from: sBed, half: 3, bank: 6, depth: 1.2, side: 0.3, fall: 2e-3 });
  const bedOf = new Int32Array(n * n).fill(-1);
  for (let c = 0; c < bed.cells.length; c++) bedOf[bed.cells[c]] = c;
  let sSpring = vlen, sx = 0, sz = 0;
  for (let k = 0; k < vs.length; k += 3) if (vs[k + 2] > sBed && floorAt(vs[k + 2]) <= 55) {
    sSpring = vs[k + 2];
    sx = vs[k];
    sz = vs[k + 1];
    break;
  }
  const expo = new Float32Array(cn * cn);
  {
    const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, z / cell | 0)) * n + Math.min(n - 1, Math.max(0, x / cell | 0))];
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
      const x = i * cstep, z = j * cstep, h0 = gAt(x, z), up = (f) => gAt(x - wx * cstep * f, z - wz * cstep * f);
      const rise = (gAt(x + wx * cstep * 1.5, z + wz * cstep * 1.5) - up(1.5)) / (3 * cstep);
      const shade = Math.max((up(1.5) - h0) / (1.5 * cstep), (up(4) - h0) / (4 * cstep), (up(9) - h0) / (9 * cstep)) - 0.1;
      expo[j * cn + i] = Math.min(1.7, Math.max(0.45, 1 + 2 * rise)) * (1 - 0.88 * Math.min(1, Math.max(0, shade * 3.5)));
    }
  }
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(0.6 + j / n * 0.4);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const iL = Math.max(0, i - 1), iR = Math.min(n - 1, i + 1), jD = Math.max(0, j - 1), jU = Math.min(n - 1, j + 1);
      const gx = (ground[j * n + iR] - ground[j * n + iL]) / ((iR - iL) * cell), gz = (ground[jU * n + i] - ground[jD * n + i]) / ((jU - jD) * cell);
      const slope = Math.hypot(gx, gz);
      let h = ground[k];
      const d = coarse(vd, x, z), s = coarse(va, x, z);
      const b = bedOf[k], sd = b >= 0 ? bed.dist[b] : 1e9, above = b >= 0 ? h - bed.level[b] : 1e9, sAlong = b >= 0 ? bed.along[b] : 0;
      let iceHere = 0;
      if (h < meta4.lakeLevel && s > sLake - 330 && s < sLake + 112 && d < 330) {
        const depth = meta4.lakeLevel - h;
        iceHere = Math.min(depth, 0.4 + 1.1 * smooth(0.5, 3, depth) * smooth(sLake + 100, sLake - 100, s));
        h = meta4.lakeLevel - iceHere;
      }
      if (b >= 0 && sAlong < sSpring) iceHere = Math.max(iceHere, 0.3 * smooth(4, 1.5, sd) * smooth(66, 76, h) * smooth(sBed, sBed + 30, sAlong));
      const cold = smooth(meta4.snowLine - 22, meta4.snowLine + 26, h + noise2(x / 70, z / 70, seed + 21) * 12);
      const lee = Math.max(0, -(gx * wx + gz * wz));
      const holds = smooth(0.95, 0.5, slope);
      let snow = cold * holds * (0.7 + 1.5 * smooth(90, 330, h) + 2.6 * smooth(0.12, 0.5, lee) * smooth(150, 260, h) + fbm(x / 45, z / 45, 3, seed + 23) * 0.5);
      snow += cold * smooth(0.75, 0.55, slope) * smooth(0.55, 0.75, slope) * 0;
      const ex = coarse(expo, x, z);
      snow *= (0.35 + 0.65 * smooth(7, 5, ex * wl)) * (1 + 0.35 * smooth(0.8, 0.4, ex));
      snow *= smooth(3, 10, sd) * smooth(0, 150, Math.min(size - x, size - z));
      if (iceHere > 0 && sd > 6) snow = 0.06 + 0.1 * Math.max(0, noise2(x / 25, z / 25, seed + 25));
      else if (iceHere > 0) snow = 0;
      snow = Math.max(0, snow);
      const rock = Math.max(smooth(0.75, 1.15, slope), smooth(0.5, 0.9, slope) * smooth(0.2, 0.6, fbm(x / 38, z / 38, 3, seed + 27) + 0.3));
      const scree = smooth(0.38, 0.62, slope) * (1 - rock) + smooth(10, 3, sd) * 0.9;
      const low = 1 - smooth(meta4.snowLine - 30, meta4.snowLine + 5, h);
      const patch = fbm(x / 40, z / 40, 3, seed + 31);
      const green = low * smooth(0.5, 0.2, slope) * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      const clear = Math.min(smooth(8, 22, d + (s > sLake + 150 ? 0 : 100)), smooth(6, 14, sd));
      const treeBand = smooth(16, 30, h) * smooth(205, 135, h);
      const pines = treeBand * smooth(0.66, 0.36, slope) * smooth(-0.24, 0.1, fbm(x / 85, z / 85, 3, seed + 33) + 0.05) * (iceHere > 0 ? 0 : 1) * clear;
      const grass = green * clear;
      const shrub = smooth(20, 40, h) * smooth(250, 190, h) * smooth(0.6, 0.3, slope) * smooth(0.1, 0.34, fbm(x / 30, z / 30, 2, seed + 35) + 0.1) * (iceHere > 0 ? 0 : 1) * clear;
      const warm = smooth(-0.5, 0.5, meta4.airTemp - lapse * h);
      const lakeSide = d < 330 && s > sLake - 330 && s < sLake + 150 ? 1 : 0;
      const wet = Math.max(
        low * 0.3,
        (sAlong >= sSpring ? 0.85 : 0.45) * smooth(2.5, 0.3, above) * smooth(30, 8, sd),
        0.6 * (iceHere > 0 && sd > 6 ? 1 : smooth(1.5, 0.2, h - meta4.lakeLevel) * lakeSide)
      ) * (0.5 + 0.5 * warm);
      ground[k] = h;
      layers[k * 4 + 1] = snow;
      ice[k] = iceHere;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = Math.min(1, grass * 0.8 + pines * 0.5 + shrub * 0.5) * (snow > 0.3 ? 0.4 : 1) * (iceHere > 0 ? 0 : 1);
      soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = Math.min(1, pines);
      veg[k * 3] = Math.round(255 * Math.min(1, pines) * (rock > 0.4 ? 0 : 1));
      veg[k * 3 + 1] = Math.round(255 * Math.min(1, grass) * (rock > 0.4 || snow > 0.25 ? 0 : 1));
      veg[k * 3 + 2] = Math.round(255 * Math.min(1, shrub) * (rock > 0.4 ? 0 : 1));
      paint[k * 4] = Math.round(255 * rock);
      paint[k * 4 + 1] = Math.round(255 * Math.min(1, scree));
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, green));
    }
  }
  settle(n, cell, ground, layers, 1, 0.78);
  const mark = new Uint8Array(n * n);
  for (let c = 0; c < bed.cells.length; c++) {
    if (bed.dist[c] > 3) continue;
    const k = bed.cells[c], i = k % n, j = (k - i) / n;
    mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 2 : 1;
  }
  drain(n, cell, ground, layers, ice, mark);
  if (info) info.beds = { stream: mark };
  for (let c = 0; c < bed.cells.length; c++) if (mark[bed.cells[c]] === 1 && bed.along[c] >= sSpring) layers[bed.cells[c] * 4 + 3] = 0.08;
  const plants = scatter(n, size, [
    { name: "pine", spacing: 5.2, of: (k) => veg[k * 3] / 255 * 0.9, size: [0.4, 1.5], seed: seed + 101 },
    { name: "shrub", spacing: 3.3, of: (k) => veg[k * 3 + 2] / 255 * 0.8, size: [0.6, 1.5], seed: seed + 107 },
    { name: "grass", spacing: 1.5, of: (k) => veg[k * 3 + 1] / 255 * 0.8, size: [0.7, 1.3], seed: seed + 105 }
  ]);
  const sources = [{ x: sx, z: sz, rate: 0.03, radius: 6 }];
  return { ground, layers, soil, paint, ice, sources, plants, damp };
}

// src/world/places/prairie.js
var prairie_exports = {};
__export(prairie_exports, {
  CREEK: () => CREEK,
  generate: () => generate5,
  meta: () => meta5
});
var meta5 = {
  id: "prairie",
  name: "Prairie",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  start: [1536, 1560],
  startYaw: 0.785,
  // on a low hill, looking north-east over the flowers to the sunflowers
  wind: [5.4, 1.4],
  // a steady wind from the west, m/s: the grass waves in it; under what tears petals off (9)
  // or lifts a dandelion's down (8)
  airTemp: 24,
  snowLine: 6e3,
  look: "prairie",
  // a late summer afternoon: the sun low in the west, to the left of the opening view, so the swells of the land
  // and the waves in the grass are drawn by light and shade; a deep blue sky, warm haze along the horizon
  sky: {
    sunDir: [-0.78, 0.34, 0.12],
    sunColor: [1, 0.8, 0.56, 2.6],
    skyTop: [0.09, 0.27, 0.66],
    skyMid: [0.46, 0.63, 0.86],
    skyHorizon: [0.96, 0.84, 0.68],
    fog: [0.86, 0.8, 0.7, 14e-5],
    hazeHeight: 260,
    hazeFloor: 20,
    exposure: 0.45,
    leaf: [0.55, 0.5, 0.22, 0.25],
    dust: [0.74, 0.68, 0.52]
  },
  // leaf: what a storm tears loose here is dry grass
  weather: { cloudiness: 0.42, humidity: 0.55, gust: 0.6, shed: 0 },
  palette: {
    rockDark: [0.33, 0.3, 0.26],
    rockLight: [0.56, 0.52, 0.45],
    rockPale: [0.7, 0.66, 0.58],
    banding: 0.45,
    // (weathered limestone, warm grey)
    earthDark: [0.2, 0.15, 0.1],
    earthLight: [0.34, 0.26, 0.17],
    sandDark: [0.55, 0.47, 0.33],
    sandLight: [0.72, 0.64, 0.46],
    gravelDark: [0.3, 0.28, 0.24],
    gravelLight: [0.46, 0.43, 0.37],
    turfDry: [0.56, 0.47, 0.2],
    turfGreen: [0.15, 0.3, 0.07]
  },
  // the small flowers: bluebonnet blue, paintbrush red, coreopsis yellow; open heads standing as high as the short grass round them
  // (small and not too bright: from a little way off a meadow is grass with a tint of colour over it, not confetti)
  flowers: { colors: [[0.3, 0.38, 0.8], [0.86, 0.34, 0.16], [0.95, 0.78, 0.22]], centre: [0.3, 0.16, 0.05], stem: [0.17, 0.35, 0.1], cup: 0.25, head: 0.075, height: 0.55 },
  // the tall grass: where it is green, and where it is dry (and its tips)
  grass: { green: [0.1, 0.3, 0.05], dry: [0.52, 0.47, 0.24] }
  // (a deep green in the swales, gold on the crests)
};
var GIANTS2 = [
  { kind: 3, x: 1642, z: 1454, r: 66 },
  { kind: 1, x: 1830, z: 1700, r: 62 },
  { kind: 2, x: 1290, z: 1300, r: 60 },
  { kind: 3, x: 2360, z: 2250, r: 74 },
  { kind: 1, x: 900, z: 1900, r: 70 },
  { kind: 2, x: 2250, z: 900, r: 66 }
];
var PONDS = [[1480, 1900, 44], [820, 1050, 60], [2620, 1560, 55]];
var KNOLLS = [[1150, 1650, 60, 14], [2080, 1180, 80, 22], [1700, 2350, 70, 18], [2500, 620, 90, 26], [560, 560, 80, 24], [700, 2500, 80, 20]];
var CREEK = [
  [820, 1050],
  [930, 1045],
  [1040, 1030],
  [1130, 1035],
  [1210, 1070],
  [1290, 1130],
  [1360, 1200],
  [1400, 1280],
  [1395, 1380],
  [1370, 1480],
  [1360, 1580],
  [1365, 1680],
  [1415, 1735],
  [1460, 1800],
  [1480, 1900],
  [1470, 1975],
  [1420, 2050],
  [1390, 2140],
  [1385, 2230],
  [1350, 2320],
  [1310, 2420],
  [1300, 2560],
  [1295, 2700],
  [1285, 2840],
  [1265, 2960],
  [1250, 3120]
];
function generate5(n, size, seed, progress, info) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);
  const soil = new Float32Array(n * n * 4);
  const paint = new Uint8Array(n * n * 4);
  const veg = new Uint8Array(n * n * 4);
  const bloom = new Uint8Array(n * n);
  const bloomKind = new Uint8Array(n * n);
  const tall = new Uint8Array(n * n);
  const damp = new Uint8Array(n * n);
  const cn = 257, cstep = size / (cn - 1);
  const coarse = (a, x, z) => {
    const fx = Math.min(cn - 1.001, Math.max(0, x / cstep)), fz = Math.min(cn - 1.001, Math.max(0, z / cstep)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * cn + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + cn] - a[k] + (a[k + cn + 1] - a[k + cn] - a[k + 1] + a[k]) * u) * v;
  };
  const slow = (scale, octaves, sd) => {
    const a = new Float32Array(cn * cn);
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) a[j * cn + i] = fbm(i * cstep / scale, j * cstep / scale, octaves, sd);
    return (x, z) => coarse(a, x, z);
  };
  const nBig = slow(850, 3, seed + 3), nMid = slow(240, 3, seed + 5), nSwell = slow(110, 2, seed + 17), nBloom = slow(190, 3, seed + 93), nTree = slow(260, 2, seed + 87), nTall = slow(170, 3, seed + 41);
  const roll = (x, z) => 42 + nBig(x, z) * 32 + nMid(x, z) * 16 + nSwell(x, z) * 4.5 + 9 * smooth(300, 0, Math.hypot(x - meta5.start[0], z - meta5.start[1]));
  const ponds = PONDS.map((p) => ({ x: p[0], z: p[1], r: p[2], level: roll(p[0], p[1]) - 1.6 }));
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      let h = roll(x, z) + fbm(x / 60, z / 60, 3, seed + 7) * 1.2;
      let rock = 0, gravel = 0, water = 0, wetNear = 0, shore = 0, pondLevel = -Infinity;
      for (const b of KNOLLS) {
        const d = Math.hypot(x - b[0], z - b[1]);
        if (d < b[2] * 1.5) {
          const w = smooth(b[2] * 1.25, b[2] * 0.25, d + fbm(x / 22, z / 22, 3, seed + 11) * b[2] * 0.3);
          if (w > 0) {
            const st = Math.floor(w * 3) / 3 + smooth(0.55, 1, w * 3 % 1) / 3;
            h += (w * 0.45 + st * 0.55) * b[3];
            const ledge = smooth(0.3, 0.75, w * 3 % 1) * smooth(0.05, 0.25, w);
            const patchy = smooth(0.02, 0.22, fbm(x / 13, z / 13, 3, seed + 23) + (w - 0.55) * 0.35);
            rock = Math.max(rock, smooth(0.1, 0.34, w) * Math.max(patchy, ledge * 0.85));
          }
        }
      }
      for (const p of ponds) {
        const d = Math.hypot(x - p.x, z - p.z) + fbm(x / 34, z / 34, 2, seed + 13) * p.r * 0.22;
        if (d < p.r * 2.4) {
          const lvl = smooth(p.r * 2.4, p.r * 1.15, d);
          h = h * (1 - lvl) + (p.level + 0.5) * lvl;
          h -= smooth(p.r * 1.05, p.r * 0.2, d) * 3.4;
          if (d < p.r * 1.3 && h < p.level) water = p.level - h;
          wetNear = Math.max(wetNear, smooth(p.r * 2.6, p.r * 1.1, d));
          shore = Math.max(shore, smooth(p.r * 1.45, p.r * 1.1, d) * smooth(p.r * 0.8, p.r * 1.02, d));
          gravel = Math.max(gravel, smooth(p.r * 1.22, p.r * 1.04, d) * 0.7);
          pondLevel = p.level;
        }
      }
      const open = (1 - smooth(0.2, 0.5, rock)) * (water > 0 ? 0 : 1);
      const patch = fbm(x / 34, z / 34, 3, seed + 81);
      const gf = open < 0.5 || wetNear > 0.6 ? null : giantField(GIANTS2, x, z, patch);
      const giant = gf ? gf[1] : 0, off = gf ? 1 - gf[2] : 1;
      const drift = smooth(-0.1, 0.22, fbm(x / 58, z / 58, 3, seed + 91));
      const dStart = Math.hypot(x - meta5.start[0], z - meta5.start[1]);
      const bloomHere = Math.min(1, Math.max(smooth(0.08, 0.36, nBloom(x, z)) * (0.3 + 0.9 * drift), smooth(190, 70, dStart) * (0.55 + 0.6 * drift))) * open * off * (1 - shore);
      let grass = (0.52 + 0.48 * smooth(-0.25, 0.3, nTall(x, z))) * (0.85 + 0.15 * smooth(-0.3, 0.3, patch));
      grass *= 1 - 0.62 * Math.min(1, bloomHere * 1.4);
      grass = grass * (1 - giant) + 0.1 * giant;
      grass *= open * (1 - 0.7 * shore) * (1 - 0.55 * smooth(0.02, 0.2, rock));
      const thorn = Math.max(smooth(0.04, 0.34, nTree(x, z)) * 0.8, wetNear * smooth(0.95, 0.5, wetNear) * 2.2 * smooth(-0.2, 0.2, patch)) * open * off;
      const reed = shore * (0.5 + 0.5 * smooth(-0.3, 0.2, patch)) * (water > 0.5 ? 0 : 1);
      const about = smooth(0, 0.12, rock) * smooth(0.6, 0.25, rock);
      const shrub = about * smooth(0, 0.3, patch + 0.1) * off, scrub = about * smooth(0.1, -0.2, patch) * off;
      const wet = water > 0 ? 1 : Math.max(0.05, 0.75 * smooth(1.2, 0.15, h - pondLevel), 0.45 * smooth(0.05, 0.35, -nMid(x, z)));
      ground[k] = h;
      layers[k * 4] = shore * 0.12 * (1 - gravel);
      layers[k * 4 + 2] = water > 0 ? 0 : grass * 3e-3 * (1 - smooth(0.25, 0.6, grass));
      layers[k * 4 + 3] = water;
      damp[k] = Math.round(255 * wet);
      soil[k * 4] = water > 0 ? 0 : Math.min(1, Math.max(grass * 0.85, bloomHere * 0.45, giant * 0.55, reed * 0.5, shrub * 0.5, scrub * 0.6));
      soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, thorn * 0.55);
      veg[k * 4] = Math.round(255 * Math.min(1, thorn));
      veg[k * 4 + 1] = Math.round(255 * Math.min(1, reed));
      veg[k * 4 + 2] = Math.round(255 * Math.min(1, shrub));
      veg[k * 4 + 3] = Math.round(255 * Math.min(1, scrub));
      bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bloomHere));
      bloomKind[k] = giant > 0.02 ? gf[0] : 0;
      tall[k] = Math.round(255 * Math.min(1, Math.max(0, grass)));
      paint[k * 4] = Math.round(255 * rock);
      paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0.45 + 0.35 * smooth(-0.3, 0.3, nTall(x, z)) + wetNear * 0.3, giant * 0.95)));
    }
  }
  const cs = curve(CREEK), alongAt = ([x, z]) => {
    let best = 1e9, s = 0;
    for (let k = 0; k < cs.length; k += 3) {
      const d = Math.hypot(cs[k] - x, cs[k + 1] - z);
      if (d < best) {
        best = d;
        s = cs[k + 2];
      }
    }
    return s;
  };
  const lower = ponds[0], sLower = alongAt([lower.x, lower.z]), sOut = alongAt(CREEK[1]);
  const creek = carve(n, cell, ground, cs, {
    half: 2.2,
    bank: 2,
    depth: 0.8,
    side: 0.12,
    fall: 5e-4,
    water: (k) => layers[k * 4 + 3],
    atLeast: (s) => s < sLower ? lower.level : -Infinity
  });
  const mark = new Uint8Array(n * n);
  for (let c = 0; c < creek.cells.length; c++) {
    const k = creek.cells[c], d = creek.dist[c], i = k % n, j = (k - i) / n;
    if (layers[k * 4 + 3] > 0) {
      if (creek.along[c] > sOut) mark[k] = 2;
      continue;
    }
    const above = ground[k] - creek.level[c];
    const inBed = smooth(2.6, 1.6, d), bank = smooth(1.5, 2.5, d) * smooth(8, 4, d);
    if (d <= 2.5) mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 2 : 1;
    if (d < 2 && mark[k] === 1) layers[k * 4 + 3] = 0.06;
    const wet = Math.max(damp[k] / 255, 0.85 * smooth(1.5, 0.2, above) * smooth(25, 5, d), inBed);
    damp[k] = Math.round(255 * wet);
    soil[k * 4 + 2] = damp[k] / 255;
    tall[k] = Math.round(tall[k] * (1 - inBed));
    bloom[k] = Math.round(bloom[k] * smooth(2, 4, d));
    layers[k * 4] *= 1 - inBed;
    layers[k * 4 + 2] *= 1 - inBed;
    soil[k * 4] *= 1 - inBed;
    veg[k * 4] = Math.round(veg[k * 4] * smooth(4, 10, d));
    veg[k * 4 + 1] = Math.max(veg[k * 4 + 1], Math.round(255 * bank * 0.45 * smooth(-0.15, 0.25, fbm(i / 9, j / 9, 2, seed + 115))));
    paint[k * 4 + 1] = Math.max(paint[k * 4 + 1], Math.round(255 * 0.75 * inBed));
  }
  drain(n, cell, ground, layers, null, mark);
  if (info) info.beds = { creek: mark };
  const sources = ponds.map((p) => ({ x: p.x, z: p.z, rate: 0.03, radius: 12, level: p.level }));
  {
    let q = 0;
    while (q + 3 < cs.length && cs[q + 2] < sOut + 25) q += 3;
    sources.push({ x: cs[q], z: cs[q + 1], rate: 0.05, radius: 6 });
  }
  const plants = scatter(n, size, [
    { name: "thorn", spacing: 17, of: (k) => veg[k * 4] / 255 * 0.8, size: [0.8, 1.6], seed: seed + 107 },
    { name: "reed", spacing: 1.25, of: (k) => veg[k * 4 + 1] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: "shrub", spacing: 4, of: (k) => veg[k * 4 + 2] / 255 * 0.8, size: [0.7, 1.6], seed: seed + 109 },
    { name: "scrub", spacing: 3.6, of: (k) => veg[k * 4 + 3] / 255, size: [0.7, 1.5], seed: seed + 103 }
  ]);
  return { ground, layers, soil, paint, sources, plants, bloom, bloomKind, tall, damp };
}

// src/workers/mapgen.worker.js
var places = { test: test_exports, lab: lab_exports, desert: desert_exports, snow: snow_exports, prairie: prairie_exports };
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
    [out.ground.buffer, out.layers.buffer, out.soil.buffer, ...out.paint ? [out.paint.buffer] : [], ...out.plants ? [out.plants.data.buffer] : [], ...out.ice ? [out.ice.buffer] : [], ...out.bloom ? [out.bloom.buffer] : [], ...out.bloomKind ? [out.bloomKind.buffer] : [], ...out.tall ? [out.tall.buffer] : [], ...out.damp ? [out.damp.buffer] : []]
  );
};
