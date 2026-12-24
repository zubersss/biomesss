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
function generate(v, seed, progress) {
  const n = v.n, size = v.n * v.cell;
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
      const along2 = (bx + bz) * 0.7071;
      if (along2 > 60) h -= smooth(20, 5, ch) * 3.2 * smooth(60, 110, along2) * smooth(1400, 900, along2);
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
      const meadow2 = smooth(640, 380, gd) * smooth(2, 5, h) * (1 - dune);
      const grove = meadow2 * smooth(0, 0.25, fbm(x / 140, z / 140, 3, seed + 51) + 0.08) * smooth(520, 320, gd);
      const grass = Math.max(meadow2 * 0.75, smooth(3, 8, h) * smooth(150, 110, h) * (1 - dune) * 0.35 * (0.6 + 0.4 * noise2(x / 45, z / 45, seed + 53)));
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
function giantField(fields2, x, z, wobble) {
  for (const f of fields2) {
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
function generate2(v, seed, progress) {
  const n = v.n, size = v.n * v.cell;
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
    const along2 = (bx + bz) * 0.7071, across = Math.abs((bx - bz) * 0.7071);
    if (along2 > 38) h -= smooth(14, 4, across) * 2.6 * smooth(38, 70, along2) * smooth(330, 240, along2);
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
    const meadow2 = smooth(170, 110, gd) * smooth(1.5, 4, h);
    const grove = meadow2 * smooth(0, 0.25, fbm(x / 60, z / 60, 3, seed + 51) + 0.1);
    const pd = Math.hypot(x - 420, z - 640);
    h -= smooth(60, 20, pd) * 5 * (1 - dune);
    let water = Math.max(0, meta2.seaLevel - h);
    if (pd < 70 && h < 4.4) water = Math.max(water, 4.4 - h);
    ground[k] = h;
    layers[k * 4] = Math.max(0, sand);
    layers[k * 4 + 1] = Math.max(0, snow);
    layers[k * 4 + 2] = grove * 0.07;
    layers[k * 4 + 3] = water;
    soil[k * 4] = Math.max(meadow2 * 0.8, smooth(2, 5, h) * smooth(70, 50, h) * (1 - dune) * 0.3) * (snow > 0.05 ? 0 : 1);
    soil[k * 4 + 1] = mt * mt;
    soil[k * 4 + 2] = water > 0 ? 1 : 0;
    soil[k * 4 + 3] = grove;
    bloom[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * meadow2 * (0.35 + 0.65 * smooth(-0.2, 0.2, fbm(x / 40, z / 40, 3, seed + 61))));
    tall[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * 0.8 * smooth(0, 0.2, meadow2) * smooth(0.95, 0.6, meadow2));
    const gf = water > 0 || snow > 0.05 || meadow2 < 0.5 ? null : giantField(GIANTS, x, z, noise2(x / 20, z / 20, seed + 63));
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

// src/world/region.js
var WORLD = 21504;
var HOME = 9216;
var STEP = 384;
var view = (x0, z0, n, cell) => ({ x0, z0, n, cell, size: n * cell });
function hash22(ix, iy, seed) {
  let h = Math.imul(ix | 0, 668265261) ^ Math.imul(iy | 0, 374761393) ^ Math.imul(seed | 0, 2654435761);
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  return (h ^ h >>> 16) >>> 0;
}
var rand2 = (ix, iy, seed) => hash22(ix, iy, seed) / 4294967296;
function lattice(v, step, fn, channels = 1) {
  const st = Math.max(step, v.cell);
  const i0 = Math.floor(v.x0 / st) - 1, j0 = Math.floor(v.z0 / st) - 1;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 2 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 2 - j0;
  const a = new Float32Array(ni * nj * channels);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const r = fn((i0 + i) * st, (j0 + j) * st), o = (j * ni + i) * channels;
    if (channels === 1) a[o] = r;
    else for (let c = 0; c < channels; c++) a[o + c] = r[c];
  }
  return (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * channels + c, kx = k + channels, kz = k + ni * channels;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + channels] - a[kz] - a[kx] + a[k]) * u) * w;
  };
}
function features(v, spacing, seed, reach, make3) {
  const out = [];
  const i0 = Math.floor((v.x0 - reach) / spacing), i1 = Math.floor((v.x0 + v.n * v.cell + reach) / spacing);
  const j0 = Math.floor((v.z0 - reach) / spacing), j1 = Math.floor((v.z0 + v.n * v.cell + reach) / spacing);
  for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
    const rnd = (k) => rand2(gi, gj, seed + k * 7919);
    const f = make3((gi + 0.1 + 0.8 * rnd(0)) * spacing, (gj + 0.1 + 0.8 * rnd(1)) * spacing, rnd, gi, gj);
    if (f) out.push(f);
  }
  return out;
}
function nearEdge(x, z, width) {
  const d = Math.min(x, z, WORLD - x, WORLD - z);
  const t = Math.min(1, Math.max(0, 1 - d / width));
  return t * t * (3 - 2 * t);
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
    for (const q2 of nb) {
      if (q2 < 0 || seen[q2] || bed[q2] !== 1) continue;
      seen[q2] = 1;
      reached++;
      const t = top(q2);
      if (t < h) {
        ground[q2] += h - t;
        raised++;
        filled += (h - t) * cell * cell;
      }
      push(top(q2), q2);
    }
  }
  return { raised, filled, stranded: total - reached };
}

