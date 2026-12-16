// The prairie: rolling grassland under a big sky, a world 21.5 km across. It is the one place where flowers grow.
// The hand-made map (3 km, where the game opens) lies in the middle, as it was; round it the world goes on (see
// prairie-world.js for what lies where):
//   everywhere : tall, very dense grass: greener and taller in the swales, drier and shorter on the crests, in broad
//                expanses of very tall grass and of short; meadows of small flowers (bluebonnet blue, paintbrush red,
//                coreopsis yellow) and a carpet of them round the hill where the game opens; fields of giant flowers,
//                each kind in its own (sunflowers, dandelions, daisies); thorn trees standing alone and in groves
//   the home   : three ponds in hollows ringed with reeds, six rocky knolls, six fields of giants, and a creek that
//                spills from the north-west pond, winds down to the pond below the start, out over its south rim and on
//                south, out of the home map, 2 km down to the river
//   the world  : the river in wide meanders on its floodplain between bluffs, oxbow lakes and marsh, trees along it;
//                lakes, creeks down to the river with trees along them, ponds (thick in the north-east), knolls,
//                plateaus with low escarpments and pines on their faces, and toward the rim badlands or high hills
// Heights are metres: the home map rolls between about 28 and 72 m; the river falls from about 50 m to about 2 m
// across the world; the uplands reach about 110 m; the rim about 215 m.
import { fbm, smooth } from '../noise.js';
import { WORLD, HOME } from '../region.js';
import { scatter } from '../scatter.js';
import { giantField } from '../giants.js';
import { fields } from '../../core/mobile.js';
import { drain } from '../settle.js';
import { prairieWorld, homeDist, START, CREEK } from './prairie-world.js';
export { CREEK };

export const meta = {
  id: 'prairie', name: 'Prairie', size: 3072, n: 1024, seaLevel: -500,
  world: WORLD, home: [HOME, HOME],
  start: [1536, 1560], startYaw: 0.785,          // on a low hill, looking north-east over the flowers to the sunflowers
  wind: [5.4, 1.4],           // a steady wind from the west, m/s: the grass waves in it; under what tears petals off (9)
                              // or lifts a dandelion's down (8)
  airTemp: 24, snowLine: 6000,
  look: 'prairie',
  // a late summer afternoon: the sun low in the west, to the left of the opening view, so the swells of the land
  // and the waves in the grass are drawn by light and shade; a deep blue sky, warm haze along the horizon
  sky: { sunDir: [-0.78, 0.34, 0.12], sunColor: [1.0, 0.85, 0.66, 2.35], skyTop: [0.08, 0.24, 0.58], skyMid: [0.44, 0.60, 0.82], skyHorizon: [0.92, 0.82, 0.68],
    fog: [0.80, 0.76, 0.68, 0.00017], hazeHeight: 260, hazeFloor: 20, farHaze: 14000, exposure: 0.42, leaf: [0.42, 0.36, 0.18, 0.25], dust: [0.66, 0.60, 0.46] },      // leaf: what a storm tears loose here is dry grass
  weather: { cloudiness: 0.42, humidity: 0.55, gust: 0.6, shed: 0 },
  palette: { rockDark: [0.24, 0.22, 0.19], rockLight: [0.44, 0.41, 0.35], rockPale: [0.58, 0.54, 0.47], banding: 0.45,     // (weathered limestone, warm grey)
    earthDark: [0.14, 0.10, 0.065], earthLight: [0.26, 0.19, 0.12], sandDark: [0.44, 0.37, 0.25], sandLight: [0.60, 0.52, 0.37],
    gravelDark: [0.24, 0.22, 0.19], gravelLight: [0.38, 0.35, 0.30], turfDry: [0.35, 0.29, 0.14], turfGreen: [0.080, 0.148, 0.052] },
  // the small flowers: bluebonnet blue, paintbrush red, coreopsis yellow; open heads standing as high as the short grass round them
  // (small and not too bright: from a little way off a meadow is grass with a tint of colour over it, not confetti)
  flowers: fields ? { colors: [[0.19, 0.26, 0.96], [1.0, 0.072, 0.032], [1.0, 0.59, 0.032]], centre: [0.51, 0.18, 0.016], stem: [0.059, 0.19, 0.025], cup: 0.16, head: 0.115, height: 1.05 }
    : { colors: [[0.24, 0.32, 0.68], [0.72, 0.26, 0.14], [0.82, 0.65, 0.18]], centre: [0.24, 0.13, 0.04], stem: [0.10, 0.19, 0.06], cup: 0.25, head: 0.075, height: 0.55 },
  // the tall grass: natural RDR2 sage-green in the swales, warm sunlit wheat-gold on the crests (no neon!)
  grass: fields ? { green: [0.046, 0.215, 0.037], dry: [0.49, 0.387, 0.094] }
    : { green: [0.072, 0.148, 0.048], dry: [0.38, 0.32, 0.16] },
};

// A lattice of C channels with its nodes at whole multiples of `step` metres of the world (so that every view that
// holds a spot blends the same nodes there), over the view and a node beyond: fn(x, z, out) fills a node's channels.
function grid(v, step, C, fn) {
  const st = Math.max(step, v.cell);
  const i0 = Math.floor(v.x0 / st) - 1, j0 = Math.floor(v.z0 / st) - 1;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 2 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 2 - j0;
  const a = new Float32Array(ni * nj * C), tmp = new Float64Array(C);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { fn((i0 + i) * st, (j0 + j) * st, tmp); const o = (j * ni + i) * C; for (let c = 0; c < C; c++) a[o + c] = tmp[c]; }
  return { st, i0, j0, ni, nj, C, a };
}
// its channels at a spot, blended between the four nodes round it, into out[o0..]
function samp(g, x, z, out, o0) {
  let fx = x / g.st - g.i0, fz = z / g.st - g.j0;
  fx = fx < 0 ? 0 : fx > g.ni - 1.001 ? g.ni - 1.001 : fx; fz = fz < 0 ? 0 : fz > g.nj - 1.001 ? g.nj - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, C = g.C, a = g.a, k = (j * g.ni + i) * C, kx = k + C, kz = k + g.ni * C, kxz = kz + C;
  for (let c = 0; c < C; c++) { const p = a[k + c], q = a[kx + c], r = a[kz + c], s = a[kxz + c]; out[o0 + c] = p + (q - p) * u + (r - p + (s - r - q + p) * u) * w; }
}
function segDist(x, z, ax, az, bx, bz) {
  const ux = bx - ax, uz = bz - az, ul = ux * ux + uz * uz || 1;
  let t = ((x - ax) * ux + (z - az) * uz) / ul; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - ax - ux * t, dz = z - az - uz * t;
  SEG_T = t; return Math.sqrt(dx * dx + dz * dz);
}
let SEG_T = 0;