// src/world/scatter.js
var CHUNK = 96;
function scatter(v, kinds) {
  const { n, cell } = v, size = n * cell, perRow = Math.ceil(size / CHUNK);
  const all = [], out = [];
  let first = 0;
  for (const kind of kinds) {
    const buckets = /* @__PURE__ */ new Map(), sp = kind.spacing, sd = kind.seed;
    const gi0 = Math.floor(v.x0 / sp), gi1 = Math.ceil((v.x0 + size) / sp), gj0 = Math.floor(v.z0 / sp), gj1 = Math.ceil((v.z0 + size) / sp);
    for (let gj = gj0; gj < gj1; gj++) for (let gi = gi0; gi < gi1; gi++) {
      const x = (gi + rand2(gi, gj, sd)) * sp - v.x0, z = (gj + rand2(gi, gj, sd + 1)) * sp - v.z0;
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
      const d = kind.of(k);
      if (d <= 0 || rand2(gi, gj, sd + 2) > d) continue;
      const own = rand2(gi, gj, sd + 3);
      const sz = kind.size[0] + (kind.size[1] - kind.size[0]) * rand2(gi, gj, sd + 4) * (0.5 + 0.5 * d);
      const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
      let b = buckets.get(c);
      if (!b) {
        b = [];
        buckets.set(c, b);
      }
      b.push(x, z, sz, own);
      const sib = kind.siblings;
      if (sib && (sib.sparseMax === void 0 || d <= sib.sparseMax)) {
        const minD = sib.minOf !== void 0 ? sib.minOf : 0.02;
        for (let s = 0; s < sib.max; s++) {
          if (rand2(gi, gj, sd + 11 + s * 5) > sib.chance) continue;
          const r = sib.radius[0] + (sib.radius[1] - sib.radius[0]) * rand2(gi, gj, sd + 12 + s * 5);
          const ang = rand2(gi, gj, sd + 13 + s * 5) * Math.PI * 2;
          const sx = x + Math.cos(ang) * r, sz2 = z + Math.sin(ang) * r;
          if (sx < 0 || sz2 < 0 || sx >= size || sz2 >= size) continue;
          const sk = Math.min(n - 1, Math.floor(sz2 / cell)) * n + Math.min(n - 1, Math.floor(sx / cell));
          if (kind.of(sk) <= minD) continue;
          const sScale = sib.sizeScale[0] + (sib.sizeScale[1] - sib.sizeScale[0]) * rand2(gi, gj, sd + 14 + s * 5);
          const sOwn = rand2(gi, gj, sd + 15 + s * 5);
          const sc = Math.floor(sz2 / CHUNK) * perRow + Math.floor(sx / CHUNK);
          let sb = buckets.get(sc);
          if (!sb) {
            sb = [];
            buckets.set(sc, sb);
          }
          sb.push(sx, sz2, Math.max(kind.size[0] * 0.72, sz * sScale), sOwn);
        }
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b2) => a[0] - b2[0])) {
      chunks.push(first, b.length / 4, (c % perRow + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
      first += b.length / 4;
    }
    out.push({ name: kind.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds: out, chunk: CHUNK };
}
function cropPlants(pl, cell, di, dj, n) {
  const size = n * cell, ox = di * cell, oz = dj * cell, perRow = Math.ceil(size / CHUNK);
  const all = [], kinds = [];
  let first = 0;
  for (const kd of pl.kinds) {
    const buckets = /* @__PURE__ */ new Map(), ch = kd.chunks;
    for (let c = 0; c < ch.length; c += 4) {
      for (let p = ch[c]; p < ch[c] + ch[c + 1]; p++) {
        const x = pl.data[p * 4] - ox, z = pl.data[p * 4 + 1] - oz;
        if (x < 0 || z < 0 || x >= size || z >= size) continue;
        const b2 = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
        let b = buckets.get(b2);
        if (!b) {
          b = [];
          buckets.set(b2, b);
        }
        b.push(x, z, pl.data[p * 4 + 2], pl.data[p * 4 + 3]);
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b2) => a[0] - b2[0])) {
      chunks.push(first, b.length / 4, (c % perRow + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
      first += b.length / 4;
    }
    kinds.push({ name: kd.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds, chunk: CHUNK };
}

// src/world/places/desert-kit.js
var GX = new Float64Array([1, 1, -1, -1, 1.4142, -1.4142, 0, 0]);
var GY = new Float64Array([1, -1, 1, -1, 0, 0, 1.4142, -1.4142]);
function noise2F(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const sx0 = Math.imul(ix, 668265261), sx1 = Math.imul(ix + 1, 668265261), sy0 = Math.imul(iy, 374761393), sy1 = Math.imul(iy + 1, 374761393), ss = Math.imul(seed, 2654435761);
  let h = sx0 ^ sy0 ^ ss;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  h = (h ^ h >>> 16) & 7;
  const a = GX[h] * fx + GY[h] * fy;
  h = sx1 ^ sy0 ^ ss;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  h = (h ^ h >>> 16) & 7;
  const b = GX[h] * (fx - 1) + GY[h] * fy;
  h = sx0 ^ sy1 ^ ss;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  h = (h ^ h >>> 16) & 7;
  const c = GX[h] * fx + GY[h] * (fy - 1);
  h = sx1 ^ sy1 ^ ss;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  h = (h ^ h >>> 16) & 7;
  const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
function fbmF(x0, y0, octaves = 5, seed0 = 0) {
  let s = 0, amp = 0.5, f = 1;
  for (let o = 0; o < octaves; o++) {
    const x = x0 * f, y = y0 * f, seed = seed0 + o * 131;
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const sx0 = Math.imul(ix, 668265261), sx1 = Math.imul(ix + 1, 668265261), sy0 = Math.imul(iy, 374761393), sy1 = Math.imul(iy + 1, 374761393), ss = Math.imul(seed, 2654435761);
    let h = sx0 ^ sy0 ^ ss;
    h = Math.imul(h ^ h >>> 15, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    h = (h ^ h >>> 16) & 7;
    const a = GX[h] * fx + GY[h] * fy;
    h = sx1 ^ sy0 ^ ss;
    h = Math.imul(h ^ h >>> 15, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    h = (h ^ h >>> 16) & 7;
    const b = GX[h] * (fx - 1) + GY[h] * fy;
    h = sx0 ^ sy1 ^ ss;
    h = Math.imul(h ^ h >>> 15, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    h = (h ^ h >>> 16) & 7;
    const c = GX[h] * fx + GY[h] * (fy - 1);
    h = sx1 ^ sy1 ^ ss;
    h = Math.imul(h ^ h >>> 15, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    h = (h ^ h >>> 16) & 7;
    const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
    s += amp * ((a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071);
    f *= 2;
    amp *= 0.5;
  }
  return s;
}
function ridgedF(x0, y0, octaves = 5, seed0 = 0) {
  let s = 0, amp = 0.5, f = 1, wgt = 1;
  for (let o = 0; o < octaves; o++) {
    let nn = 1 - Math.abs(noise2F(x0 * f, y0 * f, seed0 + o * 197));
    nn *= nn;
    s += nn * amp * wgt;
    wgt = Math.min(1, Math.max(0, nn * 1.6));
    f *= 2;
    amp *= 0.5;
  }
  return s;
}
function terrace(w, steps) {
  const t = (w < 0 ? 0 : w > 0.9999 ? 0.9999 : w) * steps, f = Math.floor(t), r = t - f;
  let u = (r - 0.3) / 0.32;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  return (f + u * u * (3 - 2 * u) * 0.9 + r * 0.1) / steps;
}
function riser(w, steps) {
  const t = (w < 0 ? 0 : w > 0.9999 ? 0.9999 : w) * steps, r = t - Math.floor(t);
  let a = (r - 0.24) / 0.14, b = (0.7 - r) / 0.14;
  a = a < 0 ? 0 : a > 1 ? 1 : a;
  b = b < 0 ? 0 : b > 1 ? 1 : b;
  return w <= 0 || w >= 0.9999 ? 0 : Math.min(a, b);
}
var Grid = class {
  constructor(v, step, ch, fn, i0 = 0, j0 = 0, i1 = v.n, j1 = v.n) {
    const st = Math.max(step, v.cell);
    this.v = v;
    this.st = st;
    this.ch = ch;
    this.i0 = i0;
    this.i1 = i1;
    this.j0 = j0;
    this.j1 = j1;
    const gi0 = Math.floor((v.x0 + i0 * v.cell) / st) - 1, gj0 = Math.floor((v.z0 + j0 * v.cell) / st) - 1;
    const ni = Math.ceil((v.x0 + i1 * v.cell) / st) + 2 - gi0, nj = Math.ceil((v.z0 + j1 * v.cell) / st) + 2 - gj0;
    this.gi0 = gi0;
    this.gj0 = gj0;
    this.ni = ni;
    this.nj = nj;
    const a = this.a = new Float32Array(ni * nj * ch), tmp = new Float64Array(ch);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      fn((gi0 + i) * st, (gj0 + j) * st, tmp);
      const o = (j * ni + i) * ch;
      for (let c = 0; c < ch; c++) a[o + c] = tmp[c];
    }
    const m = i1 - i0;
    this.ix = new Int32Array(m);
    this.fx = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const f = (v.x0 + (i0 + i + 0.5) * v.cell) / st - gi0, q2 = Math.floor(f);
      this.ix[i] = q2;
      this.fx[i] = f - q2;
    }
    this.col = new Float32Array(ni * ch);
  }
  // (blended along z once for each node of the row, then along x for each cell; only cells ia..ib-1 if given)
  row(j, dst, ia = this.i0, ib = this.i1) {
    const { a, ch, ni, ix, fx, col } = this, f = (this.v.z0 + (j + 0.5) * this.v.cell) / this.st - this.gj0, jj = Math.floor(f), w = f - jj;
    const m0 = ia - this.i0, m1 = ib - this.i0;
    if (m1 <= m0) return;
    const na = ix[m0], nb = ix[m1 - 1] + 1, r0 = jj * ni * ch, r1 = r0 + ni * ch;
    for (let k = na * ch; k < (nb + 1) * ch; k++) {
      const p = a[r0 + k];
      col[k] = p + (a[r1 + k] - p) * w;
    }
    for (let i = m0; i < m1; i++) {
      const u = fx[i], k = ix[i] * ch, o = i * ch;
      for (let c = 0; c < ch; c++) {
        const p = col[k + c];
        dst[o + c] = p + (col[k + ch + c] - p) * u;
      }
    }
  }
  // the value at any world point inside the lattice (for single look-ups)
  at(x, z, c = 0) {
    const fxx = x / this.st - this.gi0, fz = z / this.st - this.gj0, i = Math.floor(fxx), j = Math.floor(fz), u = fxx - i, w = fz - j;
    const ch = this.ch, a = this.a, k0 = (j * this.ni + i) * ch + c, k1 = k0 + this.ni * ch;
    const top = a[k0] + (a[k0 + ch] - a[k0]) * u;
    return top + (a[k1] + (a[k1 + ch] - a[k1]) * u - top) * w;
  }
};
function scatterFast(v, kinds, dens) {
  const { n, cell } = v, size = n * cell, perRow = Math.ceil(size / CHUNK), B = 8, nb = Math.ceil(n / B), bs = B * cell;
  const all = [], out = [];
  let first = 0;
  const mask = new Uint8Array(nb * nb);
  for (let q2 = 0; q2 < kinds.length; q2++) {
    const kind = kinds[q2], sp = kind.spacing, sd = kind.seed;
    mask.fill(0);
    for (let j = 0; j < n; j++) {
      const rb = (j / B | 0) * nb;
      for (let i = 0; i < n; i++) if (dens(q2, j * n + i) > 0) mask[rb + (i / B | 0)] = 1;
    }
    const buckets = /* @__PURE__ */ new Map();
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      if (!mask[bj * nb + bi]) continue;
      const xa = v.x0 + bi * bs, za = v.z0 + bj * bs;
      const gi0 = Math.floor(xa / sp), gi1 = Math.floor((xa + bs) / sp), gj0 = Math.floor(za / sp), gj1 = Math.floor((za + bs) / sp);
      for (let gj = gj0; gj <= gj1; gj++) for (let gi = gi0; gi <= gi1; gi++) {
        const x = (gi + rand2(gi, gj, sd)) * sp - v.x0, z = (gj + rand2(gi, gj, sd + 1)) * sp - v.z0;
        if (x < bi * bs || z < bj * bs || x >= (bi + 1) * bs || z >= (bj + 1) * bs || x >= size || z >= size) continue;
        const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
        const d = dens(q2, k);
        if (d <= 0 || rand2(gi, gj, sd + 2) > d) continue;
        const own = rand2(gi, gj, sd + 3);
        const sz = kind.size[0] + (kind.size[1] - kind.size[0]) * rand2(gi, gj, sd + 4) * (0.5 + 0.5 * d);
        const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
        let b = buckets.get(c);
        if (!b) {
          b = [];
          buckets.set(c, b);
        }
        b.push(x, z, sz, own);
        const sib = kind.siblings;
        if (sib && (sib.sparseMax === void 0 || d <= sib.sparseMax)) {
          const minD = sib.minOf !== void 0 ? sib.minOf : 0.02;
          for (let s = 0; s < sib.max; s++) {
            if (rand2(gi, gj, sd + 11 + s * 5) > sib.chance) continue;
            const r = sib.radius[0] + (sib.radius[1] - sib.radius[0]) * rand2(gi, gj, sd + 12 + s * 5);
            const ang = rand2(gi, gj, sd + 13 + s * 5) * Math.PI * 2;
            const sx = x + Math.cos(ang) * r, sz2 = z + Math.sin(ang) * r;
            if (sx < 0 || sz2 < 0 || sx >= size || sz2 >= size) continue;
            const sk = Math.min(n - 1, Math.floor(sz2 / cell)) * n + Math.min(n - 1, Math.floor(sx / cell));
            if (dens(q2, sk) <= minD) continue;
            const sScale = sib.sizeScale[0] + (sib.sizeScale[1] - sib.sizeScale[0]) * rand2(gi, gj, sd + 14 + s * 5);
            const sOwn = rand2(gi, gj, sd + 15 + s * 5);
            const sc = Math.floor(sz2 / CHUNK) * perRow + Math.floor(sx / CHUNK);
            let sb = buckets.get(sc);
            if (!sb) {
              sb = [];
              buckets.set(sc, sb);
            }
            sb.push(sx, sz2, Math.max(kind.size[0] * 0.72, sz * sScale), sOwn);
          }
        }
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b2) => a[0] - b2[0])) {
      chunks.push(first, b.length / 4, (c % perRow + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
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

// src/world/places/desert-home.js
var SIZE = 3072;
var POOL = 22.9;
var WADI = [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
var OASIS = [900, 2080];
var PLAYA = [2350, 2440];
var STAR = [1960, 1240];
var MESA = [1560, 660];
var BUTTES = [[640, 1930, 58, 46], [548, 2046, 36, 30], [730, 2240, 46, 27], [2640, 1690, 64, 56], [1250, 1150, 34, 26]];
var MOUTH = 400;
var BAND = 450;
var WS = curve(WADI);
var WLEN = WS[WS.length - 1];
var HX = WS[3] - WS[0];
var HZ = WS[4] - WS[1];
var HL = Math.hypot(HX, HZ);
var headX = HX / HL;
var headZ = HZ / HL;
var UPCANYON = [[40, 500], [40 - 300 * headX, 500 - 300 * headZ], [-560, 250], [-760, 20], [-900, -260], [-1150, -480], [-1330, -760], [-1420, -1080]];
var UC = curve(UPCANYON);
var LINE = (() => {
  const pts = [];
  for (let k = UC.length - 3; k >= 3; k -= 3) pts.push(UC[k], UC[k + 1], -UC[k + 2]);
  for (let k = 0; k < WS.length; k += 3) pts.push(WS[k], WS[k + 1], WS[k + 2]);
  return pts;
})();
var UPLEN = UC[UC.length - 1];
var fallBasin = 20.4 / (WLEN - MOUTH);
var bedAt = (s) => s >= 0 ? 33 - fallBasin * (s - MOUTH) + (s < MOUTH ? 24 * Math.pow((MOUTH - s) / MOUTH, 1.6) : 0) : 33 + fallBasin * MOUTH + 24 - 0.034 * s;
function homeRange(v) {
  const lo = HOME - BAND, hi = HOME + SIZE + BAND;
  const i0 = Math.max(0, Math.floor((lo - v.x0) / v.cell)), i1 = Math.min(v.n, Math.ceil((hi - v.x0) / v.cell));
  const j0 = Math.max(0, Math.floor((lo - v.z0) / v.cell)), j1 = Math.min(v.n, Math.ceil((hi - v.z0) / v.cell));
  return i0 < i1 && j0 < j1 ? { i0, i1, j0, j1 } : null;
}
function homeSetup(v, seed, r) {
  const H = HOME;
  const slow = new Grid(v, 12, 12, (x, z, o) => {
    const lx = x - H, lz = z - H;
    o[0] = fbmF(lx / 620, lz / 620, 4, seed);
    o[1] = fbmF(lx / 520, lz / 520, 3, seed + 11);
    o[2] = fbmF(lx / 500, lz / 500, 3, seed + 19);
    o[3] = fbmF(lx / 170, lz / 170, 3, seed + 47);
    o[4] = fbmF(lx / 760, lz / 760, 3, seed + 61);
    o[5] = fbmF(lx / 430, lz / 430, 3, seed + 63);
    o[6] = fbmF(lx / 900, lz / 900, 2, seed + 69);
    o[7] = fbmF(lx / 330, lz / 330, 2, seed + 77);
    o[8] = fbmF(lx / 72, lz / 72, 2, seed + 87);
    o[9] = fbmF(lx / 140, lz / 140, 3, seed + 3);
    o[10] = fbmF(lx / 120, lz / 120, 2, seed + 65);
    o[11] = fbmF(lx / 70, lz / 70, 2, seed + 71);
  }, r.i0, r.j0, r.i1, r.j1);
  const fine = new Grid(v, 6, 7, (x, z, o) => {
    const lx = x - H, lz = z - H;
    o[0] = fbmF(lx / 90, lz / 90, 3, seed + 13);
    o[1] = noise2F(lx / 55 + fbmF(lx / 200, lz / 200, 2, seed + 15) * 3, lz / 55, seed + 17);
    o[2] = fbmF(lx / 95, lz / 95, 3, seed + 73);
    o[3] = fbmF(lx / 34, lz / 34, 3, seed + 81);
    o[4] = fbmF(lx / 21, lz / 21, 2, seed + 83);
    o[5] = fbmF(lx / 48, lz / 48, 2, seed + 85);
    o[6] = fbmF(lx / 26, lz / 26, 2, seed + 89);
  }, r.i0, r.j0, r.i1, r.j1);
  const wad = new Grid(v, 12, 2, () => {
  }, r.i0, r.j0, r.i1, r.j1);
  {
    const { a, ni, nj, gi0, gj0, st } = wad, best = new Float32Array(ni * nj).fill(1e9), R = 330;
    for (let k = 0; k < ni * nj; k++) {
      a[k * 2] = 1e4;
      a[k * 2 + 1] = 0;
    }
    for (let p = 0; p + 3 < LINE.length; p += 3) {
      const px = LINE[p] + H, pz = LINE[p + 1] + H, qx = LINE[p + 3] + H, qz = LINE[p + 4] + H, s0 = LINE[p + 2], s1 = LINE[p + 5];
      const ux = qx - px, uz = qz - pz, ul = ux * ux + uz * uz || 1;
      const ia = Math.max(0, Math.ceil((Math.min(px, qx) - R) / st) - gi0), ib = Math.min(ni - 1, Math.floor((Math.max(px, qx) + R) / st) - gi0);
      const ja = Math.max(0, Math.ceil((Math.min(pz, qz) - R) / st) - gj0), jb = Math.min(nj - 1, Math.floor((Math.max(pz, qz) + R) / st) - gj0);
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const dx = (gi0 + i) * st - px, dz = (gj0 + j) * st - pz;
        let t = (dx * ux + dz * uz) / ul;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = dx - ux * t, ez = dz - uz * t, d = ex * ex + ez * ez, k = j * ni + i;
        if (d < best[k]) {
          best[k] = d;
          a[k * 2 + 1] = s0 + (s1 - s0) * t;
        }
      }
    }
    for (let k = 0; k < ni * nj; k++) if (best[k] <= R * R) a[k * 2] = Math.sqrt(best[k]);
  }
  const m = r.i1 - r.i0;
  return { slow, fine, wad, seed, rs: new Float32Array(m * 12), rf: new Float32Array(m * 7), rw: new Float32Array(m * 2), t: new Float64Array(16) };
}
function homeRow(S, j) {
  S.slow.row(j, S.rs);
  S.fine.row(j, S.rf);
  S.wad.row(j, S.rw);
}
var NO = 20;
var SM = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
function homeCell(S, q2, x, z, wx, wz, o) {
  const t = S.t, x0 = x - HOME, z0 = z - HOME;
  t[0] = S.rw[q2 * 2];
  const s0 = S.rw[q2 * 2 + 1];
  t[1] = s0 < 30 && s0 > -60 ? Math.min(s0, (x0 - WS[0]) * headX + (z0 - WS[1]) * headZ) : s0;
  homeLand(S, q2, x0, z0, o, t);
  homeRocks(S, x0, z0, o);
  homeLow(S, q2, x0, z0, o, t);
  homeWadi(S, x0, z0, o, t);
  homeSand(S, q2, x0, z0, wx, wz, o, t);
  homePlants(S, q2, x0, z0, o, t);
  homeMore(S, q2, o, t);
}
function homeLand(S, q2, x0, z0, o, t) {
  const rs = S.rs, a = q2 * 12, size = SIZE, dWadi = t[0], sWadi = t[1];
  let tilt = (x0 - 300 + (z0 - 600)) / 4300;
  tilt = tilt < 0 ? 0 : tilt > 1 ? 1 : tilt;
  let h = 33 - 19 * tilt + rs[a] * 9 + rs[a + 9] * 1.6, rock = 0;
  if (sWadi < MOUTH + 40 && dWadi < 230) h += SM(230, 110, dWadi) * SM(MOUTH + 40, MOUTH - 60, sWadi) * Math.max(0, bedAt(sWadi > -40 ? sWadi : -40) + 1 - h);
  const dx = (x0 - size / 2) / (size / 2), dz = (z0 - size / 2) / (size / 2);
  const ax = dx < 0 ? -dx : dx, az = dz < 0 ? -dz : dz;
  const rim = ((ax > az ? ax : az) * 0.42 + Math.sqrt(dx * dx + dz * dz) * 0.58) * (size / 2);
  let edge = size / 2 - rim + 110 + rs[a + 1] * 330;
  if (edge < 470) edge += S.rf[q2 * 7] * 30;
  let wall = SM(330, 150, edge);
  if (sWadi < MOUTH + 120) {
    const c = SM(MOUTH - 80, MOUTH + 120, sWadi);
    wall *= SM(22 + 30 * c, 95 + 60 * c, dWadi);
  }
  if (wall > 0) {
    const gully = 1 - 0.16 * SM(0.35, 0.7, S.rf[q2 * 7 + 1]) * SM(0, 0.5, wall);
    const top = 96 + rs[a + 2] * 22;
    h += terrace(wall * gully, 3) * top + wall * 6;
    rock = SM(0.02, 0.2, wall);
  }
  o[0] = h;
  o[2] = rock;
  t[6] = edge;
}
function homeRocks(S, x0, z0, o) {
  let h = o[0], rock = o[2];
  const mx = x0 - MESA[0], mz = z0 - MESA[1], md0 = Math.sqrt(mx * mx * 0.5184 + mz * mz * 1.3225);
  if (md0 < 230) {
    const w = SM(175, 70, md0 + fbmF(x0 / 110, z0 / 110, 3, S.seed + 23) * 34);
    if (w > 0) {
      h += terrace(w, 2) * 78 + w * 4;
      rock = Math.max(rock, SM(0.03, 0.25, w));
    }
  }
  for (let b = 0; b < BUTTES.length; b++) {
    const B = BUTTES[b], bx = x0 - B[0], bz = z0 - B[1], bd2 = bx * bx + bz * bz;
    if (bd2 > B[2] * B[2] * 2.25) continue;
    const bw = SM(B[2], B[2] * 0.3, Math.sqrt(bd2) + fbmF(x0 / 40, z0 / 40, 3, S.seed + 29) * B[2] * 0.3);
    if (bw > 0) {
      h += terrace(bw, 2) * B[3] + bw * 3;
      rock = Math.max(rock, SM(0.04, 0.3, bw));
    }
  }
  o[0] = h;
  o[2] = rock;
}
function homeLow(S, q2, x0, z0, o, t) {
  let h = o[0];
  const rock = o[2];
  const ox = x0 - OASIS[0], oz = z0 - OASIS[1], od0 = Math.sqrt(ox * ox + oz * oz), od = od0 < 420 ? od0 + fbmF(x0 / 60, z0 / 60, 2, S.seed + 41) * 12 : od0;
  if (od < 340) {
    const oasis = SM(340, 160, od);
    h = h * (1 - oasis * (1 - rock)) + 24.2 * oasis * (1 - rock);
    h -= SM(96, 18, od) * 4.6;
    h += SM(140, 104, od) * SM(72, 104, od) * 0.7;
  }
  const px = x0 - PLAYA[0], pz = (z0 - PLAYA[1]) * 1.25, pd = Math.sqrt(px * px + pz * pz) + S.rs[q2 * 12 + 3] * 70;
  const playa = SM(330, 215, pd);
  if (playa > 0) h = h * (1 - playa) + (12.5 - 0.5 * SM(260, 0, pd)) * playa;
  o[0] = h;
  o[4] = playa;
  t[4] = od;
  t[5] = playa;
}
function homeWadi(S, x0, z0, o, t) {
  const dWadi = t[0], sWadi = t[1], playa = t[5];
  let hw = 15, bedMask = 0, gravel = 0, inWadi = 0;
  if (dWadi < 200) {
    let h = o[0];
    hw = 15 + 9 * SM(MOUTH, MOUTH + 600, sWadi) + noise2F(sWadi / 90, 3.7, S.seed + 51) * 5;
    const bed = bedAt(sWadi);
    inWadi = SM(hw + 70, hw + 8, dWadi) * (1 - playa * SM(hw + 2, hw + 40, dWadi));
    const bank = SM(hw - 2, hw + 4, dWadi);
    const cut = bed + 3.3 * SM(hw - 2, hw + 9, dWadi) + (bank > 0 ? 0.25 * noise2F(x0 / 14, z0 / 14, S.seed + 53) * bank : 0);
    if (inWadi > 0) {
      const hc = Math.min(h, cut + (1 - inWadi) * 6);
      h = h * (1 - inWadi) + hc * inWadi;
      const fill = SM(hw + 9, hw + 2, dWadi) * (1 - playa);
      if (fill > 0 && h < cut) h += (cut - h) * fill;
    }
    bedMask = SM(hw + 6, hw - 4, dWadi) * (1 - playa);
    gravel = Math.max(bedMask, SM(0, 0.5, inWadi) * 0.45 * (1 - playa));
    o[0] = h;
    o[2] *= 1 - bedMask;
  }
  o[3] = gravel;
  o[16] = playa >= 0.5 ? 2 : bedMask > 0.5 ? 1 : 0;
  t[2] = hw;
  t[3] = bedMask;
  t[7] = inWadi;
}
function homeSand(S, q2, x0, z0, wx, wz, o, t) {
  const rs = S.rs, a = q2 * 12, rock = o[2], dWadi = t[0], hw = t[2], bedMask = t[3], od = t[4], playa = t[5], edge = t[6];
  const flatRock = 1 - SM(0.05, 0.5, rock);
  const keep = flatRock * (1 - playa) * (1 - SM(hw + 90, hw + 20, dWadi)) * (1 - SM(300, 185, od));
  const erg = SM(-0.13, 0.16, rs[a + 4] + 0.07) * keep * SM(150, 420, edge);
  let sand = 0;
  if (erg > 0) {
    const acr0 = -x0 * wz + z0 * wx;
    const warp = rs[a + 5] * 210 + rs[a + 10] * 24 + Math.sin(acr0 / 105 + rs[a + 7] * 7) * 26;
    const ph = (x0 * wx + z0 * wz + warp) / 178, fph = Math.floor(ph), saw = ph - fph;
    const profile = saw < 0.75 ? Math.pow(saw / 0.75, 1.35) : (1 - saw) / 0.25;
    const life = SM(-0.35, 0.45, noise2F(acr0 / 300 + fph * 7.31, fph * 3.17, S.seed + 67) + rs[a + 6] * 0.8);
    sand = erg * (0.9 + profile * (4 + 17 * life));
    const ph2 = (x0 * wx + z0 * wz + warp * 0.6 + rs[a + 11] * 16) / 46, saw2 = ph2 - Math.floor(ph2);
    sand += erg * (saw2 < 0.72 ? saw2 / 0.72 : (1 - saw2) / 0.28) * 1.5 * SM(0, 0.5, profile) * (1 - SM(0.8, 1, profile));
  }
  const sx = x0 - STAR[0], sz = z0 - STAR[1], sd2 = sx * sx + sz * sz;
  if (sd2 < 950 * 950 && keep > 0) {
    const sd = Math.sqrt(sd2), th = Math.atan2(sz, sx);
    const arms = 1 - 0.34 * Math.cos(3 * th + 0.7 + sd / 260) - 0.08 * Math.cos(5 * th);
    const upw = Math.max(0, -(sx * wx + sz * wz) / Math.max(sd, 1));
    const star = Math.max(0, 1 - sd * arms / (205 * (1 + 1.6 * upw * upw)));
    if (star > 0) sand = Math.max(sand, keep * 62 * Math.pow(star, 1.15) + sand * (1 - star));
  }
  sand = Math.max(sand, keep * (0.25 + 0.3 * Math.max(0, S.rf[q2 * 7 + 2] + 0.3)));
  sand += SM(0, 0.25, rock) * SM(0.6, 0.25, rock) * 2.2;
  sand = sand * (1 - bedMask * 0.93) * (1 - playa) + SM(1, 0.55, playa) * playa * 0.2;
  if (od < 75) sand *= 1 - SM(75, 40, od) * 0.8;
  if (rock > 0.5) sand *= SM(0.95, 0.5, rock) * 0.5;
  o[1] = sand > 0 ? sand : 0;
  o[17] = keep;
}
function homePlants(S, q2, x0, z0, o, t) {
  const rf = S.rf, b = q2 * 7, rock = o[2], gravel = o[3], sand = o[1], dWadi = t[0], sWadi = t[1], hw = t[2], bedMask = t[3], od = t[4], playa = t[5];
  const patch = rf[b + 3], flatRock = 1 - SM(0.05, 0.5, rock);
  const nearW = dWadi < 260;
  const scrub = nearW ? SM(hw - 3, hw + 6, dWadi) * SM(hw + 60, hw + 16, dWadi) * SM(0.02, 0.32, patch + 0.12) * (1 - playa) * (sWadi > MOUTH - 150 ? 1 : 0) * 0.7 : 0;
  const tufts = SM(0.26, 0.42, rf[b + 4]) * SM(1.2, 0.35, sand) * flatRock * (1 - playa) * 0.28;
  const aloe = SM(0.18, 0.4, rf[b + 6]) * Math.min(1, SM(0.02, 0.2, rock) * SM(0.6, 0.3, rock) + gravel * 0.5 + 0.22 * SM(0.8, 0.3, sand) * flatRock) * (1 - playa) * (1 - bedMask);
  const thorn = ((nearW ? SM(hw + 170, hw + 50, dWadi) * SM(hw + 6, hw + 24, dWadi) * (sWadi > MOUTH - 100 ? 0.7 : 0) : 0) + (od < 600 ? SM(600, 320, od) * SM(170, 250, od) * 0.65 : 0)) * SM(0, 0.34, S.rs[q2 * 12 + 8] + 0.12) * SM(1.6, 0.6, sand) * flatRock * (1 - playa);
  o[8] = scrub;
  o[10] = thorn;
  o[11] = aloe;
  o[14] = tufts;
  o[13] = Math.max(scrub, tufts, aloe * 0.3);
}
function homeMore(S, q2, o, t) {
  const rf = S.rf, b = q2 * 7, patch = rf[b + 3], dWadi = t[0], sWadi = t[1], hw = t[2], od = t[4], h = o[0], rock = o[2];
  let palms = 0, grass = 0, reed = 0, lush = 0, water = 0, wet = 0;
  if (od < 520) {
    const odE = od - S.rs[q2 * 12 + 10] * 320;
    lush = SM(270, 120, odE) * SM(48, 64, od);
    grass = lush * (0.55 + 0.45 * SM(-0.3, 0.3, patch));
    palms = SM(52, 68, od) * SM(250, 120, odE) * SM(-0.22, 0.14, rf[b + 5] + 0.08);
    const clump = SM(0.02, 0.17, S.rs[q2 * 12 + 11]) * SM(450, 240, odE) * SM(150, 240, odE) * 0.6;
    palms = Math.max(palms, clump * SM(-0.1, 0.25, rf[b + 5] + 0.05));
    lush = Math.max(lush, clump * 0.7 * SM(-0.1, 0.3, patch));
    grass = Math.max(grass, clump * 0.35);
    reed = SM(104, 86, od) * SM(56, 70, od) * (0.5 + 0.5 * SM(-0.3, 0.2, patch));
    if (od < 110 && h < POOL) water = POOL - h;
    wet = water > 0 ? 1 : 0.8 * SM(2.5, 0.3, h - POOL) * SM(200, 100, od);
  }
  if (dWadi < 70 && sWadi > MOUTH - 120 && sWadi < MOUTH + 760)
    palms += SM(hw + 40, hw + 10, dWadi) * SM(hw - 2, hw + 8, dWadi) * SM(MOUTH + 760, MOUTH + 260, sWadi) * SM(MOUTH - 120, MOUTH + 20, sWadi) * SM(-0.1, 0.3, patch) * 0.8;
  o[5] = lush * (0.6 + 0.4 * SM(-0.2, 0.4, patch)) + palms * 0.5;
  o[6] = water;
  o[7] = palms;
  o[9] = grass;
  o[12] = reed;
  o[15] = wet;
  o[13] = Math.min(1, Math.max(o[13], grass * 0.9, reed * 0.5)) * (1 - SM(0.3, 0.6, rock));
}

// src/world/places/desert-world.js
var W = WORLD;
var C = W / 2;
var SM2 = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
var smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
var BASINS = [
  [4300, 11300, 1900, 1250, 0.35, 16, 0.32, 1],
  // the west playa: a great salt pan with a shallow lake
  [11e3, 18500, 1350, 900, -0.25, 24, 0, 1],
  // the south playa
  [13800, 2900, 1e3, 700, 0.6, 31, 0, 1],
  // the north-east playa among the mesas
  [6500, 3400, 800, 560, -0.5, 44, 0.16, 1],
  // the north-west playa under the range, a pool in it
  [17700, 16100, 620, 430, 0.4, 36, 0.3, 1],
  // a lake among the dunes of the erg
  [18100, 10600, 3300, 8600, 0.06, 40, 0, 0]
  // the floor of the great erg
].map(([x, z, a, b, t, level, lake, playa]) => ({ x, z, a, b, c: Math.cos(t), s: Math.sin(t), level, lake, playa, r: (a + b) / 2 }));
var PLAYAS = BASINS.filter((b) => b.playa);
var RANGES = [
  [3500, 5700, 3400, 1450, -0.78],
  // the north-west range
  [5100, 17700, 3e3, 1300, 0.35],
  // the south-west range
  [16900, 5e3, 1500, 650, 1.1]
  // a jebel standing in the erg
].map(([x, z, a, b, t]) => ({ x, z, a, b, c: Math.cos(t), s: Math.sin(t) }));
var MESAS = [[10600, 3300, 5e3, 1800], [6e3, 14600, 1700, 2300], [14300, 17600, 1900, 1400], [7400, 7300, 1300, 1e3], [13800, 7900, 1300, 1e3]];
var OASES = [[4800, 13600], [1e4, 4880], [16880, 8140], [8540, 16720], [18340, 13280]];
function rangeE(x, z, sd) {
  const wx = x + 1100 * fbmF(x / 3e3, z / 3e3, 2, sd + 31), wz = z + 1100 * fbmF(x / 3e3 + 3.3, z / 3e3, 2, sd + 32);
  let e = 9;
  for (let q2 = 0; q2 < RANGES.length; q2++) {
    const r = RANGES[q2], dx = wx - r.x, dz = wz - r.z, u = (dx * r.c + dz * r.s) / r.a, v = (-dx * r.s + dz * r.c) / r.b;
    e = Math.min(e, u * u + v * v);
  }
  return Math.sqrt(e) + (e < 6 ? 1.2 * fbmF(x / 1500, z / 1500, 3, sd + 34) : 0);
}
var JX = 16900;
var JZ = 5e3;
function rangeH(x, z, sd, e = rangeE(x, z, sd)) {
  if (e > 1.7) return 0;
  const jx = x - JX, jz = z - JZ, jd = jx * jx + jz * jz, boost = jd < 9e6 ? 1 + 0.75 * SM2(3e3, 500, Math.sqrt(jd)) : 1;
  const core = SM2(1.15, 0.4, e), bar = 0.84 - 0.42 * core + 0.1 * SM2(1.15, 1.7, e);
  const rid = ridgedF(x / 1700, z / 1700, 6, sd + 30);
  const up = rid - bar;
  return ((up > 0 ? 880 * Math.pow(up, 1.15) * (0.45 + 0.55 * core) : 0) + 14 * core) * boost;
}
var playaO = (x, z, sd) => 1.1 * fbmF(x / 1600, z / 1600, 3, sd + 64) + 0.3 * fbmF(x / 450, z / 450, 2, sd + 65);
function lowland(x, z, sd, re, po) {
  let L = 1e9, out = 1e9;
  for (let q2 = 0; q2 < BASINS.length; q2++) {
    const b = BASINS[q2], dx = x - b.x, dz = z - b.z, u = (dx * b.c + dz * b.s) / b.a, w = (-dx * b.s + dz * b.c) / b.b;
    const e = Math.sqrt(u * u + w * w);
    let val;
    if (b.playa) {
      const o = (e + po > 1 ? e + po - 1 : 0) * b.r;
      val = b.level + 95e-4 * o;
      if (o < out) out = o;
    } else val = b.level + 28e-4 * e * b.r + 6e-3 * (e > 1 ? e - 1 : 0) * b.r;
    L = smin(L, val, 12);
  }
  L = smin(L, 92, 30);
  const calm = SM2(0, 900, out);
  return L + (13 * fbmF(x / 4200, z / 4200, 2, sd) + 4 * fbmF(x / 1100, z / 1100, 2, sd + 1)) * calm + 55 * SM2(2.3, 0.9, re);
}
function plateauP(x, z, sd) {
  const dx = x - C, dz = z - C, r0 = Math.sqrt(dx * dx + dz * dz);
  const wx = dx + 1900 * fbmF(x / 5200, z / 5200, 2, sd + 5), wz = dz + 1900 * fbmF(x / 5200 + 7.7, z / 5200, 2, sd + 6);
  return 1 - Math.sqrt(wx * wx + wz * wz) / 5300 + 0.36 * fbmF(x / 1900, z / 1900, 3, sd + 7) + 0.11 * fbmF(x / 520, z / 520, 2, sd + 8) + 0.035 * fbmF(x / 150, z / 150, 2, sd + 9) + 0.45 * SM2(3400, 2e3, r0);
}
function plateauTop(x, z, p, seed, sd) {
  const lx = x - HOME, lz = z - HOME;
  let tilt = (lx - 300 + (lz - 600)) / 4300;
  tilt = tilt < 0 ? 0 : tilt > 1 ? 1 : tilt;
  const dx = x - C, dz = z - C, t = SM2(2e3, 4200, Math.sqrt(dx * dx + dz * dz));
  const home = 33 - 19 * tilt + 9 * fbmF(lx / 620, lz / 620, 4, seed) + 102 + 22 * fbmF(lx / 500, lz / 500, 3, seed + 19);
  if (t <= 0) return home;
  const own = 106 + 22 * fbmF(x / 3200, z / 3200, 2, sd + 10) + 38 * SM2(0, 0.7, p) + 6 * fbmF(x / 700, z / 700, 2, sd + 11);
  return home + (own - home) * t;
}
function mesaQ(x, z, sd) {
  let reg = 0;
  for (let q2 = 0; q2 < MESAS.length; q2++) {
    const m = MESAS[q2], u = (x - m[0]) / m[2], w = (z - m[1]) / m[3];
    reg = Math.max(reg, SM2(1, 0.4, Math.sqrt(u * u + w * w)));
  }
  if (reg <= 0) return -1;
  return fbmF(x / 1250, z / 1250, 3, sd + 20) + 0.26 * fbmF(x / 340, z / 340, 2, sd + 21) + 0.04 * fbmF(x / 110, z / 110, 2, sd + 23) + 0.42 * reg - 0.36;
}
var mesaH = (x, z, sd) => 62 + 38 * fbmF(x / 2600, z / 2600, 2, sd + 22);
function ergW(x, z, sd) {
  return SM2(-0.15, 0.35, (x - 14700) / 2600 + 2.2 * fbmF(x / 3800, z / 3800, 3, sd + 40) + 0.5 * fbmF(x / 1100, z / 1100, 2, sd + 44));
}
function edgeV(x, z, sd) {
  const a = Math.min(x, W - x), b = Math.min(z, W - z);
  if (a > 3600 && b > 3600) return -1;
  const d = -500 * Math.log(Math.exp(-a / 500) + Math.exp(-b / 500));
  const v = (1450 - d) / 1250 + 2.4 * fbmF(x / 3200, z / 3200, 3, sd + 50) + 0.6 * fbmF(x / 900, z / 900, 2, sd + 53);
  return Math.max(v, (650 - d) / 550);
}
var edgeSandy = (Eg) => SM2(0.2, 0.9, Eg);
var EP = [0, 0, 0];
function edgeParts(x, z, v, sd) {
  if (v <= -0.1) {
    EP[0] = 0;
    EP[1] = 0;
    EP[2] = 0;
    return EP;
  }
  const n1 = noise2F(x / 1300, z / 1300, sd + 57), notch = SM2(0.13, 0.02, n1 < 0 ? -n1 : n1) * SM2(-0.1, 0.25, v) * SM2(1.6, 0.9, v);
  let w = SM2(0, 0.95, v + 0.17 * fbmF(x / 560, z / 560, 3, sd + 55) + 0.05 * fbmF(x / 160, z / 160, 2, sd + 56) - 0.42 * notch);
  w = Math.pow(w, 1 + 0.9 * fbmF(x / 1700, z / 1700, 2, sd + 58));
  EP[0] = w;
  EP[1] = 540 * (0.8 + 0.35 * fbmF(x / 2400, z / 2400, 2, sd + 51));
  EP[2] = 25 * SM2(-0.1, 0.05, v) + 110 * w * ridgedF(x / 900, z / 900, 4, sd + 52);
  return EP;
}
function edgeRock(x, z, v, sd) {
  const e = edgeParts(x, z, v, sd);
  return e[1] * terrace(e[0], 3) + e[2];
}
function edgeSand(x, z, v, sd) {
  if (v <= -0.1) return 0;
  return 230 * Math.pow(SM2(-0.1, 1.1, v), 1.4) * (0.8 + 0.2 * Math.sin(z / 830 + 3 * fbmF(x / 1500, z / 1500, 2, sd + 54)));
}
function macro(x, z, seed, sd) {
  const re = rangeE(x, z, sd), L = lowland(x, z, sd, re, playaO(x, z, sd));
  let h = L;
  const p = plateauP(x, z, sd);
  if (p > -0.08) {
    const top = plateauTop(x, z, p, seed, sd);
    if (top > L) h += (top - L) * (terrace(SM2(0, 0.08, p), 3) * 0.92 + 0.08 * SM2(-0.06, 0.01, p));
  }
  const q2 = mesaQ(x, z, sd);
  if (q2 > -0.06) h += mesaH(x, z, sd) * (terrace(SM2(0, 0.07, q2), 2) * 0.9 + 0.1 * SM2(-0.05, 0.01, q2));
  h += rangeH(x, z, sd, re);
  const v = edgeV(x, z, sd);
  if (v > -0.1) {
    const s = edgeSandy(ergW(x, z, sd));
    h = Math.max(h, L + (1 - s) * edgeRock(x, z, v, sd), L + s * edgeSand(x, z, v, sd));
  }
  return h;
}
function starsIn(xa, za, xb, zb, sd) {
  const sp = 2400, out = [];
  if (xb > W - 3200) for (let gj = Math.floor((za - 1300) / 1700); gj <= Math.floor((zb + 1300) / 1700); gj++) {
    const r = (k) => rand2(gj, 77, sd + 400 + k * 7919);
    const x = W - 1700 + 1300 * (r(0) - 0.5), z = (gj + 0.1 + 0.8 * r(1)) * 1700;
    if (z < 0 || z > W || ergW(x, z, sd) < 0.5) continue;
    const R = 800 + 500 * r(4);
    out.push({ x, z, H: R * (0.13 + 0.05 * r(3)), R, n: 3 + Math.floor(r(5) * 2.99), rot: r(6) * 6.283, tw: 1.2 * (r(7) - 0.5) });
  }
  for (let gj = Math.floor((za - 1300) / sp); gj <= Math.floor((zb + 1300) / sp); gj++) for (let gi = Math.floor((xa - 1300) / sp); gi <= Math.floor((xb + 1300) / sp); gi++) {
    const r = (k) => rand2(gi, gj, sd + 300 + k * 7919);
    const x = (gi + 0.2 + 0.6 * r(0)) * sp, z = (gj + 0.2 + 0.6 * r(1)) * sp;
    const e = ergW(x, z, sd), zone = SM2(15500, 18500, x) * SM2(8e3, 11500, z) * SM2(15800, 14e3, z);
    if (e < 0.8 || r(2) > 0.12 + 0.85 * zone || Math.min(W - x, z, W - z) < 2300) continue;
    const R = 700 + 400 * r(4);
    out.push({ x, z, H: R * (0.1 + 0.07 * r(3) * (0.4 + 0.6 * zone)), R, n: 3 + Math.floor(r(5) * 2.99), rot: r(6) * 6.283, tw: 1.2 * (r(7) - 0.5) });
  }
  return out;
}
function starH(S, x, z) {
  let h = 0;
  for (let q2 = 0; q2 < S.length; q2++) {
    const s = S[q2], dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz;
    if (d2 > s.R * s.R) continue;
    const f = Math.sqrt(d2) / s.R, a = s.n * (Math.atan2(dz, dx) - s.tw * f * f) + s.rot;
    const k = (Math.round(a / 6.283185307179586) % s.n + s.n) % s.n, hk = Math.sin(k * 12.9898 + s.rot * 78.233) * 43758.5453;
    const c = 0.5 + 0.5 * Math.cos(a), L = 0.5 + 0.5 * c * c * (0.6 + 0.4 * (hk - Math.floor(hk)));
    const t = 1 - (Math.sqrt(f * f + 64e-4) - 0.08) / L;
    if (t > 0) {
      const v = s.H * t * Math.sqrt(t);
      if (v > h) h = v;
    }
  }
  return h;
}
var SIDE = 1.15;
var BANK = 7;
var BANKH = 2.6;
var NET = null;
function network(seed) {
  if (NET && NET.seed === seed) return NET;
  const sd = seed + 1e3, lines = [];
  const M = (x, z) => macro(x, z, seed, sd);
  const hash = /* @__PURE__ */ new Map(), HS = 64, key = (x, z) => Math.floor(x / HS) * 4096 + Math.floor(z / HS);
  const addHash = (ln) => {
    const P = ln.pts;
    for (let k = 0; k < P.length; k += 5) {
      const kk = key(P[k], P[k + 1]);
      let b = hash.get(kk);
      if (!b) hash.set(kk, b = []);
      b.push(ln.id, k);
    }
  };
  const near = (x, z, R) => {
    let best = null, bd = R * R;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = hash.get(key(x, z) + a * 4096 + b);
      if (!arr) continue;
      for (let q2 = 0; q2 < arr.length; q2 += 2) {
        const P = lines[arr[q2]].pts, k = arr[q2 + 1], dx = P[k] - x, dz = P[k + 1] - z, d = dx * dx + dz * dz;
        if (d < bd) {
          bd = d;
          best = P[k + 2];
        }
      }
    }
    return best;
  };
  const make3 = (Q) => {
    const pts = [], reach = (hw, dep) => hw + BANK + 12 + (Math.max(0, dep) + 40) / SIDE;
    for (let i = 0; i + 1 < Q.length; i++) {
      const a = Q[Math.max(0, i - 1)], b = Q[i], c = Q[i + 1], d = Q[Math.min(Q.length - 1, i + 2)];
      const seg = Math.hypot(c[0] - b[0], c[1] - b[1]), m = Math.max(1, Math.ceil(seg / 17));
      for (let k = 0; k < m; k++) {
        const t = k / m, t2 = t * t, t3 = t2 * t;
        const x = 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3);
        const z = 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3);
        const hw = b[3] + (c[3] - b[3]) * t;
        pts.push(x, z, b[2] + (c[2] - b[2]) * t, hw, reach(hw, b[4] + (c[4] - b[4]) * t));
      }
    }
    const l = Q[Q.length - 1];
    pts.push(l[0], l[1], l[2], l[3], reach(l[3], l[4]));
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, R = 0;
    for (let k = 0; k < pts.length; k += 5) {
      x0 = Math.min(x0, pts[k]);
      x1 = Math.max(x1, pts[k]);
      z0 = Math.min(z0, pts[k + 1]);
      z1 = Math.max(z1, pts[k + 1]);
      R = Math.max(R, pts[k + 4]);
    }
    const ln = { id: lines.length, pts: new Float32Array(pts), box: [x0 - R, z0 - R, x1 + R, z1 + R] };
    lines.push(ln);
    addHash(ln);
    return ln;
  };
  {
    const P = UPCANYON.map(([x, z]) => [x + HOME, z + HOME]);
    const Q = [];
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      Q.push([P[i][0], P[i][1], bedAt(-s), 12 + 4 * Math.min(1, s / 1500), M(P[i][0], P[i][1]) - bedAt(-s)]);
    }
    const a = Q[0], b = Q[1], f = 90 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    Q[0] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, bedAt(-90), 12, a[4]];
    make3(Q);
    const E2 = [[5300, 2950], [4800, 2700], [4250, 2780], [3700, 2560], [3200, 2600], [2900, 2470], [2650, 2450]].map(([x, z]) => [x + HOME, z + HOME]);
    const Ms = E2.map(([x, z]) => M(x, z));
    let L = 0;
    const S = [0];
    for (let i = 1; i < E2.length; i++) S.push(L += Math.hypot(E2[i][0] - E2[i - 1][0], E2[i][1] - E2[i - 1][1]));
    const top = Ms[0] - 3, end = 12.6;
    make3(E2.map(([x, z], i) => {
      const B = end + (top - end) * Math.pow(1 - S[i] / L, 1.6);
      return [x, z, B, 10 + 4 * S[i] / L, Ms[i] - B];
    }));
  }
  const heads = [];
  const sp = 1250;
  for (let gj = 0; gj * sp < W; gj++) for (let gi = 0; gi * sp < W; gi++) {
    const r = (k) => rand2(gi, gj, sd + 500 + k * 7919);
    const x = (gi + 0.15 + 0.7 * r(0)) * sp, z = (gj + 0.15 + 0.7 * r(1)) * sp;
    const dc = Math.hypot(x - C, z - C);
    const ev = edgeV(x, z, sd);
    if (ev > -0.25 && (ev < 0.08 || ev > 0.55) || dc < 2900 || ergW(x, z, sd) > 0.25) continue;
    const p = plateauP(x, z, sd), rg = rangeH(x, z, sd);
    const ok = p > 0.03 && p < 0.65 || rg > 60 || ev > 0 || p < -0.05 && r(3) < 0.2;
    if (!ok || r(2) > 0.85) continue;
    heads.push([x, z, M(x, z), gi * 977 + gj, ev]);
  }
  heads.sort((a, b) => b[2] - a[2]);
  for (const [hx, hz, hm, id, ev0] of heads) {
    if (near(hx, hz, 250) !== null) continue;
    let x = hx, z = hz, m = hm, dx = 0, dz = 0, lo = hm, end = null, endB = 0;
    const P = [[x, z, m]], STEP2 = 50, onTop = plateauP(hx, hz, sd) > 0.03;
    for (let k = 0; k < 240; k++) {
      const e = 30, gx = (M(x + e, z) - m) / e, gz = (M(x, z + e) - m) / e, gl = Math.hypot(gx, gz);
      let ux = gl > 1e-5 ? -gx / gl : dx, uz = gl > 1e-5 ? -gz / gl : dz;
      if (onTop) {
        const rx = x - C, rz = z - C, rl = Math.hypot(rx, rz) || 1, b = 0.6 * SM2(6500, 4500, rl);
        ux += b * rx / rl;
        uz += b * rz / rl;
        const l2 = Math.hypot(ux, uz) || 1;
        ux /= l2;
        uz /= l2;
      }
      if (k === 0) {
        if (gl <= 1e-5) {
          const a = rand2(id, 7, sd) * 6.283;
          ux = Math.cos(a);
          uz = Math.sin(a);
        }
        dx = ux;
        dz = uz;
      }
      const sw = 0.35 * noise2F(k * STEP2 / 900, id * 1.37, sd + 77), cs = Math.cos(sw), sn = Math.sin(sw);
      let nx = 0.6 * dx + 0.4 * (ux * cs - uz * sn), nz = 0.6 * dz + 0.4 * (ux * sn + uz * cs);
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl;
      nz /= nl;
      const turn = Math.atan2(dx * nz - dz * nx, dx * nx + dz * nz);
      if (Math.abs(turn) > 0.2) {
        const tt = Math.sign(turn) * 0.2, c2 = Math.cos(tt), s2 = Math.sin(tt);
        nx = dx * c2 - dz * s2;
        nz = dx * s2 + dz * c2;
      }
      dx = nx;
      dz = nz;
      x += dx * STEP2;
      z += dz * STEP2;
      m = M(x, z);
      P.push([x, z, m]);
      let pl = null;
      for (const b of PLAYAS) {
        const ax = x - b.x, az = z - b.z, u = (ax * b.c + az * b.s) / b.a, w = (-ax * b.s + az * b.c) / b.b;
        if (Math.sqrt(u * u + w * w) + playaO(x, z, sd) < 0.9) pl = b;
      }
      if (pl) {
        end = "playa";
        endB = pl.level + 0.05;
        break;
      }
      const j = k > 3 ? near(x, z, 45) : null;
      if (j !== null) {
        end = "join";
        endB = j + 0.4;
        break;
      }
      if (ergW(x, z, sd) > 0.4 || edgeV(x, z, sd) > Math.max(-0.15, ev0 + 0.03) || Math.hypot(x - C, z - C) < 2300) {
        end = "out";
        break;
      }
      if (m > lo + 7) {
        end = "up";
        break;
      }
      let back = false;
      for (let q2 = 0; q2 < P.length - 8 && !back; q2++) {
        const ex = P[q2][0] - x, ez = P[q2][1] - z;
        back = ex * ex + ez * ez < 110 * 110;
      }
      if (back) {
        end = "up";
        break;
      }
      lo = Math.min(lo, m);
    }
    if (end === "up" || end === null) {
      let best = 0;
      for (let k = 1; k < P.length; k++) if (P[k][2] < P[best][2]) best = k;
      P.length = best + 1;
      end = "out";
    }
    if (P.length < 14) continue;
    const n = P.length, Ltot = (n - 1) * STEP2, top = P[0][2] - 2.5;
    const E2 = end === "out" ? P[n - 1][2] - 1.5 : endB;
    const Q = [];
    let run = 1e9;
    const A = 30 + 40 * rand2(id, 3, sd), lam = 480 + 360 * rand2(id, 4, sd), ph = rand2(id, 5, sd) * 6.283;
    for (let k = 0; k < n; k++) {
      const s = k * STEP2, prof = E2 + (top - E2) * Math.pow(1 - s / Ltot, 1.7);
      const dep = end === "out" ? 0.4 + 3.1 * SM2(Ltot, Ltot - 450, s) : 3.5;
      run = Math.min(run, P[k][2] - dep);
      const B = Math.max(E2, Math.min(prof, run));
      const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
      const deep = P[k][2] - B, amp = A * SM2(0, 300, s) * SM2(Ltot, Ltot - 260, s) * (0.6 + 0.4 * SM2(60, 0, deep)) * (0.6 + 0.8 * Math.max(0, noise2F(s / 1500, id * 0.71, sd + 78) + 0.3));
      const off = amp * Math.sin(6.283 * s / lam + ph);
      Q.push([P[k][0] - tz / tl * off, P[k][1] + tx / tl * off, B, 6 + 16 * SM2(0, 6500, s), deep]);
    }
    make3(Q);
  }
  NET = { seed, lines };
  return NET;
}
function drainGrid(v, seed) {
  const net = network(seed), g = new Grid(v, 6, 3, () => {
  });
  const { a, ni, nj, gi0, gj0, st } = g, best = new Float32Array(ni * nj).fill(1e9);
  for (let k = 0; k < ni * nj; k++) a[k * 3] = 1e4;
  const xa = gi0 * st, za = gj0 * st, xb = (gi0 + ni - 1) * st, zb = (gj0 + nj - 1) * st;
  for (const ln of net.lines) {
    const b = ln.box;
    if (b[2] < xa || b[0] > xb || b[3] < za || b[1] > zb) continue;
    const P = ln.pts;
    for (let k = 0; k + 5 < P.length; k += 5) {
      const px = P[k], pz = P[k + 1], qx = P[k + 5], qz = P[k + 6], R = Math.max(P[k + 4], P[k + 9]);
      const ia = Math.max(0, Math.ceil((Math.min(px, qx) - R) / st) - gi0), ib = Math.min(ni - 1, Math.floor((Math.max(px, qx) + R) / st) - gi0);
      if (ia > ib) continue;
      const ja = Math.max(0, Math.ceil((Math.min(pz, qz) - R) / st) - gj0), jb = Math.min(nj - 1, Math.floor((Math.max(pz, qz) + R) / st) - gj0);
      if (ja > jb) continue;
      const ux = qx - px, uz = qz - pz, ul = ux * ux + uz * uz || 1, B0 = P[k + 2], B1 = P[k + 7], h0 = P[k + 3], h1 = P[k + 8];
      for (let j = ja; j <= jb; j++) {
        const z = (gj0 + j) * st - pz;
        for (let i = ia; i <= ib; i++) {
          const x = (gi0 + i) * st - px;
          let t = (x * ux + z * uz) / ul;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - ux * t, ez = z - uz * t, d = Math.sqrt(ex * ex + ez * ez);
          if (d > R) continue;
          const B = B0 + (B1 - B0) * t, hw = h0 + (h1 - h0) * t, key = B + SIDE * (d > hw ? d - hw : 0), q2 = j * ni + i;
          if (key < best[q2]) {
            best[q2] = key;
            a[q2 * 3] = d;
            a[q2 * 3 + 1] = B;
            a[q2 * 3 + 2] = hw;
          }
        }
      }
    }
  }
  return g;
}
function cutAt(d, B, hw) {
  const e = d - hw;
  if (e <= 0) return B;
  if (e < BANK) {
    const t = e / BANK;
    return B + BANKH * t * t * (3 - 2 * t);
  }
  const up = SIDE * (e - BANK) / 20, f = Math.floor(up), r = up - f;
  let u = (r - 0.3) / 0.32;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  return B + BANKH + 20 * (f + u * u * (3 - 2 * u) * 0.9 + r * 0.1);
}
var WCH = 20;
function playaIn(x, z, po) {
  let m = 0;
  for (let q2 = 0; q2 < PLAYAS.length; q2++) {
    const b = PLAYAS[q2], dx = x - b.x, dz = z - b.z, u = (dx * b.c + dz * b.s) / b.a, w = (-dx * b.s + dz * b.c) / b.b;
    const e = u * u + w * w;
    if (e < 2.6) m = Math.max(m, SM2(1.45, 1, Math.sqrt(e) + po));
  }
  return m;
}
var WL = Math.hypot(6, 1.7);
var WX = 6 / WL;
var WZ = 1.7 / WL;
var LA = Math.atan2(1.7, 6) - 0.7;
var LX = Math.cos(LA);
var LZ = Math.sin(LA);
function worldGrid(v, seed, coarse) {
  const sd = seed + 1e3;
  const S = starsIn(v.x0, v.z0, v.x0 + v.n * v.cell, v.z0 + v.n * v.cell, sd);
  return new Grid(v, coarse ? 2 * v.cell : 12, WCH, (x, z, o) => {
    const re = rangeE(x, z, sd), po = playaO(x, z, sd), L = lowland(x, z, sd, re, po);
    o[0] = L;
    const p = plateauP(x, z, sd);
    o[1] = p;
    o[2] = p > -0.1 ? plateauTop(x, z, p, seed, sd) : L;
    const q2 = mesaQ(x, z, sd);
    o[3] = q2;
    o[4] = q2 > -0.1 ? mesaH(x, z, sd) : 0;
    o[5] = rangeH(x, z, sd, re);
    const e = ergW(x, z, sd);
    o[6] = e;
    if (e > 0) {
      o[7] = 650 * fbmF(x / 5200, z / 5200, 2, sd + 42) + 90 * fbmF(x / 1400, z / 1400, 2, sd + 43);
      o[8] = 55 + 85 * SM2(-0.35, 0.45, fbmF(x / 3600, z / 3600, 2, sd + 41));
      o[9] = starH(S, x, z);
    } else {
      o[7] = 0;
      o[8] = 0;
      o[9] = 0;
    }
    const ev = edgeV(x, z, sd);
    if (ev > -0.1) {
      const s = edgeSandy(e), k = 1 - s, ep = edgeParts(x, z, ev, sd);
      o[18] = ep[0];
      o[19] = k * ep[1];
      o[10] = k * ep[2];
      o[11] = s > 0 ? s * edgeSand(x, z, ev, sd) : 0;
    } else {
      o[10] = 0;
      o[11] = 0;
      o[18] = 0;
      o[19] = 0;
    }
    o[12] = fbmF(x / 300, z / 300, 2, sd + 60);
    o[13] = fbmF(x / 45, z / 45, 2, sd + 61);
    o[14] = fbmF(x / 72, z / 72, 2, sd + 62);
    const u = x * WX + z * WZ, c = -x * WZ + z * WX;
    o[15] = fbmF(u / 4800, c / 1500, 3, sd + 63);
    o[16] = po;
    o[17] = e > 0.05 ? playaIn(x, z, po) : 0;
  });
}
function worldCell(r, q2, x, z, wx, wz, sd, fine, o) {
  worldLand(r, q2 * WCH, x, z, sd, fine, o);
  worldSand(r, q2 * WCH, x, z, wx, wz, sd, fine, o);
}
function worldLand(r, a, x, z, sd, fine, o) {
  const L = r[a], p = r[a + 1], Ptop = r[a + 2], mq = r[a + 3], Hm = r[a + 4], R = r[a + 5], Eg = r[a + 6], nA = r[a + 12], nS = r[a + 15];
  const det = fine ? noise2F(x / 41, z / 41, sd + 70) : 0;
  let h = L + det * 0.6 * (1 - Eg), rock = 0, gravel = 0.3 + 0.4 * SM2(0.25, -0.25, nS) + 0.15 * nA, flat = 1, foot = 0;
  if (p > -0.08 && Ptop > L) {
    const w = SM2(0, 0.08, p + det * 8e-3), t = terrace(w, 3);
    h += (Ptop - L) * (t * 0.92 + 0.08 * SM2(-0.06, 0.01, p));
    const face = riser(w, 3), on = SM2(0, 0.1, w);
    const dx = x - C, dz = z - C, far = SM2(1900, 3300, Math.sqrt(dx * dx + dz * dz)), patch = SM2(0.05, 0.45, nA) * far * (1 - face);
    rock = Math.max(on * (1 - 0.25 * patch), SM2(-0.06, 0, p) * 0.5);
    gravel = gravel * (1 - on) + on * (0.25 * far + 0.6 * patch);
    const streak = on * (1 - face) * far * SM2(0.04, 0.34, nS + 0.3 * nA + 0.15 * det);
    rock *= 1 - 0.85 * streak;
    gravel *= 1 - 0.6 * streak;
    foot = SM2(-0.07, -0.01, p) * SM2(0.12, 0, w);
    flat = 1 - face;
  }
  if (mq > -0.06 && Hm > 0) {
    const w = SM2(0, 0.07, mq + det * 0.01), t = terrace(w, 2) * 0.9 + 0.1 * SM2(-0.05, 0.01, mq);
    if (t > 0) {
      const face = riser(w, 2), on = SM2(0, 0.12, w);
      h += Hm * t;
      rock = Math.max(rock, on, SM2(-0.05, 0, mq) * 0.5);
      flat = Math.min(flat, 1 - face);
      foot = Math.max(foot, SM2(-0.06, -0.01, mq) * SM2(0.12, 0, w));
    }
  }
  if (R > 0.5) {
    h += R + det * 3 * SM2(5, 80, R);
    const on = SM2(10, 45, R);
    rock = Math.max(rock, on);
    gravel = Math.max(gravel * (1 - on), SM2(0, 4, R) * (1 - on) * 0.8);
    flat = Math.min(flat, 1 - on);
  }
  const eA = r[a + 19], eR = eA > 0 ? eA * terrace(r[a + 18], 3) + r[a + 10] : r[a + 10];
  if (eR > 0.5) {
    const top = L + eR + det * 4 * SM2(10, 100, eR);
    if (top > h) {
      const on = SM2(2, 25, top - h);
      h = top;
      rock = Math.max(rock, on);
      flat = Math.min(flat, 1 - on);
    }
  }
  o[0] = h;
  o[2] = rock;
  o[3] = gravel;
  o[18] = flat;
  o[19] = foot;
}
function worldSand(r, a, x, z, wx, wz, sd, fine, o) {
  const L = r[a], Eg = r[a + 6], nA = r[a + 12], nB = r[a + 13], nT = r[a + 14], nS = r[a + 15], nP = r[a + 16] * 0.65, flat = o[18], foot = o[19];
  let h = o[0], rock = o[2], gravel = o[3], sand = 0, mud = 0;
  const eS = r[a + 11];
  if (eS > 0.5 && L + eS > h) {
    const s = SM2(0, 25, L + eS - h);
    h = L + eS;
    rock *= 1 - s;
    gravel *= 1 - s;
  }
  if (Eg > 0.01) {
    const u = x * wx + z * wz, c = -x * wz + z * wx;
    const warp = r[a + 7], Ad = r[a + 8] * Eg, star = r[a + 9] * Eg;
    const lu = x * LX + z * LZ, lc = -x * LZ + z * LX;
    const phi = (lc + warp + 70 * Math.sin(lu / 640 + warp / 290)) / 1300, k = Math.floor(phi), t = phi - k;
    const tc = 0.5 + 0.13 * Math.sin(lu / 430 + k * 2.1);
    const tri = t < tc ? t / tc : (1 - t) / (1 - tc), body = tri > 0.32 ? (tri - 0.32) / 0.68 : 0;
    const life = SM2(-0.45, 0.25, noise2F(lu / 2600 + k * 7.31, k * 3.17, sd + 71));
    let D = Ad * (1 + 0.4 * SM2(10, 200, eS)) * Math.pow(body, 1.35) * (0.3 + 0.7 * life);
    const south = SM2(14600, 17e3, z);
    if (south > 0) {
      const ph3 = (u + 160 * Math.sin(c / 720 + nP * 2) + warp * 0.4) / 640, k3 = Math.floor(ph3), s3 = ph3 - k3;
      const seg = SM2(-0.35, 0.2, noise2F(c / 1500 + k3 * 3.7, k3 * 1.91, sd + 72));
      const T3 = (s3 < 0.72 ? Math.pow(s3 / 0.72, 1.3) : (1 - s3) / 0.28) * (28 + 30 * SM2(-0.3, 0.4, nP)) * (0.3 + 0.7 * seg) * Eg;
      D = D * (1 - south) + T3 * south;
    }
    if (star > 0) D = star + D * (1 - SM2(0, 40, star) * 0.8);
    let small = 0;
    if (fine) {
      const ph2 = (u + 25 * Math.sin(c / 170) + 60 * nA + warp * 0.3) / 110, s2 = ph2 - Math.floor(ph2);
      small = (s2 < 0.74 ? s2 / 0.74 : (1 - s2) / 0.26) * (1 + 3 * body) * SM2(-0.1, 0.25, nA) * Eg * (1 - SM2(20, 60, star));
    }
    const low = Eg * (1 - SM2(0.3, 0.9, rock)) * (1 - r[a + 17]);
    h += D * low;
    sand = (1.5 + 0.045 * D + small) * low;
    mud = SM2(0.36, 0.26, tri) * SM2(0.1, 0.3, nP) * SM2(0.4, 0.8, Eg) * (1 - south) * SM2(20, 5, star);
    sand *= 1 - mud * 0.9;
    rock *= 1 - SM2(0.3, 0.8, Eg) * SM2(4, 20, D * low);
    gravel *= 1 - Eg;
  }
  const keep = 1 - SM2(0.35, 0.75, rock);
  const sheet = keep * (0.1 + 0.12 * SM2(-0.1, 0.4, nA) + 1.3 * SM2(0.02, 0.4, nS + 0.08 * nA)) * (1 + 1.5 * SM2(-0.3, 0.3, Eg - 0.2)) * (1 - mud);
  if (sheet > sand) sand = sheet;
  sand += foot * 1.8 * keep;
  gravel *= 1 - SM2(0.3, 1.2, sand);
  const tufts = SM2(0.26, 0.42, nB) * SM2(1.2, 0.35, sand) * keep * flat * 0.24 * (1 - Eg);
  const aloe = SM2(0.2, 0.42, -nB) * Math.min(1, SM2(0.05, 0.3, rock) * SM2(0.7, 0.35, rock) + gravel * 0.35) * (1 - Eg) * 0.8;
  const thorn = SM2(0.32, 0.5, nT) * SM2(1, 0.4, sand) * keep * flat * 0.18 * (1 - SM2(0.2, 0.5, Eg)) * SM2(85, 60, h - L);
  o[0] = h;
  o[1] = sand;
  o[2] = rock;
  o[3] = gravel;
  o[4] = mud;
  o[5] = 0;
  o[6] = 0;
  o[7] = 0;
  o[8] = 0;
  o[9] = 0;
  o[10] = thorn;
  o[11] = aloe;
  o[12] = 0;
  o[13] = Math.max(tufts, aloe * 0.3) * (1 - SM2(0.3, 0.6, rock));
  o[14] = tufts;
  o[15] = 0;
  o[16] = 0;
  o[17] = keep;
}

// src/world/places/desert.js
var meta3 = {
  id: "desert",
  name: "Dune desert",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  world: WORLD,
  home: [HOME, HOME],
  start: [734, 2236],
  startYaw: 0.82,
  // on the rock above the oasis (from the home corner)
  wind: [6, 1.7],
  // prevailing wind, m/s (x, z): from the west-north-west. Under what lifts sand on the flat
  // (7 m/s) but for the strongest gusts, so that it streams off the windward slopes and crests,
  // where the air speeds up, while the plain between lies still
  airTemp: 33,
  snowLine: 6e3,
  look: "desert",
  devils: true,
  // late afternoon: a low sun in the west-north-west, so the slip faces stand in shade
  sky: { sunDir: [-0.8, 0.36, -0.3], sunColor: [1, 0.8, 0.56, 2.3], skyTop: [0.08, 0.24, 0.6], skyMid: [0.52, 0.66, 0.78], skyHorizon: [0.94, 0.64, 0.38], fog: [0.88, 0.64, 0.42, 15e-5], hazeHeight: 420, hazeFloor: 18, farHaze: 13e3, exposure: 0.41, leaf: [0.11, 0.16, 0.05, 0.22] },
  // leaf: torn palm fronds are green, a few straw
  weather: { cloudiness: 0.16, humidity: 0.3, gust: 0.3, shed: 0 },
  // shed: how readily crowns drop leaves in a calm (palms do not)
  // none grow here by themselves; these are what the bloom power brings up: a desert after rain (poppy orange,
  // sand verbena purple, desert marigold yellow), and bunch grass, dry and pale
  flowers: { colors: [[0.86, 0.44, 0.08], [0.54, 0.25, 0.68], [0.88, 0.72, 0.14]], centre: [0.34, 0.21, 0.05], stem: [0.18, 0.23, 0.1], cup: 0.35, head: 0.1, height: 0.4 },
  grass: { green: [0.17, 0.2, 0.085], dry: [0.48, 0.4, 0.22] },
  poolLevel: POOL
};
var SM3 = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
var OAS = null;
var oases = (seed) => OAS && OAS.seed === seed ? OAS.list : (OAS = { seed, list: OASES.map(([x, z], q2) => {
  const lo = macro(x, z, seed, seed + 1e3), a = 6.283 * (Math.sin(q2 * 12.9898 + seed * 0.37) * 43758.5453 % 1);
  return { x, z, lo, pool: lo - 1.3, ca: Math.cos(a), sa: Math.sin(a) };
}) }).list;
function trim(n, ground, layers) {
  const T = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) T[k] = ground[k] + layers[k * 4];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, m = Math.max(T[k - 1], T[k + 1], T[k - n], T[k + n]), ex = T[k] - m - 1;
    if (ex > 0.2) {
      const s = Math.min(layers[k * 4], ex);
      layers[k * 4] -= s;
      ground[k] -= ex - s;
    }
  }
}
function generate3(v, seed, progress, info) {
  const n = v.n, cell = v.cell, N = n * n, coarse = !!(info && info.coarse), fine = !coarse;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);
  const soil = new Float32Array(N * 4);
  const paint = new Uint8Array(N * 4);
  const veg = fine ? new Uint8Array(N * 7) : null;
  const damp = new Uint8Array(N);
  const bed01 = new Uint8Array(N);
  const wl = Math.hypot(meta3.wind[0], meta3.wind[1]), wx = meta3.wind[0] / wl, wz = meta3.wind[1] / wl;
  const sd = seed + 1e3;
  const hr = homeRange(v), HS = hr ? homeSetup(v, seed, hr) : null;
  const WG = worldGrid(v, seed, coarse), rowW = new Float32Array(n * WCH);
  const DG = drainGrid(v, seed), rowD = new Float32Array(n * 3);
  const OA = oases(seed).filter((o) => o.x > v.x0 - 1e3 && o.z > v.z0 - 1e3 && o.x < v.x0 + n * cell + 1e3 && o.z < v.z0 + n * cell + 1e3);
  const x1 = v.x0 + n * cell, z1 = v.z0 + n * cell;
  const PL = PLAYAS.filter((b) => {
    const R = Math.max(b.a, b.b) * 1.45;
    return b.x + R > v.x0 && b.x - R < x1 && b.z + R > v.z0 && b.z - R < z1;
  });
  const oh = new Float64Array(NO), ow = new Float64Array(NO);
  const hc = HOME + SIZE / 2;
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    const z = v.z0 + (j + 0.5) * cell;
    DG.row(j, rowD);
    const homeRowOn = HS && j >= hr.j0 && j < hr.j1;
    if (homeRowOn) homeRow(HS, j);
    if (z > HOME - 20 && z < HOME + SIZE + 20) {
      const ia = Math.max(0, Math.min(n, Math.ceil((HOME - 20 - v.x0) / cell - 0.5))), ib = Math.max(ia, Math.min(n, Math.ceil((HOME + SIZE + 20 - v.x0) / cell - 0.5)));
      WG.row(j, rowW, 0, ia);
      WG.row(j, rowW, ib, n);
    } else WG.row(j, rowW);
    for (let i = 0; i < n; i++) {
      const x = v.x0 + (i + 0.5) * cell, k = j * n + i;
      let wH = 0;
      if (homeRowOn && i >= hr.i0 && i < hr.i1) {
        const ax = Math.abs(x - hc) - SIZE / 2, az = Math.abs(z - hc) - SIZE / 2;
        const out = ax > 0 || az > 0 ? Math.sqrt((ax > 0 ? ax * ax : 0) + (az > 0 ? az * az : 0)) : Math.max(ax, az);
        wH = out < 0 ? 1 : SM3(380, 90, out + 50 * HS.rs[(i - hr.i0) * 12 + 1]);
      }
      let o;
      if (wH > 0) homeCell(HS, i - hr.i0, x, z, wx, wz, oh);
      if (wH < 1) worldCell(rowW, i, x, z, wx, wz, sd, fine, ow);
      if (wH >= 1) o = oh;
      else if (wH <= 0) o = ow;
      else {
        for (let s = 0; s < NO; s++) ow[s] = oh[s] * wH + ow[s] * (1 - wH);
        ow[16] = wH >= 0.5 ? oh[16] : 0;
        o = ow;
      }
      let h = o[0], sand = o[1], rock = o[2], gravel = o[3], mud = o[4], green = o[5], water = o[6];
      let palm = o[7], scrub = o[8], grass = o[9], thorn = o[10], aloe = o[11], reed = o[12], fuel = o[13], tufts = o[14], wet = o[15];
      bed01[k] = o[16];
      const dd = rowD[i * 3];
      if (dd < 1e3) {
        const B = rowD[i * 3 + 1], hw = rowD[i * 3 + 2], cut = cutAt(dd, B, hw), top = h + sand;
        const inc = h - B;
        if (cut < top) {
          if (cut < h) {
            h = cut;
            sand = 0;
          } else sand = cut - h;
          const inBed = SM3(hw + 4, hw - 2, dd), wallUp = cut - B - 2.6;
          gravel = Math.max(gravel * (1 - inBed), inBed * 0.9, SM3(hw + 12, hw, dd) * 0.6);
          rock = Math.max(rock * (1 - inBed), SM3(2, 10, wallUp) * (1 - inBed));
          mud *= 1 - inBed;
          tufts *= 1 - inBed;
          aloe *= 1 - inBed * 0.7;
          thorn *= 1 - inBed;
        }
        if (wH < 1) {
          const lowW = SM3(35, 8, inc) * (1 - wH);
          const nB = rowW[i * WCH + 13], nT = rowW[i * WCH + 14];
          scrub = Math.max(scrub, SM3(hw - 3, hw + 5, dd) * SM3(hw + 50, hw + 14, dd) * SM3(-0.05, 0.3, nB + 0.1) * lowW * 0.6);
          thorn = Math.max(thorn, SM3(hw + 150, hw + 40, dd) * SM3(hw + 4, hw + 22, dd) * SM3(0, 0.3, nT + 0.12) * lowW * 0.6 * SM3(1.6, 0.6, sand));
          fuel = Math.max(fuel, scrub);
        }
      }
      for (let q2 = 0; q2 < PL.length; q2++) {
        const b = PL[q2], ax = x - b.x, az = z - b.z;
        const R = (b.a > b.b ? b.a : b.b) * 1.45;
        if (ax > R || ax < -R || az > R || az < -R) continue;
        const u = (ax * b.c + az * b.s) / b.a, w = (-ax * b.s + az * b.c) / b.b, e = Math.sqrt(u * u + w * w) + rowW[i * WCH + 16] + rowW[i * WCH + 12] * 0.03;
        const pw = SM3(1, 0.86, e) * SM3(24, 8, h - b.level);
        if (pw <= 0) continue;
        const lev = b.level - 0.45 * SM3(1, 0.1, e);
        h = h * (1 - pw) + lev * pw;
        sand *= 1 - pw;
        rock *= 1 - pw;
        gravel *= 1 - pw;
        mud = Math.max(mud, pw);
        tufts *= 1 - pw;
        aloe *= 1 - pw;
        thorn *= 1 - pw;
        scrub *= 1 - pw;
        fuel *= 1 - pw;
        if (b.lake > 0) {
          const lk = b.level - 0.45 + b.lake;
          if (h < lk && pw > 0.98) water = lk - h;
          wet = Math.max(wet, water > 0 ? 1 : 0.7 * SM3(0.6, 0.05, h - lk));
        }
      }
      for (let q2 = 0; q2 < OA.length; q2++) {
        const oa = OA[q2], ax = x - oa.x, az = z - oa.z, d2 = ax * ax + az * az;
        if (d2 > 960 * 960) continue;
        const nB = rowW[i * WCH + 13], nT = rowW[i * WCH + 14], nA = rowW[i * WCH + 12];
        const ou = (ax * oa.ca + az * oa.sa) / 1.8, ow2 = (az * oa.ca - ax * oa.sa) / 0.85, odP = Math.sqrt(d2) + nB * 12;
        const od = Math.min(Math.sqrt(ou * ou + ow2 * ow2), Math.sqrt(d2) * 1.4) + nB * 12 + nA * 60, near = SM3(30, 10, Math.abs(h - oa.lo)), oasis = SM3(420, 190, od) * (1 - rock * 0.6) * Math.max(near, SM3(260, 140, od));
        h = h * (1 - oasis) + oa.lo * oasis;
        h -= SM3(150, 26, odP) * 4.6;
        h += SM3(200, 160, odP) * SM3(120, 160, odP) * 0.7;
        const open = oasis * near;
        sand *= (1 - SM3(470, 280, od) * near) * (1 - SM3(110, 60, odP) * 0.8);
        rock *= 1 - SM3(300, 170, od) * near;
        gravel *= 1 - SM3(300, 150, od) * near;
        const patch = nB, lush = SM3(440, 200, od) * SM3(70, 92, odP) * Math.max(open, SM3(260, 160, od));
        grass = Math.max(grass, lush * (0.55 + 0.45 * SM3(-0.3, 0.3, patch)) * SM3(290, 210, odP));
        green = Math.max(green, lush * 0.8);
        fuel = Math.max(fuel, lush * 0.5);
        palm = Math.max(palm, SM3(76, 96, odP) * SM3(410, 220, od) * SM3(-0.22, 0.14, nT + 0.08 + 0.15 * SM3(320, 120, od)) * Math.max(open, SM3(260, 160, od)));
        reed = Math.max(reed, SM3(150, 124, odP) * SM3(80, 100, odP) * (0.5 + 0.5 * SM3(-0.3, 0.2, patch)));
        thorn = Math.max(thorn, SM3(950, 560, od) * SM3(300, 420, od) * 0.65 * SM3(0, 0.34, nT + 0.12));
        green = Math.max(green, lush * (0.6 + 0.4 * SM3(-0.2, 0.4, patch)) + palm * 0.5);
        fuel = Math.max(fuel, grass * 0.9, reed * 0.5);
        if (odP < 158 && h < oa.pool) water = oa.pool - h;
        wet = Math.max(wet, water > 0 ? 1 : 0.8 * SM3(2.5, 0.3, h - oa.pool) * SM3(320, 160, od));
      }
      ground[k] = h;
      layers[k * 4] = sand > 0 ? sand : 0;
      layers[k * 4 + 3] = water;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = water > 0 ? 0 : Math.min(1, fuel);
      soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(palm, thorn * 0.55));
      if (veg) {
        const dry = water > 0 || rock > 0.4 ? 0 : 255;
        const leanP = palm * SM3(0.24, 0.72, Math.max(wet, reed * 0.9));
        veg[k * 7] = Math.round(Math.min(1, palm) * dry);
        veg[k * 7 + 1] = Math.round(Math.min(1, scrub * 1.4) * dry);
        veg[k * 7 + 2] = Math.round(Math.min(1, Math.max(grass * 0.9, tufts * 0.09)) * dry);
        veg[k * 7 + 3] = Math.round(Math.min(1, thorn) * dry);
        veg[k * 7 + 4] = Math.round(Math.min(1, aloe) * dry);
        veg[k * 7 + 5] = Math.round(255 * Math.min(1, reed) * (water > 0.45 || rock > 0.4 ? 0 : 1));
        veg[k * 7 + 6] = Math.round(Math.min(1, leanP * 1.15) * dry);
      }
      paint[k * 4] = Math.round(255 * Math.min(1, rock));
      paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 2] = Math.round(255 * Math.min(1, mud));
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, green));
    }
  }
  if (fine) {
    trim(n, ground, layers);
    settle(n, cell, ground, layers, 0, 0.6);
    trim(n, ground, layers);
  }
  if (info) info.beds = { wadi: bed01 };
  const sources = [];
  const spring = (x, z, level) => {
    if (x >= v.x0 && z >= v.z0 && x < x1 && z < z1) sources.push({ x: x - v.x0, z: z - v.z0, rate: 0.035, radius: 14, level });
  };
  spring(HOME + OASIS[0], HOME + OASIS[1], POOL);
  for (const oa of OA) spring(oa.x, oa.z, oa.pool);
  const SC = [0.88, 0.96, 0.82, 1, 0.8, 0.85, 1], IX = [0, 6, 3, 1, 4, 5, 2];
  const plants = fine ? scatterFast(v, [
    {
      name: "palm",
      spacing: 6.4,
      size: [0.68, 1.38],
      seed: seed + 101,
      siblings: { max: 1, radius: [2.8, 5.8], sizeScale: [0.58, 0.86], chance: 0.52 }
    },
    { name: "leanpalm", spacing: 7, size: [0.76, 1.3], seed: seed + 115 },
    {
      name: "thorn",
      spacing: 13.8,
      size: [0.72, 1.38],
      seed: seed + 107,
      siblings: { max: 2, radius: [3.8, 8.8], sizeScale: [0.46, 0.76], chance: 0.56 }
    },
    { name: "scrub", spacing: 3.4, size: [0.7, 1.6], seed: seed + 103 },
    { name: "aloe", spacing: 3.6, size: [0.7, 1.7], seed: seed + 109 },
    { name: "reed", spacing: 1.25, size: [0.9, 1.7], seed: seed + 111 },
    { name: "grass", spacing: 1.25, size: [0.75, 1.5], seed: seed + 105 }
  ], (q2, k) => veg[k * 7 + IX[q2]] / 255 * SC[q2]) : null;
  return { ground, layers, soil, paint, sources, plants, damp };
}