export function generate(v, seed, progress, info) {
  const W = prairieWorld(seed), NZ = W.noise;
  const coarse = !!(info && info.coarse), fine = !coarse;
  const n = v.n, cell = v.cell, N = n * n, size = n * cell, X0 = v.x0, Z0 = v.z0;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);     // sand, snow, leaves (here: dry grass lying loose), water (depths in m)
  const soil = new Float32Array(N * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(N * 4);        // for the picture: rock, gravel, -, how green
  const veg = new Uint8Array(N * 8);          // oak, reeds, shrubs, scrub, ponderosa, birch, woodland bushes, floor sword ferns
  const bloom = new Uint8Array(N);            // how thickly flowers grow
  const bloomKind = new Uint8Array(N);        // which kind: 0 the small flowers, 1 giant dandelions, 2 giant daisies, 3 sunflowers
  const tall = new Uint8Array(N);             // how tall the grass grows (0: none)
  const damp = new Uint8Array(N);             // the water table: the least wetness each cell keeps (0..255 = 0..1)
  // (worked out on the way)
  const wat = new Float32Array(N), rel = new Float32Array(N), mid = new Float32Array(N), swl = new Float32Array(N), det = new Float32Array(N), expA = new Float32Array(N);
  const vmA = new Float32Array(N), vlA = new Float32Array(N), escA = new Float32Array(N), edgeA = new Float32Array(N), hillA = new Float32Array(N), benchA = new Float32Array(N), footA = new Float32Array(N);
  const rockA = new Float32Array(N), gravA = new Float32Array(N), wetA = new Float32Array(N), shoreA = new Float32Array(N), marshA = new Float32Array(N), pondL = new Float32Array(N).fill(-Infinity);
  const x0v = X0, z0v = Z0, x1v = X0 + size, z1v = Z0 + size;
  const prog = f => { if (progress) progress(f); };

  // ---- the noises on lattices anchored to the world (a coarse view: on its own grain where that is finer than any
  // of them shows anyway)
  const L1 = grid(v, coarse ? 42 : 12, 2, (x, z, o) => { o[0] = NZ.big(x, z); o[1] = NZ.plat(x, z); });
  const SA = {};
  const L2 = grid(v, coarse ? 42 : 12, 3, (x, z, o) => { o[0] = NZ.mid(x, z); o[1] = NZ.swell(x, z); W.axisAt(x, z, SA); o[2] = W.needGully(x, z, SA.dAx) ? NZ.gully(x, z) : 0; });
  const L3 = grid(v, coarse ? 96 : 48, 6, (x, z, o) => { o[0] = NZ.reg(x, z); o[1] = NZ.chr(x, z); o[2] = NZ.msk(x, z); o[3] = NZ.ring(x, z); o[4] = NZ.exp(x, z); o[5] = NZ.ls(x, z); });
  const L4 = fine ? grid(v, 6, 1, (x, z, o) => { o[0] = NZ.det(x, z); }) : null;
  prog(0.1);

  // ---- the land
  const B = new Float64Array(12), s = {}, o = {};
  for (let j = 0; j < n; j++) {
    const z = Z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = X0 + (i + 0.5) * cell, k = j * n + i;
      samp(L1, x, z, B, 0); samp(L2, x, z, B, 2); samp(L3, x, z, B, 5);
      s.big = B[0]; s.plat = B[1]; s.mid = B[2]; s.swell = B[3]; s.gully = B[4]; s.reg = B[5]; s.chr = B[6]; s.msk = B[7]; s.ring = B[8];
      s.ls = B[10];
      if (L4) { samp(L4, x, z, B, 11); s.det = B[11]; } else s.det = 0;
      W.axisAt(x, z, s);
      ground[k] = W.land(x, z, s, o, true);
      rel[k] = o.rel; mid[k] = s.mid; swl[k] = s.swell; det[k] = s.det; expA[k] = B[9];
      vmA[k] = o.vm; vlA[k] = o.vl; escA[k] = o.esc; edgeA[k] = o.e; hillA[k] = o.hill; benchA[k] = o.bench; footA[k] = o.foot;
    }
  }
  prog(0.35);

  // ---- lakes, oxbows and marsh, knolls, ponds: each over the cells it reaches
  const st = {};
  const stamp = (cx, cz, reach, f) => {
    const i0 = Math.max(0, Math.floor((cx - reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((cx + reach - X0) / cell));
    const j0 = Math.max(0, Math.floor((cz - reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((cz + reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
      st.h = ground[k]; st.water = wat[k]; st.level = 0; st.wetNear = wetA[k]; st.shore = shoreA[k]; st.gravel = gravA[k]; st.rock = rockA[k];
      st.pondLevel = pondL[k]; st.vm = vmA[k]; st.vl = vlA[k]; st.marsh = marshA[k];
      f(x, z, k);
      ground[k] = st.h; wat[k] = st.water; wetA[k] = st.wetNear; shoreA[k] = st.shore; gravA[k] = st.gravel; rockA[k] = st.rock; pondL[k] = st.pondLevel; marshA[k] = st.marsh;
    }
  };
  const M = 300;
  for (const L of W.lakeB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(L.x, L.z, L.reach, (x, z, k) => W.lakeApply(L, x, z, st, mid[k], swl[k]));
  for (const O of W.oxB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(O.x, O.z, O.reach, (x, z, k) => W.oxApply(O, x, z, st, swl[k]));
  for (const b of W.knollB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(b.x, b.z, b.reach, (x, z) => W.knollApply(b, x, z, st));
  for (const p of W.pondB.over(x0v - M, z0v - M, x1v + M, z1v + M)) stamp(p.x, p.z, p.reach, (x, z) => W.pondApply(p, x, z, st));
  prog(0.45);

  // ---- the creeks: each cell near one takes the nearest stretch of it (its bed, banks and the trees along it); and
  // further out, a broad valley cut along it where the land stands higher
  const ckD = new Float32Array(N).fill(Infinity), ckQ = new Float32Array(N), ckC = new Int8Array(N).fill(-1);
  const cmin = new Float32Array(N).fill(Infinity);
  const creeks = W.creeks;
  // the shape of a creek's valley out from its banks: the home map's creek as it was (sides that climb at 0.12, then
  // steeply), the others (and the home creek once out of the home map) a ravine and then broad gentle sides, out to
  // some 400 m before they too steepen
  const blendOf = (c, sAt) => c.home ? smooth(c.sExit, c.sExit + 400, sAt) : 1;
  const cut = (u, f) => {
    if (u <= 0) return 0;
    const ub = 25.8 + 370 * f;
    let r = (1 - f) * 0.12 * u + f * (0.22 * Math.min(u, 25) + 0.06 * Math.max(0, u - 25));
    if (u > ub) r += (u - ub) * (u - ub) * (0.02 * (1 - f) + 0.006 * f);
    return r;
  };
  // (the broad valleys from a lattice of 12 m nodes at multiples of 12 m, in the coarse world the cells themselves)
  const GS = fine ? 12 : cell, gx0 = fine ? Math.floor(X0 / GS) * GS - GS : X0 + cell / 2, gz0 = fine ? Math.floor(Z0 / GS) * GS - GS : Z0 + cell / 2;
  const gn = fine ? Math.ceil(size / GS) + 3 : n, lat = new Float32Array(gn * gn).fill(Infinity);
  for (let ci = 0; ci < creeks.length; ci++) {
    const c = creeks[ci], { X, Z, P, S, m, half, bank, depth } = c, RN = half + bank + 26;
    for (let q = 0; q + 1 < m; q++) {
      const ax = X[q], az = Z[q], bx = X[q + 1], bz = Z[q + 1];
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - RN - X0) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + RN - X0) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - RN - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + RN - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, d = segDist(X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell, ax, az, bx, bz);
        if (d < RN && d < ckD[k]) { ckD[k] = d; ckQ[k] = q + SEG_T; ckC[k] = ci; }
      }
    }
    for (let q = 0; q + 1 < m; q += 10) {
      const e = Math.min(m - 1, q + 10), ax = X[q], az = Z[q], bx = X[e], bz = Z[e], f0 = blendOf(c, S[q]);
      // near: every cell
      let R = 60;
      let i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - X0) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + R - X0) / cell));
      let j0 = Math.max(0, Math.floor((Math.min(az, bz) - R - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + R - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, d = segDist(X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell, ax, az, bx, bz);
        if (d >= R) continue;
        const cand = P[q] + (P[e] - P[q]) * SEG_T + depth + cut(d - half - bank, f0);
        if (cand < cmin[k]) cmin[k] = cand;
      }
    }
    // far: the lattice, from the valley's axis (the creek's way without its small swings): a floor as wide as they
    // swing, then broad gentle sides
    const { VX, VZ, VQ, VB } = c, nv = VX.length;
    const Pq = t => { const a = Math.floor(t), b = Math.min(m - 1, a + 1); return P[a] + (P[b] - P[a]) * (t - a); };
    for (let q = 0; q + 1 < nv; q += 3) {
      const e = Math.min(nv - 1, q + 3), ax = VX[q], az = VZ[q], bx = VX[e], bz = VZ[e], f0 = blendOf(c, S[Math.floor(VQ[q])]), belt = Math.max(VB[q], VB[e]);
      if (f0 <= 0) continue;
      const R = 60 + (belt + 420) * f0;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - R - gx0) / GS)), i1 = Math.min(gn - 1, Math.floor((Math.max(ax, bx) + R - gx0) / GS));
      const j0 = Math.max(0, Math.ceil((Math.min(az, bz) - R - gz0) / GS)), j1 = Math.min(gn - 1, Math.floor((Math.max(az, bz) + R - gz0) / GS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * gn + i, d = segDist(gx0 + i * GS, gz0 + j * GS, ax, az, bx, bz);
        if (d >= R) continue;
        const u = d - belt, uo = u - 120, br = u < 0 ? 0.012 * d : 0.012 * belt + 0.07 * u + (uo > 0 ? 0.0012 * uo * uo : 0);
        const cand = Pq(VQ[q] + (VQ[e] - VQ[q]) * SEG_T) + depth + (1 - f0) * cut(d - half - bank, 0) + f0 * br;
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
    if (wat[k] > 0) continue;                                    // (standing water: left as it is)
    let g = ground[k];
    const cm = cmin[k];
    if (cm < g + 3) {
      // (the valley's shoulders rounded off, outside the home map)
      const i = k % n, hx = X0 + (i + 0.5) * cell - HOME, hz = Z0 + ((k - i) / n + 0.5) * cell - HOME;
      if (hx > 0 && hz > 0 && hx < 3072 && hz < 3072) { if (cm < g) g = cm; }
      else { const w = Math.max(0, 3 - Math.abs(g - cm)) / 3; g = Math.min(g, cm) - w * w * 0.75; }
    }
    if (ckC[k] >= 0) {
      const c = creeks[ckC[k]], q = Math.floor(ckQ[k]), t = ckQ[k] - q, q1 = Math.min(c.m - 1, q + 1), d = ckD[k];
      const lv = c.P[q] + (c.P[q1] - c.P[q]) * t, sAt = c.S[q] + (c.S[q1] - c.S[q]) * t;
      ckLevel[k] = lv;
      const cand = lv + c.depth * smooth(c.half, c.half + c.bank, d) + cut(d - c.half - c.bank, blendOf(c, sAt));
      if (d <= c.half + 0.3) g = cand; else if (cand < g) g = cand;
    }
    cutA[k] = ground[k] - g; ground[k] = g;
  }
  prog(0.55);

  // ---- the river: its channel (a flat-bottomed bed under its water) and low banks up to the floodplain; how far
  // each cell near it is from it (trees stand along it)
  const R = W.river, rvD = new Float32Array(N).fill(Infinity), rvQ = new Float32Array(N), rvS = new Int8Array(N), rvBar = new Float32Array(N), rvE = new Float32Array(N);
  for (const c0 of W.riverB.over(x0v - 200, z0v - 200, x1v + 200, z1v + 200)) {
    for (let q = c0; q < Math.min(R.n - 1, c0 + 8); q += 2) {
      const q2 = Math.min(R.n - 1, q + 2), RR = R.half[q] + 75;
      const xa = Math.min(R.X[q], R.X[q + 1], R.X[q2]), xb = Math.max(R.X[q], R.X[q + 1], R.X[q2]), za = Math.min(R.Z[q], R.Z[q + 1], R.Z[q2]), zb = Math.max(R.Z[q], R.Z[q + 1], R.Z[q2]);
      const i0 = Math.max(0, Math.floor((xa - RR - X0) / cell)), i1 = Math.min(n - 1, Math.floor((xb + RR - X0) / cell));
      const j0 = Math.max(0, Math.floor((za - RR - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((zb + RR - Z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
        for (let r = q; r < q2; r++) { const d = segDist(x, z, R.X[r], R.Z[r], R.X[r + 1], R.Z[r + 1]); if (d < RR && d < rvD[k]) { rvD[k] = d; rvQ[k] = r + SEG_T; rvS[k] = (R.X[r + 1] - R.X[r]) * (z - R.Z[r]) - (R.Z[r + 1] - R.Z[r]) * (x - R.X[r]) > 0 ? 1 : -1; } }
      }
    }
  }
  for (let k = 0; k < N; k++) {
    if (rvD[k] === Infinity) continue;
    const q = Math.floor(rvQ[k]), t = rvQ[k] - q, q1 = Math.min(R.n - 1, q + 1), d = rvD[k];
    const wl = R.Wl[q] + (R.Wl[q1] - R.Wl[q]) * t, half = R.half[q], K = R.K[q];
    // (round a bend the water cuts into the outside and leaves a bar of sand on the inside, sloping gently out)
    const bend = smooth(0.0004, 0.0013, Math.abs(K)), inner = rvS[k] * K > 0, bar = inner ? bend : 0;
    const dE = d + bar * half * 0.45 - (inner ? 0 : bend * half * 0.12);
    rvE[k] = dE; rvBar[k] = dE >= half ? bar * smooth(half + 36, half + 6, dE) : 0;
    if (dE < half) { const g = wl - 0.3 - R.depth * smooth(1, 0.25, dE / half); ground[k] = g; wat[k] = wl - g; }
    else { const cand = wl + 0.15 + 1.6 * smooth(half, half + 14 + 26 * bar, dE); if (cand < ground[k]) ground[k] = cand; }
  }
  prog(0.62);

  // ---- where the creeks' beds are (to drain them, and for the tests): 1 the bed, 2 where its water leaves it (a
  // pond or lake below the one it spills from, the river, the rim of the view, the rim of the home map)
  const mark = fine ? new Uint8Array(N) : null;
  if (fine) for (let k = 0; k < N; k++) {
    if (ckC[k] < 0) continue;
    const c = creeks[ckC[k]], d = ckD[k], q = Math.floor(ckQ[k]), sAt = c.S[q];
    if (wat[k] > 0) { if (sAt > c.sOut && (d <= c.half + 30 || rvD[k] < Infinity)) mark[k] = 2; continue; }
    if (d > c.half + 0.3) continue;
    const i = k % n, j = (k - i) / n, x = X0 + (i + 0.5) * cell, z = Z0 + (j + 0.5) * cell;
    const hx = x - HOME, hz = z - HOME, inHome = hx > 0 && hz > 0 && hx < 3072 && hz < 3072;
    const rimHome = inHome && (hx < cell || hz < cell || 3072 - hx < cell || 3072 - hz < cell);
    mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 || rimHome ? 2 : 1;
    if (d < c.half - 0.2 && mark[k] === 1) wat[k] = c.water;
  }

  // ---- what grows, and the colours: per cell
  // giant fields, meadows and groves over the cells they reach
  const gid = new Int16Array(N).fill(-1), gList = W.giantB.over(x0v - M, z0v - M, x1v + M, z1v + M);
  gList.forEach((g, gi) => { const r = (g.rMax || g.r) + 30, i0 = Math.max(0, Math.floor((g.x - r - X0) / cell)), i1 = Math.min(n - 1, Math.floor((g.x + r - X0) / cell)), j0 = Math.max(0, Math.floor((g.z - r - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((g.z + r - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i; if (gid[k] < 0) gid[k] = gi; } });
  const mdw = new Float32Array(N), grv = new Float32Array(N);
  for (const m of W.meadowB.over(x0v - M, z0v - M, x1v + M, z1v + M)) {
    const i0 = Math.max(0, Math.floor((m.x - m.reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((m.x + m.reach - X0) / cell)), j0 = Math.max(0, Math.floor((m.z - m.reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((m.z + m.reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, dx = X0 + (i + 0.5) * cell - m.x, dz = Z0 + (j + 0.5) * cell - m.z, a = (dx * m.ca + dz * m.sa) / m.rx, b = (dz * m.ca - dx * m.sa) / m.rz;
      const rho = Math.sqrt(a * a + b * b) + 0.12 * mid[k] + 0.08 * swl[k];
      if (rho < 1) mdw[k] = Math.max(mdw[k], m.dens * smooth(1, 0.5, rho));
    }
  }
  for (const g of W.groveB.over(x0v - M, z0v - M, x1v + M, z1v + M)) {
    const i0 = Math.max(0, Math.floor((g.x - g.reach - X0) / cell)), i1 = Math.min(n - 1, Math.floor((g.x + g.reach - X0) / cell)), j0 = Math.max(0, Math.floor((g.z - g.reach - Z0) / cell)), j1 = Math.min(n - 1, Math.floor((g.z + g.reach - Z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i, dx = X0 + (i + 0.5) * cell - g.x, dz = Z0 + (j + 0.5) * cell - g.z, rho = Math.sqrt(dx * dx + dz * dz) / g.r + 0.3 * swl[k];
      if (rho < 1) grv[k] = Math.max(grv[k], g.dens * smooth(1, 0.55, rho));
    }
  }
  // (rock where the ground is too steep for turf: bluffs, ledges, badlands, gorge walls; a coarse view sees gentler
  // slopes over its wide cells, so it starts lower)
  const rs0 = coarse ? 0.3 : 0.5, rs1 = coarse ? 0.62 : 0.95;
  const lone = 0.07, oneOver = 1 / (2 * cell), GF = {}, GFL = [GF];
  // (is the city anywhere near this view: only then is each cell asked about it)
  const cityNear = !!W.city && x0v < W.city.x + 580 && x1v > W.city.x - 580 && z0v < W.city.z + 580 && z1v > W.city.z - 580;
  // (a cell at a time, in a function of its own: the compiler does better with it than with one loop as long as this)
  const paintCell = (i, j, z, jm, jp) => {
      const x = X0 + (i + 0.5) * cell, k = j * n + i, im = i > 0 ? i - 1 : i, ip = i < n - 1 ? i + 1 : i;
      const gx = (ground[j * n + ip] - ground[j * n + im]) * oneOver * 2 / (ip - im), gz = (ground[jp * n + i] - ground[jm * n + i]) * oneOver * 2 / (jp - jm);
      const sl = Math.sqrt(gx * gx + gz * gz), h = ground[k];
      const water = wat[k], e = edgeA[k], esc = escA[k], vm = vmA[k], bluff = 4 * vm * (1 - vm), hill = hillA[k], bench = benchA[k], foot = footA[k];
      // (each term only where it can be more than nothing: most cells need few of them)
      let rock = rockA[k];
      if (sl > rs0) rock = Math.max(rock, smooth(rs0, rs1, sl) * (0.5 + 0.5 * Math.max(e, esc, bluff)));
      if (esc > 0 && sl > rs0 * 0.45) rock = Math.max(rock, esc * smooth(rs0 * 0.45, rs0, sl) * 0.85 * smooth(-0.1, 0.1, swl[k] + 0.4 * (sl - rs0)));
      if (e > 0 && sl > rs0 * 0.35) rock = Math.max(rock, e * smooth(rs0 * 0.35, rs0 * 0.85, sl) * 0.6 * smooth(-0.15, 0.1, swl[k] + 0.5 * (sl - rs0)));
      let gravel = gravA[k];
      if (e > 0 && sl > rs0 * 0.2) gravel = Math.max(gravel, e * smooth(rs0 * 0.2, rs0 * 0.6, sl) * 0.45);
      const open = water > 0 ? 0 : rock > 0.2 ? 1 - smooth(0.2, 0.5, rock) : 1;
      const wetN = wetA[k], marsh = marshA[k], cv = cutA[k] > 0.5 ? smooth(0.5, 5, cutA[k]) : 0, r1 = rel[k] * (1 - vm) * (1 - cv);
      // (swales and crests of the long rolls: green in the one, gold on the other, over hundreds of metres)
      const sw = smooth(1, -9, r1), cr = smooth(2, 10, r1);
      let shore = shoreA[k];
      // (a noise of a few tens of metres, only where something needs it: round ponds, about rock, in giant fields)
      const about = rock > 0 && rock < 0.6 ? smooth(0.0, 0.12, rock) * smooth(0.6, 0.25, rock) : 0;
      const lx = x - HOME, lz = z - HOME;
      const patch = wetN > 0 || about > 0 || shore > 0 || gid[k] >= 0 ? fbm(lx / 34, lz / 34, 3, seed + 81) : 0;
      // ---- the fields of giant flowers: nothing else tall grows in them, and the small flowers keep off
      let gf = null;
      if (gid[k] >= 0 && open >= 0.5 && wetN <= 0.6) {
        const g = gList[gid[k]];
        if (g.lob) { const a = Math.atan2(z - g.z, x - g.x); GF.kind = g.kind; GF.x = g.x; GF.z = g.z; GF.r = g.r * (1 + g.lob[0] * Math.cos(2 * a + g.lob[1]) + g.lob[2] * Math.cos(3 * a + g.lob[3])); gf = giantField(GFL, x, z, patch); }
        else gf = giantField([g], x, z, patch);
      }
      let giant = gf ? gf[1] : 0;
      const off = gf ? 1 - gf[2] : 1;
      // ---- small flowers: in the meadows, and a carpet round the start
      // (the carpet's edge runs out in lobes and its flowers grow in drifts: a round patch of one even colour, thickest
      // in its middle, reads from the air as a disc laid on the grass)
      const dsx = x - START[0], dsz = z - START[1], dStart = Math.sqrt(dsx * dsx + dsz * dsz);
      let carpet = 0;
      if (dStart < 280) {
        const a = Math.atan2(dsz, dsx), rr = 160 * (1 + 0.30 * Math.cos(2 * a + 0.7) + 0.18 * Math.cos(3 * a + 2.1) + 0.10 * Math.cos(5 * a + 4.0));
        const drift = fbm(lx / 38, lz / 38, 3, seed + 83);
        carpet = smooth(rr, rr * 0.45, dStart + 40 * drift) * (0.45 + 0.4 * smooth(-0.35, 0.35, drift));
      }
      const bloomHere = Math.min(1, Math.max(mdw[k] * (0.3 + 0.7 * sw), carpet)) * open * off * (1 - shore) * (1 - e) * (1 - 0.8 * marsh);
      // ---- tall grass: taller and greener in the swales, on the floodplain and by water; in broad expanses of very
      // tall grass and of short; shorter among the flowers, short turf under the giants and on shores and rock
      const ex = expA[k], expanse = smooth(0.0, 0.22, ex), short = smooth(-0.05, -0.25, ex);
      let grass = Math.min(1, 0.56 + 0.22 * sw - 0.1 * cr + 0.27 * expanse - 0.2 * short + 0.18 * vm + 0.08 * cv + 0.2 * wetN - 0.22 * hill - 0.15 * bench + 0.15 * foot);
      if (fields) {
        grass = Math.min(1, 0.14 + 1.06 * grass);
        grass *= 1 - 0.38 * Math.min(1, bloomHere * 1.4);
        grass += (0.33 + 0.10 * sw - grass) * giant;
      } else {
        grass *= 1 - 0.62 * Math.min(1, bloomHere * 1.4);
        grass = grass * (1 - giant) + 0.10 * giant;
      }
      grass = Math.max(grass, 0.9 * marsh);
      const rd = rvD[k], rq = rvQ[k], rh = rd < Infinity ? R.half[Math.floor(rq)] : 0, rbar = rd < Infinity ? rvBar[k] : 0;
      grass *= open * (1 - 0.7 * shore) * (rock > 0.02 ? 1 - 0.55 * smooth(0.02, 0.2, rock) : 1) * (1 - 0.7 * e) * (1 - 0.85 * rbar);
      // ---- trees: thorn trees alone over the open prairie (thinly, evenly), in groves, round the ponds, in belts
      // along the river and the creeks; pines on escarpment faces, river bluffs and the badlands
      const gallery = rd < Infinity ? smooth(-0.35, 0.05, fbm(rq * R.step / 1100, 5.3, 2, seed + 121)) : 0;
      const riverTrees = rd < Infinity ? 0.95 * smooth(rh + 5, rh + 13, rvE[k]) * smooth(rh + 74, rh + 30, rd) * gallery * (1 - rbar) : 0;
      let creekTrees = 0, inBed = 0, bankC = 0, cd = Infinity, above = 99, ckHalf = 0;
      if (ckC[k] >= 0) {
        const c = creeks[ckC[k]]; cd = ckD[k]; ckHalf = c.half; above = h - ckLevel[k];
        const sAt = c.S[Math.floor(ckQ[k])];
        creekTrees = c.home && sAt < c.sExit ? 0 : 0.75 * smooth(c.half + 2, c.half + 6, cd) * smooth(c.half + 26, c.half + 12, cd) * smooth(-0.15, 0.2, fbm(sAt / 450, 2.7 + c.ci, 2, seed + 123));
        inBed = smooth(c.half + 0.4, c.half - 0.6, cd); bankC = smooth(c.half - 0.7, c.half + 0.3, cd) * smooth(c.half + 5.8, c.half + 1.8, cd);
      }
      let thorn = Math.max(lone * (1 - e) * (1 - 0.6 * vm), grv[k], foot > 0 ? foot * 0.5 * smooth(-0.15, 0.15, swl[k]) : 0, riverTrees, creekTrees,
        wetN > 0 ? wetN * smooth(0.95, 0.5, wetN) * 2.2 * smooth(-0.2, 0.2, patch) : 0) * open * off * (1 - 0.8 * marsh);
      if (cd < Infinity) thorn *= smooth(ckHalf + 1.8, ckHalf + 7.8, cd);
      let pine = 0;
      if (sl > 0.1 && water <= 0 && (esc > 0 || e > 0 || bluff > 0 || hill > 0)) {
        pine = Math.min(1, (esc > 0 ? esc * 0.55 * smooth(0.12, 0.4, sl) : 0) + (e > 0 ? e * 0.4 * smooth(0.1, 0.35, sl) * (1 - 0.5 * e) : 0) +
          (bluff > 0 ? bluff * 0.3 * smooth(0.12, 0.35, sl) : 0) + (hill > 0 ? hill * 0.6 * smooth(0.1, 0.3, sl) : 0));
        if (pine > 0) pine *= (1 - smooth(0.45, 0.8, rock)) * smooth(-0.25, 0.15, det[k] + 0.05 * Math.sin(x * 0.01));
      }
      // reeds on the shores, along the creeks' banks and the river's, and in the marsh
      let reed = shore * (0.5 + 0.5 * smooth(-0.3, 0.2, patch)) * (water > 0.5 ? 0 : 1);
      if (rd < Infinity) reed = Math.max(reed, 0.4 * smooth(rh - 2.5, rh + 0.5, rvE[k]) * smooth(rh + 9, rh + 3, rvE[k]) * (1 - rbar) * smooth(0.0, 0.3, fbm(rq * R.step / 160, 9.1, 2, seed + 125)));
      if (marsh > 0) reed = Math.max(reed, marsh * 0.75 * smooth(0.25, -0.05, h - vlA[k] + 0.12) * (water > 0.4 ? 0 : 1));
      if (bankC > 0) reed = Math.max(reed, bankC * 0.45 * smooth(-0.15, 0.25, fbm(lx / 27, lz / 27, 2, seed + 115)));
      // shrubs and dry scrub about rock, scrub thinly over the badlands
      let shrub = about > 0 ? about * smooth(0.0, 0.3, patch + 0.1) * off : 0;
      let scrub = Math.max(about > 0 ? about * smooth(0.1, -0.2, patch) * off : 0, e > 0 && water <= 0 ? e * 0.3 * (1 - smooth(0.2, 0.5, rock)) : 0);
      // ---- the city: nothing grows in its streets and yards, and the ground there is pale, dried mud (houses have no
      // trodden yard round each of them as a village's have, and the game keeps grass off only the rows nearest the
      // eye: under a town's floors it has to be gone from the map itself); its fields and common are clear of trees,
      // reeds and flowers and their grass is shorter, the crops laid over it as a village's are. Heights are not touched.
      let cityBuilt = 0, cityKeep = 1;
      if (cityNear) {
        const cy = W.cityAt(x, z);
        if (cy) {
          cityBuilt = cy[0]; cityKeep = 1 - cy[1];
          grass *= (1 - 0.96 * cy[0]) * (1 - 0.3 * cy[1]); thorn *= cityKeep; pine *= cityKeep; reed *= cityKeep; shrub *= cityKeep; scrub *= cityKeep;
          if (water <= 0) gravel = Math.max(gravel, 0.08 * cityBuilt);
        }
      }
      // ---- the water table: wet swales, pond and lake shores (by how little they stand above the water), the
      // floodplain, the creeks' banks; dry crests, drier still in the badlands
      let wet = water > 0 ? 1 : Math.max(0.05, h - pondL[k] < 1.2 ? 0.75 * smooth(1.2, 0.15, h - pondL[k]) : 0, mid[k] < -0.05 ? 0.45 * smooth(0.05, 0.35, -mid[k]) * (1 - vm) : 0, 0.5 * vm, 0.35 * cv, 0.5 * foot, marsh * 0.95,
        rd < Infinity ? 0.8 * smooth(rh + 60, rh + 8, rd) : 0, cd < Infinity ? Math.max(0.85 * smooth(1.5, 0.2, above) * smooth(25, 5, cd), inBed) : 0) * (water > 0 ? 1 : 1 - 0.6 * e);
      // ---- what the creek's bed takes away, and gives (pebbles)
      grass *= 1 - inBed; gravel = Math.max(gravel, 0.75 * inBed);
      let bl = bloomHere * cityKeep; if (cd < Infinity) bl *= smooth(ckHalf - 0.2, ckHalf + 1.8, cd);
      // sand: a thin skim on the shores and the river's banks (none on the creek's bed)
      let sand = shore * 0.12 * (1 - gravel);
      if (rd < Infinity && water <= 0) sand = Math.max(sand, 0.08 * smooth(rh - 1, rh + 2, rvE[k]) * smooth(rh + 9, rh + 3, rvE[k]) * (1 - smooth(0.15, 0.3, sl)), 0.16 * rbar * (1 - smooth(0.12, 0.25, sl)));
      sand *= 1 - inBed;
      const litter = water > 0 || grass >= 0.6 ? 0 : grass * 0.003 * (1 - smooth(0.25, 0.6, grass)) * (1 - inBed);
      const green = Math.min(1, Math.max(0, 0.42 + 0.26 * sw - 0.16 * cr + 0.3 * wetN + 0.22 * vm + 0.1 * cv + 0.3 * marsh + 0.25 * Math.max(inBed, bankC) - 0.3 * e - 0.06 * esc + 0.12 * expanse - 0.14 * hill - 0.18 * bench + 0.25 * foot));
      layers[k * 4] = water > 0 ? 0 : sand; layers[k * 4 + 2] = litter; layers[k * 4 + 3] = water > 0 ? water : 0;
      damp[k] = Math.round(255 * Math.min(1, wet));
      // Natural ecological stand partitioning (ZERO desert thorn on Prairie!):
      //   - Silver Birch/Aspen clonal brotherhoods along creeks, ponds, damp swales & cool woodland draws
      //   - Woodland Oak dense hardwood groves & iconic solitary prairie oaks with nearby sibling saplings
      //   - Ponderosa Pine stands anchoring rocky escarpments, river bluffs, knolls & sunlit upland ridges
      //   - Woodland bushes & floor sword ferns tucked thickly around every grove & shaded creek bank!
      const birchZone = Math.max(smooth(0.18, 0.62, wetN), smooth(0.08, 0.55, creekTrees), smooth(0.10, 0.55, riverTrees) * 0.78, smooth(-0.02, -0.32, mid[k]) * 0.90);
      const groveWood = Math.max(0, thorn - lone * 0.95);
      // Dry upland ridges & sunlit rolling crests also support native Ponderosa Pine stands right in the home prairie!
      const ridgeZone = smooth(0.06, 0.40, cr) * (1.0 - birchZone);
      const ridgePine = Math.max(groveWood * ridgeZone * 1.15, ridgeZone * smooth(0.02, 0.30, swl[k]) * 0.80) * open * off * (1 - 0.8 * marsh) * cityKeep;
      const ponderosa = Math.min(1, Math.max(pine, ridgePine));
      const birch = Math.min(1, groveWood * birchZone * 1.35 + (wetN > 0.2 ? thorn * birchZone * 0.85 : 0)) * cityKeep;
      const oak = Math.min(1, Math.max(thorn * (1.0 - birchZone * 0.72) * (1.0 - ridgeZone * 0.65), lone * (1 - e) * (1 - 0.6 * vm) * open * off * (1 - 0.8 * marsh) * cityKeep));
      const woodUnder = Math.min(1, (groveWood * 1.15 + ponderosa * 0.75 + wetN * 0.45) * open * off * (1 - 0.7 * marsh) * cityKeep);
      const bush = Math.min(1, woodUnder * (0.55 + 0.45 * smooth(-0.2, 0.25, swl[k])) + about * 0.45 * off * cityKeep);
      const wfern = Math.min(1, (birch * 0.90 + groveWood * 0.68 + ponderosa * 0.48) * (0.45 + 0.55 * smooth(-0.1, 0.3, wetN + 0.15)) * open * off * cityKeep);
      if (fields && (bl > 0 || giant > 0 || grass > 0.22)) {
        // Reuse the world's drainage, slope, cover and small landforms. Moist, sunny
        // margins support taller stands. Leave dry gaps and openings through a field.
        const light = 1 - 0.91 * Math.min(1, oak + birch + ponderosa);
        const site = open * light * cityKeep * (1 - inBed) * (1 - smooth(0.32, 0.72, sl))
          * (1 - smooth(0.54, 0.94, wet)) * (1 - shore) * (1 - marsh);
        const moisture = smooth(0.04, 0.35, wet);
        const sweep = smooth(-0.24, 0.23, 0.66 * swl[k] + 0.68 * det[k] + 0.38 * patch);
        if (giant > 0) {
          giant *= site * Math.min(1, 0.20 + 0.81 * smooth(-0.31, 0.18, patch + 0.22 * swl[k]) + 0.18 * moisture);
        }
        const bank = smooth(0.24, 0.60, grass) * (0.08 + 0.56 * moisture) * off * (1 - e);
        bl = site * Math.min(1, bl * (1.03 + 0.62 * sweep) + smooth(0.52, 0.93, sweep) * bank);
      }
      soil[k * 4] = water > 0 ? 0 : Math.min(1, Math.max(grass * 0.85, bl * 0.45, giant * 0.55, reed * 0.5, shrub * 0.5, scrub * 0.6, ponderosa * 0.6)) * (1 - inBed);
      soil[k * 4 + 1] = rock; soil[k * 4 + 2] = damp[k] / 255; soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, thorn * 0.55 + ponderosa * 0.65);
      veg[k * 8] = Math.round(255 * Math.min(1, oak));
      veg[k * 8 + 1] = Math.round(255 * Math.min(1, reed));
      veg[k * 8 + 2] = Math.round(255 * Math.min(1, shrub));
      veg[k * 8 + 3] = Math.round(255 * Math.min(1, scrub));
      veg[k * 8 + 4] = Math.round(255 * Math.min(1, ponderosa));
      veg[k * 8 + 5] = Math.round(255 * Math.min(1, birch));
      veg[k * 8 + 6] = Math.round(255 * Math.min(1, bush));
      veg[k * 8 + 7] = Math.round(255 * Math.min(1, wfern));
      bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bl)); bloomKind[k] = giant > 0.02 ? gf[0] : 0;
      tall[k] = Math.round(255 * Math.min(1, Math.max(0, grass)));
      paint[k * 4] = Math.round(255 * Math.min(1, rock)); paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      if (cityBuilt > 0 && water <= 0) paint[k * 4 + 2] = Math.round(255 * 0.82 * cityBuilt);
      // (the built ground is not green at all: a house's timber is fuel in the soil where it stands, and the ground
      // draws fuel as turf, green by this paint. A village's trodden yard hides that; a town's rows have none.)
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(green, giant * 0.95)) * (1 - cityBuilt));
  };
  for (let j = 0; j < n; j++) {
    const z = Z0 + (j + 0.5) * cell, jm = j > 0 ? j - 1 : j, jp = j < n - 1 ? j + 1 : j;
    for (let i = 0; i < n; i++) paintCell(i, j, z, jm, jp);
    if ((j & 63) === 0) prog(0.62 + 0.3 * j / n);
  }

  // every hollow along the creeks' beds filled to its sill (they fall all the way already; this levels what lies dead
  // flat across them, by a millimetre a cell)
  if (fine) { drain(n, cell, ground, layers, null, mark); if (info) info.beds = { creek: mark }; }

  // ---- springs (positions from the view's corner): the home map's first, as they were, then the rest by how near
  // they are to the middle of the view
  const inView = sp => sp.x >= X0 && sp.z >= Z0 && sp.x < X0 + size && sp.z < Z0 + size;
  const cx = X0 + size / 2, cz = Z0 + size / 2;
  const sources = W.springs.filter(inView).map(sp => ({ ...sp, x: sp.x - X0, z: sp.z - Z0, far: sp.home ? -1 : Math.hypot(sp.x - cx, sp.z - cz) }))
    .sort((a, b) => a.far - b.far).map(({ far, home, ...sp }) => sp);
  const plants = coarse ? null : scatter(v, [
    // Silver Birch / Quaking Aspen clonal groves along creeks, hollows & shaded woods (dense white-trunk brothers & sisters!)
    { name: 'birch', spacing: 6.2, of: k => veg[k * 8 + 5] / 255 * 0.88, size: [0.68, 1.38], seed: seed + 121,
      siblings: { max: 2, radius: [2.6, 6.2], sizeScale: [0.54, 0.86], chance: 0.64 } },
    // Woodland Oak groves + iconic solitary Prairie Oaks with 1-2 smaller sibling oaks nearby!
    { name: 'oak', spacing: 12.2, of: k => veg[k * 8] / 255 * 0.85, size: [0.76, 1.48], seed: seed + 107,
      siblings: { max: 2, radius: [4.2, 9.2], sizeScale: [0.48, 0.78], chance: 0.68, sparseMax: 0.45 } },
    // Prairie Ridge Ponderosa Pine stands anchoring rocky escarpments, river bluffs, knolls & hills!
    { name: 'ponderosa', spacing: 7.6, of: k => veg[k * 8 + 4] / 255 * 0.86, size: [0.68, 1.42], seed: seed + 113,
      siblings: { max: 1, radius: [3.2, 6.8], sizeScale: [0.55, 0.84], chance: 0.50 } },
    // Rich woodland understorey clustered tightly beneath every grove & creek bank
    { name: 'bush', spacing: 4.0, of: k => veg[k * 8 + 6] / 255 * 0.72, size: [0.72, 1.48], seed: seed + 125 },
    { name: 'woodfern', spacing: 3.8, of: k => veg[k * 8 + 7] / 255 * 0.68, size: [0.75, 1.38], seed: seed + 129 },
    { name: 'reed', spacing: 1.25, of: k => veg[k * 8 + 1] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: 'shrub', spacing: 4.0, of: k => veg[k * 8 + 2] / 255 * 0.80, size: [0.7, 1.6], seed: seed + 109 },
    { name: 'scrub', spacing: 3.8, of: k => veg[k * 8 + 3] / 255, size: [0.7, 1.5], seed: seed + 103 },
  ]);
  prog(1);
  return { ground, layers, soil, paint, sources, plants, bloom, bloomKind, tall, damp };
}