// src/world/places/snow.js
var snow_exports = {};
__export(snow_exports, {
  generate: () => generate4,
  meta: () => meta4
});

// src/world/places/snow-noise.js
var GX2 = new Float64Array([1, 1, -1, -1, 1.4142, -1.4142, 0, 0]);
var GY2 = new Float64Array([1, -1, 1, -1, 0, 0, 1.4142, -1.4142]);
function noise22(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const sa = Math.imul(seed, 2654435761), hx0 = Math.imul(ix, 668265261), hx1 = Math.imul(ix + 1, 668265261), hy0 = Math.imul(iy, 374761393), hy1 = Math.imul(iy + 1, 374761393);
  let h = hx0 ^ hy0 ^ sa;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  const ga = (h ^ h >>> 16) & 7;
  h = hx1 ^ hy0 ^ sa;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  const gb = (h ^ h >>> 16) & 7;
  h = hx0 ^ hy1 ^ sa;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  const gc = (h ^ h >>> 16) & 7;
  h = hx1 ^ hy1 ^ sa;
  h = Math.imul(h ^ h >>> 15, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  const gd = (h ^ h >>> 16) & 7;
  const a = gr(ga, fx, fy), b = gr(gb, fx - 1, fy), c = gr(gc, fx, fy - 1), d = gr(gd, fx - 1, fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
function gr(g, x, y) {
  switch (g) {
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
function fbm2(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    s += a * noise22(x * f, y * f, seed + i * 131);
    f *= lac;
    a *= gain;
  }
  return s;
}
function ridged2(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2) {
  let s = 0, a = 0.5, f = 1, w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise22(x * f, y * f, seed + i * 197));
    n *= n;
    s += n * a * w;
    w = Math.min(1, Math.max(0, n * 1.6));
    f *= lac;
    a *= gain;
  }
  return s;
}
var TABLES = /* @__PURE__ */ new Map();
function tables(seed) {
  let t = TABLES.get(seed);
  if (t) return t;
  const P = new Int32Array(2048), G = new Float64Array(2048);
  let s = seed * 2654435761 >>> 0 || 1;
  const rnd = () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1024; i++) P[i] = i;
  for (let i = 1023; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const q2 = P[i];
    P[i] = P[j];
    P[j] = q2;
  }
  for (let i = 0; i < 1024; i++) {
    P[i + 1024] = P[i];
    const a = (i + rnd() * 0.6) / 1024 * Math.PI * 2 * 7;
    G[i * 2] = Math.cos(a);
    G[i * 2 + 1] = Math.sin(a);
  }
  t = { P, G };
  TABLES.set(seed, t);
  if (TABLES.size > 64) TABLES.delete(TABLES.keys().next().value);
  return t;
}
function noiseOf(seed = 0) {
  const { P, G } = tables(seed | 0);
  const gn = (x, y) => {
    const fx0 = Math.floor(x), fy0 = Math.floor(y), fx = x - fx0, fy = y - fy0;
    const ix = fx0 & 1023, iy = fy0 & 1023;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const p0 = P[ix], p1 = P[ix + 1];
    const a = P[p0 + iy] << 1, b = P[p1 + iy] << 1, c = P[p0 + iy + 1] << 1, d = P[p1 + iy + 1] << 1;
    const na = G[a] * fx + G[a + 1] * fy, nb = G[b] * (fx - 1) + G[b + 1] * fy;
    const nc = G[c] * fx + G[c + 1] * (fy - 1), nd = G[d] * (fx - 1) + G[d + 1] * (fy - 1);
    const ab = na + (nb - na) * u;
    return (ab + (nc + (nd - nc) * u - ab) * v) * 1.4142;
  };
  const fbm3 = (x, y, octaves, gain = 0.5, lac = 2) => {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < octaves; i++) {
      s += a * gn(x * f + i * 17.31, y * f - i * 9.17);
      f *= lac;
      a *= gain;
    }
    return s;
  };
  const ridged3 = (x, y, octaves, gain = 0.5, lac = 2) => {
    let s = 0, a = 0.5, f = 1, w = 1;
    for (let i = 0; i < octaves; i++) {
      let n = 1 - Math.abs(gn(x * f + i * 17.31, y * f - i * 9.17));
      n *= n;
      s += n * a * w;
      w = n * 1.8;
      if (w > 1) w = 1;
      f *= lac;
      a *= gain;
    }
    return s;
  };
  return { gn, fbm: fbm3, ridged: ridged3 };
}
function cubicLattice(v, step, fn, channels = 1) {
  const st = step;
  const i0 = Math.floor(v.x0 / st) - 2, j0 = Math.floor(v.z0 / st) - 2;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 3 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 3 - j0;
  const a = new Float32Array(ni * nj * channels);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) fn((i0 + i) * st, (j0 + j) * st, a, (j * ni + i) * channels);
  const C2 = channels;
  const get = (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 1 ? 1 : fx > ni - 2.001 ? ni - 2.001 : fx;
    fz = fz < 1 ? 1 : fz > nj - 2.001 ? nj - 2.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j;
    const u2 = u * u, u3 = u2 * u, w2 = w * w, w3 = w2 * w;
    const ax = -0.5 * u3 + u2 - 0.5 * u, bx = 1.5 * u3 - 2.5 * u2 + 1, cx = -1.5 * u3 + 2 * u2 + 0.5 * u, dx = 0.5 * u3 - 0.5 * u2;
    const az = -0.5 * w3 + w2 - 0.5 * w, bz = 1.5 * w3 - 2.5 * w2 + 1, cz = -1.5 * w3 + 2 * w2 + 0.5 * w, dz = 0.5 * w3 - 0.5 * w2;
    let k = ((j - 1) * ni + i - 1) * C2 + c, s = 0;
    s += az * (ax * a[k] + bx * a[k + C2] + cx * a[k + 2 * C2] + dx * a[k + 3 * C2]);
    k += ni * C2;
    s += bz * (ax * a[k] + bx * a[k + C2] + cx * a[k + 2 * C2] + dx * a[k + 3 * C2]);
    k += ni * C2;
    s += cz * (ax * a[k] + bx * a[k + C2] + cx * a[k + 2 * C2] + dx * a[k + 3 * C2]);
    k += ni * C2;
    s += dz * (ax * a[k] + bx * a[k + C2] + cx * a[k + 2 * C2] + dx * a[k + 3 * C2]);
    return s;
  };
  const lin = (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * C2 + c, kx = k + C2, kz = k + ni * C2;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C2] - a[kz] - a[kx] + a[k]) * u) * w;
  };
  const near = (x, z, c = 0) => {
    let fx = Math.round(x / st) - i0, fz = Math.round(z / st) - j0;
    fx = fx < 0 ? 0 : fx > ni - 1 ? ni - 1 : fx;
    fz = fz < 0 ? 0 : fz > nj - 1 ? nj - 1 : fz;
    return a[(fz * ni + fx) * C2 + c];
  };
  return { get, lin, near, step: st, data: a, ni, nj, i0, j0 };
}
var smooth2 = (a, b, x) => {
  let t = (x - a) / (b - a);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
};
function cubicAt(x, z, st, at) {
  const fx = x / st, fz = z / st, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
  const u2 = u * u, u3 = u2 * u, w2 = w * w, w3 = w2 * w;
  const ax = -0.5 * u3 + u2 - 0.5 * u, bx = 1.5 * u3 - 2.5 * u2 + 1, cx = -1.5 * u3 + 2 * u2 + 0.5 * u, dx = 0.5 * u3 - 0.5 * u2;
  const az = -0.5 * w3 + w2 - 0.5 * w, bz = 1.5 * w3 - 2.5 * w2 + 1, cz = -1.5 * w3 + 2 * w2 + 0.5 * w, dz = 0.5 * w3 - 0.5 * w2;
  const row = (q2) => ax * at(i - 1, q2) + bx * at(i, q2) + cx * at(i + 1, q2) + dx * at(i + 2, q2);
  return az * row(j - 1) + bz * row(j) + cz * row(j + 1) + dz * row(j + 2);
}

// src/world/places/snow-home.js
var SIZE2 = 3072;
var VALLEY = [[2420, 560], [2160, 800], [1900, 1080], [1660, 1340], [1500, 1560], [1340, 1790], [1150, 2060], [930, 2330], [700, 2600], [440, 2860], [150, 3110]];
var LAKE = [1560, 1470];
var PEAK = [2620, 420];
var LAKE_LEVEL = 121;
var vs = curve(VALLEY);
var vlen = vs[vs.length - 1];
var sLake = (() => {
  let best = 1e9, s = 0;
  for (let k = 0; k < vs.length; k += 3) {
    const d = Math.hypot(vs[k] - LAKE[0], vs[k + 1] - LAKE[1]);
    if (d < best) {
      best = d;
      s = vs[k + 2];
    }
  }
  return s;
})();
function floorAt(s) {
  const head = 250 - (250 - 124) * smooth2(0, sLake - 150, s);
  const below = 113 - (113 - 18) * smooth2(sLake + 190, vlen - 250, s);
  return s < sLake + 150 ? head : below + (124 - 113) * (1 - smooth2(sLake + 150, sLake + 230, s));
}
var sBed = sLake + 160;
var SPRING = (() => {
  for (let k = 0; k < vs.length; k += 3) if (vs[k + 2] > sBed && floorAt(vs[k + 2]) <= 55) return [vs[k], vs[k + 1], vs[k + 2]];
  return [vs[vs.length - 3], vs[vs.length - 2], vlen];
})();
function nearValley(x, z) {
  let best = 1e18, s = 0;
  for (let k = 0; k < vs.length; k += 3) {
    const dx = x - vs[k], dz = z - vs[k + 1], d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      s = vs[k + 2];
    }
  }
  return [Math.sqrt(best), s];
}
var BAND2 = 300;
var OUT = 1e3;
var MOUTH_H = VALLEY[VALLEY.length - 1];
function homeWeight(x, z) {
  const dx = Math.max(HOME - x, x - HOME - SIZE2), dz = Math.max(HOME - z, z - HOME - SIZE2);
  if (dx >= OUT || dz >= OUT) return 0;
  const sd = dx <= 0 && dz <= 0 ? -Math.max(dx, dz) : -Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dz, 0) ** 2);
  const w = smooth2(-OUT, BAND2, sd);
  if (w <= 0) return 0;
  const mx = x - HOME - MOUTH_H[0], mz = z - HOME - MOUTH_H[1], m2 = mx * mx + mz * mz;
  return m2 >= 450 * 450 ? w : w * smooth2(100, 450, Math.sqrt(m2));
}
function homeFields(v, seed) {
  const x1 = v.x0 + v.n * v.cell, z1 = v.z0 + v.n * v.cell;
  if (x1 <= HOME - OUT || z1 <= HOME - OUT || v.x0 >= HOME + SIZE2 + OUT || v.z0 >= HOME + SIZE2 + OUT) return null;
  const st = Math.max(12, v.cell);
  const cl = (q2) => Math.min(SIZE2 + OUT, Math.max(-OUT, q2));
  const ax = cl(v.x0 - HOME), az = cl(v.z0 - HOME), bx = cl(x1 - HOME), bz = cl(z1 - HOME);
  const i0 = Math.floor(ax / st) - 1, j0 = Math.floor(az / st) - 1, ni = Math.ceil(bx / st) + 2 - i0, nj = Math.ceil(bz / st) + 2 - j0;
  const C2 = 6, a = new Float32Array(ni * nj * C2);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const x = (i0 + i) * st, z = (j0 + j) * st, o = (j * ni + i) * C2;
    const [d, s] = nearValley(x, z);
    a[o] = d;
    a[o + 1] = s;
    a[o + 2] = ridged2(x / 900, z / 900, 5, seed + 3);
    a[o + 3] = fbm2(x / 1100, z / 1100, 3, seed + 5);
    a[o + 4] = fbm2(x / 300, z / 300, 3, seed + 7);
    a[o + 5] = fbm2(x / 90, z / 90, 2, seed + 17);
  }
  const get = (x, z, c) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * C2 + c, kx = k + C2, kz = k + ni * C2;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C2] - a[kz] - a[kx] + a[k]) * u) * w;
  };
  const all = (x, z, out) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k0 = (j * ni + i) * C2;
    for (let c = 0; c < C2; c++) {
      const k = k0 + c, kx = k + C2, kz = k + ni * C2;
      out[c] = a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C2] - a[kz] - a[kx] + a[k]) * u) * w;
    }
  };
  return { get, all };
}
var FV = new Float64Array(6);
function homeGround(F2, x, z, seed, fine = true, n110 = NaN, n34 = NaN) {
  F2.all(x, z, FV);
  const d = FV[0], s0 = FV[1], n90 = FV[5];
  const half = 142 + 60 * smooth2(0, vlen * 0.5, s0) + FV[4] * 150 + FV[3] * 60;
  const e = Math.max(45, half * 0.5 + 15 * n90), u = d - e;
  const s = s0 + 110 * n90 * smooth2(30, 90, d) * (1 - smooth2(e + 15, e + 95, d));
  const fl = floorAt(s);
  const t = (u <= -15 ? 0 : u < 15 ? (u + 15) * (u + 15) / 60 : u) / 900;
  const wall = 300 * (1 - Math.exp(-t * 1.8)) + 60 * t;
  const pk = Math.hypot(x - PEAK[0], z - PEAK[1]);
  const horn = 170 * Math.pow(Math.max(0, 1 - pk / 900), 1.6) + 60 * Math.max(0, 1 - pk / 260);
  const st = smooth2(0.04, 0.5, t);
  let rough = (FV[2] * 330 + FV[3] * 90) * st;
  if (fine) {
    if (n110 !== n110) n110 = fbm2(x / 110, z / 110, 4, seed + 9);
    if (n34 !== n34) n34 = fbm2(x / 34, z / 34, 3, seed + 11);
    rough += n110 * 16 * smooth2(0, 0.4, t) + n34 * 3.5 * smooth2(0.02, 0.3, t);
  } else if (n110 === n110) rough += n110 * 16 * smooth2(0, 0.4, t);
  let h = fl + wall + horn * smooth2(0, 0.5, t) + rough;
  if (h > fl) h = fl + 700 * (1 - Math.exp(-(h - fl) / 700));
  if (fine && t < 0.2) h += fbm2(x / 60, z / 60, 3, seed + 13) * 2.2 * (1 - smooth2(0, 0.2, t));
  const mo = Math.abs(s - (sLake + 150));
  if (mo < 70 && t < 0.5) h += 11 * smooth2(70, 0, mo) * (1 - smooth2(0, 0.5, t)) * (1 - 0.75 * smooth2(26, 8, d));
  const lx = (x - LAKE[0]) * 0.8, lz = (z - LAKE[1]) * 1.15;
  if (t < 0.25 && lx * lx + lz * lz < 240 * 240) {
    const ld = Math.hypot(lx, lz) + fbm2(x / 90, z / 90, 3, seed + 15) * 30;
    h -= smooth2(175, 50, ld) * 7.5 * (1 - smooth2(0, 0.25, t));
  }
  return h;
}
function homeLakeIce(h, d, s) {
  if (h < LAKE_LEVEL && s > sLake - 330 && s < sLake + 112 && d < 330) {
    const depth = LAKE_LEVEL - h;
    return Math.min(depth, 0.4 + 1.1 * smooth2(0.5, 3, depth) * smooth2(sLake + 100, sLake - 100, s));
  }
  return 0;
}

// src/world/places/snow-net.js
var GRID = 192;
var NG = WORLD / GRID;
var BUCKET = 384;
var NB = WORLD / BUCKET + 2;
var LAKES = [
  { name: "big lake", x: 6900, z: 14700, level: 6, reach: 2600, depth: 32 },
  { name: "north-east lake", x: 14600, z: 4700, level: 34, reach: 2e3, depth: 26 },
  { name: "east lake", x: 18e3, z: 11700, level: 21, reach: 2200, depth: 30 },
  { name: "north-west lake", x: 4300, z: 7500, level: 47, reach: 1700, depth: 22 },
  { name: "south high lake", x: 12700, z: 18100, level: 430, reach: 900, depth: 14, base: 40 },
  { name: "north high lake", x: 9700, z: 3400, level: 290, reach: 900, depth: 12, base: 25 }
];
var MOUTH2 = [HOME + 150, HOME + 3110];
var MOUTH_DIR = (() => {
  const n = vs.length;
  const dx = vs[n - 3] - vs[n - 9], dz = vs[n - 2] - vs[n - 8], l = Math.hypot(dx, dz);
  return [dx / l, dz / l];
})();
var HOME_AREA = 256;
var HEAD = 170;
var THRESHOLD = 8;
var segProfile = (A) => {
  const r = Math.sqrt(A);
  return [Math.max(3, 6.5 * (r - 1.2)), 50 + 11 * r, 60 + 9 * r];
};
var SLOPE = 0.75;
var TAU = 9;
var TAU_X = 4;
var STRIDE = 18;
function edgeOf(seed) {
  const N = noiseOf(seed + 511);
  return (x, z, width) => {
    const d = Math.min(x, z, WORLD - x, WORLD - z), wd = width * (1 + 0.42 * N.fbm(x / 2600, z / 2600, 2));
    const t = Math.min(1, Math.max(0, 1 - d / wd));
    return t * t * (3 - 2 * t);
  };
}
function reliefOf(seed) {
  const N1 = noiseOf(seed + 501), N2 = noiseOf(seed + 503), nearEdge2 = edgeOf(seed);
  const out = [0, 0, 0, 0];
  return (x, z) => {
    const edge = nearEdge2(x, z, 2200);
    const mass = 0.72 + 0.62 * smooth2(-0.32, 0.42, N1.fbm(x / 6800, z / 6800, 3));
    const wx = x + 900 * N2.fbm(x / 4200 + 3.1, z / 4200, 2), wz = z + 900 * N2.fbm(x / 4200, z / 4200 - 7.7, 2);
    const rg = N1.ridged(wx / 2900, wz / 2900, 3);
    out[0] = mass * (0.55 + 0.72 * rg) * (1 + 0.35 * edge);
    out[1] = rg;
    out[2] = edge;
    out[3] = mass;
    out.wx = wx;
    out.wz = wz;
    return out;
  };
}
var cache = /* @__PURE__ */ new Map();
function network2(seed) {
  let net = cache.get(seed);
  if (!net) {
    net = build(seed);
    cache.set(seed, net);
    if (cache.size > 4) cache.delete(cache.keys().next().value);
  }
  return net;
}
function segDist(px, pz, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1;
  let t = ((px - ax) * ux + (pz - az) * uz) / l2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - ux * t, pz - az - uz * t);
}
function build(seed) {
  const t0 = performance.now();
  const N1 = noiseOf(seed + 401), N2 = noiseOf(seed + 409), nearEdge2 = edgeOf(seed);
  const N = NG * NG;
  const px = new Float64Array(N), pz = new Float64Array(N), blocked = new Uint8Array(N);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
    const k = j * NG + i;
    px[k] = (i + 0.5 + 0.72 * (rand2(i, j, seed + 11) - 0.5)) * GRID;
    pz[k] = (j + 0.5 + 0.72 * (rand2(i, j, seed + 12) - 0.5)) * GRID;
    if (px[k] > HOME && px[k] < HOME + SIZE2 && pz[k] > HOME && pz[k] < HOME + SIZE2) blocked[k] = 1;
  }
  let mouth = -1;
  {
    let best = 1e9;
    for (let k = 0; k < N; k++) if (!blocked[k]) {
      const d = Math.hypot(px[k] - MOUTH2[0], pz[k] - MOUTH2[1]);
      if (d < best) {
        best = d;
        mouth = k;
      }
    }
  }
  px[mouth] = MOUTH2[0] + MOUTH_DIR[0] * 30;
  pz[mouth] = MOUTH2[1] + MOUTH_DIR[1] * 30;
  const tr0 = [px[mouth], pz[mouth]], tr1 = [px[mouth] + MOUTH_DIR[0] * 800, pz[mouth] + MOUTH_DIR[1] * 800];
  const lie = (x, z) => {
    let cone = 1e9;
    for (const L of LAKES) cone = Math.min(cone, Math.hypot(x - L.x, z - L.z) * 0.03 + (L.base || 0));
    const edge = nearEdge2(x, z, 1600);
    const hd = Math.max(HOME - x, x - HOME - SIZE2, HOME - z, z - HOME - SIZE2);
    const bump = hd > 0 ? 160 * Math.exp(-hd * hd / (260 * 260)) * smooth2(300, 900, Math.hypot(x - MOUTH2[0], z - MOUTH2[1])) : 0;
    const trench = -260 * smooth2(420, 0, segDist(x, z, tr0[0], tr0[1], tr1[0], tr1[1]));
    return cone + 450 * edge + bump + trench + 330 * N1.fbm(x / 5200, z / 5200, 3) + 110 * N2.fbm(x / 1700, z / 1700, 2) + 35 * N1.fbm(x / 600, z / 600, 2);
  };
  const B = new Float64Array(N);
  for (let k = 0; k < N; k++) B[k] = lie(px[k], pz[k]);
  const down = new Int32Array(N).fill(-2), order = new Int32Array(N), basin = new Int8Array(N).fill(-1);
  let no = 0;
  const heap = new MinHeap();
  const lakeNode = LAKES.map((L, li) => {
    let best = 1e9, kk = -1;
    for (let k = 0; k < N; k++) if (!blocked[k]) {
      const d = Math.hypot(px[k] - L.x, pz[k] - L.z);
      if (d < best) {
        best = d;
        kk = k;
      }
    }
    px[kk] = L.x;
    pz[kk] = L.z;
    down[kk] = -1;
    basin[kk] = li;
    heap.push(B[kk] - 1e6, kk);
    return kk;
  });
  const seen = new Uint8Array(N);
  while (heap.size) {
    const k = heap.pop();
    if (seen[k]) continue;
    seen[k] = 1;
    order[no++] = k;
    const i = k % NG, j = (k - i) / NG;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= NG || jj >= NG) continue;
      const q2 = jj * NG + ii;
      if (seen[q2] || blocked[q2] || down[q2] !== -2) continue;
      down[q2] = k;
      basin[q2] = basin[k];
      heap.push(B[q2], q2);
    }
  }
  const A = new Float64Array(N), main = new Int32Array(N).fill(-1), dist = new Float64Array(N), thr = new Float64Array(N);
  for (let k = 0; k < N; k++) thr[k] = THRESHOLD + 40 * nearEdge2(px[k], pz[k], 1500);
  const isCh = (k) => A[k] >= thr[k];
  for (let o = no - 1; o >= 0; o--) {
    const k = order[o];
    A[k] += 1 + (k === mouth ? HOME_AREA : 0);
    if (down[k] >= 0) A[down[k]] += A[k];
  }
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    if (d >= 0) dist[k] = dist[d] + Math.hypot(px[k] - px[d], pz[k] - pz[d]);
  }
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    if (d >= 0 && isCh(k) && (main[d] < 0 || A[k] > A[main[d]])) main[d] = k;
  }
  main[mouth] = -1;
  const chain = new Int32Array(N).fill(-1);
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    chain[k] = d >= 0 && main[d] === k ? chain[d] : k;
  }
  const inc = new Float64Array(N), floor = new Float64Array(N);
  const fall = (a) => Math.min(0.55, 0.72 / Math.sqrt(a));
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    if (d < 0) continue;
    inc[k] = Math.hypot(px[k] - px[d], pz[k] - pz[d]) * fall(A[k]);
  }
  const settleFloors = () => {
    for (let o = 0; o < no; o++) {
      const k = order[o], d = down[k], L = LAKES[basin[k]];
      if (d < 0) {
        floor[k] = L.level - L.depth;
        continue;
      }
      let f = floor[d] + inc[k];
      if (floor[d] < L.level) f = Math.max(f, floor[d] + Math.hypot(px[k] - px[d], pz[k] - pz[d]) * L.depth / L.reach);
      floor[k] = f;
    }
  };
  settleFloors();
  const big = LAKES[0];
  for (let it = 0; it < 6; it++) {
    const path = [];
    for (let k = mouth; k >= 0; k = down[k]) path.push(k);
    let shore = path.findIndex((k) => floor[k] <= big.level + 0.5);
    if (shore < 0) shore = path.length - 1;
    const want = 18 - floor[path[shore]], have = floor[mouth] - floor[path[shore]];
    if (have > 0) for (let q2 = 0; q2 < shore; q2++) inc[path[q2]] *= want / have;
    settleFloors();
  }
  const S = [];
  const NJ = noiseOf(seed + 509);
  const prof = (k) => {
    const p = segProfile(A[k]), a = NJ.gn(px[k] / 700, pz[k] / 700), b = NJ.gn(px[k] / 700 + 40.3, pz[k] / 700);
    const hd = main[k] < 0 && k !== mouth ? 0.5 : 1;
    return [p[0] * hd, p[1] * hd * (1 + 0.26 * a + 0.07 * (2 * rand2(k, 1, seed + 13) - 1)), p[2] * (0.4 + 0.6 * hd) * (1 + 0.24 * b + 0.05 * (2 * rand2(k, 2, seed + 13) - 1))];
  };
  const at = (k, d, a) => {
    const pk = prof(k), pd = prof(d);
    return [
      px[k] + (px[d] - px[k]) * a,
      pz[k] + (pz[d] - pz[k]) * a,
      floor[k] + (floor[d] - floor[k]) * a,
      pk[0] + (pd[0] - pk[0]) * a,
      pk[1] + (pd[1] - pk[1]) * a,
      pk[2] + (pd[2] - pk[2]) * a,
      dist[k] + (dist[d] - dist[k]) * a
    ];
  };
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const push = (a, b, k) => S.push(a[0], a[1], b[0], b[1], a[2], b[2], a[3], b[3], a[4], b[4], a[5], b[5], a[6], b[6], k, chain[k]);
  let heads = 0;
  for (let o = 0; o < no; o++) {
    const k = order[o], d = down[k];
    if (!isCh(k) || d < 0) continue;
    const q2 = at(k, d, 0.25), r2 = at(k, d, 0.75);
    if (main[k] < 0) {
      const h0 = at(k, d, 0), l = Math.hypot(px[d] - px[k], pz[d] - pz[k]) || 1, ex = HEAD / l;
      const top = [px[k] - (px[d] - px[k]) * ex, pz[k] - (pz[d] - pz[k]) * ex, h0[2] + HEAD * 0.62, 2, h0[4] * 0.45, h0[5] * 0.6, h0[6] + HEAD];
      push(top, h0, k);
      push(h0, q2, k);
      heads++;
    }
    push(q2, r2, k);
    const dd = down[d];
    if (dd < 0) push(r2, at(d, d, 0), k);
    else if (main[d] === k) push(r2, at(d, dd, 0.25), k);
    else push(r2, mid(main[d] >= 0 ? at(main[d], d, 0.75) : at(d, d, 0), at(d, dd, 0.25)), k);
  }
  {
    let last = null;
    const add = (cur) => {
      if (last) S.push(last[0], last[1], cur[0], cur[1], last[2], cur[2], last[3], cur[3], last[4], cur[4], last[5], cur[5], last[6], cur[6], mouth, chain[mouth]);
      last = cur;
    };
    for (let k = 0; k < vs.length; k += 6) {
      const s = vs[k + 2], w = 0.5 * (150 + 60 * smooth2(0, vlen * 0.5, s)), a = smooth2(vlen - 900, vlen, s);
      const pm = prof(mouth);
      add([HOME + vs[k], HOME + vs[k + 1], floorAt(s), w + (pm[0] - w) * a, 170 + (pm[1] - 170) * a, 330 + (pm[2] - 330) * a, dist[mouth] + vlen - s]);
    }
    add(at(mouth, mouth, 0));
  }
  const NS = S.length / 16, seg = new Float64Array(NS * STRIDE), starts = /* @__PURE__ */ new Map();
  for (let c = 0; c < NS; c++) {
    for (let i = 0; i < 16; i++) seg[c * STRIDE + i] = S[c * 16 + i];
    starts.set(`${S[c * 16]},${S[c * 16 + 1]},${S[c * 16 + 15]}`, c);
  }
  const fallOf = (c) => {
    const o = c * STRIDE;
    return Math.min(0.15, Math.max(0, (seg[o + 4] - seg[o + 5]) / (Math.hypot(seg[o + 2] - seg[o], seg[o + 3] - seg[o + 1]) || 1)));
  };
  const tails = [];
  for (let c = 0; c < NS; c++) {
    const o = c * STRIDE, nx = starts.get(`${seg[o + 2]},${seg[o + 3]},${seg[o + 15]}`);
    if (nx !== void 0) {
      seg[o + 16] = fallOf(nx);
      seg[o + 17] = Math.min(seg[o + 5], seg[nx * STRIDE + 5]);
    } else {
      seg[o + 16] = 0;
      seg[o + 17] = seg[o + 5];
      tails.push(c);
    }
  }
  for (const c of tails) {
    const o = c * STRIDE, x = seg[o + 2], z = seg[o + 3];
    for (let c2 = 0; c2 < NS; c2++) {
      const o2 = c2 * STRIDE;
      if (seg[o2 + 15] !== seg[o + 15] && segDist(x, z, seg[o2], seg[o2 + 1], seg[o2 + 2], seg[o2 + 3]) < 1 && Math.hypot(x - seg[o2 + 2], z - seg[o2 + 3]) > 1) {
        seg[o + 16] = fallOf(c2);
        seg[o + 17] = Math.min(seg[o + 5], seg[o2 + 5]);
        break;
      }
    }
  }
  const relief2 = reliefOf(seed);
  const nb = NB, cand = new Array(nb * nb), candLo = new Array(nb * nb);
  const SB = 1536, ns = Math.ceil(WORLD / SB) + 2, sup = Array.from({ length: ns * ns }, () => []);
  let longest = 0, fLo = Infinity;
  for (let c = 0; c < NS; c++) {
    const o = c * STRIDE, mx = (seg[o] + seg[o + 2]) / 2, mz = (seg[o + 1] + seg[o + 3]) / 2;
    sup[(Math.floor(mz / SB) + 1) * ns + Math.floor(mx / SB) + 1].push(c);
    longest = Math.max(longest, Math.hypot(seg[o + 2] - seg[o], seg[o + 3] - seg[o + 1]));
    fLo = Math.min(fLo, seg[o + 4], seg[o + 5]);
  }
  const r = BUCKET * Math.SQRT1_2;
  const gather = (cx, cz, R) => {
    const out = [], i0 = Math.max(0, Math.floor((cx - R) / SB) + 1), i1 = Math.min(ns - 1, Math.floor((cx + R) / SB) + 1), j0 = Math.max(0, Math.floor((cz - R) / SB) + 1), j1 = Math.min(ns - 1, Math.floor((cz + R) / SB) + 1);
    for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) for (const c of sup[jj * ns + ii]) out.push(c);
    return out;
  };
  for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
    const cx = (bi - 1 + 0.5) * BUCKET, cz = (bj - 1 + 0.5) * BUCKET;
    let aLo = Infinity, aHi = 0;
    for (let q2 = 0; q2 < 25; q2++) {
      const a = relief2(cx + (q2 % 5 / 4 - 0.5) * BUCKET, cz + (Math.floor(q2 / 5) / 4 - 0.5) * BUCKET)[0];
      aLo = Math.min(aLo, a);
      aHi = Math.max(aHi, a);
    }
    aLo *= 0.97;
    aHi *= 1.03;
    let ub = Infinity;
    for (const c of gather(cx, cz, SB)) ub = Math.min(ub, envHi(seg, c, segDist(cx, cz, seg[c * STRIDE], seg[c * STRIDE + 1], seg[c * STRIDE + 2], seg[c * STRIDE + 3]) + r, aHi));
    const reach = r + 450 + (ub - fLo) / (SLOPE * aLo) + longest / 2;
    const list = [];
    for (const c of gather(cx, cz, reach)) {
      const o = c * STRIDE, d = segDist(cx, cz, seg[o], seg[o + 1], seg[o + 2], seg[o + 3]), lb = envLo(seg, c, Math.max(0, d - r), aLo);
      if (lb <= ub + 5 * TAU) list.push([lb, c]);
    }
    list.sort((a, b) => a[0] - b[0]);
    cand[bj * nb + bi] = Int32Array.from(list, (a) => a[1]);
    candLo[bj * nb + bi] = Float32Array.from(list, (a) => a[0]);
  }
  let cmax = 0, csum = 0;
  for (const l of cand) {
    cmax = Math.max(cmax, l.length);
    csum += l.length;
  }
  const stats = { ms: performance.now() - t0, stretches: NS, heads, channelPoints: 0, candMean: csum / cand.length, candMax: cmax };
  for (let k = 0; k < N; k++) if (isCh(k)) stats.channelPoints++;
  return { seg, NS, cand, candLo, px, pz, A, down, floor, dist, basin, lakeNode, order, no, main, mouth, stats, isCh, relief: relief2 };
}
function envHi(seg, c, d, amp) {
  const o = c * STRIDE, f = Math.max(seg[o + 4], seg[o + 5]), w = Math.min(seg[o + 6], seg[o + 7]);
  return f + amp * side(Math.max(0, d - w), Math.max(seg[o + 8], seg[o + 9]), Math.min(seg[o + 10], seg[o + 11]));
}
function envLo(seg, c, d, amp) {
  const o = c * STRIDE, w = Math.max(seg[o + 6], seg[o + 7]), f = Math.min(seg[o + 4], seg[o + 5] - Math.min(seg[o + 5] - seg[o + 17], seg[o + 16] * w) - 0.5, seg[o + 5] - 3);
  return f + amp * side(Math.max(0, d - w), Math.min(seg[o + 8], seg[o + 9]), Math.max(seg[o + 10], seg[o + 11]));
}
function side(u, depth, width) {
  let a = u / (1.8 * width);
  a = a > 1 ? 1 : a;
  let b = u / (1.5 * width);
  b = b > 1 ? 1 : b;
  return depth * a * a * (3 - 2 * a) + SLOPE * u * b * b * (3 - 2 * b);
}
var E = new Float64Array(4096);
var F = new Float64Array(4096);
var U = new Float64Array(4096);
var DD = new Float64Array(4096);
var WW = new Float64Array(4096);
var T0 = new Float64Array(4096);
var LAT = new Float64Array(4096);
var LEN = new Float64Array(4096);
var ROUND = 250;
function along(seg, list, q2) {
  const o = list[q2] * STRIDE, t0 = T0[q2];
  if (t0 >= 0 && t0 <= 1) return seg[o + 12] + (seg[o + 13] - seg[o + 12]) * t0;
  const len = Math.sqrt(LEN[q2]);
  return seg[o + (t0 < 0 ? 12 : 13)] - ROUND * Math.atan2((t0 < 0 ? -t0 : t0 - 1) * len, Math.abs(LAT[q2]) / len);
}
function lowest(net, x, z, amp, out, extra = null) {
  const bi = Math.min(NB - 1, Math.max(0, Math.floor(x / BUCKET) + 1)), bj = Math.min(NB - 1, Math.max(0, Math.floor(z / BUCKET) + 1));
  const list = net.cand[bj * NB + bi], lo = net.candLo[bj * NB + bi], seg = net.seg;
  let best = Infinity, bq = 0, nq = list.length;
  for (let q3 = 0; q3 < nq; q3++) {
    if (lo[q3] > best + 5 * TAU) {
      nq = q3;
      break;
    }
    const o = list[q3] * STRIDE;
    const ax = seg[o], az = seg[o + 1], ux = seg[o + 2] - ax, uz = seg[o + 3] - az, l2 = ux * ux + uz * uz || 1;
    const rx = x - ax, rz = z - az;
    const t0 = (rx * ux + rz * uz) / l2, t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
    const ex = rx - ux * t, ez = rz - uz * t, d = Math.sqrt(ex * ex + ez * ez);
    const fa = seg[o + 4], fb = seg[o + 5], w = seg[o + 6] + (seg[o + 7] - seg[o + 6]) * t;
    const u = d > w ? d - w : 0;
    let tf = t;
    if (d < w) {
      const sh = Math.min(w, Math.sqrt(w * w - d * d)) / Math.sqrt(l2);
      tf = fb < fa ? t + sh : t - sh;
    }
    let f = tf > 1 ? Math.max(seg[o + 17], fb - seg[o + 16] * (tf - 1) * Math.sqrt(l2)) : fa + (fb - fa) * tf;
    if (f < (fa < fb ? fa : fb) - 3 && tf <= 1) f = (fa < fb ? fa : fb) - 3;
    const e3 = f + amp * side(u, seg[o + 8] + (seg[o + 9] - seg[o + 8]) * t, seg[o + 10] + (seg[o + 11] - seg[o + 10]) * t);
    E[q3] = e3;
    F[q3] = f;
    U[q3] = u;
    DD[q3] = d;
    WW[q3] = w;
    T0[q3] = t0;
    LAT[q3] = rx * uz - rz * ux;
    LEN[q3] = l2;
    if (e3 < best) {
      best = e3;
      bq = q3;
    }
  }
  const ob = list[bq] * STRIDE, bch = seg[ob + 15];
  let e2 = Infinity, q2 = -1;
  for (let q3 = 0; q3 < nq; q3++) {
    if (E[q3] >= e2 || E[q3] > best + 5 * TAU || seg[list[q3] * STRIDE + 15] === bch) continue;
    e2 = E[q3];
    q2 = q3;
  }
  let e = best, w1 = 1, w2 = 0;
  if (q2 >= 0) {
    const fl = F[bq] < F[q2] ? F[bq] : F[q2], tau = TAU * (0.06 + 0.94 * smooth2(4, 45, best - fl));
    const k = Math.exp((best - e2) / tau);
    e = best - tau * Math.log(1 + k);
    w2 = k / (1 + k);
    w1 = 1 - w2;
  }
  const j = q2 >= 0 ? q2 : bq;
  out[0] = e;
  out[1] = w1 * F[bq] + w2 * F[j];
  out[2] = w1 * U[bq] + w2 * U[j];
  out[3] = along(seg, list, bq);
  out[4] = seg[ob + 14];
  out[5] = DD[bq];
  out[7] = w1 * WW[bq] + w2 * WW[j];
  out[9] = q2 >= 0 ? e2 - best : 1e4;
  let gl = -Infinity;
  for (let q3 = 0; q3 < nq; q3++) {
    const over = E[q3] - best;
    if (over >= 5 * TAU) continue;
    const o = list[q3] * STRIDE, fa = seg[o + 4], fb = seg[o + 5], t0 = T0[q3], g = U[q3] / 110, th = 9 + 0.26 * WW[q3];
    const lv = t0 > 1 ? Math.max(seg[o + 17], fb - seg[o + 16] * (t0 - 1) * Math.sqrt(LEN[q3])) : fa + (fb - fa) * (t0 < 0 ? 0 : t0);
    const v = lv + (th < 45 ? th : 45) * (1 - g * g) - 4.2 * (over > 15 ? over - 15 : 0);
    if (v > gl) gl = v;
  }
  out[6] = gl;
  if (extra) {
    let sw = 0, sx = 0;
    for (let q3 = 0; q3 < nq; q3++) {
      if (E[q3] > best + 6 * TAU_X) continue;
      const wt = Math.exp((best - E[q3]) / TAU_X);
      sw += wt;
      sx += wt * extra(along(seg, list, q3), U[q3], seg[list[q3] * STRIDE + 15]);
    }
    out[8] = sx / sw;
  } else out[8] = 0;
  return out;
}
var MinHeap = class {
  constructor() {
    this.k = new Int32Array(1024);
    this.v = new Float64Array(1024);
    this.size = 0;
  }
  push(v, k) {
    if (this.size === this.k.length) {
      const a = new Int32Array(this.size * 2);
      a.set(this.k);
      this.k = a;
      const b = new Float64Array(this.size * 2);
      b.set(this.v);
      this.v = b;
    }
    const K = this.k, V = this.v;
    let c = this.size++;
    while (c > 0) {
      const p = c - 1 >> 1;
      if (V[p] <= v) break;
      K[c] = K[p];
      V[c] = V[p];
      c = p;
    }
    K[c] = k;
    V[c] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = K[0], ek = K[--this.size], ev = V[this.size];
    let c = 0;
    for (; ; ) {
      const l = 2 * c + 1, r = l + 1;
      let s = -1, sv = ev;
      if (l < this.size && V[l] < sv) {
        s = l;
        sv = V[l];
      }
      if (r < this.size && V[r] < sv) s = r;
      if (s < 0) break;
      K[c] = K[s];
      V[c] = V[s];
      c = s;
    }
    K[c] = ek;
    V[c] = ev;
    return top;
  }
};

// src/world/places/snow-world.js
var W_H = 0;
var W_FLOOR = 1;
var W_U = 2;
var W_REL = 3;
var W_LAKE = 4;
var W_GLACIER = 5;
var W_EDGE = 6;
var W_ICE = 7;
var W_RIDGE = 8;
var W_CHANNELS = 9;
var HORNS = [{ x: 15650, z: 7700, h: 950, r: 1700, a: 0.5 }, { x: 4300, z: 12300, h: 700, r: 1400, a: 1.1 }].map((H, i) => ({ ...H, i }));
function hornH(H, dx, dz, d) {
  const th = Math.atan2(dz, dx) - H.a, c = 0.5 + 0.5 * Math.cos(4 * th);
  const reach = H.r * (0.64 + 0.36 * c * c);
  const t = Math.max(0, 1 - (Math.sqrt(d * d + 90 * 90) - 90) / reach);
  return H.h * Math.pow(t, 1.4);
}
var cache2 = /* @__PURE__ */ new Map();
function worldOf(seed) {
  let w = cache2.get(seed);
  if (!w) {
    w = make(seed);
    cache2.set(seed, w);
    if (cache2.size > 4) cache2.delete(cache2.keys().next().value);
  }
  return w;
}
function make(seed) {
  const net = network2(seed), relief2 = net.relief;
  const N2 = noiseOf(seed + 503), N3 = noiseOf(seed + 507);
  const tmp = new Float64Array(10);
  const hb = HORNS.map((H) => {
    let lo = Infinity;
    for (let q2 = 0; q2 < 96; q2++) {
      const a = q2 * 0.4, rr = H.r * (0.3 + 0.7 * (q2 * 7 % 12) / 11);
      lowest(net, H.x + Math.cos(a) * rr, H.z + Math.sin(a) * rr, relief2(H.x, H.z)[0], tmp);
      lo = Math.min(lo, tmp[1]);
    }
    return lo;
  });
  const couloir = (s, u, chain) => {
    const c = 1 - Math.abs(N2.gn(s / 210 + chain % 997 * 0.731, 0.37));
    return 46 * c * c * c * smooth2(25, 170, u) * (0.55 + 0.45 * N3.gn(s / 500, u / 350));
  };
  const node = (x, z, out, o) => {
    const R = relief2(x, z), amp = R[0], rg = R[1], edge = R[2], mass = R[3], wx = R.wx, wz = R.wz;
    lowest(net, x, z, amp, tmp, couloir);
    const e = tmp[0], f = tmp[1], u = tmp[2], nd = tmp[4], cou = tmp[8];
    const rel = e - f;
    let h = e;
    const up = smooth2(10, 260, rel);
    h += 120 * mass * N3.ridged(wx / 820, wz / 820, 3) * up;
    h -= cou * (0.6 + 0.4 * up);
    const lift = edge * edge * (520 + 430 * rg);
    h += lift;
    for (const H of HORNS) {
      const dx = x - H.x, dz = z - H.z, d2 = dx * dx + dz * dz;
      if (d2 < H.r * H.r) {
        const hc = hornH(H, dx, dz, Math.sqrt(d2)) * smooth2(hb[H.i] + 20, hb[H.i] + 260, e);
        h += hc * (1 + 0.16 * (N3.ridged(x / 300 + 5.5, z / 300, 2) - 0.45));
      }
    }
    out[o + W_H] = h;
    out[o + W_FLOOR] = f + lift;
    out[o + W_U] = u;
    out[o + W_REL] = h - f - lift;
    out[o + W_LAKE] = net.basin[nd];
    const fl = f + lift, gate = smooth2(430, 640, fl);
    const top = (tmp[6] + lift) * gate + (fl - 30) * (1 - gate);
    out[o + W_GLACIER] = top;
    out[o + W_ICE] = Math.max(0, top - h);
    out[o + W_EDGE] = edge;
    out[o + W_RIDGE] = Math.min(200, tmp[9]);
  };
  return { net, node };
}

// src/world/places/snow-rivers.js
var RIVER_TOP = 58;
var RIVER_A = 70;
var cache3 = /* @__PURE__ */ new Map();
function coursesOf(seed, net, groundAt) {
  let c = cache3.get(seed);
  if (!c) {
    c = make2(net, groundAt);
    cache3.set(seed, c);
    if (cache3.size > 4) cache3.delete(cache3.keys().next().value);
  }
  return c;
}
function make2(net, groundAt) {
  const { px, pz, floor, down, A, main, basin, mouth } = net;
  const out = [];
  const course = (pts, o) => {
    const cv = curve(pts), X = [], Z = [], S = [];
    for (let k = 0; k + 3 < cv.length; k += 3) {
      const s0 = cv[k + 2], s1 = cv[k + 5], m = Math.max(1, Math.ceil((s1 - s0) / 1.5));
      for (let q2 = 0; q2 < m; q2++) {
        const t = q2 / m;
        X.push(cv[k] + (cv[k + 3] - cv[k]) * t);
        Z.push(cv[k + 1] + (cv[k + 4] - cv[k + 1]) * t);
        S.push(s0 + (s1 - s0) * t);
      }
    }
    X.push(cv[cv.length - 3]);
    Z.push(cv[cv.length - 2]);
    S.push(cv[cv.length - 1]);
    const n = X.length, P = new Float32Array(n);
    let lvl = Infinity;
    for (let i = 0; i < n; i++) {
      const nx = i + 1 < n ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < n ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
      let lo = Infinity;
      for (let w = -o.half; w <= o.half + 0.01; w += o.half) lo = Math.min(lo, groundAt(X[i] - nz / nl * w, Z[i] + nx / nl * w));
      lvl = Math.min(lvl - o.fall * (i ? S[i] - S[i - 1] : 0), lo - o.depth);
      if (o.lake !== void 0) lvl = Math.max(lvl, LAKES[o.lake].level - 1.5);
      P[i] = lvl;
    }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, X[i]);
      z0 = Math.min(z0, Z[i]);
      x1 = Math.max(x1, X[i]);
      z1 = Math.max(z1, Z[i]);
    }
    return { X: Float32Array.from(X), Z: Float32Array.from(Z), S: Float32Array.from(S), P, box: [x0, z0, x1, z1], ...o };
  };
  const downTo = (k, lake) => {
    const p = [];
    for (; k >= 0; k = down[k]) {
      p.push([px[k], pz[k]]);
      if (floor[k] < LAKES[lake].level - 3) break;
    }
    return p;
  };
  const N = px.length, used = new Uint8Array(N);
  {
    const pts = [];
    for (let k = 3; k < vs.length; k += 3) {
      const s0 = vs[k - 1], s1 = vs[k + 2];
      if (s1 >= sBed && s0 < sBed) {
        const t = (sBed - s0) / (s1 - s0);
        pts.push([HOME + vs[k - 3] + (vs[k] - vs[k - 3]) * t, HOME + vs[k - 2] + (vs[k + 1] - vs[k - 2]) * t]);
      } else if (s0 >= sBed && k / 3 % 4 === 0) pts.push([HOME + vs[k], HOME + vs[k + 1]]);
    }
    pts.push([HOME + vs[vs.length - 3], HOME + vs[vs.length - 2]]);
    for (const p of downTo(mouth, 0)) pts.push(p);
    for (let k = mouth; k >= 0; k = down[k]) used[k] = 1;
    const c = course(pts, { half: 3, bank: 6, depth: 1.2, side: 0.3, fall: 2e-3, lake: 0 });
    const sp = [HOME + SPRING[0], HOME + SPRING[1]];
    let iS = 0, best = 1e9;
    for (let i = 0; i < c.X.length; i++) {
      const d = Math.hypot(c.X[i] - sp[0], c.Z[i] - sp[1]);
      if (d < best) {
        best = d;
        iS = i;
      }
    }
    c.from = 0;
    c.springS = c.S[iS];
    c.spring = null;
    c.home = true;
    out.push(c);
  }
  for (let o = 0; o < net.no; o++) {
    const k = net.order[o];
    const L = LAKES[basin[k]];
    if (L.level >= 60 || A[k] < RIVER_A || floor[k] >= RIVER_TOP || floor[k] < L.level + 2 || k === mouth) continue;
    const up = main[k];
    if (up >= 0 && A[up] >= RIVER_A && floor[up] < RIVER_TOP) continue;
    const pts = [];
    let q2 = k, joined = false;
    for (; q2 >= 0; q2 = down[q2]) {
      pts.push([px[q2], pz[q2]]);
      if (floor[q2] < L.level - 3) break;
      if (used[q2] && q2 !== k) {
        joined = true;
        break;
      }
      used[q2] = 1;
    }
    if (pts.length < 3) continue;
    const c = course(pts, { half: 2 + Math.min(2.5, Math.sqrt(A[k]) / 18), bank: 6, depth: 1, side: 0.3, fall: 2e-3, lake: basin[k] });
    c.from = c.S[0];
    c.springS = c.S[0];
    c.spring = [px[k], pz[k]];
    c.joined = joined;
    out.push(c);
  }
  return out;
}
function carveCourses(courses, v, ground, bed, bedDist, bedLevel, bedAlong) {
  const n = v.n, cell = v.cell, x0 = v.x0, z0 = v.z0, size = n * cell;
  const best = bedDist;
  for (let ci = 0; ci < courses.length; ci++) {
    const c = courses[ci], X = c.X, Z = c.Z, P = c.P, S = c.S;
    if (c.box[2] < x0 - 80 || c.box[0] > x0 + size + 80 || c.box[3] < z0 - 80 || c.box[1] > z0 + size + 80) continue;
    const { half, bank, depth } = c, sideK = c.side;
    let a = -1, b = -1;
    for (let i = 0; i < X.length; i++) if (X[i] > x0 - 60 && Z[i] > z0 - 60 && X[i] < x0 + size + 60 && Z[i] < z0 + size + 60 && S[i] >= c.from) {
      if (a < 0) a = i;
      b = i;
    }
    if (a < 0 || b - a < 2) continue;
    const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, Math.floor((z - z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor((x - x0) / cell)))];
    const reach = new Float32Array(b - a + 1);
    for (let i = a; i <= b; i++) {
      const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
      for (const way of [-1, 1]) {
        let d = half + bank;
        for (; d < 60; d += 1.5) if (P[i] + depth + sideK * (d - half - bank) >= gAt(X[i] - nz / nl * d * way, Z[i] + nx / nl * d * way)) break;
        reach[i - a] = Math.max(reach[i - a], d + cell);
      }
    }
    for (let i = a; i < b; i += 2) {
      let R = 0;
      for (let q2 = Math.max(a, i - 3); q2 <= Math.min(b, i + 3); q2++) R = Math.max(R, reach[q2 - a]);
      const r = Math.ceil(R / cell) + 1, ci0 = Math.floor((X[i] - x0) / cell), cj0 = Math.floor((Z[i] - z0) / cell);
      for (let j = Math.max(0, cj0 - r); j <= Math.min(n - 1, cj0 + r); j++) for (let ii = Math.max(0, ci0 - r); ii <= Math.min(n - 1, ci0 + r); ii++) {
        const x = x0 + (ii + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * n + ii;
        for (let q2 = i; q2 < Math.min(i + 2, b); q2++) {
          const qx = X[q2], qz = Z[q2], ux = X[q2 + 1] - qx, uz = Z[q2 + 1] - qz, ul = ux * ux + uz * uz || 1;
          const t = Math.min(1, Math.max(0, ((x - qx) * ux + (z - qz) * uz) / ul));
          const d = Math.hypot(x - qx - ux * t, z - qz - uz * t);
          if (d > R || d >= best[k]) continue;
          best[k] = d;
          bed[k] = ci + 1;
          bedLevel[k] = P[q2] + (P[q2 + 1] - P[q2]) * t;
          bedAlong[k] = S[q2] + (S[q2 + 1] - S[q2]) * t;
        }
      }
    }
  }
  for (let k = 0; k < n * n; k++) {
    if (!bed[k]) continue;
    const c = courses[bed[k] - 1], d = best[k];
    const want = bedLevel[k] + c.depth * smooth2(c.half, c.half + c.bank, d) + c.side * Math.max(0, d - c.half - c.bank);
    if (ground[k] > want) ground[k] = want;
  }
}

// src/world/places/snow.js
var meta4 = {
  id: "snow",
  name: "Snow mountain",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  world: WORLD,
  home: [HOME, HOME],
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
    sunColor: [1, 0.92, 0.82, 2.15],
    skyTop: [0.08, 0.22, 0.55],
    skyMid: [0.46, 0.64, 0.84],
    skyHorizon: [0.88, 0.79, 0.74],
    fog: [0.76, 0.82, 0.9, 22e-5],
    hazeHeight: 320,
    hazeFloor: 30,
    farHaze: 16500,
    exposure: 0.39,
    leaf: [0.06, 0.11, 0.06, 0.15],
    dust: [0.9, 0.93, 0.98]
  },
  weather: { cloudiness: 0.5, humidity: 0.8, gust: 0.35, shed: 0 },
  // the colours of the bare land here (see the palette in the frame's numbers): deep alpine granite, scree, cold moss/turf
  palette: {
    rockDark: [0.14, 0.15, 0.17],
    rockLight: [0.33, 0.34, 0.36],
    rockPale: [0.48, 0.49, 0.5],
    banding: 0.08,
    earthDark: [0.13, 0.11, 0.09],
    earthLight: [0.24, 0.21, 0.17],
    sandDark: [0.34, 0.31, 0.26],
    sandLight: [0.48, 0.44, 0.38],
    gravelDark: [0.21, 0.21, 0.22],
    gravelLight: [0.36, 0.36, 0.37],
    turfDry: [0.25, 0.22, 0.12],
    turfGreen: [0.068, 0.112, 0.055]
  },
  // none grow here by themselves; these are what the bloom power brings up: alpine flowers (gentian blue, white,
  // alpenrose pink), and short mountain grass
  flowers: { colors: [[0.16, 0.28, 0.78], [0.9, 0.91, 0.9], [0.78, 0.3, 0.48]], centre: [0.8, 0.64, 0.18], stem: [0.09, 0.17, 0.07], cup: 0.45, head: 0.08, height: 0.28 },
  grass: { green: [0.072, 0.132, 0.056], dry: [0.31, 0.28, 0.14] }
};
var FINE = 12;
var COARSE = 42;
var MARGIN = 64;
var inside = (x, z) => Math.min(x - HOME, z - HOME, HOME + SIZE2 - x, HOME + SIZE2 - z);
var needed = (x, z, st) => inside(x, z) < BAND2 + 3 * st;
function compose(x, z, w, hw, u, F2, seed, fine, D) {
  let h = 0;
  if (w < 1) {
    const t = u / 900;
    h = hw + D.fbm(x / 110, z / 110, fine ? 4 : 3) * 16 * smooth2(0, 0.4, t);
    if (fine) {
      h += D.fbm(x / 34 + 50, z / 34, 3) * 3.5 * smooth2(0.02, 0.3, t);
      if (t < 0.2) h += D.fbm(x / 60 - 70, z / 60, 3) * 2.2 * (1 - smooth2(0, 0.2, t));
    }
  }
  if (w > 0) {
    const xh = x - HOME, zh = z - HOME, hh = homeGround(F2, xh, zh, seed, fine, fine ? NaN : fbm2(xh / 110, zh / 110, 3, seed + 9));
    h = w >= 1 ? hh : h + (hh - h) * w;
  }
  return h;
}
var points = /* @__PURE__ */ new Map();
function pointGround(seed) {
  let g = points.get(seed);
  if (g) return g;
  const W2 = worldOf(seed), cache5 = /* @__PURE__ */ new Map(), tmp = new Float32Array(W_CHANNELS), D = noiseOf(seed + 9);
  const F2 = homeFields({ x0: HOME - OUT, z0: HOME - OUT, n: (SIZE2 + 2 * OUT) / FINE, cell: FINE }, seed);
  const node = (i, j) => {
    const key = (i + 64) * 8192 + j + 64;
    let a = cache5.get(key);
    if (!a) {
      a = new Float32Array(2);
      if (needed(i * FINE, j * FINE, FINE)) {
        W2.node(i * FINE, j * FINE, tmp, 0);
        a[0] = tmp[W_H];
        a[1] = tmp[W_U];
      }
      cache5.set(key, a);
    }
    return a;
  };
  const hAt = (i, j) => node(i, j)[0];
  g = (x, z) => {
    const w = homeWeight(x, z);
    let hw = 0, u = 0;
    if (w < 1) {
      hw = cubicAt(x, z, FINE, hAt);
      const fx = x / FINE, fz = z / FINE, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
      const p = node(i, j)[1], q2 = node(i + 1, j)[1], r = node(i, j + 1)[1], s = node(i + 1, j + 1)[1];
      u = p + (q2 - p) * a + (r - p + (s - r - q2 + p) * a) * b;
    }
    return compose(x, z, w, hw, u, F2, seed, true, D);
  };
  points.set(seed, g);
  if (points.size > 4) points.delete(points.keys().next().value);
  return g;
}
function untower(n, ground) {
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, m = Math.max(ground[k - 1], ground[k + 1], ground[k - n], ground[k + n]);
    if (ground[k] > m + 1.2) ground[k] = m + 1.2;
  }
}
function restSnow(n, cell, ground, layers, ice, tan) {
  const N = n * n, T = tan * cell, list = new Int32Array(N), queued = new Uint8Array(N);
  let head = 0, count = 0;
  const add = (k) => {
    if (queued[k] || layers[k * 4 + 1] <= 0) return;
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
    const i = k % n, j = (k - i) / n;
    let low = Infinity, high = -Infinity;
    if (i > 0) {
      const q2 = k - 1, t = ground[q2] + layers[q2 * 4] + layers[q2 * 4 + 1];
      if (t < low) low = t;
      if (t + ice[q2] > high) high = t + ice[q2];
    }
    if (i < n - 1) {
      const q2 = k + 1, t = ground[q2] + layers[q2 * 4] + layers[q2 * 4 + 1];
      if (t < low) low = t;
      if (t + ice[q2] > high) high = t + ice[q2];
    }
    if (j > 0) {
      const q2 = k - n, t = ground[q2] + layers[q2 * 4] + layers[q2 * 4 + 1];
      if (t < low) low = t;
      if (t + ice[q2] > high) high = t + ice[q2];
    }
    if (j < n - 1) {
      const q2 = k + n, t = ground[q2] + layers[q2 * 4] + layers[q2 * 4 + 1];
      if (t < low) low = t;
      if (t + ice[q2] > high) high = t + ice[q2];
    }
    const base = ground[k] + layers[k * 4];
    let most = low + T - base;
    if (i > 0 && j > 0 && i < n - 1 && j < n - 1 && high + 1.2 - base - ice[k] < most) most = high + 1.2 - base - ice[k];
    if (layers[k * 4 + 1] <= most + 1e-4) continue;
    layers[k * 4 + 1] = most > 0 ? most : 0;
    if (i > 0) add(k - 1);
    if (i < n - 1) add(k + 1);
    if (j > 0) add(k - n);
    if (j < n - 1) add(k + n);
  }
}
var BL = { snow: 0, rock: 0, scree: 0, green: 0, turf: 0 };
var SUNX = -0.857;
var SUNZ = 0.514;
function beyondLook(x, z, h, gx, gz, slope, ridge, glac, on, iceHere, snow, rock, scree, green, M, coarse) {
  const sl = coarse ? slope * 1.2 : slope;
  const sunny = slope > 0.02 ? -(gx * SUNX + gz * SUNZ) / slope * smooth2(0.06, 0.3, sl) : 0;
  const line = 560 + 230 * sunny + 150 * M.gn(x / 2600 + 7.1, z / 2600);
  const above = smooth2(line - 140, line + 40, h);
  const drift = smooth2(0.1, 0.5, M.gn(x / 160 - 3.3, z / 160)) * smooth2(line - 300, line - 40, h);
  let sn = snow * (above + (1 - above) * 0.55 * drift);
  let rk = rock, sc = scree, gr2 = green, tf = 0;
  if (sl > 0.45) rk = Math.max(rk, smooth2(0.62, 1, sl));
  const bare = (1 - above) * (on === 0 ? 1 : 0) * (1 - drift);
  sc = Math.max(sc, bare * (0.35 + 0.4 * smooth2(0.3, 0.6, sl)));
  if (h > 60) {
    const alp = bare * smooth2(0.7, 0.3, sl) * smooth2(60, 120, h) * (0.6 + 0.4 * smooth2(-0.3, 0.3, M.gn(x / 420 + 1.7, z / 420)));
    gr2 = Math.max(gr2, 0.38 * alp);
    tf = 0.22 * alp;
  }
  if (sl > 0.36 && on === 0) {
    const ph = (h + 40 * M.gn(x / 1100 - 9.2, z / 1100)) / (110 + 20 * M.gn(x / 3e3, z / 3e3 + 4.4)), t = ph - Math.floor(ph);
    const band = smooth2(0, 0.04, t) * smooth2(0.32, 0.24, t) * smooth2(0.36, 0.6, sl) * smooth2(120, 260, h);
    sn *= 1 - 0.9 * band;
    rk = Math.max(rk, 0.95 * band);
  }
  if (ridge < 40 && h > 150) {
    const crest = smooth2(40, 6, ridge) * smooth2(150, 400, h), windward = smooth2(-0.1, 0.25, gx * 0.976 + gz * 0.217);
    const scour = crest * (0.45 + 0.55 * windward);
    sn *= 1 - 0.85 * scour;
    rk = Math.max(rk, 0.75 * scour * smooth2(0.15, 0.4, sl));
    sc = Math.max(sc, 0.6 * scour);
  }
  if (glac > -8 && glac < 5 && (on === 3 || on === 0) && iceHere < 6) {
    const mor = smooth2(-8, -2, glac) * smooth2(5, 1, glac);
    sn *= 1 - 0.9 * mor;
    sc = Math.max(sc, mor);
    rk = Math.max(rk, 0.3 * mor);
  }
  BL.snow = sn;
  BL.rock = Math.min(1, rk);
  BL.scree = Math.min(1, sc);
  BL.green = gr2;
  BL.turf = tf;
  return BL;
}
function generate4(v, seed, progress, info) {
  const coarse = !!(info && info.coarse), fine = !coarse;
  const n = v.n, cell = v.cell, x0 = v.x0, z0 = v.z0, size = n * cell, N = n * n;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);
  const soil = new Float32Array(N * 4);
  const paint = new Uint8Array(N * 4);
  const ice = new Float32Array(N);
  const veg = fine ? new Uint8Array(N * 6) : null;
  const damp = new Uint8Array(N);
  const wl = Math.hypot(meta4.wind[0], meta4.wind[1]), wx = meta4.wind[0] / wl, wz = meta4.wind[1] / wl;
  const lapse = meta4.airTemp / meta4.snowLine;
  const W2 = worldOf(seed), st = fine ? FINE : COARSE, D = noiseOf(seed + 9), M = noiseOf(seed + 21);
  const L = cubicLattice(v, st, (x, z, out, o) => {
    if (needed(x, z, st)) W2.node(x, z, out, o);
    else out[o + W_LAKE] = -1;
  }, W_CHANNELS);
  const F2 = homeFields(v, seed);
  if (progress) progress(0.3);
  const Wt = new Float32Array(N);
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, k = j * n + i, w = homeWeight(x, z);
      let hw = 0, u = 0;
      if (w < 1) {
        hw = L.get(x, z, W_H);
        u = L.lin(x, z, W_U);
      }
      ground[k] = compose(x, z, w, hw, u, F2, seed, fine, D);
      Wt[k] = w;
    }
  }
  if (progress) progress(0.55);
  let courses = null, bed = null, bedDist = null, bedLevel = null, bedAlong = null;
  if (fine) {
    courses = coursesOf(seed, W2.net, pointGround(seed));
    bed = new Int16Array(N);
    bedDist = new Float32Array(N).fill(Infinity);
    bedLevel = new Float32Array(N);
    bedAlong = new Float32Array(N);
    carveCourses(courses, v, ground, bed, bedDist, bedLevel, bedAlong);
    untower(n, ground);
  }
  if (progress) progress(0.6);
  const what = new Uint8Array(N), lakeLvl = new Float32Array(N).fill(-1e9);
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, k = j * n + i, w = Wt[k];
      let h = ground[k];
      if (w > 0 && F2) {
        const li = homeLakeIce(h, F2.get(x - HOME, z - HOME, 0), F2.get(x - HOME, z - HOME, 1));
        if (li > 0) {
          ice[k] = li;
          ground[k] = LAKE_LEVEL - li;
          what[k] = 1;
          lakeLvl[k] = LAKE_LEVEL;
          continue;
        }
      }
      if (w >= 1) continue;
      const lk = L.near(x, z, W_LAKE);
      if (lk >= 0) {
        const lv = LAKES[lk].level;
        lakeLvl[k] = lv;
        if (h < lv) {
          if (lv < meta4.snowLine) {
            layers[k * 4 + 3] = lv - h;
            what[k] = 2;
          } else {
            const t = Math.min(lv - h, 0.4 + 1.1 * smooth2(0.5, 3, lv - h));
            ice[k] = t;
            ground[k] = lv - t;
            what[k] = 1;
          }
          continue;
        }
      }
      const gl = Math.min(60, L.lin(x, z, W_GLACIER) - h, L.lin(x, z, W_ICE) + 3) * (1 - w);
      if (gl > 0.05) {
        ice[k] = gl;
        what[k] = 3;
      }
    }
  }
  if (progress) progress(0.65);
  const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, Math.floor((z - z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor((x - x0) / cell)))];
  const expo = fine ? lattice(v, 12, (x, z) => {
    const h0 = gAt(x, z), up = (f) => gAt(x - wx * 12 * f, z - wz * 12 * f);
    const rise = (gAt(x + wx * 18, z + wz * 18) - up(1.5)) / 36;
    const shade = Math.max((up(1.5) - h0) / 18, (up(4) - h0) / 48, (up(9) - h0) / 108) - 0.1;
    return Math.min(1.7, Math.max(0.45, 1 + 2 * rise)) * (1 - 0.88 * Math.min(1, Math.max(0, shade * 3.5)));
  }) : null;
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(0.65 + j / n * 0.25);
    const z = z0 + (j + 0.5) * cell, zh = z - HOME;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, xh = x - HOME, k = j * n + i, w = Wt[k];
      const iL = Math.max(0, i - 1), iR = Math.min(n - 1, i + 1), jD = Math.max(0, j - 1), jU = Math.min(n - 1, j + 1);
      const gx = (ground[j * n + iR] - ground[j * n + iL]) / ((iR - iL) * cell), gz = (ground[jU * n + i] - ground[jD * n + i]) / ((jU - jD) * cell);
      const slope = Math.hypot(gx, gz);
      const h = ground[k], on = what[k];
      let iceHere = ice[k];
      const b = bed ? bed[k] : 0, c = b ? courses[b - 1] : null;
      const sd = b ? bedDist[k] : 1e9, above = b ? h - bedLevel[k] : 1e9, sAlong = b ? bedAlong[k] : 0;
      const hd = w > 0 ? F2.get(xh, zh, 0) : 1e9, hs = w > 0 ? F2.get(xh, zh, 1) : 0;
      if (c && c.home && sAlong < c.springS && on === 0) iceHere = Math.max(iceHere, 0.3 * smooth2(4, 1.5, sd) * smooth2(66, 76, h) * smooth2(0, 30, sAlong));
      let snow = 0;
      const cold = h < 35 ? 0 : h > 109 ? 1 : smooth2(meta4.snowLine - 22, meta4.snowLine + 26, h + M.gn(x / 70 + 11.3, z / 70) * 12);
      const holds = smooth2(0.95, 0.5, slope);
      if (cold > 0 && holds > 0) {
        const lee = Math.max(0, -(gx * wx + gz * wz));
        snow = cold * holds * (0.7 + 1.5 * smooth2(90, 330, h) + 2.6 * smooth2(0.12, 0.5, lee) * smooth2(150, 260, h) + (fine ? M.fbm(x / 45 - 23.1, z / 45, 3) * 0.5 : 0));
        const ex = expo ? expo(x, z) : 1;
        snow *= (0.35 + 0.65 * smooth2(7, 5, ex * wl)) * (1 + 0.35 * smooth2(0.8, 0.4, ex));
        snow *= smooth2(3, 10, sd);
      }
      if ((on === 1 || on === 3) && sd > 6) snow = 0.06 + 0.1 * Math.max(0, M.gn(x / 25 + 35.7, z / 25));
      else if (on === 1 || on === 2 || iceHere > 0 && on === 0) snow = 0;
      snow = Math.max(0, snow);
      let rock = slope < 0.5 ? 0 : Math.max(smooth2(0.75, 1.15, slope), smooth2(0.5, 0.9, slope) * smooth2(0.2, 0.6, (fine ? M.fbm(x / 38 - 47.9, z / 38, 3) : 0) + 0.3));
      let scree = smooth2(0.38, 0.62, slope) * (1 - rock) + smooth2(10, 3, sd) * 0.9;
      const low = 1 - smooth2(meta4.snowLine - 30, meta4.snowLine + 5, h);
      const patch = low > 0 && fine ? M.fbm(x / 40 + 59.5, z / 40, 3) : 0;
      let green = on === 2 ? 0 : low * smooth2(0.5, 0.2, slope) * (0.55 + 0.45 * smooth2(-0.3, 0.3, patch));
      let turf = 0, alpG = 0;
      const far = smooth2(0, 500, -inside(x, z));
      if (far > 0) {
        const B = beyondLook(x, z, h, gx, gz, slope, L.lin(x, z, W_RIDGE), on === 3 || on === 0 ? L.lin(x, z, W_GLACIER) - h : -99, on, iceHere, snow, rock, scree, green, M, coarse);
        snow += (B.snow - snow) * far;
        rock += (B.rock - rock) * far;
        scree += (B.scree - scree) * far;
        alpG = B.green * far;
        turf = B.turf * far;
      }
      let clear = smooth2(6, 14, sd);
      if (w > 0) clear += (Math.min(smooth2(8, 22, hd + (hs > sLake + 150 ? 0 : 100)), clear) - clear) * w;
      const bare = on === 1 || on === 2 || iceHere > 0 ? 0 : 1;
      const treeBand = smooth2(16, 30, h) * smooth2(205, 135, h);
      const edgeN = Math.max(-1, Math.min(1, 2.6 * (M.gn(x / 130 + 31.7, z / 130 - 12.9) * 0.6 + M.gn(x / 62 - 8.3, z / 62 + 44.1) * 0.4)));
      let bay = 1;
      if (edgeN < 0 && treeBand > 0) {
        const o = Math.max(1, Math.round(36 / cell)), iW = Math.max(0, i - o), iE = Math.min(n - 1, i + o), jS = Math.max(0, j - o), jN = Math.min(n - 1, j + o);
        const wide = Math.hypot((ground[j * n + iE] - ground[j * n + iW]) / ((iE - iW) * cell), (ground[jN * n + i] - ground[jS * n + i]) / ((jN - jS) * cell));
        bay = 1 + edgeN * smooth2(0.05, 0.22, wide);
      }
      const pines = treeBand > 0 && slope < 0.95 && bare ? treeBand * smooth2(0.75 + 0.2 * edgeN, 0.35 + 0.25 * edgeN, slope) * bay * smooth2(-0.24, 0.1, (fine ? M.fbm(x / 85 - 71.3, z / 85, 3) : 0) + 0.05) * clear : 0;
      const grass = green * clear * bare;
      const shrub = h > 20 && h < 250 && slope < 0.6 && bare ? smooth2(20, 40, h) * smooth2(250, 190, h) * smooth2(0.6, 0.3, slope) * smooth2(0.1, 0.34, (fine ? M.fbm(x / 30 + 83.1, z / 30, 2) : 0) + 0.1) * clear : 0;
      const warm = smooth2(-0.5, 0.5, meta4.airTemp - lapse * h);
      const shore = on === 1 || on === 2 ? 1 : smooth2(1.5, 0.2, h - lakeLvl[k]);
      const homeShore = w > 0 && hd < 330 && hs > sLake - 330 && hs < sLake + 150 ? 1 : 0;
      const wet = on === 2 ? 1 : Math.max(
        low * 0.3,
        c ? (sAlong >= c.springS ? 0.85 : 0.45) * smooth2(2.5, 0.3, above) * smooth2(30, 8, sd) : 0,
        0.6 * (on === 1 && sd > 6 ? 1 : Math.max(shore * (1 - w), smooth2(1.5, 0.2, h - LAKE_LEVEL) * homeShore * w))
      ) * (0.5 + 0.5 * warm);
      layers[k * 4 + 1] = snow;
      ice[k] = iceHere;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = Math.min(1, grass * 0.8 + pines * 0.5 + shrub * 0.5 + turf) * (snow > 0.3 ? 0.4 : 1) * bare;
      soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = Math.min(1, pines);
      if (veg) {
        const ok = rock > 0.4 ? 0 : 1;
        const specN = M.gn(x / 170 + 19.3, z / 170 - 41.7);
        const dougW = smooth2(158, 78, h) * smooth2(0.06, -0.24, specN);
        const larchW = Math.max(smooth2(86, 152, h) * 0.72 * smooth2(-0.18, 0.14, specN), smooth2(0.14, 0.36, specN));
        const spruceW = Math.max(0.28, 1 - dougW * 0.8 - larchW * 0.74);
        const pTot = Math.min(1, pines);
        veg[k * 6] = Math.round(255 * Math.min(1, pTot * spruceW * 1.15) * ok);
        veg[k * 6 + 1] = Math.round(255 * Math.min(1, grass) * (rock > 0.4 || snow > 0.25 ? 0 : 1));
        veg[k * 6 + 2] = Math.round(255 * Math.min(1, shrub) * ok);
        veg[k * 6 + 3] = Math.round(255 * Math.min(1, pTot * dougW * 1.35) * ok);
        veg[k * 6 + 4] = Math.round(255 * Math.min(1, pTot * larchW * 1.3) * ok);
        veg[k * 6 + 5] = Math.round(255 * Math.min(1, pTot * 0.85 + shrub * 0.45) * (rock > 0.4 || snow > 0.35 ? 0 : 1));
      }
      paint[k * 4] = Math.round(255 * rock);
      paint[k * 4 + 1] = Math.round(255 * Math.min(1, scree));
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(green, alpG)));
    }
  }
  if (progress) progress(0.9);
  if (coarse) return { ground, layers, soil, paint, ice, sources: [], plants: null, damp };
  restSnow(n, cell, ground, layers, ice, 0.78);
  if (progress) progress(0.93);
  const mark = new Uint8Array(N), per = STEP / cell, ci0 = Math.round(x0 / cell), cj0 = Math.round(z0 / cell);
  const onStep = (q2) => {
    const r = (q2 % per + per) % per;
    return r === 0 || r === per - 1;
  };
  for (let k = 0; k < N; k++) {
    if (!bed[k] || bedDist[k] > 3) continue;
    const i = k % n, j = (k - i) / n;
    const out = i === 0 || j === 0 || i === n - 1 || j === n - 1 || Number.isInteger(per) && (onStep(ci0 + i) || onStep(cj0 + j)) || what[k] === 2;
    mark[k] = out ? 2 : 1;
  }
  drain(n, cell, ground, layers, ice, mark);
  if (info) info.beds = { stream: mark };
  if (progress) progress(0.95);
  for (let k = 0; k < N; k++) if (mark[k] === 1 && bedAlong[k] >= courses[bed[k] - 1].springS) layers[k * 4 + 3] = 0.08;
  const plants = scatter(v, [
    // Alpine Norway Spruce: dense valley & flank forests + lone meadow spruces with young sibling saplings!
    {
      name: "pine",
      spacing: 5.4,
      of: (k) => veg[k * 6] / 255 * 0.9,
      size: [0.55, 1.48],
      seed: seed + 101,
      siblings: { max: 2, radius: [3, 6.8], sizeScale: [0.46, 0.76], chance: 0.62, sparseMax: 0.42 }
    },
    // Towering Redwood / Douglas Fir cathedral stands on sheltered lower & mid valley slopes!
    {
      name: "douglas",
      spacing: 7.4,
      of: (k) => veg[k * 6 + 3] / 255 * 0.86,
      size: [0.76, 1.36],
      seed: seed + 119,
      siblings: { max: 1, radius: [3.6, 7.2], sizeScale: [0.55, 0.84], chance: 0.48 }
    },
    // Feathery golden-green Alpine Mountain Larch groves on sunlit upper ridges & glade borders!
    {
      name: "larch",
      spacing: 6.4,
      of: (k) => veg[k * 6 + 4] / 255 * 0.86,
      size: [0.64, 1.38],
      seed: seed + 123,
      siblings: { max: 1, radius: [3, 6.2], sizeScale: [0.54, 0.82], chance: 0.5 }
    },
    // Undergrowth clustered under conifer canopies & timberline: Alpine Juniper, Forest Bushes, Sword Ferns & Grass
    { name: "shrub", spacing: 3.4, of: (k) => veg[k * 6 + 2] / 255 * 0.82, size: [0.65, 1.5], seed: seed + 107 },
    { name: "bush", spacing: 4.4, of: (k) => veg[k * 6 + 5] / 255 * 0.52, size: [0.65, 1.35], seed: seed + 127 },
    { name: "woodfern", spacing: 3.8, of: (k) => veg[k * 6 + 5] / 255 * 0.62, size: [0.72, 1.35], seed: seed + 131 },
    { name: "grass", spacing: 1.5, of: (k) => veg[k * 6 + 1] / 255 * 0.8, size: [0.7, 1.3], seed: seed + 105 }
  ]);
  if (progress) progress(0.99);
  const sources = [], inset = MARGIN * cell;
  const within = (x, z, m) => x >= x0 + m && z >= z0 + m && x < x0 + size - m && z < z0 + size - m;
  const springs = [], entries = [];
  for (const c of courses) {
    const sp = c.home ? [HOME + SPRING[0], HOME + SPRING[1]] : c.spring;
    if (within(sp[0], sp[1], inset)) {
      const s = { x: sp[0] - x0, z: sp[1] - z0, rate: 0.03, radius: 6 };
      if (c.home) springs.unshift(s);
      else springs.push(s);
      continue;
    }
    for (let q2 = 0; q2 < c.X.length; q2++) if (c.S[q2] >= c.springS && within(c.X[q2], c.Z[q2], inset)) {
      entries.push({ x: c.X[q2] - x0, z: c.Z[q2] - z0, rate: 0.03, radius: 6 });
      break;
    }
  }
  for (const s of springs.concat(entries)) sources.push(s);
  return { ground, layers, soil, paint, ice, sources, plants, damp };
}

// src/world/places/prairie.js
var prairie_exports = {};
__export(prairie_exports, {
  CREEK: () => CREEK,
  generate: () => generate5,
  meta: () => meta5
});

// src/core/mobile.js
var q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
var inBrowser = typeof document !== "undefined";
var vNum = q.has("v") ? Number(q.get("v")) : Infinity;
var ultra = q.get("quality") === "ultra" && !q.has("bench");
var performanceMode = !ultra && q.get("performance") === "1";
var arcana = (q.get("arcana") ?? (!q.has("v") || vNum >= 1223 ? "1" : "0")) !== "0";
var through = Number(q.get("phase")) || Infinity;
var dawn = q.get("dawn") === "1" || q.get("bench") === "all" && !q.has("dawn") || inBrowser && !q.has("dawn") && vNum >= 1233;
var clearLight = dawn && (q.get("clear") ?? (vNum >= 1237 ? "1" : "0")) !== "0";
var release40 = (name) => (q.get(name) ?? (vNum >= 1240 ? "1" : "0")) !== "0";
var softCloud = clearLight && release40("softcloud");
var crispGround = dawn && release40("crisp");
var wildPhysics = dawn && (q.get("fusion") ?? (!q.has("v") || vNum >= 1232 ? "1" : "0")) !== "0";
var sandboxV2 = wildPhysics && (q.get("sandbox") ?? ((inBrowser || q.has("v")) && vNum >= 1233 ? "1" : "0")) !== "0";
var million = wildPhysics && (q.get("million") ?? (!performanceMode && (inBrowser || q.has("v")) && vNum >= 1233 ? "1" : "0")) !== "0";
var rayBake = dawn && q.get("rt") !== "0";
var lightPower = dawn && q.get("light") !== "0";
var castShadow = lightPower && q.get("castshadow") !== "0";
var wideLight = lightPower && q.get("spread") !== "0";
var lantern = wideLight && q.get("lantern") !== "0";
var twilight = dawn && q.get("twilight") !== "0";
var steadySky = dawn && q.get("steady") !== "0";
var nightAir = twilight && q.get("nightair") !== "0";
var afterglow = nightAir && q.get("atmosphere") !== "0";
var skyFit = steadySky && q.get("skyfit") !== "0";
var stillClouds = steadySky && (q.get("balance") === "1" || q.get("skyfix") === "1" && q.get("balance") !== "0");
var skyfix = stillClouds && q.get("skyfix") === "1";
var cloudChoice = q.get("classicclouds") ?? (q.get("v") === "1213" ? "0" : "1");
var classicClouds = !steadySky || !stillClouds && cloudChoice !== "0";
var smoothClouds = steadySky && classicClouds && (q.get("smoothclouds") ?? (q.get("v") === "1214" || q.has("classicclouds") ? "0" : "1")) !== "0";
var corona = lightPower && q.get("corona") !== "0";
var valleyFlow = rayBake && q.get("flow") !== "0";
var fronts = valleyFlow && q.get("front") !== "0";
var relief = rayBake && q.get("relief") !== "0" && !q.has("ground");
var transport = relief && q.get("transport") !== "0";
var forestLight = dawn && q.get("forestlight") !== "0" && q.get("imp") !== "1024" && q.get("canopy") !== "0";
var wood = forestLight && q.get("wood") !== "0";
var penumbra = dawn && q.get("penumbra") !== "0";
var gpuLight = penumbra && q.get("gpulight") !== "0";
var naturalGrade = dawn && (q.get("natural") === "1" || gpuLight && q.get("natural") !== "0") && q.get("pp") !== "0" && Number(q.get("grade") || "1") > 0;
var boughs = dawn && q.get("boughs") !== "0" && q.get("treefar") !== "0" && q.get("trees") !== "block";
var orbit = dawn && q.get("orbit") !== "0";
var columns = orbit && q.get("columns") !== "0";
var motes = columns && q.get("motes") !== "0";
var canopyMist = boughs && q.get("veil") !== "0";
var localForces = dawn && q.get("bounds") !== "0";
var phaseOn = (step, flag) => through >= step && q.get(flag) !== "0";
var terrainDetail = phaseOn(2, "terrain");
var lowLod = q.get("lod") === "low";
var phone = ultra || performanceMode || typeof navigator !== "undefined" && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 0);
var requestedParticles = q.get("particlepath");
var particlePath = ["single", "split", "basic"].includes(requestedParticles) ? requestedParticles : phone ? "split" : "single";
var protectResolution = phone && q.get("restore") !== "0";
var directPicture = phone && q.get("direct") !== "0";
var wildlife = q.get("wild") !== "0";
var pilot = q.get("pilot") !== "0";
var closeFlight = pilot && q.get("chase") === "1";
var clarity = directPicture && protectResolution && q.get("clarity") !== "0";
var phonePace = directPicture && q.get("pace") !== "0";
var canopyFit = boughs && (q.get("canopyfit") === "1" || phonePace && q.get("canopyfit") !== "0");
var mobileLand = phonePace && q.get("fastland") !== "0";
var skyScale = ultra ? 0.4 : phone && q.get("budget") === "1" ? 0.3 : phonePace && q.get("budget") !== "0" ? clearLight && !stillClouds ? 0.315 : 0.26 : 0.4;
var performancePixels = performanceMode && phonePace && !q.has("res") && q.get("clarity") !== "1";
var startResolution = ultra ? 0 : performancePixels ? 5 : phonePace && !q.has("res") && q.get("clarity") !== "1" ? 2 : 0;
var village = q.get("village") !== "0";
var homes = village && q.get("homes") !== "0";
var sameHomes = homes && q.get("samehomes") !== "0";
var wallCore = sameHomes && q.get("interior") !== "0";
var meadow = q.get("meadow") !== "0";
var fields = meadow && (q.get("fields") === "1" || dawn && q.get("fields") !== "0");
var swath = fields && q.get("swath") !== "0";
var skim = swath && q.get("skim") !== "0";
var rooted = fields && q.get("rooted") !== "0";
var wild = swath && q.get("wild") !== "0";
var sward = dawn && rooted && wild && q.get("sward") !== "0";
var breeze = sward && q.get("breeze") !== "0";
var shoots = boughs && q.get("shoots") !== "0" && q.get("trees") !== "block";
var packing = orbit && q.get("packing") !== "0";
var particleCarry = packing && (q.get("carry") ?? (q.get("v") === "1215" ? "0" : "1")) !== "0";
var grains = dawn && q.get("grains") !== "0";
var dense = particleCarry && grains && (q.get("dense") ?? (q.get("v") === "1216" ? "0" : "1")) !== "0";
var swarm = dense && (q.get("swarm") ?? (q.get("v") === "1217" ? "0" : "1")) !== "0";
var previousCast = q.get("v") === "1218";
var surge = swarm && (q.get("surge") ?? (previousCast ? "0" : "1")) !== "0";
var fastCast = swarm && (q.get("fastcast") ?? (previousCast ? "0" : "1")) !== "0";
var flightTrails = (q.get("flighttrails") ?? (previousCast ? "1" : "0")) === "1";
var sprigs = shoots && (q.get("sprigs") ?? (previousCast ? "0" : "1")) !== "0";
var leafy = shoots && dawn && release40("leaves");
var fur = wildlife && dawn && release40("fur");
var carved = dawn && release40("carved");
var current = !q.has("v") || Number(q.get("v")) >= 1220;
var preview = (name) => (q.get(name) ?? (current ? "1" : "0")) !== "0";
var steadyTrees = preview("steadytrees");
var softGrade = dawn && preview("softgrade");
var firefly = lantern && preview("firefly");
var fineDust = surge && preview("points");
var release21 = (name) => (q.get(name) ?? (!q.has("v") || Number(q.get("v")) >= 1221 ? "1" : "0")) !== "0";
var longDrift = fineDust && release21("longdrift");
var grainMotion = longDrift && (q.get("grainmotion") ?? (!q.has("v") || Number(q.get("v")) >= 1224 ? "1" : "0")) !== "0";
var grainWork = grainMotion && q.get("grainwork") === "1";
var grainFlow = grainMotion && (q.get("grainflow") ?? (!q.has("v") || Number(q.get("v")) >= 1228 ? "1" : "0")) !== "0";
var wildHerd = release21("wildherd");
var meadowLight = release21("meadowlight");
var meadowAir = mobileLand && meadowLight && breeze && (q.get("meadowair") ?? (!q.has("v") || Number(q.get("v")) >= 1225 ? "1" : "0")) !== "0";
var meadowTone = meadowAir && (q.get("meadowtone") ?? (!q.has("v") || Number(q.get("v")) >= 1229 ? "1" : "0")) !== "0";
var villageDetail = release21("villagedetail");
var release30 = (name) => (q.get(name) ?? (!q.has("v") || Number(q.get("v")) >= 1230 ? "1" : "0")) !== "0";
var grainContact = grainFlow && release30("graincontact");
var houseTone = sameHomes && villageDetail && release30("housetone");
var fieldTexture = meadowTone && release30("fieldtexture");
var meadowReach = fieldTexture && (q.get("meadowreach") ?? (!q.has("v") || Number(q.get("v")) >= 1231 ? "1" : "0")) !== "0";
var joinery = sameHomes && villageDetail && (q.get("joinery") ?? (!q.has("v") || Number(q.get("v")) >= 1222 ? "1" : "0")) !== "0";
var eaves = joinery && (q.get("eaves") ?? (!q.has("v") || Number(q.get("v")) >= 1227 ? "1" : "0")) !== "0";
var skyRelief = !ultra && swarm && phonePace && skyFit && !q.has("nogov") && !q.has("clouds") && (!q.has("bench") || q.get("bench") === "flow" || q.get("bench") === "all") && q.get("skyrelief") !== "0";
var casterSafe = dawn && (q.get("selfgravity") ?? (q.get("v") === "1216" ? "1" : "0")) !== "1";
var scatter2 = !ultra && q.get("scatter") !== "0";
var blockTrees = village && q.get("trees") === "block";
var film = phaseOn(5, "pp");
var bypass = q.get("pp") === "0";

// src/world/places/prairie-world.js
var HC = HOME + 1536;
var HALF = 1536;
var START = [HOME + 1536, HOME + 1560];
function homeDist(x, z) {
  const dx = Math.abs(x - HC) - HALF, dz = Math.abs(z - HC) - HALF;
  return dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz);
}
function edgeDist(x, z) {
  const dx = Math.min(x, WORLD - x), dz = Math.min(z, WORLD - z), rc = 2600;
  if (dx < rc && dz < rc) {
    const a = rc - dx, b = rc - dz;
    return rc - Math.sqrt(a * a + b * b);
  }
  return Math.min(dx, dz);
}
function atan2f(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y), mx = ax > ay ? ax : ay, mn = ax > ay ? ay : ax;
  if (mx === 0) return 0;
  const a = mn / mx, s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = 1.5707963 - r;
  if (x < 0) r = 3.1415927 - r;
  return y < 0 ? -r : r;
}
function segDist2(x, z, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, ul = ux * ux + uz * uz || 1;
  let t = ((x - ax) * ux + (z - az) * uz) / ul;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - ax - ux * t, dz = z - az - uz * t;
  SEG_T = t;
  return Math.sqrt(dx * dx + dz * dz);
}
var SEG_T = 0;
var cuesta = (u) => 0.72 * smooth(-0.3, 0.3, u) + 0.28 * smooth(-1.4, 1.8, u);
var AXIS = [
  [-900, 6900],
  [1400, 7250],
  [3500, 8500],
  [5200, 10300],
  [6400, 12500],
  [8200, 14200],
  [10500, 14850],
  [12900, 14500],
  [15200, 15250],
  [17300, 16600],
  [19500, 17250],
  [22400, 17450]
];
var LAKES2 = [[9700, 5300, 620], [16300, 9300, 760], [6500, 18200, 480], [14100, 4400, 400], [3e3, 14300, 430]];
var H_GIANTS = [
  { kind: 3, x: 1642, z: 1454, r: 66 },
  { kind: 1, x: 1830, z: 1700, r: 62 },
  { kind: 2, x: 1290, z: 1300, r: 60 },
  { kind: 3, x: 2360, z: 2250, r: 74 },
  { kind: 1, x: 900, z: 1900, r: 70 },
  { kind: 2, x: 2250, z: 900, r: 66 }
];
var H_PONDS = [[1480, 1900, 44], [820, 1050, 60], [2620, 1560, 55]];
var H_KNOLLS = [[1150, 1650, 60, 14], [2080, 1180, 80, 22], [1700, 2350, 70, 18], [2500, 620, 90, 26], [560, 560, 80, 24], [700, 2500, 80, 20]];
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
var CREEKS = [
  { home: true, pts: [...CREEK.map((p) => [p[0] + HOME, p[1] + HOME]), [10420, 12700], [10340, 13100], [10430, 13500], [10520, 13900], [10560, 14250]] },
  { lake: 0, pts: [[9700, 5300], [9050, 5520], [8350, 6e3], [7700, 6750], [7050, 7500], [6500, 8300], [6e3, 9100], [5650, 9800]] },
  { lake: 1, pts: [[16300, 9300], [16150, 10150], [15800, 11e3], [15500, 11900], [15350, 12800], [15300, 13700], [15350, 14500]] },
  { lake: 2, pts: [[6500, 18200], [6750, 17400], [7100, 16600], [7350, 15800], [7650, 15100]] },
  { lake: 4, pts: [[3e3, 14300], [3500, 13400], [4100, 12700], [4800, 12e3]] },
  { pts: [[18900, 11200], [18600, 12300], [18300, 13400], [18050, 14500], [17800, 15600]] },
  { pts: [[12300, 19300], [12500, 18400], [12700, 17400], [12850, 16400], [12950, 15500]] },
  { pts: [[2100, 3900], [2350, 5e3], [2500, 6100], [2450, 6800]] }
];
var MOUNTS = [
  // north-east, in the opening view: a broad mesa and a cluster of buttes, and the Pine Hills beyond them
  { kind: "butte", x: 13350, z: 8150, r: 650, h: 185 },
  { kind: "butte", x: 14450, z: 7300, r: 300, h: 165 },
  { kind: "butte", x: 14750, z: 8400, r: 180, h: 150 },
  { kind: "butte", x: 13950, z: 9250, r: 70, h: 120 },
  { kind: "dome", x: 17700, z: 5900, r: 2300, h: 450 },
  // north: a cuesta whose face looks south, toward the start
  { kind: "cuesta", x: 9300, z: 7e3, x2: 12500, z2: 6100, h: 115, back: 1100 },
  // north-west: a second dome; south, beyond the river: buttes; south-east: a butte
  { kind: "dome", x: 6900, z: 4600, r: 1700, h: 300 },
  { kind: "butte", x: 10350, z: 17650, r: 420, h: 165 },
  { kind: "butte", x: 9650, z: 18250, r: 190, h: 125 },
  { kind: "butte", x: 14150, z: 12950, r: 300, h: 140 }
];
var CITY = {
  x: 10500,
  z: 14900,
  ux: 0.78,
  uz: 0.62578,
  arms: [[-212, 196, -60, 60], [-66, 66, -172, 172], [-26, 26, 172, 226], [12, 40, -270, -220], [143, 157, 92, 126]],
  quay: [140, 236, 92],
  belt: [440, 480],
  beltTo: [182, 318],
  bluff: [10646, 13603],
  road: [
    [10573, 11321],
    [10542, 11490],
    [10481, 11672],
    [10473, 11854],
    [10463, 12031],
    [10437, 12209],
    [10417, 12383],
    [10420, 12583],
    [10418, 12709],
    [10410, 12889],
    [10402, 13e3],
    [10346, 13174],
    [10320, 13302],
    [10262, 13461],
    [10250, 13616],
    [10210, 13777],
    [10290, 13958],
    [10314, 14078],
    [10330, 14430]
  ]
};
var cityOut = [0, 0];
function cityAt(x, z) {
  const C2 = CITY, dx = x - C2.x, dz = z - C2.z;
  if (dx * dx + dz * dz > 560 * 560) return null;
  const a = dx * C2.ux + dz * C2.uz, b = dx * C2.uz - dz * C2.ux, ab = Math.abs(b);
  let inside2 = -1e9;
  for (const r of C2.arms) inside2 = Math.max(inside2, Math.min(a - r[0], r[1] - a, b - r[2], r[3] - b));
  let built = inside2 > -12 ? smooth(-3, 3, inside2 + 2.2 * Math.sin(x * 0.19 + z * 0.11) + 1.6 * Math.sin(z * 0.31 - x * 0.23)) : 0;
  if (a > C2.quay[0] && ab < C2.quay[2]) built = Math.max(built, smooth(C2.quay[2], C2.quay[2] - 10, ab) * smooth(C2.quay[1], C2.quay[1] - 6, a));
  const rho = Math.sqrt(a * a / (C2.belt[0] * C2.belt[0]) + b * b / (C2.belt[1] * C2.belt[1])) + 0.05 * Math.sin(x * 0.013 + z * 7e-3) + 0.04 * Math.sin(z * 0.021 - x * 0.011);
  const belt = Math.max(built, smooth(1, 0.95, rho) * smooth(C2.beltTo[0], C2.beltTo[0] - 14, a) * smooth(C2.beltTo[1], C2.beltTo[1] - 20, b));
  if (belt <= 0) return null;
  cityOut[0] = built;
  cityOut[1] = belt;
  return cityOut;
}
var cache4 = /* @__PURE__ */ new Map();
function prairieWorld(seed) {
  let w = cache4.get(seed);
  if (!w) {
    w = build2(seed);
    cache4.set(seed, w);
  }
  return w;
}
function build2(seed) {
  const W2 = { seed, city: CITY, cityAt };
  const rnd = (i, j, k) => rand2(i, j, seed * 31 + k * 7919);
  const NZ = W2.noise = {
    big: (x, z) => fbm((x - HOME) / 850, (z - HOME) / 850, 3, seed + 3),
    mid: (x, z) => fbm((x - HOME) / 240, (z - HOME) / 240, 3, seed + 5),
    swell: (x, z) => fbm((x - HOME) / 110, (z - HOME) / 110, 2, seed + 17),
    det: (x, z) => fbm((x - HOME) / 60, (z - HOME) / 60, 3, seed + 7),
    plat: (x, z) => fbm(x / 4200, z / 4200, 4, seed + 203),
    // (turned and warped, so that its crests run no way in particular)
    gully: (x, z) => {
      const wx = x + 140 * noise2(x / 760, z / 760, seed + 217), wz = z + 140 * noise2(x / 760, z / 760, seed + 219);
      return ridged((wx * 0.862 - wz * 0.507) / 320, (wx * 0.507 + wz * 0.862) / 320, 3, seed + 215);
    },
    reg: (x, z) => fbm(x / 6500, z / 6500, 3, seed + 201),
    chr: (x, z) => fbm(x / 5200, z / 5200, 2, seed + 207),
    exp: (x, z) => fbm(x / 2600, z / 2600, 3, seed + 209),
    msk: (x, z) => fbm(x / 9e3, z / 9e3, 2, seed + 211),
    ring: (x, z) => fbm(x / 2200, z / 2200, 2, seed + 213),
    // the long swells: drawn out north-west to south-east (and bent), some 2-3 km long and 600-900 m across
    ls: (x, z) => {
      const wx = fbm(x / 5e3, z / 5e3, 2, seed + 221), wz = fbm(x / 5e3, z / 5e3, 2, seed + 223);
      const u = x * 0.8 + z * 0.6 + 2600 * wx, w = z * 0.8 - x * 0.6 + 2600 * wz;
      return fbm(u / 2600, w / 850, 2, seed + 225);
    }
  };
  const n1 = (t, k) => fbm(t, 0.37 + k * 3.1, 2, seed + 300 + k);
  const mounts = W2.mounts = MOUNTS.map((m, mi) => {
    const r0 = (k) => rand2(mi, 11, seed * 31 + k * 7919);
    const M = { ...m, lob: [0.1 + 0.1 * r0(0), r0(1) * 6.283, 0.06 + 0.07 * r0(2), r0(3) * 6.283, 0.04 * r0(4), r0(5) * 6.283] };
    if (m.kind === "cuesta") {
      const dx = m.x2 - m.x, dz = m.z2 - m.z, L = Math.hypot(dx, dz);
      Object.assign(M, { len: L, ux: dx / L, uz: dz / L, cx: (m.x + m.x2) / 2, cz: (m.z + m.z2) / 2, reach: L / 2 + m.back + 400 });
    } else {
      M.cx = m.x;
      M.cz = m.z;
      M.reach = m.kind === "butte" ? m.r * 2.6 + 120 : m.r * 1.25 + 100;
    }
    return M;
  });
  const MG = 1024, MN = Math.ceil(WORLD / MG), mgrid = Array.from({ length: MN * MN }, () => []);
  for (const M of mounts) {
    const i0 = Math.max(0, Math.floor((M.cx - M.reach) / MG)), i1 = Math.min(MN - 1, Math.floor((M.cx + M.reach) / MG));
    const j0 = Math.max(0, Math.floor((M.cz - M.reach) / MG)), j1 = Math.min(MN - 1, Math.floor((M.cz + M.reach) / MG));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) mgrid[j * MN + i].push(M);
  }
  const mountsAt = (x, z) => {
    const i = Math.floor(x / MG), j = Math.floor(z / MG);
    return i < 0 || j < 0 || i >= MN || j >= MN ? null : mgrid[j * MN + i];
  };
  const mountClear = (x, z, r) => {
    const l = mountsAt(x, z);
    if (!l) return true;
    for (const M of l) if (Math.hypot(x - M.cx, z - M.cz) < M.reach + r) return false;
    return true;
  };
  W2.mountClear = mountClear;
  const mountApply = (M, x, z, s, o) => {
    const dx = x - M.cx, dz = z - M.cz;
    if (dx * dx + dz * dz > M.reach * M.reach) return;
    const g = s.gully;
    if (M.kind === "butte") {
      const a = atan2f(dz, dx), L = M.lob;
      const rr = M.r * (1 + L[0] * Math.cos(2 * a + L[1]) + L[2] * Math.cos(3 * a + L[3]) + L[4] * Math.cos(5 * a + L[5])) * (1 + 0.16 * s.mid + 0.05 * s.swell);
      const rho = Math.sqrt(dx * dx + dz * dz) / rr;
      if (rho > 2.5) return;
      const cap = smooth(1, 0.9, rho), apron = rho < 1 ? 1 : Math.pow(Math.max(0, 1 - (rho - 1) / 1.45), 2.1);
      let hh = M.h * (0.7 * apron + 0.3 * cap) + 2.5 * smooth(0.9, 0, rho);
      const scour = smooth(0.95, 1.15, rho) * smooth(2.4, 1.6, rho);
      hh -= M.h * 0.16 * g * g * scour;
      o.mh += hh;
      o.esc = Math.max(o.esc, smooth(0.8, 0.94, rho) * smooth(1.12, 1, rho), 0.5 * scour * smooth(0.1, 0.5, g));
      o.hill = Math.max(o.hill, 1.3 * smooth(1, 1.1, rho) * smooth(2.4, 1.5, rho));
      o.bench = Math.max(o.bench, cap);
    } else if (M.kind === "dome") {
      const a = atan2f(dz, dx), L = M.lob;
      const rr = M.r * (1 + L[0] * 0.8 * Math.cos(2 * a + L[1]) + L[2] * Math.cos(3 * a + L[3])) * (1 + 0.1 * s.mid);
      const rho = Math.sqrt(dx * dx + dz * dz) / rr;
      if (rho > 1.15) return;
      const t = Math.max(0, 1 - rho), body = t * t * (3 - 2 * t);
      let hh = M.h * (0.88 * body + 0.12 * Math.pow(t, 0.5)) * (1 + 0.22 * s.mid * smooth(0.7, 0.2, rho));
      hh -= M.h * 0.22 * g * g * smooth(0.15, 0.45, rho) * smooth(1.05, 0.75, rho);
      o.mh += hh * smooth(1.15, 1, rho);
      o.hill = Math.max(o.hill, 1.8 * smooth(1.05, 0.8, rho) * smooth(0, 0.12, rho));
      o.esc = Math.max(o.esc, 0.8 * smooth(0.18, 0.04, rho + 0.1 * s.swell), 0.5 * smooth(0.25, 0.6, g) * smooth(0.2, 0.4, rho) * smooth(0.95, 0.7, rho));
    } else {
      const along2 = dx * M.ux + dz * M.uz, lat = dx * M.uz - dz * M.ux + 120 * s.mid + 30 * s.swell;
      const end = smooth(M.len / 2 + 350, M.len / 2 - 250, Math.abs(along2));
      if (end <= 0) return;
      const back = lat < 0 ? 1 : Math.pow(Math.max(0, 1 - lat / M.back), 1.6);
      const talus = lat > -45 ? 1 : Math.pow(Math.max(0, 1 - (-45 - lat) / 400), 1.9), capF = 0.34 * smooth(-0.15, 0.2, s.swell + 0.4 * s.mid);
      let hh = M.h * end * back * ((1 - capF) * talus + capF * smooth(-45, -5, lat));
      hh -= M.h * 0.22 * g * g * smooth(-440, -70, lat) * smooth(10, -40, lat) * end;
      o.mh += hh;
      o.esc = Math.max(o.esc, end * smooth(-70, -35, lat) * smooth(20, 0, lat) * capF * 2.9, 0.45 * end * smooth(0.15, 0.5, g) * smooth(-400, -120, lat) * smooth(0, -60, lat));
      o.hill = Math.max(o.hill, 1.5 * end * smooth(-440, -240, lat) * smooth(-30, -80, lat), 0.35 * end * smooth(0, 120, lat) * smooth(M.back, M.back * 0.4, lat));
    }
  };
  const DT = 20, ac = curve(AXIS), AX = [], AZ = [];
  {
    let q2 = 0;
    for (let t = 0; ; t += DT) {
      while (q2 + 5 < ac.length && ac[q2 + 5] < t) q2 += 3;
      if (q2 + 5 >= ac.length) break;
      const f = (t - ac[q2 + 2]) / (ac[q2 + 5] - ac[q2 + 2]);
      AX.push(ac[q2] + (ac[q2 + 3] - ac[q2]) * f);
      AZ.push(ac[q2 + 1] + (ac[q2 + 4] - ac[q2 + 1]) * f);
    }
  }
  const NA = AX.length, TX = new Float64Array(NA), TZ = new Float64Array(NA);
  for (let i = 0; i < NA; i++) {
    const a = Math.max(0, i - 1), b = Math.min(NA - 1, i + 1), dx = AX[b] - AX[a], dz = AZ[b] - AZ[a], l = Math.sqrt(dx * dx + dz * dz);
    TX[i] = dx / l;
    TZ[i] = dz / l;
  }
  const axisNear = (x, z) => {
    let best = Infinity, bq = 0, bt = 0;
    for (let q2 = 0; q2 < NA - 1; q2 += 16) {
      const e = Math.min(NA - 1, q2 + 16), d = segDist2(x, z, AX[q2], AZ[q2], AX[e], AZ[e]);
      if (d < best) {
        best = d;
        bq = q2;
        bt = q2 + SEG_T * (e - q2);
      }
    }
    if (best < 3e3) {
      best = Infinity;
      for (let q2 = Math.max(0, bq - 32); q2 < Math.min(NA - 1, bq + 48); q2++) {
        const d = segDist2(x, z, AX[q2], AZ[q2], AX[q2 + 1], AZ[q2 + 1]);
        if (d < best) {
          best = d;
          bt = q2 + SEG_T;
        }
      }
    }
    return [best, bt * DT];
  };
  const GS = 96, G0 = -768, GN = Math.round((WORLD + 1536) / GS) + 1, GD = new Float32Array(GN * GN), GT = new Float32Array(GN * GN);
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const [d, t] = axisNear(G0 + i * GS, G0 + j * GS);
    GD[j * GN + i] = d;
    GT[j * GN + i] = t;
  }
  const axisAt = (x, z, s) => {
    let fx = (x - G0) / GS, fz = (z - G0) / GS;
    fx = fx < 0 ? 0 : fx > GN - 1.001 ? GN - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > GN - 1.001 ? GN - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = j * GN + i;
    s.dAx = GD[k] + (GD[k + 1] - GD[k]) * u + (GD[k + GN] - GD[k] + (GD[k + GN + 1] - GD[k + GN] - GD[k + 1] + GD[k]) * u) * w;
    s.tS = GT[k] + (GT[k + 1] - GT[k]) * u + (GT[k + GN] - GT[k] + (GT[k + GN + 1] - GT[k + GN] - GT[k + 1] + GT[k]) * u) * w;
  };
  W2.axisAt = axisAt;
  const CS = 6, CX = [], CZ = [], CT = [], CL = [];
  {
    const NB2 = 200, BT = [], BL2 = [];
    for (let b = 0; b < NB2; b++) {
      BT.push(0.5 + 1 * Math.pow(rnd(b, 5, 0), 0.7));
      BL2.push(1e3 + 1700 * rnd(b, 5, 1));
    }
    let x = AX[0], z = AZ[0], q2 = 0, ph = -Math.PI / 2;
    for (let it = 0; it < 3e4; it++) {
      let bd = Infinity, bt = q2;
      for (let r = Math.max(0, q2 - 4); r < Math.min(NA - 1, q2 + 10); r++) {
        const d = segDist2(x, z, AX[r], AZ[r], AX[r + 1], AZ[r + 1]);
        if (d < bd) {
          bd = d;
          bt = r + SEG_T;
        }
      }
      q2 = Math.floor(bt);
      const f = bt - q2, q1 = Math.min(NA - 1, q2 + 1);
      const ax = AX[q2] + (AX[q1] - AX[q2]) * f, az = AZ[q2] + (AZ[q1] - AZ[q2]) * f, tx = TX[q2], tz = TZ[q2];
      const lat = (x - ax) * -tz + (z - az) * tx;
      CX.push(x);
      CZ.push(z);
      CT.push(bt * DT);
      CL.push(lat);
      if (bt * DT > (NA - 1) * DT - 40) break;
      const ends = smooth(700, 3e3, edgeDist(ax, az));
      const pb = (ph + Math.PI / 2) / Math.PI, b = Math.min(NB2 - 2, Math.floor(pb)), fb = smooth(0, 1, pb - b);
      const th0 = (BT[b] + (BT[b + 1] - BT[b]) * fb) * ends + 0.3 * (1 - ends);
      const L = BL2[b] + (BL2[b + 1] - BL2[b]) * fb;
      ph += CS * 2 * Math.PI / L;
      let th = th0 * Math.sin(ph) + th0 * th0 * th0 * (0.045 * Math.cos(3 * ph) - 0.015 * Math.sin(3 * ph));
      th -= Math.max(-0.25, Math.min(0.25, lat / 4e3));
      const ang = Math.atan2(tz, tx) + th;
      x += CS * Math.cos(ang);
      z += CS * Math.sin(ang);
    }
  }
  const NC = CX.length;
  const HW = new Float64Array(NA), BW = new Float64Array(NA), VL = new Float64Array(NA);
  {
    const env = new Float64Array(NA);
    for (let c = 0; c < NC; c++) {
      const q2 = Math.min(NA - 1, Math.round(CT[c] / DT));
      env[q2] = Math.max(env[q2], Math.abs(CL[c]));
    }
    const mx = new Float64Array(NA);
    for (let q2 = 0; q2 < NA; q2++) {
      let m = 0;
      for (let r = Math.max(0, q2 - 55); r <= Math.min(NA - 1, q2 + 55); r++) m = Math.max(m, env[r]);
      mx[q2] = m;
    }
    for (let q2 = 0; q2 < NA; q2++) {
      let m = 0, c = 0;
      for (let r = Math.max(0, q2 - 30); r <= Math.min(NA - 1, q2 + 30); r++) {
        m += mx[r];
        c++;
      }
      const ends = smooth(700, 3e3, edgeDist(AX[q2], AZ[q2]));
      HW[q2] = Math.max(360, m / c + 240 + 70 * n1(q2 * DT / 5e3, 2));
      BW[q2] = (95 + 150 * smooth(-0.25, 0.25, n1(q2 * DT / 4e3, 3))) * ends + 240 * (1 - ends);
    }
  }
  let VMAX = 0;
  for (let q2 = 0; q2 < NA; q2++) VMAX = Math.max(VMAX, HW[q2] + BW[q2]);
  VMAX += 150;
  W2.VMAX = VMAX;
  const REG0 = NZ.reg(HC, HC);
  let RISE0;
  {
    const s = {};
    axisAt(HC, HC, s);
    RISE0 = smooth(250, 5200, s.dAx);
  }
  const tab = (A, t) => {
    let f = t / DT;
    f = f < 0 ? 0 : f > NA - 1.001 ? NA - 1.001 : f;
    const i = f | 0;
    return A[i] + (A[i + 1] - A[i]) * (f - i);
  };
  W2.tab = tab;
  W2.HW = HW;
  W2.BW = BW;
  W2.VL = VL;
  function land(x, z, s, o, valley = true) {
    const hd = homeDist(x, z), ow = 1 - smooth(1200, -300, hd);
    const A = 1 + 1 * s.chr * ow;
    let h = 42 + (s.big * 32 + s.mid * 16 + s.swell * 4.5) * A;
    o.rel = (s.big * 32 * (1 - 0.45 * ow) + s.mid * 5) * A + 55 * s.ls * ow;
    const sx = x - START[0], sz = z - START[1], s2 = sx * sx + sz * sz;
    if (s2 < 9e4) h += 9 * smooth(300, 0, Math.sqrt(s2));
    h += s.det * 1.2;
    o.ow = ow;
    o.esc = 0;
    o.bench = 0;
    o.foot = 0;
    o.e = 0;
    o.hill = 0;
    o.vm = 0;
    o.vl = 0;
    if (ow > 0) {
      let wt = 12 + 55 * s.ls + 40 * (s.reg - REG0) - 5e-4 * (x - HC) - 4e-4 * (z - HC) + 16 * (smooth(250, 5200, s.dAx) - RISE0);
      const pm = smooth(0, 0.07, s.msk) * smooth(1700, 3400, hd);
      if (pm > 0) {
        const pl = s.plat + 0.04 * s.mid, u1 = (pl - 0.1) / 0.026, u2 = (pl - 0.25) / 0.026;
        wt += pm * (22 * cuesta(u1) + 14 * cuesta(u2));
        o.esc = pm * Math.max(0, 1 - Math.abs(u1 + 0.05) / 0.6, 1 - Math.abs(u2 + 0.05) / 0.6);
        o.bench = pm * smooth(-0.2, 1.2, u1);
        o.foot = pm * Math.max(smooth(-2.2, -1.1, u1) * smooth(0, -0.4, u1), smooth(-2.2, -1.1, u2) * smooth(0, -0.4, u2));
      }
      if (s.dAx < VMAX + 1700 && hd > 0) {
        const top = tab(HW, s.tS) + tab(BW, s.tS), brk = smooth(top + 1700, top + 120, s.dAx) * smooth(top - 100, top + 40, s.dAx) * smooth(10, 210, hd);
        if (brk > 0) {
          const g = s.gully;
          wt += brk * (38 - 44 * g * g) * (0.75 + 0.5 * smooth(-0.3, 0.3, s.mid));
          o.e = Math.max(o.e, 0.55 * brk * smooth(0.25, 0.6, g));
        }
      }
      h += wt * ow;
      const ml = mountsAt(x, z);
      if (ml && ml.length && hd > 0) {
        o.mh = 0;
        for (const M of ml) mountApply(M, x, z, s, o);
        h += o.mh * ow * smooth(10, 210, hd);
      }
    }
    const near2 = s.dAx < VMAX + 900;
    const hw = near2 ? tab(HW, s.tS) : 0, bw = near2 ? tab(BW, s.tS) : 0;
    const ed0 = edgeDist(x, z), ed = ed0 + (3e3 * s.chr + 2500 * s.ring) * smooth(-200, 2500, ed0) + 450 * (s.reg - REG0);
    if (ed < 2100) {
      const ul = Math.min(1, Math.max(0, (2050 - ed) / 1800)), gap = near2 ? smooth(hw + bw + 650, hw + bw + 100, s.dAx) : 0;
      if (gap < 1 && ul > 0) {
        const g = s.gully, bad = smooth(-0.02, 0.1, s.msk);
        let rh = 0;
        if (bad > 0) {
          let rb = 48 * smooth(0.12, 0.21, ul + 0.09 * (g - 0.35)) + 60 * smooth(0.22, 1, ul) * (0.75 + 0.5 * (s.chr + 0.5)) - 40 * g * smooth(0.1, 0.34, ul) * (1 - 0.4 * smooth(0.75, 1, ul));
          const qo = 1.5 * s.ring, q2 = rb / 11 + qo, fq = Math.floor(q2);
          rh += bad * (rb + 0.65 * smooth(0.02, 0.12, ul) * ((fq + smooth(0.3, 0.95, q2 - fq) - qo) * 11 - rb));
        }
        if (bad < 1) {
          const rise = smooth(0.02, 0.55, ul);
          const rH = 50 * rise + 70 * smooth(0.35, 1, ul) + 90 * s.big * rise - 34 * g * g * smooth(0.05, 0.4, ul);
          rh += (1 - bad) * rH;
        }
        h += rh * (1 - gap);
        o.e = smooth(0.06, 0.2, ul) * (1 - gap) * bad;
        o.hill = smooth(0.03, 0.3, ul) * (1 - gap) * (1 - bad);
      }
    }
    if (valley && s.dAx < VMAX) {
      const band = smooth(hw - 90, hw + 30, s.dAx) * smooth(hw + bw + 60, hw + bw - 60, s.dAx);
      const dEff = s.dAx - 110 * (s.gully - 0.4) * band;
      const vm = 0.68 * smooth(hw + bw, hw + 0.5 * bw, dEff) + 0.32 * smooth(hw + 0.5 * bw, hw - 0.1 * bw, dEff);
      if (vm > 0) {
        const vl = tab(VL, s.tS);
        h += (vl + 0.55 * s.det - h) * vm;
        o.vm = vm;
        o.vl = vl;
        o.esc *= 1 - vm;
        o.bench *= 1 - vm;
        o.foot *= 1 - vm;
      }
    }
    return h;
  }
  W2.land = land;
  const needGully = (x, z, dAx) => dAx < VMAX + 1800 || edgeDist(x, z) < 4300 || !mountClear(x, z, 0);
  W2.needGully = needGully;
  const sampleExact = (x, z, s) => {
    s.big = NZ.big(x, z);
    s.mid = NZ.mid(x, z);
    s.swell = NZ.swell(x, z);
    s.det = NZ.det(x, z);
    s.plat = NZ.plat(x, z);
    s.reg = NZ.reg(x, z);
    s.chr = NZ.chr(x, z);
    s.msk = NZ.msk(x, z);
    s.ring = NZ.ring(x, z);
    s.ls = NZ.ls(x, z);
    axisAt(x, z, s);
    s.gully = needGully(x, z, s.dAx) ? NZ.gully(x, z) : 0;
  };
  const S0 = {}, O0 = {};
  const base0 = (x, z) => {
    sampleExact(x, z, S0);
    return land(x, z, S0, O0, false);
  };
  const base1 = (x, z) => {
    sampleExact(x, z, S0);
    return land(x, z, S0, O0, true);
  };
  {
    const raw = new Float64Array(NA);
    let lv = Infinity;
    for (let q2 = 0; q2 < NA; q2++) {
      const span = HW[q2] + 0.7 * BW[q2];
      let mb = Infinity;
      for (let k = -5; k <= 5; k++) {
        const o = span * k / 5;
        mb = Math.min(mb, base0(AX[q2] - TZ[q2] * o, AZ[q2] + TX[q2] * o));
      }
      lv = Math.min(lv - 35e-5 * DT, mb - 2.5);
      raw[q2] = lv;
    }
    for (let q2 = 0; q2 < NA; q2++) {
      let m = 0, c = 0;
      for (let r = Math.max(0, q2 - 25); r <= Math.min(NA - 1, q2 + 25); r++) {
        m += raw[r];
        c++;
      }
      VL[q2] = m / c;
    }
  }
  const CW = new Float64Array(NC), CH = new Float64Array(NC), CK = new Float64Array(NC);
  {
    let w = Infinity;
    for (let c = 0; c < NC; c++) {
      w = Math.min(w, tab(VL, CT[c]) - 1.5);
      CW[c] = w;
      CH[c] = (21 + 7 * CT[c] / ((NA - 1) * DT)) * (1 + 0.12 * n1(c * CS / 1300, 6));
    }
  }
  {
    const raw = new Float64Array(NC);
    for (let c = 2; c < NC - 2; c++) {
      const ax = CX[c] - CX[c - 2], az = CZ[c] - CZ[c - 2], bx = CX[c + 2] - CX[c], bz = CZ[c + 2] - CZ[c];
      raw[c] = (ax * bz - az * bx) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1) / (2 * CS);
    }
    for (let c = 0; c < NC; c++) {
      let m = 0, k = 0;
      for (let r = Math.max(0, c - 8); r <= Math.min(NC - 1, c + 8); r++) {
        m += raw[r];
        k++;
      }
      CK[c] = m / k;
    }
  }
  W2.river = { X: CX, Z: CZ, T: CT, Wl: CW, half: CH, K: CK, n: NC, step: CS, depth: 2.4 };
  const BK = 512, BN = Math.ceil((WORLD + 4096) / BK), B0 = -2048;
  const bucket = () => {
    const b = new Array(BN * BN);
    return {
      b,
      add(it, x0, z0, x1, z1) {
        const i0 = Math.max(0, Math.floor((x0 - B0) / BK)), i1 = Math.min(BN - 1, Math.floor((x1 - B0) / BK)), j0 = Math.max(0, Math.floor((z0 - B0) / BK)), j1 = Math.min(BN - 1, Math.floor((z1 - B0) / BK));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (b[j * BN + i] || (b[j * BN + i] = [])).push(it);
      },
      at(x, z) {
        const i = Math.floor((x - B0) / BK), j = Math.floor((z - B0) / BK);
        return i < 0 || j < 0 || i >= BN || j >= BN ? null : b[j * BN + i] || null;
      },
      over(x0, z0, x1, z1) {
        const set = /* @__PURE__ */ new Set();
        const i0 = Math.max(0, Math.floor((x0 - B0) / BK)), i1 = Math.min(BN - 1, Math.floor((x1 - B0) / BK)), j0 = Math.max(0, Math.floor((z0 - B0) / BK)), j1 = Math.min(BN - 1, Math.floor((z1 - B0) / BK));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const it of b[j * BN + i] || []) set.add(it);
        return [...set];
      }
    };
  };
  const riverB = bucket();
  W2.riverB = riverB;
  for (let c = 0; c + 1 < NC; c += 8) {
    const e = Math.min(NC - 1, c + 8);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let r = c; r <= e; r++) {
      x0 = Math.min(x0, CX[r]);
      x1 = Math.max(x1, CX[r]);
      z0 = Math.min(z0, CZ[r]);
      z1 = Math.max(z1, CZ[r]);
    }
    riverB.add(c, x0 - 400, z0 - 400, x1 + 400, z1 + 400);
  }
  const riverDist = (x, z) => {
    const l = riverB.at(x, z);
    if (!l) return [Infinity, 0];
    let best = Infinity, bc = 0;
    for (const c of l) for (let r = c; r < Math.min(NC - 1, c + 8); r++) {
      const d = segDist2(x, z, CX[r], CZ[r], CX[r + 1], CZ[r + 1]);
      if (d < best) {
        best = d;
        bc = r + SEG_T;
      }
    }
    return [best, bc];
  };
  W2.riverDist = riverDist;
  const lakes = W2.lakes = LAKES2.map(([x, z, r], li) => {
    const tab2 = new Float32Array(257);
    const a = [0.12 + 0.1 * rnd(li, 0, 1), 0.14 + 0.12 * rnd(li, 0, 2), 0.06 + 0.06 * rnd(li, 0, 3), 0.04 + 0.04 * rnd(li, 0, 4), 0.03 + 0.03 * rnd(li, 0, 5), 0.02 + 0.02 * rnd(li, 0, 6)];
    const ph = [0, 1, 2, 3, 4, 5].map((k) => rnd(li, 1, k) * 6.283), ks = [1, 2, 3, 4, 6, 9];
    for (let i = 0; i <= 256; i++) {
      const th = i / 256 * 6.2832 - 3.1416;
      let f = 1;
      for (let k = 0; k < 6; k++) f += a[k] * Math.sin(ks[k] * th + ph[k]);
      tab2[i] = r * Math.max(0.45, f);
    }
    let rmax = 0;
    for (let i = 0; i <= 256; i++) rmax = Math.max(rmax, tab2[i]);
    return { x, z, r, tab: tab2, rmax, level: 0, depth: 5 + 4 * rnd(li, 2, 0), reach: rmax * 1.85 };
  });
  const lakeRho = (L, x, z, mid, swell) => {
    const dx = x - L.x, dz = z - L.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > L.reach) return 9;
    const f = (atan2f(dz, dx) + 3.1416) / 6.2832 * 256, i = Math.min(255, Math.max(0, f | 0));
    const rr = L.tab[i] + (L.tab[i + 1] - L.tab[i]) * (f - i);
    return d / rr + 0.09 * mid + 0.04 * swell;
  };
  W2.lakeRho = lakeRho;
  for (const L of lakes) {
    let lo = Infinity;
    for (let k = 0; k < 96; k++) {
      const th = k / 96 * 6.2832 - 3.1416, i = Math.round((th + 3.1416) / 6.2832 * 256), rr = L.tab[i];
      for (const f of [0.95, 1.1, 1.25, 1.4, 1.55, 1.75]) lo = Math.min(lo, base1(L.x + Math.cos(th) * rr * f, L.z + Math.sin(th) * rr * f));
    }
    L.level = lo - 1;
  }
  const lakeApply = (L, x, z, st, mid, swell) => {
    const rho = lakeRho(L, x, z, mid, swell);
    if (rho >= 1.72) return;
    const b = smooth(1.72, 1.03, rho);
    st.h += (L.level + 0.7 + 0.6 * (rho - 1) - st.h) * b;
    if (rho < 1.03) st.h -= 1.2 * smooth(1.03, 0.93, rho) + L.depth * smooth(0.95, 0.4, rho);
    if (rho < 1.05 && st.h < L.level) {
      st.water = L.level - st.h;
      st.level = L.level;
    }
    st.wetNear = Math.max(st.wetNear, smooth(1.5, 1.02, rho));
    st.shore = Math.max(st.shore, smooth(1 + 24 / L.r, 1, rho) * smooth(1 - 26 / L.r, 1 - 3 / L.r, rho));
    st.gravel = Math.max(st.gravel, smooth(1 + 12 / L.r, 1, rho) * smooth(1 - 8 / L.r, 1, rho) * 0.4);
    st.pondLevel = Math.max(st.pondLevel, L.level);
  };
  W2.lakeApply = lakeApply;
  const lakeB = bucket();
  for (const L of lakes) lakeB.add(L, L.x - L.reach, L.z - L.reach, L.x + L.reach, L.z + L.reach);
  const minLakeRho = (x, z) => {
    let m = 9;
    for (const L of lakes) m = Math.min(m, lakeRho(L, x, z, 0, 0));
    return m;
  };
  const oxbows = W2.oxbows = [];
  for (let k = 0; ; k++) {
    const t = 500 + k * 650;
    if (t > (NA - 1) * DT - 500) break;
    if (rnd(k, 7, 0) > 0.6) continue;
    const q2 = Math.round(t / DT), ends = smooth(1500, 3500, edgeDist(AX[q2], AZ[q2]));
    if (ends < 1) continue;
    const R = 110 + 90 * rnd(k, 7, 1), wv = 18 + 10 * rnd(k, 7, 2), side2 = rnd(k, 7, 3) < 0.5 ? -1 : 1;
    let placed = null;
    for (let tr = 0; tr < 4 && !placed; tr++) {
      const lat = side2 * (tr % 2 ? -1 : 1) * (HW[q2] - R - wv - 90) * (0.45 + 0.5 * rnd(k, 8, tr));
      const cx = AX[q2] - TZ[q2] * lat, cz = AZ[q2] + TX[q2] * lat;
      if (Math.abs(lat) + R + wv + 90 > HW[q2]) continue;
      if (riverDist(cx, cz)[0] < R + wv + 70) continue;
      placed = { x: cx, z: cz };
    }
    if (!placed) continue;
    const a0 = rnd(k, 9, 0) * 6.2832, span = 3.3 + 1.3 * rnd(k, 9, 1);
    const ox = { x: placed.x, z: placed.z, R, wv, a0, span, level: 0, reach: R * 1.16 + wv + 210 };
    let ok = true, lo = Infinity;
    for (let i = 0; i <= 24; i++) {
      const a = a0 + span * i / 24, rr = R * (1 + 0.16 * Math.cos(2 * (a - a0) - span)), px = ox.x + Math.cos(a) * rr, pz = ox.z + Math.sin(a) * rr;
      if (riverDist(px, pz)[0] < wv + 60) {
        ok = false;
        break;
      }
      lo = Math.min(lo, base1(px, pz));
    }
    if (!ok) continue;
    ox.level = lo - 0.8;
    ox.mx = ox.x + Math.cos(a0 + span / 2) * R * 0.84;
    ox.mz = ox.z + Math.sin(a0 + span / 2) * R * 0.84;
    oxbows.push(ox);
  }
  let OX_W = 0;
  const oxDist = (O, x, z) => {
    const dx = x - O.x, dz = z - O.z, d = Math.sqrt(dx * dx + dz * dz);
    let a = atan2f(dz, dx) - O.a0;
    a -= Math.floor(a / 6.2832) * 6.2832;
    if (a <= O.span) {
      const u = a / O.span;
      OX_W = O.wv * (0.5 + 0.5 * Math.sin(3.1416 * u));
      return Math.abs(d - O.R * (1 + 0.16 * Math.cos(2 * a - O.span)));
    }
    OX_W = O.wv * 0.5;
    const r0 = O.R * (1 + 0.16 * Math.cos(-O.span)), r1 = O.R * (1 + 0.16 * Math.cos(O.span));
    const e0x = O.x + Math.cos(O.a0) * r0, e0z = O.z + Math.sin(O.a0) * r0, e1x = O.x + Math.cos(O.a0 + O.span) * r1, e1z = O.z + Math.sin(O.a0 + O.span) * r1;
    return Math.min(Math.sqrt((x - e0x) ** 2 + (z - e0z) ** 2), Math.sqrt((x - e1x) ** 2 + (z - e1z) ** 2));
  };
  const oxApply = (O, x, z, st, swell) => {
    const dx = x - O.x, dz = z - O.z;
    if (dx * dx + dz * dz > O.reach * O.reach) return;
    const dd = oxDist(O, x, z), wl = OX_W;
    const marsh = smooth(wl + 150, wl + 30, dd + 60 * swell) * st.vm;
    if (marsh > 0) {
      st.marsh = Math.max(st.marsh, marsh);
      st.h += (st.vl + 0.05 + 0.9 * swell - st.h) * marsh;
      if (st.h < st.vl - 0.12) {
        st.water = Math.max(st.water, st.vl - 0.12 - st.h);
        st.level = st.vl - 0.12;
      }
    }
    if (dd < wl + 28) {
      st.h += (O.level + 0.35 - st.h) * smooth(wl + 28, wl, dd);
      st.h -= 1.7 * smooth(wl, wl * 0.35, dd);
      if (dd < wl * 1.05 && st.h < O.level) {
        st.water = O.level - st.h;
        st.level = O.level;
      }
      st.shore = Math.max(st.shore, smooth(wl + 6, wl, dd) * smooth(wl * 0.6, wl * 0.95, dd));
      st.pondLevel = Math.max(st.pondLevel, O.level);
    }
    st.wetNear = Math.max(st.wetNear, smooth(wl + 120, wl + 10, dd));
  };
  W2.oxApply = oxApply;
  const oxB = bucket();
  for (const O of oxbows) oxB.add(O, O.x - O.reach, O.z - O.reach, O.x + O.reach, O.z + O.reach);
  const creeks = W2.creeks = CREEKS.map((c, ci) => {
    const P = c.pts.map((p) => p.slice());
    {
      const e = P[P.length - 1];
      let best = Infinity, bc = 0;
      for (let r = 0; r < NC; r += 2) {
        const d = (CX[r] - e[0]) ** 2 + (CZ[r] - e[1]) ** 2;
        if (d < best) {
          best = d;
          bc = r;
        }
      }
      P.push([CX[bc], CZ[bc]]);
    }
    const cc = curve(P);
    const D = [];
    {
      let q2 = 0;
      for (let s = 0; ; s += 10) {
        while (q2 + 5 < cc.length && cc[q2 + 5] < s) q2 += 3;
        if (q2 + 5 >= cc.length) break;
        const f = (s - cc[q2 + 2]) / (cc[q2 + 5] - cc[q2 + 2]);
        D.push([cc[q2] + (cc[q2 + 3] - cc[q2]) * f, cc[q2 + 1] + (cc[q2 + 4] - cc[q2 + 1]) * f, s]);
      }
    }
    D.push([P[P.length - 1][0], P[P.length - 1][1], cc[cc.length - 1]]);
    const total = D[D.length - 1][2];
    let sExit = 0;
    if (c.home) {
      for (const d of D) if (homeDist(d[0], d[1]) < 0) sExit = d[2];
    }
    const lam = 330 + 140 * rnd(ci, 3, 0), amp = 28 + 22 * rnd(ci, 3, 1), ph0 = rnd(ci, 3, 2) * 6.283;
    const lam2 = 1700 + 1e3 * rnd(ci, 3, 3), amp2 = 120 + 110 * rnd(ci, 3, 4), ph1 = rnd(ci, 3, 5) * 6.283;
    const WX2 = [], WZ2 = [], VX = [], VZ = [], VB = [];
    for (let i = 0; i < D.length; i++) {
      const a = Math.max(0, i - 1), b = Math.min(D.length - 1, i + 1), tx = D[b][0] - D[a][0], tz = D[b][1] - D[a][1], tl = Math.sqrt(tx * tx + tz * tz) || 1, s = D[i][2];
      const taper = smooth(0, 200, s - (c.home ? sExit + 60 : 0)) * smooth(total, total - 160, s);
      const taper2 = smooth(0, 900, s - (c.home ? sExit + 60 : 0)) * smooth(total, total - 800, s) * (0.35 + 1.1 * smooth(-0.25, 0.25, n1(s / 2600, 20 + ci)));
      const ph = s / lam2 * 6.283 + ph1 + 5 * n1(s / 3e3, 30 + ci);
      const off = amp * taper * (Math.sin(s / lam * 6.283 + ph0) + 0.45 * Math.sin(s / lam * 15.1 + ph0 * 2)) * (0.7 + 0.6 * n1(s / 1500, 10 + ci)) + amp2 * taper2 * Math.sin(ph);
      const off2 = amp2 * taper2 * Math.sin(ph);
      VB.push((amp + 14) * (0.55 + 1.3 * smooth(-0.25, 0.25, n1(s / 1400, 40 + ci))));
      WX2.push(D[i][0] - tz / tl * off);
      WZ2.push(D[i][1] + tx / tl * off);
      VX.push(D[i][0] - tz / tl * off2);
      VZ.push(D[i][1] + tx / tl * off2);
    }
    const X = [0], Z = [0], S = [0], VQ = [0];
    X[0] = WX2[0];
    Z[0] = WZ2[0];
    {
      let acc = 0, next = 3;
      for (let i = 1; i < WX2.length; i++) {
        const l = Math.sqrt((WX2[i] - WX2[i - 1]) ** 2 + (WZ2[i] - WZ2[i - 1]) ** 2);
        while (next <= acc + l) {
          const f = (next - acc) / l;
          X.push(WX2[i - 1] + (WX2[i] - WX2[i - 1]) * f);
          Z.push(WZ2[i - 1] + (WZ2[i] - WZ2[i - 1]) * f);
          S.push(next);
          next += 3;
        }
        acc += l;
        VQ.push(acc / 3);
      }
    }
    for (let i = 0; i < VQ.length; i++) VQ[i] = Math.min(VQ[i], X.length - 1);
    const home = !!c.home;
    return {
      ci,
      home,
      lake: c.lake,
      X,
      Z,
      S,
      m: X.length,
      sExit: home ? sExit : -1e9,
      VX,
      VZ,
      VQ,
      VB,
      half: home ? 2.2 : 3 + 0.8 * rnd(ci, 4, 0),
      bank: home ? 2 : 2.5,
      depth: home ? 0.8 : 1,
      fall: home ? 5e-4 : 4e-4,
      water: home ? 0.06 : 0.08
    };
  });
  const creekB = bucket();
  W2.creekB = creekB;
  for (const c of creeks) for (let i = 0; i + 1 < c.m; i += 10) {
    const e = Math.min(c.m - 1, i + 10);
    creekB.add([c, i], Math.min(c.X[i], c.X[e]) - 800, Math.min(c.Z[i], c.Z[e]) - 800, Math.max(c.X[i], c.X[e]) + 800, Math.max(c.Z[i], c.Z[e]) + 800);
  }
  const creekDist = (x, z) => {
    const l = creekB.at(x, z);
    if (!l) return Infinity;
    let best = Infinity;
    for (const [c, i] of l) for (let r = i; r < Math.min(c.m - 1, i + 10); r += 2) best = Math.min(best, segDist2(x, z, c.X[r], c.Z[r], c.X[Math.min(c.m - 1, r + 2)], c.Z[Math.min(c.m - 1, r + 2)]));
    return best;
  };
  const hRoll = (x, z) => {
    const s = {};
    s.big = NZ.big(x, z);
    s.mid = NZ.mid(x, z);
    s.swell = NZ.swell(x, z);
    const d = Math.hypot(x - START[0], z - START[1]);
    return 42 + s.big * 32 + s.mid * 16 + s.swell * 4.5 + 9 * smooth(300, 0, d);
  };
  const ponds = W2.ponds = H_PONDS.map((p) => ({ x: p[0] + HOME, z: p[1] + HOME, r: p[2], level: hRoll(p[0] + HOME, p[1] + HOME) - 1.6, home: true }));
  const knolls = W2.knolls = H_KNOLLS.map((b) => ({ x: b[0] + HOME, z: b[1] + HOME, r: b[2], h: b[3], home: true }));
  const giants = W2.giants = H_GIANTS.map((g, i) => {
    const lob = [0.16 + 0.05 * (i % 3), 0.9 + i * 1.7, 0.09 + 0.03 * ((i + 1) % 3), 2.3 + i * 2.9];
    return { ...g, x: g.x + HOME, z: g.z + HOME, home: true, lob, rMax: g.r * (1 + lob[0] + lob[2]) };
  });
  const pondB = bucket(), knollB = bucket(), giantB = bucket();
  for (const p of ponds) {
    p.reach = p.r * 2.6;
    pondB.add(p, p.x - p.reach, p.z - p.reach, p.x + p.reach, p.z + p.reach);
  }
  for (const b of knolls) {
    b.reach = b.r * 1.5;
    knollB.add(b, b.x - b.r * 1.6, b.z - b.r * 1.6, b.x + b.r * 1.6, b.z + b.r * 1.6);
  }
  for (const g of giants) giantB.add(g, g.x - g.r - 40, g.z - g.r - 40, g.x + g.r + 40, g.z + g.r + 40);
  const SB = {};
  const base2 = (x, z) => {
    sampleExact(x, z, S0);
    const st = SB;
    st.h = land(x, z, S0, O0, true);
    st.water = 0;
    st.wetNear = 0;
    st.shore = 0;
    st.gravel = 0;
    st.pondLevel = -Infinity;
    for (const L of lakeB.at(x, z) || []) lakeApply(L, x, z, st, S0.mid, S0.swell);
    return st.h;
  };
  const clear = (x, z, r) => mountClear(x, z, r + 60) && homeDist(x, z) > r + 150 && edgeDist(x, z) > 2300 + r && minLakeRho(x, z) > 1.85 + r / 400 && creekDist(x, z) > r + 560 && riverClear(x, z, r);
  const riverClear = (x, z, r) => {
    const s = {};
    axisAt(x, z, s);
    return s.dAx > tab(HW, s.tS) + tab(BW, s.tS) + r + 60;
  };
  const near = (B, x, z, f) => {
    for (const it of B.at(x, z) || []) if (f(it)) return true;
    return false;
  };
  {
    const SP = 400, NG2 = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG2; gj++) for (let gi = 0; gi < NG2; gi++) {
      const r0 = (k) => rnd(gi, gj, 40 + k);
      let x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.025 + 0.6 * smooth(0.08, 0.35, fbm(x / 5e3, z / 5e3, 2, seed + 411) + 0.25 * smooth(12e3, 8e3, Math.hypot(x - 16500, z - 7500)));
      if (r0(2) > dens) continue;
      const r = 22 + 36 * Math.pow(r0(3), 1.6);
      if (!clear(x, z, r * 3.8)) continue;
      let bh = base2(x, z);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.5708 + r0(4) * 6.28, px = x + Math.cos(a) * 80, pz = z + Math.sin(a) * 80;
        const h = base2(px, pz);
        if (h < bh && clear(px, pz, r * 3.8)) {
          bh = h;
          x = px;
          z = pz;
        }
      }
      if (near(pondB, x, z, (p2) => Math.hypot(p2.x - x, p2.z - z) < p2.reach + 3.8 * r + 20)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * 6.2832;
        for (const f of [1.2, 1.8, 2.45, 3.1, 3.7]) {
          const h = base2(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f);
          lo = Math.min(lo, h);
          if (f < 3) hi = Math.max(hi, h);
        }
      }
      if (hi - lo > 0.16 * r * 2.4) continue;
      const p = { x, z, r, level: Math.min(bh - 1.6, lo - 0.45), el: 0.05 + 0.3 * r0(5), a0: r0(6) * 3.1416, a1: r0(7) * 6.283, l3: 0.03 + 0.15 * r0(8), l4: 0.1 * r0(9) };
      p.reach = r * 3.8;
      ponds.push(p);
      pondB.add(p, x - p.reach, z - p.reach, x + p.reach, z + p.reach);
    }
  }
  {
    const SP = 760, NG2 = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG2; gj++) for (let gi = 0; gi < NG2; gi++) {
      const r0 = (k) => rnd(gi, gj, 60 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.06 + 0.6 * smooth(0, 0.3, fbm(x / 4500, z / 4500, 2, seed + 421));
      if (r0(2) > dens) continue;
      const r = 50 + 75 * r0(3), h = (11 + 14 * r0(4)) * Math.sqrt(r / 90);
      const el = 0.3 * r0(5), reach = r * 1.55 / (1 - el);
      if (!clear(x, z, reach)) continue;
      if (near(pondB, x, z, (p) => Math.hypot(p.x - x, p.z - z) < p.reach + reach + 30)) continue;
      if (near(knollB, x, z, (b2) => Math.hypot(b2.x - x, b2.z - z) < b2.reach + reach + 40)) continue;
      const b = { x, z, r, h, el, a0: r0(6) * 3.1416, reach };
      knolls.push(b);
      knollB.add(b, x - reach - 10, z - reach - 10, x + reach + 10, z + reach + 10);
    }
  }
  {
    const SP = 1150, NG2 = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG2; gj++) for (let gi = 0; gi < NG2; gi++) {
      const r0 = (k) => rnd(gi, gj, 80 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.1 + 0.55 * smooth(-0.05, 0.25, fbm(x / 4e3, z / 4e3, 2, seed + 431));
      if (r0(2) > dens) continue;
      const r = 85 + 120 * r0(3), kv = fbm(x / 5200, z / 5200, 2, seed + 433), kind = kv < -0.1 ? 1 : kv < 0.1 ? 2 : 3;
      const rm = r * 1.45;
      if (!clear(x, z, rm + 60) || homeDist(x, z) < rm + 400) continue;
      if (near(pondB, x, z, (p) => Math.hypot(p.x - x, p.z - z) < p.reach + rm + 30)) continue;
      if (near(knollB, x, z, (b) => Math.hypot(b.x - x, b.z - z) < b.reach + rm + 40)) continue;
      if (near(giantB, x, z, (g2) => Math.hypot(g2.x - x, g2.z - z) < (g2.kind === kind ? 260 : 420) + (g2.rMax || g2.r) + rm)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 8; k++) {
        const h = base2(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      if (hi - lo > 0.12 * r * 2) continue;
      const g = { kind, x, z, r, lob: [0.12 + 0.14 * r0(5), r0(6) * 6.283, 0.06 + 0.1 * r0(7), r0(8) * 6.283] };
      g.rMax = r * (1 + g.lob[0] + g.lob[2]);
      giants.push(g);
      giantB.add(g, x - g.rMax - 40, z - g.rMax - 40, x + g.rMax + 40, z + g.rMax + 40);
    }
  }
  const meadows = W2.meadows = [];
  {
    const SP = 900, NG2 = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG2; gj++) for (let gi = 0; gi < NG2; gi++) {
      const r0 = (k) => rnd(gi, gj, 100 + k);
      const x = (gi + 0.15 + 0.7 * r0(0)) * SP, z = (gj + 0.15 + 0.7 * r0(1)) * SP;
      const dens = 0.1 + 0.55 * smooth(-0.1, 0.25, fbm(x / 3800, z / 3800, 2, seed + 441));
      if (r0(2) > dens || edgeDist(x, z) < 1600 || homeDist(x, z) < 100) continue;
      const rx = 220 + 300 * r0(3), rz = rx * (0.35 + 0.45 * r0(4)), a = r0(5) * 3.1416;
      meadows.push({ x, z, rx, rz, ca: Math.cos(a), sa: Math.sin(a), dens: 0.45 + 0.4 * r0(6), reach: rx * 1.25 });
    }
  }
  const groves = W2.groves = [];
  {
    const SP = 480, NG2 = Math.ceil(WORLD / SP);
    for (let gj = 0; gj < NG2; gj++) for (let gi = 0; gi < NG2; gi++) {
      const r0 = (k) => rnd(gi, gj, 120 + k);
      const x = (gi + 0.1 + 0.8 * r0(0)) * SP, z = (gj + 0.1 + 0.8 * r0(1)) * SP;
      if (edgeDist(x, z) < 1500 || homeDist(x, z) < -200) continue;
      const wet = Math.max(smooth(500, 100, creekDist(x, z)), smooth(2.6, 1.5, minLakeRho(x, z)));
      if (r0(2) > 0.16 + 0.45 * wet) continue;
      const r = 30 + 65 * r0(3);
      groves.push({ x, z, r, dens: 0.55 + 0.45 * r0(4), reach: r * 1.3 });
    }
  }
  const meadowB = bucket(), groveB = bucket();
  for (const m of meadows) meadowB.add(m, m.x - m.reach, m.z - m.reach, m.x + m.reach, m.z + m.reach);
  for (const g of groves) groveB.add(g, g.x - g.reach, g.z - g.reach, g.x + g.reach, g.z + g.reach);
  Object.assign(W2, { lakeB, oxB, pondB, knollB, giantB, meadowB, groveB });
  const knollApply = (b, x, z, st) => {
    const dx = x - b.x, dz = z - b.z;
    if (dx * dx + dz * dz >= b.reach * b.reach) return;
    let d = Math.sqrt(dx * dx + dz * dz);
    const lx = x - HOME, lz = z - HOME;
    if (!b.home) d *= 1 - b.el * Math.cos(2 * (atan2f(dz, dx) - b.a0));
    const w = smooth(b.r * 1.25, b.r * 0.25, d + fbm(lx / 22, lz / 22, 3, seed + 11) * b.r * 0.3);
    if (w > 0) {
      const stp = Math.floor(w * 3) / 3 + smooth(0.55, 1, w * 3 % 1) / 3;
      st.h += (w * 0.45 + stp * 0.55) * b.h;
      const ledge = smooth(0.3, 0.75, w * 3 % 1) * smooth(0.05, 0.25, w);
      const patchy = b.home ? smooth(0.02, 0.22, fbm(lx / 13, lz / 13, 3, seed + 23) + (w - 0.55) * 0.35) : smooth(0.1, 0.3, fbm(lx / 13, lz / 13, 3, seed + 23) + (w - 0.65) * 0.35);
      st.rock = Math.max(st.rock, smooth(0.1, 0.34, w) * Math.max(patchy, ledge * 0.85));
    }
  };
  const pondApply = (p, x, z, st) => {
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz >= p.reach * p.reach) return;
    let d = Math.sqrt(dx * dx + dz * dz) + fbm((x - HOME) / 34, (z - HOME) / 34, 2, seed + 13) * p.r * 0.22;
    if (!p.home) {
      const a = atan2f(dz, dx);
      d *= 1 - p.el * Math.cos(2 * (a - p.a0)) - p.l3 * Math.cos(3 * a + p.a1) - p.l4 * Math.cos(4 * a - p.a1);
    }
    if (d < p.r * 2.4) {
      const lvl = smooth(p.r * 2.4, p.r * 1.15, d);
      st.h = st.h * (1 - lvl) + (p.level + 0.5) * lvl;
      st.h -= smooth(p.r * 1.05, p.r * 0.2, d) * 3.4;
      if (d < p.r * 1.3 && st.h < p.level) {
        st.water = p.level - st.h;
        st.level = p.level;
      }
      st.wetNear = Math.max(st.wetNear, smooth(p.r * 2.6, p.r * 1.1, d));
      st.shore = Math.max(st.shore, smooth(p.r * 1.45, p.r * 1.1, d) * smooth(p.r * 0.8, p.r * 1.02, d));
      st.gravel = Math.max(st.gravel, smooth(p.r * 1.22, p.r * 1.04, d) * (p.home ? 0.7 : 0.3));
      st.pondLevel = p.level;
    }
  };
  W2.knollApply = knollApply;
  W2.pondApply = pondApply;
  const ST = {};
  const pointLand = (x, z) => {
    sampleExact(x, z, S0);
    const st = ST;
    st.h = land(x, z, S0, O0, true);
    st.vm = O0.vm;
    st.vl = O0.vl;
    st.water = 0;
    st.level = -Infinity;
    st.wetNear = 0;
    st.shore = 0;
    st.gravel = 0;
    st.rock = 0;
    st.pondLevel = -Infinity;
    st.marsh = 0;
    for (const L of lakeB.at(x, z) || []) lakeApply(L, x, z, st, S0.mid, S0.swell);
    for (const O of oxB.at(x, z) || []) oxApply(O, x, z, st, S0.swell);
    for (const b of knollB.at(x, z) || []) knollApply(b, x, z, st);
    for (const p of pondB.at(x, z) || []) pondApply(p, x, z, st);
    return st;
  };
  W2.pointLand = pointLand;
  for (const c of creeks) {
    const { X, Z, S, m, half, depth, fall } = c, P = new Float32Array(m);
    const wEnd = CW[Math.min(NC - 1, riverDist(X[m - 1], Z[m - 1])[1] | 0)] + 0.02;
    let sLower = -1, lowerLevel = -Infinity, sOut = 0;
    if (c.home) {
      const lp = ponds[0];
      lowerLevel = lp.level;
      let best = Infinity;
      for (let i = 0; i < m; i++) {
        const d = Math.hypot(X[i] - lp.x, Z[i] - lp.z);
        if (d < best) {
          best = d;
          sLower = S[i];
        }
      }
      best = Infinity;
      const o = [CREEK[1][0] + HOME, CREEK[1][1] + HOME];
      for (let i = 0; i < m; i++) {
        const d = Math.hypot(X[i] - o[0], Z[i] - o[1]);
        if (d < best) {
          best = d;
          sOut = S[i];
        }
      }
    }
    let lvl = Infinity, left = -Infinity;
    for (let i = 0; i < m; i++) {
      const ds = i ? S[i] - S[i - 1] : 0, deep = depth * smooth(0, 30, S[i] - left);
      const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1), nx = X[b] - X[a], nz = Z[b] - Z[a], nl = Math.sqrt(nx * nx + nz * nz) || 1;
      let dry = Infinity, pond = Infinity;
      for (const w of [-half, 0, half]) {
        const st = pointLand(X[i] - nz / nl * w, Z[i] + nx / nl * w);
        if (st.water > 0) pond = Math.min(pond, st.level);
        else dry = Math.min(dry, st.h - deep);
      }
      const standing = pond < Infinity;
      if (standing) left = S[i];
      lvl = Math.min(standing ? lvl : lvl - fall * ds, standing ? pond : dry);
      if (c.home && S[i] < sLower) lvl = Math.max(lvl, lowerLevel);
      lvl = Math.max(lvl, wEnd);
      P[i] = lvl;
    }
    c.P = P;
    if (c.home) c.sOut = sOut;
    else {
      let i = 0;
      if (c.lake !== void 0) while (i < m - 1 && pointLand(X[i], Z[i]).water > 0) i++;
      c.sOut = S[i];
    }
  }
  const springs = W2.springs = [];
  for (let i = 0; i < 3; i++) springs.push({ x: ponds[i].x, z: ponds[i].z, rate: 0.03, radius: 12, level: ponds[i].level, kind: "pond", home: true });
  for (const c of creeks) {
    let q2 = 0;
    while (q2 + 1 < c.m && c.S[q2] < c.sOut + 25) q2++;
    springs.push({ x: c.X[q2], z: c.Z[q2], rate: c.home ? 0.05 : 0.04, radius: 6, kind: "creek", home: c.home });
  }
  for (const L of lakes) springs.push({ x: L.x, z: L.z, rate: 0.03, radius: 20, level: L.level, kind: "lake" });
  for (let i = 3; i < ponds.length; i++) springs.push({ x: ponds[i].x, z: ponds[i].z, rate: 0.03, radius: 12, level: ponds[i].level, kind: "pond" });
  for (const O of oxbows) springs.push({ x: O.mx, z: O.mz, rate: 0.03, radius: 10, level: O.level, kind: "oxbow" });
  for (let c = 120; c < NC; c += 250) springs.push({ x: CX[c], z: CZ[c], rate: 0.04, radius: CH[c] * 0.7, level: CW[c], kind: "river" });
  return W2;
}

// src/world/places/prairie.js
var meta5 = {
  id: "prairie",
  name: "Prairie",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  world: WORLD,
  home: [HOME, HOME],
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
    sunColor: [1, 0.85, 0.66, 2.35],
    skyTop: [0.08, 0.24, 0.58],
    skyMid: [0.44, 0.6, 0.82],
    skyHorizon: [0.92, 0.82, 0.68],
    fog: [0.8, 0.76, 0.68, 17e-5],
    hazeHeight: 260,
    hazeFloor: 20,
    farHaze: 14e3,
    exposure: 0.42,
    leaf: [0.42, 0.36, 0.18, 0.25],
    dust: [0.66, 0.6, 0.46]
  },
  // leaf: what a storm tears loose here is dry grass
  weather: { cloudiness: 0.42, humidity: 0.55, gust: 0.6, shed: 0 },
  palette: {
    rockDark: [0.24, 0.22, 0.19],
    rockLight: [0.44, 0.41, 0.35],
    rockPale: [0.58, 0.54, 0.47],
    banding: 0.45,
    // (weathered limestone, warm grey)
    earthDark: [0.14, 0.1, 0.065],
    earthLight: [0.26, 0.19, 0.12],
    sandDark: [0.44, 0.37, 0.25],
    sandLight: [0.6, 0.52, 0.37],
    gravelDark: [0.24, 0.22, 0.19],
    gravelLight: [0.38, 0.35, 0.3],
    turfDry: [0.35, 0.29, 0.14],
    turfGreen: [0.08, 0.148, 0.052]
  },
  // the small flowers: bluebonnet blue, paintbrush red, coreopsis yellow; open heads standing as high as the short grass round them
  // (small and not too bright: from a little way off a meadow is grass with a tint of colour over it, not confetti)
  flowers: fields ? { colors: [[0.19, 0.26, 0.96], [1, 0.072, 0.032], [1, 0.59, 0.032]], centre: [0.51, 0.18, 0.016], stem: [0.059, 0.19, 0.025], cup: 0.16, head: 0.115, height: 1.05 } : { colors: [[0.24, 0.32, 0.68], [0.72, 0.26, 0.14], [0.82, 0.65, 0.18]], centre: [0.24, 0.13, 0.04], stem: [0.1, 0.19, 0.06], cup: 0.25, head: 0.075, height: 0.55 },
  // the tall grass: natural RDR2 sage-green in the swales, warm sunlit wheat-gold on the crests (no neon!)
  grass: fields ? { green: [0.046, 0.215, 0.037], dry: [0.49, 0.387, 0.094] } : { green: [0.072, 0.148, 0.048], dry: [0.38, 0.32, 0.16] }
};
function grid(v, step, C2, fn) {
  const st = Math.max(step, v.cell);
  const i0 = Math.floor(v.x0 / st) - 1, j0 = Math.floor(v.z0 / st) - 1;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 2 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 2 - j0;
  const a = new Float32Array(ni * nj * C2), tmp = new Float64Array(C2);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    fn((i0 + i) * st, (j0 + j) * st, tmp);
    const o = (j * ni + i) * C2;
    for (let c = 0; c < C2; c++) a[o + c] = tmp[c];
  }
  return { st, i0, j0, ni, nj, C: C2, a };
}
function samp(g, x, z, out, o0) {
  let fx = x / g.st - g.i0, fz = z / g.st - g.j0;
  fx = fx < 0 ? 0 : fx > g.ni - 1.001 ? g.ni - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > g.nj - 1.001 ? g.nj - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, C2 = g.C, a = g.a, k = (j * g.ni + i) * C2, kx = k + C2, kz = k + g.ni * C2, kxz = kz + C2;
  for (let c = 0; c < C2; c++) {
    const p = a[k + c], q2 = a[kx + c], r = a[kz + c], s = a[kxz + c];
    out[o0 + c] = p + (q2 - p) * u + (r - p + (s - r - q2 + p) * u) * w;
  }
}
function segDist3(x, z, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, ul = ux * ux + uz * uz || 1;
  let t = ((x - ax) * ux + (z - az) * uz) / ul;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - ax - ux * t, dz = z - az - uz * t;
  SEG_T2 = t;
  return Math.sqrt(dx * dx + dz * dz);
}
var SEG_T2 = 0;
function generate5(v, seed, progress, info) {
  const W2 = prairieWorld(seed), NZ = W2.noise;
  const coarse = !!(info && info.coarse), fine = !coarse;
  const n = v.n, cell = v.cell, N = n * n, size = n * cell, X0 = v.x0, Z0 = v.z0;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);
  const soil = new Float32Array(N * 4);
  const paint = new Uint8Array(N * 4);
  const veg = new Uint8Array(N * 8);
  const bloom = new Uint8Array(N);
  const bloomKind = new Uint8Array(N);
  const tall = new Uint8Array(N);
  const damp = new Uint8Array(N);
  const wat = new Float32Array(N), rel = new Float32Array(N), mid = new Float32Array(N), swl = new Float32Array(N), det = new Float32Array(N), expA = new Float32Array(N);
  const vmA = new Float32Array(N), vlA = new Float32Array(N), escA = new Float32Array(N), edgeA = new Float32Array(N), hillA = new Float32Array(N), benchA = new Float32Array(N), footA = new Float32Array(N);
  const rockA = new Float32Array(N), gravA = new Float32Array(N), wetA = new Float32Array(N), shoreA = new Float32Array(N), marshA = new Float32Array(N), pondL = new Float32Array(N).fill(-Infinity);
  const x0v = X0, z0v = Z0, x1v = X0 + size, z1v = Z0 + size;
  const prog = (f) => {
    if (progress) progress(f);
  };
  const L1 = grid(v, coarse ? 42 : 12, 2, (x, z, o2) => {
    o2[0] = NZ.big(x, z);
    o2[1] = NZ.plat(x, z);
  });
  const SA = {};
  const L2 = grid(v, coarse ? 42 : 12, 3, (x, z, o2) => {
    o2[0] = NZ.mid(x, z);
    o2[1] = NZ.swell(x, z);
    W2.axisAt(x, z, SA);
    o2[2] = W2.needGully(x, z, SA.dAx) ? NZ.gully(x, z) : 0;
  });
  const L3 = grid(v, coarse ? 96 : 48, 6, (x, z, o2) => {
    o2[0] = NZ.reg(x, z);
    o2[1] = NZ.chr(x, z);
    o2[2] = NZ.msk(x, z);
    o2[3] = NZ.ring(x, z);
    o2[4] = NZ.exp(x, z);
    o2[5] = NZ.ls(x, z);
  });
  const L4 = fine ? grid(v, 6, 1, (x, z, o2) => {
    o2[0] = NZ.det(x, z);
  }) : null;
  prog(0.1);
  const B = new Float64Array(12), s = {}, o = {};
  for (let j = 0; j < n; j++) {
    const z = Z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = X0 + (i + 0.5) * cell, k = j * n + i;
      samp(L1, x, z, B, 0);
      samp(L2, x, z, B, 2);
      samp(L3, x, z, B, 5);
      s.big = B[0];
      s.plat = B[1];
      s.mid = B[2];
      s.swell = B[3];
      s.gully = B[4];
      s.reg = B[5];
      s.chr = B[6];
      s.msk = B[7];
      s.ring = B[8];
      s.ls = B[10];
      if (L4) {
        samp(L4, x, z, B, 11);
        s.det = B[11];
      } else s.det = 0;
      W2.axisAt(x, z, s);
      ground[k] = W2.land(x, z, s, o, true);
      rel[k] = o.rel;
      mid[k] = s.mid;
      swl[k] = s.swell;
      det[k] = s.det;
      expA[k] = B[9];
      vmA[k] = o.vm;
      vlA[k] = o.vl;
      escA[k] = o.esc;
      edgeA[k] = o.e;
      hillA[k] = o.hill;
      benchA[k] = o.bench;
      footA[k] = o.foot;
    }
  }
  prog(0.35);
  const st = {};
  const stamp = (cx2, cz2, reach, f) => {
    const i0 = Math.max(0, Math.floor((cx2 - reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((cx2 + reach - X0) / cell));
    const j0 = Math.max(0, Math.floor((cz2 - reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((cz2 + reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
      st.h = ground[k];
      st.water = wat[k];
      st.level = 0;
      st.wetNear = wetA[k];
      st.shore = shoreA[k];
      st.gravel = gravA[k];
      st.rock = rockA[k];
      st.pondLevel = pondL[k];
      st.vm = vmA[k];
      st.vl = vlA[k];
      st.marsh = marshA[k];
      f(x, z, k);
      ground[k] = st.h;
      wat[k] = st.water;
      wetA[k] = st.wetNear;
      shoreA[k] = st.shore;
      gravA[k] = st.gravel;
      rockA[k] = st.rock;
      pondL[k] = st.pondLevel;
      marshA[k] = st.marsh;
    }
  };
  const M = 300;
  for (const L of W2.lakeB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(L.x, L.z, L.reach, (x, z, k) => W2.lakeApply(L, x, z, st, mid[k], swl[k]));
  for (const O of W2.oxB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(O.x, O.z, O.reach, (x, z, k) => W2.oxApply(O, x, z, st, swl[k]));
  for (const b of W2.knollB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(b.x, b.z, b.reach, (x, z) => W2.knollApply(b, x, z, st));
  for (const p of W2.pondB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(p.x, p.z, p.reach, (x, z) => W2.pondApply(p, x, z, st));
  prog(0.45);
  const ckD = new Float32Array(N).fill(Infinity), ckQ = new Float32Array(N), ckC = new Int8Array(N).fill(-1);
  const cmin = new Float32Array(N).fill(Infinity);
  const creeks = W2.creeks;
  const blendOf = (c, sAt) => c.home ? smooth(c.sExit, c.sExit + 400, sAt) : 1;
  const cut = (u, f) => {
    if (u <= 0) return 0;
    const ub = 25.8 + 370 * f;
    let r = (1 - f) * 0.12 * u + f * (0.22 * Math.min(u, 25) + 0.06 * Math.max(0, u - 25));
    if (u > ub) r += (u - ub) * (u - ub) * (0.02 * (1 - f) + 6e-3 * f);
    return r;
  };
  const GS = fine ? 12 : cell, gx0 = fine ? Math.floor(X0 / GS) * GS - GS : X0 + cell / 2, gz0 = fine ? Math.floor(Z0 / GS) * GS - GS : Z0 + cell / 2;
  const gn = fine ? Math.ceil(size / GS) + 3 : n, lat = new Float32Array(gn * gn).fill(Infinity);
  for (let ci = 0; ci < creeks.length; ci++) {
    const c = creeks[ci], { X, Z, P, S, m, half, bank, depth } = c, RN = half + bank + 26;
    for (let q2 = 0; q2 + 1 < m; q2++) {
      const ax = X[q2], az = Z[q2], bx = X[q2 + 1], bz = Z[q2 + 1];
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RN - X0) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + RN - X0) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - RN - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + RN - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, d = segDist3(X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell, ax, az, bx, bz);
        if (d < RN && d < ckD[k]) {
          ckD[k] = d;
          ckQ[k] = q2 + SEG_T2;
          ckC[k] = ci;
        }
      }
    }
    for (let q2 = 0; q2 + 1 < m; q2 += 10) {
      const e = Math.min(m - 1, q2 + 10), ax = X[q2], az = Z[q2], bx = X[e], bz = Z[e], f0 = blendOf(c, S[q2]);
      let R2 = 60;
      let i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R2 - X0) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + R2 - X0) / cell));
      let j0 = Math.max(0, Math.floor((Math.min(az, bz) - R2 - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + R2 - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, d = segDist3(X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell, ax, az, bx, bz);
        if (d >= R2) continue;
        const cand = P[q2] + (P[e] - P[q2]) * SEG_T2 + depth + cut(d - half - bank, f0);
        if (cand < cmin[k]) cmin[k] = cand;
      }
    }
    const { VX, VZ, VQ, VB } = c, nv = VX.length;
    const Pq = (t) => {
      const a = Math.floor(t), b = Math.min(m - 1, a + 1);
      return P[a] + (P[b] - P[a]) * (t - a);
    };
    for (let q2 = 0; q2 + 1 < nv; q2 += 3) {
      const e = Math.min(nv - 1, q2 + 3), ax = VX[q2], az = VZ[q2], bx = VX[e], bz = VZ[e], f0 = blendOf(c, S[Math.floor(VQ[q2])]), belt = Math.max(VB[q2], VB[e]);
      if (f0 <= 0) continue;
      const R2 = 60 + (belt + 420) * f0;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - R2 - gx0) / GS)), i1 = Math.min(gn - 1, Math.floor((Math.max(ax, bx) + R2 - gx0) / GS));
      const j0 = Math.max(0, Math.ceil((Math.min(az, bz) - R2 - gz0) / GS)), j1 = Math.min(gn - 1, Math.floor((Math.max(az, bz) + R2 - gz0) / GS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * gn + i, d = segDist3(gx0 + i * GS, gz0 + j * GS, ax, az, bx, bz);
        if (d >= R2) continue;
        const u = d - belt, uo = u - 120, br = u < 0 ? 0.012 * d : 0.012 * belt + 0.07 * u + (uo > 0 ? 12e-4 * uo * uo : 0);
        const cand = Pq(VQ[q2] + (VQ[e] - VQ[q2]) * SEG_T2) + depth + (1 - f0) * cut(d - half - bank, 0) + f0 * br;
        if (cand < lat[k]) lat[k] = cand;
      }
    }
  }
  if (fine) {
    for (let j = 0; j < n; j++) {
      const fz = (Z0 + (j + 0.5) * cell - gz0) / GS, gj = Math.floor(fz), tz = fz - gj;
      for (let i = 0; i < n; i++) {
        const fx = (X0 + (i + 0.5) * cell - gx0) / GS, gi = Math.floor(fx), tx = fx - gi, b = gj * gn + gi;
        const a00 = lat[b], a10 = lat[b + 1], a01 = lat[b + gn], a11 = lat[b + gn + 1];
        if (a00 === Infinity || a10 === Infinity || a01 === Infinity || a11 === Infinity) continue;
        const val = (a00 * (1 - tx) + a10 * tx) * (1 - tz) + (a01 * (1 - tx) + a11 * tx) * tz, k = j * n + i;
        if (val < cmin[k]) cmin[k] = val;
      }
    }
  } else for (let k = 0; k < N; k++) if (lat[k] < cmin[k]) cmin[k] = lat[k];
  const ckLevel = new Float32Array(N), cutA = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    if (wat[k] > 0) continue;
    let g = ground[k];
    const cm = cmin[k];
    if (cm < g + 3) {
      const i = k % n, hx = X0 + (i + 0.5) * cell - HOME, hz = Z0 + ((k - i) / n + 0.5) * cell - HOME;
      if (hx > 0 && hz > 0 && hx < 3072 && hz < 3072) {
        if (cm < g) g = cm;
      } else {
        const w = Math.max(0, 3 - Math.abs(g - cm)) / 3;
        g = Math.min(g, cm) - w * w * 0.75;
      }
    }
    if (ckC[k] >= 0) {
      const c = creeks[ckC[k]], q2 = Math.floor(ckQ[k]), t = ckQ[k] - q2, q1 = Math.min(c.m - 1, q2 + 1), d = ckD[k];
      const lv = c.P[q2] + (c.P[q1] - c.P[q2]) * t, sAt = c.S[q2] + (c.S[q1] - c.S[q2]) * t;
      ckLevel[k] = lv;
      const cand = lv + c.depth * smooth(c.half, c.half + c.bank, d) + cut(d - c.half - c.bank, blendOf(c, sAt));
      if (d <= c.half + 0.3) g = cand;
      else if (cand < g) g = cand;
    }
    cutA[k] = ground[k] - g;
    ground[k] = g;
  }
  prog(0.55);
  const R = W2.river, rvD = new Float32Array(N).fill(Infinity), rvQ = new Float32Array(N), rvS = new Int8Array(N), rvBar = new Float32Array(N), rvE = new Float32Array(N);
  for (const c0 of W2.riverB.over(x0v - 200, z0v - 200, x1v + 200, z1v + 200)) {
    for (let q2 = c0; q2 < Math.min(R.n - 1, c0 + 8); q2 += 2) {
      const q22 = Math.min(R.n - 1, q2 + 2), RR = R.half[q2] + 75;
      const xa = Math.min(R.X[q2], R.X[q2 + 1], R.X[q22]), xb = Math.max(R.X[q2], R.X[q2 + 1], R.X[q22]), za = Math.min(R.Z[q2], R.Z[q2 + 1], R.Z[q22]), zb = Math.max(R.Z[q2], R.Z[q2 + 1], R.Z[q22]);
      const i0 = Math.max(0, Math.floor((xa - RR - X0) / cell)), i1 = Math.min(n - 1, Math.floor((xb + RR - X0) / cell));
      const j0 = Math.max(0, Math.floor((za - RR - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((zb + RR - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
        for (let r = q2; r < q22; r++) {
          const d = segDist3(x, z, R.X[r], R.Z[r], R.X[r + 1], R.Z[r + 1]);
          if (d < RR && d < rvD[k]) {
            rvD[k] = d;
            rvQ[k] = r + SEG_T2;
            rvS[k] = (R.X[r + 1] - R.X[r]) * (z - R.Z[r]) - (R.Z[r + 1] - R.Z[r]) * (x - R.X[r]) > 0 ? 1 : -1;
          }
        }
      }
    }
  }
  for (let k = 0; k < N; k++) {
    if (rvD[k] === Infinity) continue;
    const q2 = Math.floor(rvQ[k]), t = rvQ[k] - q2, q1 = Math.min(R.n - 1, q2 + 1), d = rvD[k];
    const wl = R.Wl[q2] + (R.Wl[q1] - R.Wl[q2]) * t, half = R.half[q2], K = R.K[q2];
    const bend = smooth(4e-4, 13e-4, Math.abs(K)), inner = rvS[k] * K > 0, bar = inner ? bend : 0;
    const dE = d + bar * half * 0.45 - (inner ? 0 : bend * half * 0.12);
    rvE[k] = dE;
    rvBar[k] = dE >= half ? bar * smooth(half + 36, half + 6, dE) : 0;
    if (dE < half) {
      const g = wl - 0.3 - R.depth * smooth(1, 0.25, dE / half);
      ground[k] = g;
      wat[k] = wl - g;
    } else {
      const cand = wl + 0.15 + 1.6 * smooth(half, half + 14 + 26 * bar, dE);
      if (cand < ground[k]) ground[k] = cand;
    }
  }
  prog(0.62);
  const mark = fine ? new Uint8Array(N) : null;
  if (fine) for (let k = 0; k < N; k++) {
    if (ckC[k] < 0) continue;
    const c = creeks[ckC[k]], d = ckD[k], q2 = Math.floor(ckQ[k]), sAt = c.S[q2];
    if (wat[k] > 0) {
      if (sAt > c.sOut && (d <= c.half + 30 || rvD[k] < Infinity)) mark[k] = 2;
      continue;
    }
    if (d > c.half + 0.3) continue;
    const i = k % n, j = (k - i) / n, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
    const hx = x - HOME, hz = z - HOME, inHome = hx > 0 && hz > 0 && hx < 3072 && hz < 3072;
    const rimHome = inHome && (hx < cell || hz < cell || 3072 - hx < cell || 3072 - hz < cell);
    mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 || rimHome ? 2 : 1;
    if (d < c.half - 0.2 && mark[k] === 1) wat[k] = c.water;
  }
  const gid = new Int16Array(N).fill(-1), gList = W2.giantB.over(x0v - M, z0v - M, x1v + M, z1v + M);
  gList.forEach((g, gi) => {
    const r = (g.rMax || g.r) + 30, i0 = Math.max(0, Math.floor((g.x - r - X0) / cell)), i1 = Math.min(n - 1, Math.floor((g.x + r - X0) / cell)), j0 = Math.max(0, Math.floor((g.z - r - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((g.z + r - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i;
      if (gid[k] < 0) gid[k] = gi;
    }
  });
  const mdw = new Float32Array(N), grv = new Float32Array(N);
  for (const m of W2.meadowB.over(x0v - M, z0v - M, x1v + M, z1v + M)) {
    const i0 = Math.max(0, Math.floor((m.x - m.reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((m.x + m.reach - X0) / cell)), j0 = Math.max(0, Math.floor((m.z - m.reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((m.z + m.reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, dx = X0 + (i + 0.5) * cell - m.x, dz = Z0 + (j + 0.5) * cell - m.z, a = (dx * m.ca + dz * m.sa) / m.rx, b = (dz * m.ca - dx * m.sa) / m.rz;
      const rho = Math.sqrt(a * a + b * b) + 0.12 * mid[k] + 0.08 * swl[k];
      if (rho < 1) mdw[k] = Math.max(mdw[k], m.dens * smooth(1, 0.5, rho));
    }
  }
  for (const g of W2.groveB.over(x0v - M, z0v - M, x1v + M, z1v + M)) {
    const i0 = Math.max(0, Math.floor((g.x - g.reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((g.x + g.reach - X0) / cell)), j0 = Math.max(0, Math.floor((g.z - g.reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((g.z + g.reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, dx = X0 + (i + 0.5) * cell - g.x, dz = Z0 + (j + 0.5) * cell - g.z, rho = Math.sqrt(dx * dx + dz * dz) / g.r + 0.3 * swl[k];
      if (rho < 1) grv[k] = Math.max(grv[k], g.dens * smooth(1, 0.55, rho));
    }
  }
  const rs0 = coarse ? 0.3 : 0.5, rs1 = coarse ? 0.62 : 0.95;
  const lone = 0.07, oneOver = 1 / (2 * cell), GF = {}, GFL = [GF];
  const cityNear = !!W2.city && x0v < W2.city.x + 580 && x1v > W2.city.x - 580 && z0v < W2.city.z + 580 && z1v > W2.city.z - 580;
  const paintCell = (i, j, z, jm, jp) => {
    const x = X0 + (i + 0.5) * cell, k = j * n + i, im = i > 0 ? i - 1 : i, ip = i < n - 1 ? i + 1 : i;
    const gx = (ground[j * n + ip] - ground[j * n + im]) * oneOver * 2 / (ip - im), gz = (ground[jp * n + i] - ground[jm * n + i]) * oneOver * 2 / (jp - jm);
    const sl = Math.sqrt(gx * gx + gz * gz), h = ground[k];
    const water = wat[k], e = edgeA[k], esc = escA[k], vm = vmA[k], bluff = 4 * vm * (1 - vm), hill = hillA[k], bench = benchA[k], foot = footA[k];
    let rock = rockA[k];
    if (sl > rs0) rock = Math.max(rock, smooth(rs0, rs1, sl) * (0.5 + 0.5 * Math.max(e, esc, bluff)));
    if (esc > 0 && sl > rs0 * 0.45) rock = Math.max(rock, esc * smooth(rs0 * 0.45, rs0, sl) * 0.85 * smooth(-0.1, 0.1, swl[k] + 0.4 * (sl - rs0)));
    if (e > 0 && sl > rs0 * 0.35) rock = Math.max(rock, e * smooth(rs0 * 0.35, rs0 * 0.85, sl) * 0.6 * smooth(-0.15, 0.1, swl[k] + 0.5 * (sl - rs0)));
    let gravel = gravA[k];
    if (e > 0 && sl > rs0 * 0.2) gravel = Math.max(gravel, e * smooth(rs0 * 0.2, rs0 * 0.6, sl) * 0.45);
    const open = water > 0 ? 0 : rock > 0.2 ? 1 - smooth(0.2, 0.5, rock) : 1;
    const wetN = wetA[k], marsh = marshA[k], cv = cutA[k] > 0.5 ? smooth(0.5, 5, cutA[k]) : 0, r1 = rel[k] * (1 - vm) * (1 - cv);
    const sw = smooth(1, -9, r1), cr = smooth(2, 10, r1);
    let shore = shoreA[k];
    const about = rock > 0 && rock < 0.6 ? smooth(0, 0.12, rock) * smooth(0.6, 0.25, rock) : 0;
    const lx = x - HOME, lz = z - HOME;
    const patch = wetN > 0 || about > 0 || shore > 0 || gid[k] >= 0 ? fbm(lx / 34, lz / 34, 3, seed + 81) : 0;
    let gf = null;
    if (gid[k] >= 0 && open >= 0.5 && wetN <= 0.6) {
      const g = gList[gid[k]];
      if (g.lob) {
        const a = Math.atan2(z - g.z, x - g.x);
        GF.kind = g.kind;
        GF.x = g.x;
        GF.z = g.z;
        GF.r = g.r * (1 + g.lob[0] * Math.cos(2 * a + g.lob[1]) + g.lob[2] * Math.cos(3 * a + g.lob[3]));
        gf = giantField(GFL, x, z, patch);
      } else gf = giantField([g], x, z, patch);
    }
    let giant = gf ? gf[1] : 0;
    const off = gf ? 1 - gf[2] : 1;
    const dsx = x - START[0], dsz = z - START[1], dStart = Math.sqrt(dsx * dsx + dsz * dsz);
    let carpet = 0;
    if (dStart < 280) {
      const a = Math.atan2(dsz, dsx), rr = 160 * (1 + 0.3 * Math.cos(2 * a + 0.7) + 0.18 * Math.cos(3 * a + 2.1) + 0.1 * Math.cos(5 * a + 4));
      const drift = fbm(lx / 38, lz / 38, 3, seed + 83);
      carpet = smooth(rr, rr * 0.45, dStart + 40 * drift) * (0.45 + 0.4 * smooth(-0.35, 0.35, drift));
    }
    const bloomHere = Math.min(1, Math.max(mdw[k] * (0.3 + 0.7 * sw), carpet)) * open * off * (1 - shore) * (1 - e) * (1 - 0.8 * marsh);
    const ex = expA[k], expanse = smooth(0, 0.22, ex), short = smooth(-0.05, -0.25, ex);
    let grass = Math.min(1, 0.56 + 0.22 * sw - 0.1 * cr + 0.27 * expanse - 0.2 * short + 0.18 * vm + 0.08 * cv + 0.2 * wetN - 0.22 * hill - 0.15 * bench + 0.15 * foot);
    if (fields) {
      grass = Math.min(1, 0.14 + 1.06 * grass);
      grass *= 1 - 0.38 * Math.min(1, bloomHere * 1.4);
      grass += (0.33 + 0.1 * sw - grass) * giant;
    } else {
      grass *= 1 - 0.62 * Math.min(1, bloomHere * 1.4);
      grass = grass * (1 - giant) + 0.1 * giant;
    }
    grass = Math.max(grass, 0.9 * marsh);
    const rd = rvD[k], rq = rvQ[k], rh = rd < Infinity ? R.half[Math.floor(rq)] : 0, rbar = rd < Infinity ? rvBar[k] : 0;
    grass *= open * (1 - 0.7 * shore) * (rock > 0.02 ? 1 - 0.55 * smooth(0.02, 0.2, rock) : 1) * (1 - 0.7 * e) * (1 - 0.85 * rbar);
    const gallery = rd < Infinity ? smooth(-0.35, 0.05, fbm(rq * R.step / 1100, 5.3, 2, seed + 121)) : 0;
    const riverTrees = rd < Infinity ? 0.95 * smooth(rh + 5, rh + 13, rvE[k]) * smooth(rh + 74, rh + 30, rd) * gallery * (1 - rbar) : 0;
    let creekTrees = 0, inBed = 0, bankC = 0, cd = Infinity, above = 99, ckHalf = 0;
    if (ckC[k] >= 0) {
      const c = creeks[ckC[k]];
      cd = ckD[k];
      ckHalf = c.half;
      above = h - ckLevel[k];
      const sAt = c.S[Math.floor(ckQ[k])];
      creekTrees = c.home && sAt < c.sExit ? 0 : 0.75 * smooth(c.half + 2, c.half + 6, cd) * smooth(c.half + 26, c.half + 12, cd) * smooth(-0.15, 0.2, fbm(sAt / 450, 2.7 + c.ci, 2, seed + 123));
      inBed = smooth(c.half + 0.4, c.half - 0.6, cd);
      bankC = smooth(c.half - 0.7, c.half + 0.3, cd) * smooth(c.half + 5.8, c.half + 1.8, cd);
    }
    let thorn = Math.max(
      lone * (1 - e) * (1 - 0.6 * vm),
      grv[k],
      foot > 0 ? foot * 0.5 * smooth(-0.15, 0.15, swl[k]) : 0,
      riverTrees,
      creekTrees,
      wetN > 0 ? wetN * smooth(0.95, 0.5, wetN) * 2.2 * smooth(-0.2, 0.2, patch) : 0
    ) * open * off * (1 - 0.8 * marsh);
    if (cd < Infinity) thorn *= smooth(ckHalf + 1.8, ckHalf + 7.8, cd);
    let pine = 0;
    if (sl > 0.1 && water <= 0 && (esc > 0 || e > 0 || bluff > 0 || hill > 0)) {
      pine = Math.min(1, (esc > 0 ? esc * 0.55 * smooth(0.12, 0.4, sl) : 0) + (e > 0 ? e * 0.4 * smooth(0.1, 0.35, sl) * (1 - 0.5 * e) : 0) + (bluff > 0 ? bluff * 0.3 * smooth(0.12, 0.35, sl) : 0) + (hill > 0 ? hill * 0.6 * smooth(0.1, 0.3, sl) : 0));
      if (pine > 0) pine *= (1 - smooth(0.45, 0.8, rock)) * smooth(-0.25, 0.15, det[k] + 0.05 * Math.sin(x * 0.01));
    }
    let reed = shore * (0.5 + 0.5 * smooth(-0.3, 0.2, patch)) * (water > 0.5 ? 0 : 1);
    if (rd < Infinity) reed = Math.max(reed, 0.4 * smooth(rh - 2.5, rh + 0.5, rvE[k]) * smooth(rh + 9, rh + 3, rvE[k]) * (1 - rbar) * smooth(0, 0.3, fbm(rq * R.step / 160, 9.1, 2, seed + 125)));
    if (marsh > 0) reed = Math.max(reed, marsh * 0.75 * smooth(0.25, -0.05, h - vlA[k] + 0.12) * (water > 0.4 ? 0 : 1));
    if (bankC > 0) reed = Math.max(reed, bankC * 0.45 * smooth(-0.15, 0.25, fbm(lx / 27, lz / 27, 2, seed + 115)));
    let shrub = about > 0 ? about * smooth(0, 0.3, patch + 0.1) * off : 0;
    let scrub = Math.max(about > 0 ? about * smooth(0.1, -0.2, patch) * off : 0, e > 0 && water <= 0 ? e * 0.3 * (1 - smooth(0.2, 0.5, rock)) : 0);
    let cityBuilt = 0, cityKeep = 1;
    if (cityNear) {
      const cy = W2.cityAt(x, z);
      if (cy) {
        cityBuilt = cy[0];
        cityKeep = 1 - cy[1];
        grass *= (1 - 0.96 * cy[0]) * (1 - 0.3 * cy[1]);
        thorn *= cityKeep;
        pine *= cityKeep;
        reed *= cityKeep;
        shrub *= cityKeep;
        scrub *= cityKeep;
        if (water <= 0) gravel = Math.max(gravel, 0.08 * cityBuilt);
      }
    }
    let wet = water > 0 ? 1 : Math.max(
      0.05,
      h - pondL[k] < 1.2 ? 0.75 * smooth(1.2, 0.15, h - pondL[k]) : 0,
      mid[k] < -0.05 ? 0.45 * smooth(0.05, 0.35, -mid[k]) * (1 - vm) : 0,
      0.5 * vm,
      0.35 * cv,
      0.5 * foot,
      marsh * 0.95,
      rd < Infinity ? 0.8 * smooth(rh + 60, rh + 8, rd) : 0,
      cd < Infinity ? Math.max(0.85 * smooth(1.5, 0.2, above) * smooth(25, 5, cd), inBed) : 0
    ) * (water > 0 ? 1 : 1 - 0.6 * e);
    grass *= 1 - inBed;
    gravel = Math.max(gravel, 0.75 * inBed);
    let bl = bloomHere * cityKeep;
    if (cd < Infinity) bl *= smooth(ckHalf - 0.2, ckHalf + 1.8, cd);
    let sand = shore * 0.12 * (1 - gravel);
    if (rd < Infinity && water <= 0) sand = Math.max(sand, 0.08 * smooth(rh - 1, rh + 2, rvE[k]) * smooth(rh + 9, rh + 3, rvE[k]) * (1 - smooth(0.15, 0.3, sl)), 0.16 * rbar * (1 - smooth(0.12, 0.25, sl)));
    sand *= 1 - inBed;
    const litter = water > 0 || grass >= 0.6 ? 0 : grass * 3e-3 * (1 - smooth(0.25, 0.6, grass)) * (1 - inBed);
    const green = Math.min(1, Math.max(0, 0.42 + 0.26 * sw - 0.16 * cr + 0.3 * wetN + 0.22 * vm + 0.1 * cv + 0.3 * marsh + 0.25 * Math.max(inBed, bankC) - 0.3 * e - 0.06 * esc + 0.12 * expanse - 0.14 * hill - 0.18 * bench + 0.25 * foot));
    layers[k * 4] = water > 0 ? 0 : sand;
    layers[k * 4 + 2] = litter;
    layers[k * 4 + 3] = water > 0 ? water : 0;
    damp[k] = Math.round(255 * Math.min(1, wet));
    const birchZone = Math.max(smooth(0.18, 0.62, wetN), smooth(0.08, 0.55, creekTrees), smooth(0.1, 0.55, riverTrees) * 0.78, smooth(-0.02, -0.32, mid[k]) * 0.9);
    const groveWood = Math.max(0, thorn - lone * 0.95);
    const ridgeZone = smooth(0.06, 0.4, cr) * (1 - birchZone);
    const ridgePine = Math.max(groveWood * ridgeZone * 1.15, ridgeZone * smooth(0.02, 0.3, swl[k]) * 0.8) * open * off * (1 - 0.8 * marsh) * cityKeep;
    const ponderosa = Math.min(1, Math.max(pine, ridgePine));
    const birch = Math.min(1, groveWood * birchZone * 1.35 + (wetN > 0.2 ? thorn * birchZone * 0.85 : 0)) * cityKeep;
    const oak = Math.min(1, Math.max(thorn * (1 - birchZone * 0.72) * (1 - ridgeZone * 0.65), lone * (1 - e) * (1 - 0.6 * vm) * open * off * (1 - 0.8 * marsh) * cityKeep));
    const woodUnder = Math.min(1, (groveWood * 1.15 + ponderosa * 0.75 + wetN * 0.45) * open * off * (1 - 0.7 * marsh) * cityKeep);
    const bush = Math.min(1, woodUnder * (0.55 + 0.45 * smooth(-0.2, 0.25, swl[k])) + about * 0.45 * off * cityKeep);
    const wfern = Math.min(1, (birch * 0.9 + groveWood * 0.68 + ponderosa * 0.48) * (0.45 + 0.55 * smooth(-0.1, 0.3, wetN + 0.15)) * open * off * cityKeep);
    if (fields && (bl > 0 || giant > 0 || grass > 0.22)) {
      const light = 1 - 0.91 * Math.min(1, oak + birch + ponderosa);
      const site = open * light * cityKeep * (1 - inBed) * (1 - smooth(0.32, 0.72, sl)) * (1 - smooth(0.54, 0.94, wet)) * (1 - shore) * (1 - marsh);
      const moisture = smooth(0.04, 0.35, wet);
      const sweep = smooth(-0.24, 0.23, 0.66 * swl[k] + 0.68 * det[k] + 0.38 * patch);
      if (giant > 0) {
        giant *= site * Math.min(1, 0.2 + 0.81 * smooth(-0.31, 0.18, patch + 0.22 * swl[k]) + 0.18 * moisture);
      }
      const bank = smooth(0.24, 0.6, grass) * (0.08 + 0.56 * moisture) * off * (1 - e);
      bl = site * Math.min(1, bl * (1.03 + 0.62 * sweep) + smooth(0.52, 0.93, sweep) * bank);
    }
    soil[k * 4] = water > 0 ? 0 : Math.min(1, Math.max(grass * 0.85, bl * 0.45, giant * 0.55, reed * 0.5, shrub * 0.5, scrub * 0.6, ponderosa * 0.6)) * (1 - inBed);
    soil[k * 4 + 1] = rock;
    soil[k * 4 + 2] = damp[k] / 255;
    soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, thorn * 0.55 + ponderosa * 0.65);
    veg[k * 8] = Math.round(255 * Math.min(1, oak));
    veg[k * 8 + 1] = Math.round(255 * Math.min(1, reed));
    veg[k * 8 + 2] = Math.round(255 * Math.min(1, shrub));
    veg[k * 8 + 3] = Math.round(255 * Math.min(1, scrub));
    veg[k * 8 + 4] = Math.round(255 * Math.min(1, ponderosa));
    veg[k * 8 + 5] = Math.round(255 * Math.min(1, birch));
    veg[k * 8 + 6] = Math.round(255 * Math.min(1, bush));
    veg[k * 8 + 7] = Math.round(255 * Math.min(1, wfern));
    bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bl));
    bloomKind[k] = giant > 0.02 ? gf[0] : 0;
    tall[k] = Math.round(255 * Math.min(1, Math.max(0, grass)));
    paint[k * 4] = Math.round(255 * Math.min(1, rock));
    paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
    if (cityBuilt > 0 && water <= 0) paint[k * 4 + 2] = Math.round(255 * 0.82 * cityBuilt);
    paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(green, giant * 0.95)) * (1 - cityBuilt));
  };
  for (let j = 0; j < n; j++) {
    const z = Z0 + (j + 0.5) * cell, jm = j > 0 ? j - 1 : j, jp = j < n - 1 ? j + 1 : j;
    for (let i = 0; i < n; i++) paintCell(i, j, z, jm, jp);
    if ((j & 63) === 0) prog(0.62 + 0.3 * j / n);
  }
  if (fine) {
    drain(n, cell, ground, layers, null, mark);
    if (info) info.beds = { creek: mark };
  }
  const inView = (sp) => sp.x >= X0 && sp.z >= Z0 && sp.x < X0 + size && sp.z < Z0 + size;
  const cx = X0 + size / 2, cz = Z0 + size / 2;
  const sources = W2.springs.filter(inView).map((sp) => ({ ...sp, x: sp.x - X0, z: sp.z - Z0, far: sp.home ? -1 : Math.hypot(sp.x - cx, sp.z - cz) })).sort((a, b) => a.far - b.far).map(({ far, home, ...sp }) => sp);
  const plants = coarse ? null : scatter(v, [
    // Silver Birch / Quaking Aspen clonal groves along creeks, hollows & shaded woods (dense white-trunk brothers & sisters!)
    {
      name: "birch",
      spacing: 6.2,
      of: (k) => veg[k * 8 + 5] / 255 * 0.88,
      size: [0.68, 1.38],
      seed: seed + 121,
      siblings: { max: 2, radius: [2.6, 6.2], sizeScale: [0.54, 0.86], chance: 0.64 }
    },
    // Woodland Oak groves + iconic solitary Prairie Oaks with 1-2 smaller sibling oaks nearby!
    {
      name: "oak",
      spacing: 12.2,
      of: (k) => veg[k * 8] / 255 * 0.85,
      size: [0.76, 1.48],
      seed: seed + 107,
      siblings: { max: 2, radius: [4.2, 9.2], sizeScale: [0.48, 0.78], chance: 0.68, sparseMax: 0.45 }
    },
    // Prairie Ridge Ponderosa Pine stands anchoring rocky escarpments, river bluffs, knolls & hills!
    {
      name: "ponderosa",
      spacing: 7.6,
      of: (k) => veg[k * 8 + 4] / 255 * 0.86,
      size: [0.68, 1.42],
      seed: seed + 113,
      siblings: { max: 1, radius: [3.2, 6.8], sizeScale: [0.55, 0.84], chance: 0.5 }
    },
    // Rich woodland understorey clustered tightly beneath every grove & creek bank
    { name: "bush", spacing: 4, of: (k) => veg[k * 8 + 6] / 255 * 0.72, size: [0.72, 1.48], seed: seed + 125 },
    { name: "woodfern", spacing: 3.8, of: (k) => veg[k * 8 + 7] / 255 * 0.68, size: [0.75, 1.38], seed: seed + 129 },
    { name: "reed", spacing: 1.25, of: (k) => veg[k * 8 + 1] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: "shrub", spacing: 4, of: (k) => veg[k * 8 + 2] / 255 * 0.8, size: [0.7, 1.6], seed: seed + 109 },
    { name: "scrub", spacing: 3.8, of: (k) => veg[k * 8 + 3] / 255, size: [0.7, 1.5], seed: seed + 103 }
  ]);
  prog(1);
  return { ground, layers, soil, paint, sources, plants, bloom, bloomKind, tall, damp };
}

// src/world/places/jungle.js
var jungle_exports = {};
__export(jungle_exports, {
  generate: () => generate6,
  meta: () => meta6
});
var START2 = [1536, 1536];
var YAW = 0.6;
var meta6 = {
  id: "jungle",
  name: "Jungle",
  size: 3072,
  n: 1024,
  seaLevel: -500,
  world: WORLD,
  home: [HOME, HOME],
  start: START2,
  startYaw: YAW,
  wind: [2.2, 0.9],
  // (the forest's air is still: a breath from the west)
  airTemp: 29,
  snowLine: 9e3,
  look: "prairie",
  // a hot, wet late morning: the sun high, the light white-gold, a pale blue sky going milky at the horizon, a green
  // haze over the far ridges
  sky: {
    sunDir: [-0.42, 0.64, 0.3],
    sunColor: [1, 0.92, 0.78, 2.3],
    skyTop: [0.08, 0.24, 0.54],
    skyMid: [0.44, 0.6, 0.78],
    skyHorizon: [0.8, 0.85, 0.82],
    fog: [0.6, 0.7, 0.67, 28e-5],
    hazeHeight: 300,
    hazeFloor: 30,
    farHaze: 9e3,
    exposure: 0.41,
    leaf: [0.09, 0.18, 0.045, 0.3],
    dust: [0.34, 0.28, 0.2]
  },
  // leaf: what a storm tears loose here is green leaves
  weather: { cloudiness: 0.6, humidity: 0.88, gust: 0.4, shed: 0 },
  // rich damp rainforest red-umber soil, dark mossy basalt rock, deep forest humus floor (no neon lime!)
  palette: {
    rockDark: [0.13, 0.14, 0.12],
    rockLight: [0.25, 0.26, 0.22],
    rockPale: [0.38, 0.38, 0.33],
    banding: 0.25,
    earthDark: [0.11, 0.068, 0.04],
    earthLight: [0.22, 0.135, 0.074],
    sandDark: [0.3, 0.2, 0.12],
    sandLight: [0.44, 0.31, 0.19],
    gravelDark: [0.2, 0.18, 0.15],
    gravelLight: [0.32, 0.3, 0.25],
    turfDry: [0.125, 0.145, 0.058],
    turfGreen: [0.042, 0.112, 0.036]
  },
  // the small flowers: hibiscus red, orchid purple, a warm tropical orange
  flowers: { colors: [[0.76, 0.14, 0.24], [0.54, 0.2, 0.64], [0.84, 0.46, 0.09]], centre: [0.8, 0.7, 0.25], stem: [0.07, 0.17, 0.05], cup: 0.3, head: 0.08, height: 0.5 },
  grass: { green: [0.05, 0.13, 0.04], dry: [0.165, 0.185, 0.075] }
};
function generate6(v, seed = 7, progress, info) {
  const n = v.n, cell = v.cell, N = n * n, coarse = !!(info && info.coarse);
  const ground = new Float32Array(N), layers = new Float32Array(N * 4), soil = new Float32Array(N * 4), paint = new Uint8Array(N * 4);
  const bloom = new Uint8Array(N), bloomKind = new Uint8Array(N), tall = new Uint8Array(N), damp = new Uint8Array(N);
  const veg = new Uint8Array(N * 5);
  const big = lattice(v, 48, (x, z) => fbm(x / 2600, z / 2600, 4, seed + 21) * 120 + ridged(x / 950, z / 950, 3, seed + 22) * 55);
  const mid = lattice(v, 12, (x, z) => fbm(x / 170, z / 170, 3, seed + 23) * 6);
  const nG = lattice(v, 12, (x, z) => fbm(x / 650, z / 650, 3, seed + 24));
  const nT = lattice(v, 12, (x, z) => fbm(x / 230, z / 230, 2, seed + 25));
  const sx = HOME + START2[0], sz = HOME + START2[1];
  const land0 = (x, z) => 70 + big(x, z) + mid(x, z) + 300 * nearEdge(x, z, 1200);
  const land = (x, z) => {
    const d = Math.hypot(x - sx, z - sz), k = smooth(380, 120, d);
    return land0(x, z) * (1 - k) + (land0(sx, sz) + 4 * smooth(220, 0, d)) * k;
  };
  const lakes = features(v, 1100, seed + 31, 420, (x, z, rnd) => {
    if (rnd(2) > 0.6 || Math.hypot(x - sx, z - sz) < 700) return null;
    return { x, z, r: 70 + rnd(3) * 150, level: land(x, z) - 2 };
  });
  {
    const lx = sx + Math.sin(YAW) * 460, lz = sz - Math.cos(YAW) * 460;
    lakes.push({ x: lx, z: lz, r: 150, level: land(lx, lz) - 2.5 });
  }
  for (let j = 0; j < n; j++) {
    const zr = v.z0 + (j + 0.5) * cell, row = lakes.filter((p) => Math.abs(zr - p.z) < p.r * 2.6);
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = v.x0 + (i + 0.5) * cell, z = zr;
      let h = land(x, z), water = 0, shore = 1e9;
      for (const p of row) {
        if (Math.abs(x - p.x) > p.r * 2.6) continue;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d > p.r * 2.6) continue;
        const bowl = p.level - 4 * smooth(p.r, 0, d) - 0.5;
        h = h + (Math.min(h, bowl + d / p.r * 2) - h) * smooth(p.r * 1.8, p.r * 0.9, d);
        if (d > p.r * 1.02) h += Math.max(0, p.level + 0.6 - h) * smooth(p.r * 2.4, p.r * 1.3, d);
        if (h < p.level && d < p.r * 1.1) water = Math.max(water, p.level - h);
        shore = Math.min(shore, d - p.r);
      }
      ground[k] = h;
      layers[k * 4 + 3] = water;
      const t = nT(x, z), gd = Math.hypot(x - sx, z - sz);
      let open = smooth(0.1, 0.3, nG(x, z));
      open = Math.max(open, smooth(330, 170, gd), smooth(130, 30, shore) * 0.9);
      const wet = water > 0 ? 1 : smooth(110, 0, shore);
      const wood2 = water > 0 ? 0 : 1 - open;
      const palm = water > 0 ? 0 : Math.max(smooth(60, 8, shore), 0.25 * open * (1 - open) * 4 * smooth(-0.2, 0.3, t));
      const trees = wood2 * (0.75 + 0.25 * smooth(-0.5, 0.5, t));
      veg[k * 5] = Math.round(255 * trees);
      veg[k * 5 + 1] = Math.round(255 * wood2 * (0.3 + 0.7 * smooth(-0.1, 0.35, t)));
      veg[k * 5 + 2] = Math.round(255 * Math.min(1, wood2 * 0.8 + open * (1 - open) * 1.6));
      veg[k * 5 + 3] = Math.round(255 * palm);
      veg[k * 5 + 4] = water > 0 ? 0 : Math.round(255 * open * smooth(-0.6, 0.1, t + 0.3));
      soil[k * 4] = water > 0 ? 0 : 0.55 + 0.35 * wood2;
      soil[k * 4 + 2] = water > 0 ? 1 : 0.7 + 0.25 * wet;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(trees * 0.95 + palm * 0.7, smooth(0.02, 0.15, palm) * 0.34));
      layers[k * 4 + 2] = water > 0 ? 0 : 0.05 * wood2;
      paint[k * 4 + 3] = Math.round(255 * (0.78 + 0.18 * t));
      tall[k] = water > 0 ? 0 : Math.round(255 * Math.min(1, 0.25 + 0.75 * open) * smooth(-0.7, 0.2, t + 0.2));
      damp[k] = water > 0 ? 255 : Math.round(255 * (0.5 + 0.4 * wet));
      const fl = water > 0 ? 0 : open * smooth(0, 0.5, fbm(x / 90, z / 90, 2, seed + 26) + 0.2);
      bloom[k] = Math.round(255 * fl * 0.5);
      bloomKind[k] = 0;
    }
    if (progress && (j & 63) === 0) progress(j / n * 0.8);
  }
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, gx = (ground[k + 1] - ground[k - 1]) / (2 * cell), gz = (ground[k + n] - ground[k - n]) / (2 * cell);
    const rock = smooth(0.75, 1.3, Math.hypot(gx, gz));
    if (rock <= 0) continue;
    soil[k * 4 + 1] = rock;
    paint[k * 4] = Math.round(255 * rock);
    paint[k * 4 + 1] = Math.round(120 * rock);
    const keep = 1 - rock;
    for (let c = 0; c < 5; c++) veg[k * 5 + c] = Math.round(veg[k * 5 + c] * keep);
    soil[k * 4 + 3] *= keep;
    tall[k] = Math.round(tall[k] * keep);
  }
  const live = (k) => smooth(0.26, 0.3, soil[k * 4 + 3]);
  const plants = coarse ? null : scatter(v, [
    // Dense unbroken shoulder-to-shoulder rainforest mahogany/fig canopy with hanging vines (locked-30fps budgeted!)
    {
      name: "broadleaf",
      spacing: 8.2,
      of: (k) => live(k) * veg[k * 5] / 255 * 0.85,
      size: [0.84, 1.48],
      seed: seed + 201,
      siblings: { max: 1, radius: [3.2, 6], sizeScale: [0.58, 0.84], chance: 0.16 }
    },
    // Colossal pale-barked Kapok emergents with fork epiphyte ferns & long draping leafy vines!
    { name: "kapok", spacing: 42, of: (k) => live(k) * veg[k * 5 + 1] / 255 * 0.78, size: [0.85, 1.3], seed: seed + 203 },
    // Tall slender tropical rainforest palms framing lakeshores, glades & sunlit forest pockets
    {
      name: "junglepalm",
      spacing: 7.8,
      of: (k) => live(k) * veg[k * 5 + 3] / 255 * 0.72,
      size: [0.78, 1.34],
      seed: seed + 209,
      siblings: { max: 1, radius: [2.8, 5.4], sizeScale: [0.6, 0.86], chance: 0.36 }
    },
    // Rich tropical mid-understorey: giant tree ferns & banana groves
    { name: "fern", spacing: 6.8, of: (k) => live(k) * veg[k * 5 + 2] / 255 * 0.54, size: [0.78, 1.38], seed: seed + 205 },
    { name: "banana", spacing: 9.5, of: (k) => live(k) * veg[k * 5 + 2] / 255 * 0.24, size: [0.82, 1.28], seed: seed + 207 },
    // Lush rainforest floor carpet: big tropical bushes & floor sword ferns budgeted for locked 30 fps!
    { name: "bush", spacing: 5.8, of: (k) => veg[k * 5 + 2] / 255 * 0.5, size: [0.95, 1.75], seed: seed + 211 },
    { name: "woodfern", spacing: 5.8, of: (k) => Math.min(1, veg[k * 5] / 255 * 0.52 + veg[k * 5 + 2] / 255 * 0.42), size: [1.05, 1.85], seed: seed + 215 },
    { name: "grass", spacing: 1.7, of: (k) => veg[k * 5 + 4] / 255 * 0.56, size: [0.7, 1.3], seed: seed + 213 }
  ]);
  if (progress) progress(1);
  return { ground, layers, soil, paint, sources: [], plants, bloom, bloomKind, tall, damp };
}

// src/world/places/proto.js
var proto_exports = {};
__export(proto_exports, {
  generate: () => generate7,
  meta: () => meta7
});
var meta7 = { ...meta5, id: "proto", name: "Proto world", world: WORLD, home: [HOME, HOME], start: [1536, 1536], startYaw: 0 };
function generate7(v, seed = 7, progress, info) {
  const n = v.n, cell = v.cell, N = n * n;
  const ground = new Float32Array(N), layers = new Float32Array(N * 4), soil = new Float32Array(N * 4), paint = new Uint8Array(N * 4);
  const bloom = new Uint8Array(N), bloomKind = new Uint8Array(N), tall = new Uint8Array(N), damp = new Uint8Array(N), veg = new Uint8Array(N * 2);
  const big = lattice(v, 48, (x, z) => fbm(x / 2400, z / 2400, 4, seed + 1) * 90 + fbm(x / 600, z / 600, 3, seed + 2) * 22);
  const mid = lattice(v, 12, (x, z) => fbm(x / 140, z / 140, 3, seed + 3) * 5);
  const nT = lattice(v, 12, (x, z) => fbm(x / 200, z / 200, 2, seed + 4));
  const land = (x, z) => 60 + big(x, z) + mid(x, z) + 300 * nearEdge(x, z, 1200);
  const ponds = features(v, 900, seed + 11, 200, (x, z, rnd) => rnd(2) < 0.6 ? { x, z, r: 50 + rnd(3) * 90, level: land(x, z) - 1.5 } : null);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = v.x0 + (i + 0.5) * cell, z = v.z0 + (j + 0.5) * cell;
    let h = land(x, z), water = 0;
    for (const p of ponds) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.r * 1.8) continue;
      const bowl = p.level - 3.5 * smooth(p.r, 0, d) - 0.5;
      h = h + (Math.min(h, bowl + d / p.r * 2) - h) * smooth(p.r * 1.8, p.r * 0.9, d);
      if (h < p.level) water = Math.max(water, p.level - h);
    }
    ground[k] = h;
    layers[k * 4 + 3] = water;
    const t = nT(x, z);
    soil[k * 4] = water > 0 ? 0 : 0.7;
    soil[k * 4 + 2] = water > 0 ? 1 : 0.3 + 0.2 * t;
    soil[k * 4 + 3] = smooth(0.25, 0.45, t) * 0.8;
    paint[k * 4 + 3] = Math.round(255 * (0.5 + 0.4 * t));
    tall[k] = water > 0 ? 0 : Math.round(255 * smooth(-0.2, 0.3, t));
    damp[k] = water > 0 ? 255 : 60;
    veg[k * 2] = Math.round(255 * smooth(0.25, 0.45, t));
    veg[k * 2 + 1] = water > 0 ? 0 : 120;
  }
  const plants = info && info.coarse ? null : scatter(v, [
    { name: "thorn", spacing: 17, of: (k) => veg[k * 2] / 255 * 0.8, size: [0.8, 1.6], seed: seed + 107 },
    { name: "scrub", spacing: 3.6, of: (k) => veg[k * 2 + 1] / 255 * 0.3, size: [0.7, 1.5], seed: seed + 103 }
  ]);
  return { ground, layers, soil, paint, sources: [], plants, bloom, bloomKind, tall, damp };
}

// src/world/build.js
function homeView(meta8) {
  return meta8.world ? view(meta8.home ? meta8.home[0] : HOME, meta8.home ? meta8.home[1] : HOME, meta8.n, meta8.size / meta8.n) : view(0, 0, meta8.n, meta8.size / meta8.n);
}
var CHANNELS = { ground: 1, layers: 4, soil: 4, paint: 4, ice: 1, bloom: 1, bloomKind: 1, tall: 1, damp: 1 };
function buildView(place, v, seed = 7, margin = 0, coarse = false, progress = null) {
  const meta8 = place.meta;
  if (!v) v = homeView(meta8);
  if (!meta8.world) {
    v = homeView(meta8);
    margin = 0;
  }
  const m = margin | 0, big = m ? view(v.x0 - m * v.cell, v.z0 - m * v.cell, v.n + 2 * m, v.cell) : v;
  const info = { coarse };
  const out = place.generate(big, seed, progress, info);
  out.view = { x0: v.x0, z0: v.z0, n: v.n, cell: v.cell };
  if (info.beds) out.beds = info.beds;
  if (!m) return out;
  const N = big.n, n = v.n;
  for (const [k, ch] of Object.entries(CHANNELS)) {
    const a = out[k];
    if (!a) continue;
    const b = new a.constructor(n * n * ch);
    for (let j = 0; j < n; j++) b.set(a.subarray(((j + m) * N + m) * ch, ((j + m) * N + m + n) * ch), j * n * ch);
    out[k] = b;
  }
  if (out.beds) for (const [k, a] of Object.entries(out.beds)) {
    const b = new a.constructor(n * n);
    for (let j = 0; j < n; j++) b.set(a.subarray((j + m) * N + m, (j + m) * N + m + n), j * n);
    out.beds[k] = b;
  }
  const ox = m * v.cell;
  if (out.sources) out.sources = out.sources.map((s) => ({ ...s, x: s.x - ox, z: s.z - ox })).filter((s) => s.x >= 0 && s.z >= 0 && s.x < n * v.cell && s.z < n * v.cell);
  if (out.plants) out.plants = cropPlants(out.plants, v.cell, m, m, n);
  return out;
}

// src/workers/mapgen.worker.js
var places = { test: test_exports, lab: lab_exports, desert: desert_exports, snow: snow_exports, prairie: prairie_exports, proto: proto_exports, jungle: jungle_exports };
self.onmessage = (e) => {
  const { id, seed = 7, view: view2 = null, coarse = false, tag = null } = e.data;
  const place = places[id];
  if (!place) {
    self.postMessage({ error: "unknown place " + id, tag });
    return;
  }
  const margin = e.data.margin !== void 0 ? e.data.margin : place.meta.world && !coarse ? 64 : 0;
  if (coarse && !place.meta.world) {
    self.postMessage({ done: true, none: true, tag, meta: place.meta });
    return;
  }
  try {
    const t0 = performance.now();
    const out = buildView(place, view2, seed, margin, coarse, (f) => self.postMessage({ progress: f, tag }));
    const ms = performance.now() - t0;
    const transfer = [];
    for (const k of ["ground", "layers", "soil", "paint", "ice", "bloom", "bloomKind", "tall", "damp"]) if (out[k]) transfer.push(out[k].buffer);
    if (out.plants) transfer.push(out.plants.data.buffer);
    self.postMessage({ done: true, tag, meta: place.meta, ms, ...out }, transfer);
  } catch (err) {
    self.postMessage({ error: String(err && err.stack || err), tag });
  }
};
