// The desert beyond the home basin: a world 21.5 km across (x east, z south), the home basin at its middle.
//   the central plateau : a rocky table (hamada) about 10 km across round the home basin, 110 to 160 m high, ending
//                         in an escarpment of stepped cliffs with bays, spurs and outliers; canyons cut back into it
//   the great erg       : the east third, a sand sea: long linear dunes (60 to 140 m, 1.3 km apart) in the north
//                         and middle, star dunes in the south-east, great crescent ridges across the wind in the
//                         south, salt flats in some corridors between the dunes, a jebel, and a lake
//   basins              : the west playa (a great salt pan with a shallow lake), the south, north-east and
//                         north-west playas; the lowland round them rises gently to the plateau and the ranges, and
//                         wadis run down to them from the escarpments and the mountains
//   mesas and buttes    : fields of them in the north, the west-south-west, the north-west and the south-east
//   ranges              : the north-west and south-west ranges (to about 450 m), and a jebel standing in the erg
//   oases               : five more, each a spring-fed pool with palms (see OASES)
//   the world's edge    : a great stepped escarpment, cut by gorges, rising 400 to 650 m over the lowland in its
//                         last 1.5 km or so; in the erg, the sand piled 230 m up against it with a row of great star
//                         dunes on that (the game adds a storm wall there)
// Everything is worked out from where it is in the world: noise of the world's coordinates, features made by the
// square of the world they are in, and a drainage network walked once over the world's own shape.
import { WORLD, HOME, rand2 } from '../region.js';
import { Grid, terrace, riser, fbmF as fbm, noise2F as noise2, ridgedF as ridged } from './desert-kit.js';
import { UPCANYON, bedAt } from './desert-home.js';

const W = WORLD, C = W / 2;
const SM = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// Basins: x, z, half-axes a, b of the playa at the bottom (m), turn (radians), the playa's level (m), the depth of
// the lake standing on it at its lowest (m; 0 dry), and whether there is a playa at all (0: only low ground, the
// floor of the erg).
const BASINS = [
  [4300, 11300, 1900, 1250, 0.35, 16, 0.32, 1],     // the west playa: a great salt pan with a shallow lake
  [11000, 18500, 1350, 900, -0.25, 24, 0, 1],       // the south playa
  [13800, 2900, 1000, 700, 0.6, 31, 0, 1],          // the north-east playa among the mesas
  [6500, 3400, 800, 560, -0.5, 44, 0.16, 1],        // the north-west playa under the range, a pool in it
  [17700, 16100, 620, 430, 0.4, 36, 0.3, 1],        // a lake among the dunes of the erg
  [18100, 10600, 3300, 8600, 0.06, 40, 0, 0],       // the floor of the great erg
].map(([x, z, a, b, t, level, lake, playa]) => ({ x, z, a, b, c: Math.cos(t), s: Math.sin(t), level, lake, playa, r: (a + b) / 2 }));
export const PLAYAS = BASINS.filter(b => b.playa);

// Ranges of rocky mountains: x, z, half-length, half-width, turn
const RANGES = [
  [3500, 5700, 3400, 1450, -0.78],      // the north-west range
  [5100, 17700, 3000, 1300, 0.35],      // the south-west range
  [16900, 5000, 1500, 650, 1.1],        // a jebel standing in the erg
].map(([x, z, a, b, t]) => ({ x, z, a, b, c: Math.cos(t), s: Math.sin(t) }));
// Fields of mesas and buttes: x, z, half-axes
// (the last stands on the plateau north-east of the home basin, in the way the game first looks: buttes over the
// plateau's top, seen from the air and from the basin's rim)
const MESAS = [[10600, 3300, 5000, 1800], [6000, 14600, 1700, 2300], [14300, 17600, 1900, 1400], [7400, 7300, 1300, 1000], [13800, 7900, 1300, 1000]];
// Oases beyond the home basin: x, z (world m). Each is a spring-fed pool in a hollow with palms round it, on level
// open ground, 4.8 km or more from any other and from the home oasis (so a window of the game holds two at most).
export const OASES = [[4800, 13600], [10000, 4880], [16880, 8140], [8540, 16720], [18340, 13280]];

// ---- the shape of the land, as plain functions of the world's coordinates (sd: the world's own seed)

// The ranges: how far a point is from one's middle (under 1 in it, its foothills beyond), and how high they stand
// over the lowland: ridges and valleys, spurs running out, the outline ragged
function rangeE(x, z, sd) {
  const wx = x + 1100 * fbm(x / 3000, z / 3000, 2, sd + 31), wz = z + 1100 * fbm(x / 3000 + 3.3, z / 3000, 2, sd + 32);
  let e = 9;
  for (let q = 0; q < RANGES.length; q++) {
    const r = RANGES[q], dx = wx - r.x, dz = wz - r.z, u = (dx * r.c + dz * r.s) / r.a, v = (-dx * r.s + dz * r.c) / r.b;
    e = Math.min(e, u * u + v * v);
  }
  return Math.sqrt(e) + (e < 6 ? 1.2 * fbm(x / 1500, z / 1500, 3, sd + 34) : 0);
}
// (the ridges of the noise stand up where they clear a bar that is low in the range's middle and high at its edge:
// a massif in the middle, toward the edge spurs and lone ridges with valleys of gravel between)
// (the jebel stands higher than the ranges, a peak to see from the home basin over its rim, 9 km off)
const JX = 16900, JZ = 5000;
export function rangeH(x, z, sd, e = rangeE(x, z, sd)) {
  if (e > 1.7) return 0;
  const jx = x - JX, jz = z - JZ, jd = jx * jx + jz * jz, boost = jd < 9e6 ? 1 + 0.75 * SM(3000, 500, Math.sqrt(jd)) : 1;
  const core = SM(1.15, 0.4, e), bar = 0.84 - 0.42 * core + 0.1 * SM(1.15, 1.7, e);
  const rid = ridged(x / 1700, z / 1700, 6, sd + 30);
  const up = rid - bar;
  return ((up > 0 ? 880 * Math.pow(up, 1.15) * (0.45 + 0.55 * core) : 0) + 14 * core) * boost;
}
// How far a point is outside a playa's rim, as a part of the playa's size (0 inside): its outline wanders
const playaO = (x, z, sd) => 1.1 * fbm(x / 1600, z / 1600, 3, sd + 64) + 0.3 * fbm(x / 450, z / 450, 2, sd + 65);
// The lowland: rising gently (about 1 in 100) from the playas and the erg's floor, ridges between them, and rolls;
// aprons of gravel (bajadas) rising to the foot of the ranges. (po: the playas' outlines, playaO)
export function lowland(x, z, sd, re, po) {
  let L = 1e9, out = 1e9;
  for (let q = 0; q < BASINS.length; q++) {
    const b = BASINS[q], dx = x - b.x, dz = z - b.z, u = (dx * b.c + dz * b.s) / b.a, w = (-dx * b.s + dz * b.c) / b.b;
    const e = Math.sqrt(u * u + w * w);
    let val;
    if (b.playa) { const o = (e + po > 1 ? e + po - 1 : 0) * b.r; val = b.level + 0.0095 * o; if (o < out) out = o; }
    else val = b.level + 0.0028 * e * b.r + 0.006 * (e > 1 ? e - 1 : 0) * b.r;
    L = smin(L, val, 12);
  }
  L = smin(L, 92, 30);
  const calm = SM(0, 900, out);
  return L + (13 * fbm(x / 4200, z / 4200, 2, sd) + 4 * fbm(x / 1100, z / 1100, 2, sd + 1)) * calm + 55 * SM(2.3, 0.9, re);
}
// The central plateau: > 0 on it (the escarpment where it crosses 0), near 1 round the home basin.
export function plateauP(x, z, sd) {
  const dx = x - C, dz = z - C, r0 = Math.sqrt(dx * dx + dz * dz);
  const wx = dx + 1900 * fbm(x / 5200, z / 5200, 2, sd + 5), wz = dz + 1900 * fbm(x / 5200 + 7.7, z / 5200, 2, sd + 6);
  return 1 - Math.sqrt(wx * wx + wz * wz) / 5300 + 0.36 * fbm(x / 1900, z / 1900, 3, sd + 7) + 0.11 * fbm(x / 520, z / 520, 2, sd + 8)
    + 0.035 * fbm(x / 150, z / 150, 2, sd + 9) + 0.45 * SM(3400, 2000, r0);
}
// The plateau's top: near the home basin what the old map's rim has (the basin floor's tilt and its cliffs' height),
// further out its own, higher toward the middle so that its canyons run outward.
export function plateauTop(x, z, p, seed, sd) {
  const lx = x - HOME, lz = z - HOME;
  let tilt = ((lx - 300) + (lz - 600)) / 4300; tilt = tilt < 0 ? 0 : tilt > 1 ? 1 : tilt;
  const dx = x - C, dz = z - C, t = SM(2000, 4200, Math.sqrt(dx * dx + dz * dz));
  const home = 33 - 19 * tilt + 9 * fbm(lx / 620, lz / 620, 4, seed) + 102 + 22 * fbm(lx / 500, lz / 500, 3, seed + 19);
  if (t <= 0) return home;
  const own = 106 + 22 * fbm(x / 3200, z / 3200, 2, sd + 10) + 38 * SM(0, 0.7, p) + 6 * fbm(x / 700, z / 700, 2, sd + 11);
  return home + (own - home) * t;
}
// The fields of mesas: > 0 on a mesa; and how high they stand
function mesaQ(x, z, sd) {
  let reg = 0;
  for (let q = 0; q < MESAS.length; q++) { const m = MESAS[q], u = (x - m[0]) / m[2], w = (z - m[1]) / m[3]; reg = Math.max(reg, SM(1, 0.4, Math.sqrt(u * u + w * w))); }
  if (reg <= 0) return -1;
  return fbm(x / 1250, z / 1250, 3, sd + 20) + 0.26 * fbm(x / 340, z / 340, 2, sd + 21) + 0.04 * fbm(x / 110, z / 110, 2, sd + 23) + 0.42 * reg - 0.36;
}
const mesaH = (x, z, sd) => 62 + 38 * fbm(x / 2600, z / 2600, 2, sd + 22);
// The great erg: 0..1
export function ergW(x, z, sd) { return SM(-0.15, 0.35, (x - 14700) / 2600 + 2.2 * fbm(x / 3800, z / 3800, 3, sd + 40) + 0.5 * fbm(x / 1100, z / 1100, 2, sd + 44)); }
// The world's edge: > 0 in the barrier, rising past 1 toward the rim (-1 well inside). Its line wanders in bays and
// headlands, and rounds the corners.
function edgeV(x, z, sd) {
  const a = Math.min(x, W - x), b = Math.min(z, W - z);
  if (a > 3600 && b > 3600) return -1;
  const d = -500 * Math.log(Math.exp(-a / 500) + Math.exp(-b / 500));
  const v = (1450 - d) / 1250 + 2.4 * fbm(x / 3200, z / 3200, 3, sd + 50) + 0.6 * fbm(x / 900, z / 900, 2, sd + 53);
  return Math.max(v, (650 - d) / 550);
}
// in the erg the edge is sand: the erg piled up against it into mountains of sand
const edgeSandy = Eg => SM(0.2, 0.9, Eg);
// (as three numbers, so that a lattice can carry them and each cell make its own steps: how far up it is, w 0..1;
// how high its steps rise all told, A; and what lies on them, B. Its height: A * terrace(w, 3) + B)
const EP = [0, 0, 0];
function edgeParts(x, z, v, sd) {
  if (v <= -0.1) { EP[0] = 0; EP[1] = 0; EP[2] = 0; return EP; }
  // (gorges wind into it where a noise crosses nought, and its steps are broad in some places and narrow in others)
  const n1 = noise2(x / 1300, z / 1300, sd + 57), notch = SM(0.13, 0.02, n1 < 0 ? -n1 : n1) * SM(-0.1, 0.25, v) * SM(1.6, 0.9, v);
  let w = SM(0, 0.95, v + 0.17 * fbm(x / 560, z / 560, 3, sd + 55) + 0.05 * fbm(x / 160, z / 160, 2, sd + 56) - 0.42 * notch);
  w = Math.pow(w, 1 + 0.9 * fbm(x / 1700, z / 1700, 2, sd + 58));
  EP[0] = w; EP[1] = 540 * (0.8 + 0.35 * fbm(x / 2400, z / 2400, 2, sd + 51)); EP[2] = 25 * SM(-0.1, 0.05, v) + 110 * w * ridged(x / 900, z / 900, 4, sd + 52);
  return EP;
}
function edgeRock(x, z, v, sd) { const e = edgeParts(x, z, v, sd); return e[1] * terrace(e[0], 3) + e[2]; }
function edgeSand(x, z, v, sd) {
  if (v <= -0.1) return 0;
  return 230 * Math.pow(SM(-0.1, 1.1, v), 1.4) * (0.8 + 0.2 * Math.sin(z / 830 + 3 * fbm(x / 1500, z / 1500, 2, sd + 54)));
}

// The macro shape of the land (no dunes, no wadis): what the drainage is walked on.
export function macro(x, z, seed, sd) {
  const re = rangeE(x, z, sd), L = lowland(x, z, sd, re, playaO(x, z, sd));
  let h = L;
  const p = plateauP(x, z, sd);
  if (p > -0.08) { const top = plateauTop(x, z, p, seed, sd); if (top > L) h += (top - L) * (terrace(SM(0, 0.08, p), 3) * 0.92 + 0.08 * SM(-0.06, 0.01, p)); }
  const q = mesaQ(x, z, sd); if (q > -0.06) h += mesaH(x, z, sd) * (terrace(SM(0, 0.07, q), 2) * 0.9 + 0.1 * SM(-0.05, 0.01, q));
  h += rangeH(x, z, sd, re);
  const v = edgeV(x, z, sd);
  if (v > -0.1) { const s = edgeSandy(ergW(x, z, sd)); h = Math.max(h, L + (1 - s) * edgeRock(x, z, v, sd), L + s * edgeSand(x, z, v, sd)); }
  return h;
}

// ---- star dunes: in the south-east of the erg mostly, one chance in each square of 2400 m; and a row of great ones
// on the sand piled against the world's east edge, one in each 1700 m of it
function starsIn(xa, za, xb, zb, sd) {
  const sp = 2400, out = [];
  if (xb > W - 3200) for (let gj = Math.floor((za - 1300) / 1700); gj <= Math.floor((zb + 1300) / 1700); gj++) {
    const r = k => rand2(gj, 77, sd + 400 + k * 7919);
    const x = W - 1700 + 1300 * (r(0) - 0.5), z = (gj + 0.1 + 0.8 * r(1)) * 1700;
    if (z < 0 || z > W || ergW(x, z, sd) < 0.5) continue;
    const R = 800 + 500 * r(4);
    out.push({ x, z, H: R * (0.13 + 0.05 * r(3)), R, n: 3 + Math.floor(r(5) * 2.99), rot: r(6) * 6.283, tw: 1.2 * (r(7) - 0.5) });
  }
  for (let gj = Math.floor((za - 1300) / sp); gj <= Math.floor((zb + 1300) / sp); gj++) for (let gi = Math.floor((xa - 1300) / sp); gi <= Math.floor((xb + 1300) / sp); gi++) {
    const r = k => rand2(gi, gj, sd + 300 + k * 7919);
    const x = (gi + 0.2 + 0.6 * r(0)) * sp, z = (gj + 0.2 + 0.6 * r(1)) * sp;
    const e = ergW(x, z, sd), zone = SM(15500, 18500, x) * SM(8000, 11500, z) * SM(15800, 14000, z);
    if (e < 0.8 || r(2) > 0.12 + 0.85 * zone || Math.min(W - x, z, W - z) < 2300) continue;
    const R = 700 + 400 * r(4);
    out.push({ x, z, H: R * (0.1 + 0.07 * r(3) * (0.4 + 0.6 * zone)), R, n: 3 + Math.floor(r(5) * 2.99), rot: r(6) * 6.283, tw: 1.2 * (r(7) - 0.5) });
  }
  return out;
}
// (a rounded peak, and from it n arms, curving, each of its own length, reaching out to R)
function starH(S, x, z) {
  let h = 0;
  for (let q = 0; q < S.length; q++) {
    const s = S[q], dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz;
    if (d2 > s.R * s.R) continue;
    const f = Math.sqrt(d2) / s.R, a = s.n * (Math.atan2(dz, dx) - s.tw * f * f) + s.rot;
    const k = ((Math.round(a / 6.283185307179586) % s.n) + s.n) % s.n, hk = Math.sin(k * 12.9898 + s.rot * 78.233) * 43758.5453;
    const c = 0.5 + 0.5 * Math.cos(a), L = 0.5 + 0.5 * c * c * (0.6 + 0.4 * (hk - Math.floor(hk)));
    const t = 1 - (Math.sqrt(f * f + 0.0064) - 0.08) / L;
    if (t > 0) { const v = s.H * t * Math.sqrt(t); if (v > h) h = v; }
  }
  return h;
}

// ---- the drainage network: wadis and canyons, as lines with a bed level all along (worked out once for the
// whole world, the same whatever view asks)
const SIDE = 1.15, BANK = 7, BANKH = 2.6;
let NET = null;
export function network(seed) {
  if (NET && NET.seed === seed) return NET;
  const sd = seed + 1000, lines = [];
  const M = (x, z) => macro(x, z, seed, sd);
  // the lines' points go into a hash of 64 m squares, so that a later line can find an earlier one it runs into
  const hash = new Map(), HS = 64, key = (x, z) => Math.floor(x / HS) * 4096 + Math.floor(z / HS);
  const addHash = (ln) => { const P = ln.pts; for (let k = 0; k < P.length; k += 5) { const kk = key(P[k], P[k + 1]); let b = hash.get(kk); if (!b) hash.set(kk, b = []); b.push(ln.id, k); } };
  const near = (x, z, R) => {
    let best = null, bd = R * R;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = hash.get(key(x, z) + a * 4096 + b); if (!arr) continue;
      for (let q = 0; q < arr.length; q += 2) { const P = lines[arr[q]].pts, k = arr[q + 1], dx = P[k] - x, dz = P[k + 1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = P[k + 2]; } }
    }
    return best;
  };
  // a line from points (x, z, bed level, half-width, depth under the land) along a smooth curve through them,
  // sampled every ~17 m: x, z, bed, half-width, how far its cut can reach
  const make = (Q) => {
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
    const l = Q[Q.length - 1]; pts.push(l[0], l[1], l[2], l[3], reach(l[3], l[4]));
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, R = 0;
    for (let k = 0; k < pts.length; k += 5) { x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); z0 = Math.min(z0, pts[k + 1]); z1 = Math.max(z1, pts[k + 1]); R = Math.max(R, pts[k + 4]); }
    const ln = { id: lines.length, pts: new Float32Array(pts), box: [x0 - R, z0 - R, x1 + R, z1 + R] };
    lines.push(ln); addHash(ln);
    return ln;
  };

  // 1. the home basin's own: the slot canyon on up into the plateau (from 90 m outside the old map; its bed is the
  // old map's, rising 3.4 m in every 100 toward the plateau), and the east gap, a canyon down to the playa
  {
    const P = UPCANYON.map(([x, z]) => [x + HOME, z + HOME]);
    const Q = []; let s = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      Q.push([P[i][0], P[i][1], bedAt(-s), 12 + 4 * Math.min(1, s / 1500), M(P[i][0], P[i][1]) - bedAt(-s)]);
    }
    const a = Q[0], b = Q[1], f = 90 / Math.hypot(b[0] - a[0], b[1] - a[1]);
    Q[0] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, bedAt(-90), 12, a[4]];
    make(Q);
    const E = [[5300, 2950], [4800, 2700], [4250, 2780], [3700, 2560], [3200, 2600], [2900, 2470], [2650, 2450]].map(([x, z]) => [x + HOME, z + HOME]);
    const Ms = E.map(([x, z]) => M(x, z)); let L = 0; const S = [0]; for (let i = 1; i < E.length; i++) S.push(L += Math.hypot(E[i][0] - E[i - 1][0], E[i][1] - E[i - 1][1]));
    const top = Ms[0] - 3, end = 12.6;
    make(E.map(([x, z], i) => { const B = end + (top - end) * Math.pow(1 - S[i] / L, 1.6); return [x, z, B, 10 + 4 * S[i] / L, Ms[i] - B]; }));
  }

  // 2. walked lines: from heads on the plateau, on the ranges' flanks and here and there on the lowland, each going
  // down the land with a swing of its own, until it reaches a playa, the erg, or a line before it
  const heads = [];
  const sp = 1250;
  for (let gj = 0; gj * sp < W; gj++) for (let gi = 0; gi * sp < W; gi++) {
    const r = k => rand2(gi, gj, sd + 500 + k * 7919);
    const x = (gi + 0.15 + 0.7 * r(0)) * sp, z = (gj + 0.15 + 0.7 * r(1)) * sp;
    const dc = Math.hypot(x - C, z - C);
    const ev = edgeV(x, z, sd);
    if ((ev > -0.25 && (ev < 0.08 || ev > 0.55)) || dc < 2900 || ergW(x, z, sd) > 0.25) continue;
    const p = plateauP(x, z, sd), rg = rangeH(x, z, sd);
    const ok = (p > 0.03 && p < 0.65) || rg > 60 || ev > 0 || (p < -0.05 && r(3) < 0.2);
    if (!ok || r(2) > 0.85) continue;
    heads.push([x, z, M(x, z), gi * 977 + gj, ev]);
  }
  heads.sort((a, b) => b[2] - a[2]);
  for (const [hx, hz, hm, id, ev0] of heads) {
    if (near(hx, hz, 250) !== null) continue;
    let x = hx, z = hz, m = hm, dx = 0, dz = 0, lo = hm, end = null, endB = 0;
    const P = [[x, z, m]], STEP = 50, onTop = plateauP(hx, hz, sd) > 0.03;
    for (let k = 0; k < 240; k++) {
      const e = 30, gx = (M(x + e, z) - m) / e, gz = (M(x, z + e) - m) / e, gl = Math.hypot(gx, gz);
      let ux = gl > 1e-5 ? -gx / gl : dx, uz = gl > 1e-5 ? -gz / gl : dz;
      if (onTop) {        // (on the plateau's nearly level top, a leaning outward: its canyons run off its edges)
        const rx = x - C, rz = z - C, rl = Math.hypot(rx, rz) || 1, b = 0.6 * SM(6500, 4500, rl);
        ux += b * rx / rl; uz += b * rz / rl; const l2 = Math.hypot(ux, uz) || 1; ux /= l2; uz /= l2;
      }
      if (k === 0) { if (gl <= 1e-5) { const a = rand2(id, 7, sd) * 6.283; ux = Math.cos(a); uz = Math.sin(a); } dx = ux; dz = uz; }
      // (a swing of its own, and the way it was going: it does not follow every wrinkle, nor turn on the spot)
      const sw = 0.35 * noise2(k * STEP / 900, id * 1.37, sd + 77), cs = Math.cos(sw), sn = Math.sin(sw);
      let nx = 0.6 * dx + 0.4 * (ux * cs - uz * sn), nz = 0.6 * dz + 0.4 * (ux * sn + uz * cs);
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const turn = Math.atan2(dx * nz - dz * nx, dx * nx + dz * nz);
      if (Math.abs(turn) > 0.2) { const tt = Math.sign(turn) * 0.2, c2 = Math.cos(tt), s2 = Math.sin(tt); nx = dx * c2 - dz * s2; nz = dx * s2 + dz * c2; }
      dx = nx; dz = nz;
      x += dx * STEP; z += dz * STEP; m = M(x, z);
      P.push([x, z, m]);
      // where it ends
      let pl = null;
      for (const b of PLAYAS) { const ax = x - b.x, az = z - b.z, u = (ax * b.c + az * b.s) / b.a, w = (-ax * b.s + az * b.c) / b.b; if (Math.sqrt(u * u + w * w) + playaO(x, z, sd) < 0.9) pl = b; }
      if (pl) { end = 'playa'; endB = pl.level + 0.05; break; }
      const j = k > 3 ? near(x, z, 45) : null;
      if (j !== null) { end = 'join'; endB = j + 0.4; break; }
      if (ergW(x, z, sd) > 0.4 || edgeV(x, z, sd) > Math.max(-0.15, ev0 + 0.03) || Math.hypot(x - C, z - C) < 2300) { end = 'out'; break; }
      if (m > lo + 7) { end = 'up'; break; }
      let back = false;        // (nor does it come round onto itself)
      for (let q = 0; q < P.length - 8 && !back; q++) { const ex = P[q][0] - x, ez = P[q][1] - z; back = ex * ex + ez * ez < 110 * 110; }
      if (back) { end = 'up'; break; }
      lo = Math.min(lo, m);
    }
    if (end === 'up' || end === null) {       // (back to its lowest point)
      let best = 0; for (let k = 1; k < P.length; k++) if (P[k][2] < P[best][2]) best = k;
      P.length = best + 1; end = 'out';
    }
    if (P.length < 14) continue;
    // the bed: from just under the land at the head, concave down to where it ends, and always under the land
    const n = P.length, Ltot = (n - 1) * STEP, top = P[0][2] - 2.5;
    const E = end === 'out' ? P[n - 1][2] - 1.5 : endB;
    const Q = [];
    let run = 1e9;
    // the swing of its bends: wide on the open lowland, tighter where it is cut deep
    const A = 30 + 40 * rand2(id, 3, sd), lam = 480 + 360 * rand2(id, 4, sd), ph = rand2(id, 5, sd) * 6.283;
    for (let k = 0; k < n; k++) {
      const s = k * STEP, prof = E + (top - E) * Math.pow(1 - s / Ltot, 1.7);
      const dep = end === 'out' ? 0.4 + 3.1 * SM(Ltot, Ltot - 450, s) : 3.5;
      run = Math.min(run, P[k][2] - dep);
      const B = Math.max(E, Math.min(prof, run));
      const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1;
      const deep = P[k][2] - B, amp = A * SM(0, 300, s) * SM(Ltot, Ltot - 260, s) * (0.6 + 0.4 * SM(60, 0, deep)) * (0.6 + 0.8 * Math.max(0, noise2(s / 1500, id * 0.71, sd + 78) + 0.3));
      const off = amp * Math.sin(6.283 * s / lam + ph);
      Q.push([P[k][0] - tz / tl * off, P[k][1] + tx / tl * off, B, 6 + 16 * SM(0, 6500, s), deep]);
    }
    make(Q);
  }
  NET = { seed, lines };
  return NET;
}

// The drainage over a view: on a 6 m lattice (the view's cells if coarser), each node's distance to the line whose
// cut lies lowest there, that line's bed level and half-width. Nodes no line reaches are marked far (1e4).
export function drainGrid(v, seed) {
  const net = network(seed), g = new Grid(v, 6, 3, () => {});
  const { a, ni, nj, gi0, gj0, st } = g, best = new Float32Array(ni * nj).fill(1e9);
  for (let k = 0; k < ni * nj; k++) a[k * 3] = 1e4;
  const xa = gi0 * st, za = gj0 * st, xb = (gi0 + ni - 1) * st, zb = (gj0 + nj - 1) * st;
  for (const ln of net.lines) {
    const b = ln.box; if (b[2] < xa || b[0] > xb || b[3] < za || b[1] > zb) continue;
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
          let t = (x * ux + z * uz) / ul; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - ux * t, ez = z - uz * t, d = Math.sqrt(ex * ex + ez * ez);
          if (d > R) continue;
          const B = B0 + (B1 - B0) * t, hw = h0 + (h1 - h0) * t, key = B + SIDE * (d > hw ? d - hw : 0), q = j * ni + i;
          if (key < best[q]) { best[q] = key; a[q * 3] = d; a[q * 3 + 1] = B; a[q * 3 + 2] = hw; }
        }
      }
    }
  }
  return g;
}

// What a wadi or canyon cuts the land down to at distance d from its line (bed level B, half-width hw): a flat bed,
// banks, then walls climbing at SIDE in steps of rock 20 m high.
export function cutAt(d, B, hw) {
  const e = d - hw;
  if (e <= 0) return B;
  if (e < BANK) { const t = e / BANK; return B + BANKH * t * t * (3 - 2 * t); }
  const up = SIDE * (e - BANK) / 20, f = Math.floor(up), r = up - f;
  let u = (r - 0.3) / 0.32; u = u < 0 ? 0 : u > 1 ? 1 : u;
  return B + BANKH + 20 * (f + u * u * (3 - 2 * u) * 0.9 + r * 0.1);
}

// The lattice of the world's shape over a view (12 m, or the view's cells if coarser):
//   0 lowland, 1 plateau (> 0 on it), 2 its top, 3 mesas (> 0 on one), 4 their height, 5 ranges' height, 6 erg 0..1,
//   7 the erg's dunes' swing (m), 8 their height, 9 star dunes' height, 10 the edge's rock, 11 the edge's sand,
//   12..14 noise of 300, 45 and 72 m, 15 broad swathes (long along the wind), 16 the playas' outlines (playaO),
//   17 how much a playa's floor it is (dunes keep off), 18 and 19 the edge's steps (w and A of edgeParts; 10 is B)
export const WCH = 20;
function playaIn(x, z, po) {
  let m = 0;
  for (let q = 0; q < PLAYAS.length; q++) {
    const b = PLAYAS[q], dx = x - b.x, dz = z - b.z, u = (dx * b.c + dz * b.s) / b.a, w = (-dx * b.s + dz * b.c) / b.b;
    const e = u * u + w * w; if (e < 2.6) m = Math.max(m, SM(1.45, 1.0, Math.sqrt(e) + po));
  }
  return m;
}
const WL = Math.hypot(6, 1.7), WX = 6 / WL, WZ = 1.7 / WL;     // (the wind's way, as the place's meta has it)
const LA = Math.atan2(1.7, 6) - 0.7, LX = Math.cos(LA), LZ = Math.sin(LA);      // (the long dunes' trend)
export function worldGrid(v, seed, coarse) {
  const sd = seed + 1000;
  const S = starsIn(v.x0, v.z0, v.x0 + v.n * v.cell, v.z0 + v.n * v.cell, sd);
  return new Grid(v, coarse ? 2 * v.cell : 12, WCH, (x, z, o) => {
    const re = rangeE(x, z, sd), po = playaO(x, z, sd), L = lowland(x, z, sd, re, po);
    o[0] = L;
    const p = plateauP(x, z, sd); o[1] = p;
    o[2] = p > -0.1 ? plateauTop(x, z, p, seed, sd) : L;
    const q = mesaQ(x, z, sd); o[3] = q;
    o[4] = q > -0.1 ? mesaH(x, z, sd) : 0;
    o[5] = rangeH(x, z, sd, re);
    const e = ergW(x, z, sd); o[6] = e;
    if (e > 0) {
      o[7] = 650 * fbm(x / 5200, z / 5200, 2, sd + 42) + 90 * fbm(x / 1400, z / 1400, 2, sd + 43);
      o[8] = 55 + 85 * SM(-0.35, 0.45, fbm(x / 3600, z / 3600, 2, sd + 41));
      o[9] = starH(S, x, z);
    } else { o[7] = 0; o[8] = 0; o[9] = 0; }
    const ev = edgeV(x, z, sd);
    if (ev > -0.1) {
      const s = edgeSandy(e), k = 1 - s, ep = edgeParts(x, z, ev, sd);
      o[18] = ep[0]; o[19] = k * ep[1]; o[10] = k * ep[2]; o[11] = s > 0 ? s * edgeSand(x, z, ev, sd) : 0;
    } else { o[10] = 0; o[11] = 0; o[18] = 0; o[19] = 0; }
    o[12] = fbm(x / 300, z / 300, 2, sd + 60);
    o[13] = fbm(x / 45, z / 45, 2, sd + 61);
    o[14] = fbm(x / 72, z / 72, 2, sd + 62);
    const u = x * WX + z * WZ, c = -x * WZ + z * WX;
    o[15] = fbm(u / 4800, c / 1500, 3, sd + 63);
    o[16] = po;
    o[17] = e > 0.05 ? playaIn(x, z, po) : 0;
  });
}

// One cell of the world at x, z (q: its index in the row buffer r, WCH numbers a cell) into o (slots as in
// desert-home.js; o[18], o[19] carry how flat the ground is and where sand drifts at a cliff's foot from the first
// part to the second). wx, wz: the wind's way. (In two parts, each small enough that the engine folds the little
// functions it calls into it.)
export function worldCell(r, q, x, z, wx, wz, sd, fine, o) {
  worldLand(r, q * WCH, x, z, sd, fine, o);
  worldSand(r, q * WCH, x, z, wx, wz, sd, fine, o);
}
function worldLand(r, a, x, z, sd, fine, o) {
  const L = r[a], p = r[a + 1], Ptop = r[a + 2], mq = r[a + 3], Hm = r[a + 4], R = r[a + 5], Eg = r[a + 6], nA = r[a + 12], nS = r[a + 15];
  const det = fine ? noise2(x / 41, z / 41, sd + 70) : 0;
  let h = L + det * 0.6 * (1 - Eg), rock = 0, gravel = 0.3 + 0.4 * SM(0.25, -0.25, nS) + 0.15 * nA, flat = 1, foot = 0;
  // the plateau and its escarpment, in three steps of cliff and ledge over a slope of fallen rock; its top bare rock
  // near the home basin, further out with patches of gravel
  if (p > -0.08 && Ptop > L) {
    const w = SM(0, 0.08, p + det * 0.008), t = terrace(w, 3);
    h += (Ptop - L) * (t * 0.92 + 0.08 * SM(-0.06, 0.01, p));
    const face = riser(w, 3), on = SM(0.0, 0.1, w);
    const dx = x - C, dz = z - C, far = SM(1900, 3300, Math.sqrt(dx * dx + dz * dz)), patch = SM(0.05, 0.45, nA) * far * (1 - face);
    rock = Math.max(on * (1 - 0.25 * patch), SM(-0.06, 0.0, p) * 0.5); gravel = gravel * (1 - on) + on * (0.25 * far + 0.6 * patch);
    // (tongues of sand trailing down wind across the rock, kilometres long: sheets lie where the rock is bared less)
    const streak = on * (1 - face) * far * SM(0.04, 0.34, nS + 0.3 * nA + 0.15 * det);
    rock *= 1 - 0.85 * streak; gravel *= 1 - 0.6 * streak;
    foot = SM(-0.07, -0.01, p) * SM(0.12, 0.0, w);
    flat = 1 - face;
  }
  // mesas and buttes, likewise
  if (mq > -0.06 && Hm > 0) {
    const w = SM(0, 0.07, mq + det * 0.01), t = terrace(w, 2) * 0.9 + 0.1 * SM(-0.05, 0.01, mq);
    if (t > 0) { const face = riser(w, 2), on = SM(0.0, 0.12, w); h += Hm * t; rock = Math.max(rock, on, SM(-0.05, 0.0, mq) * 0.5); flat = Math.min(flat, 1 - face); foot = Math.max(foot, SM(-0.06, -0.01, mq) * SM(0.12, 0.0, w)); }
  }
  // the ranges, and the gravel fans at their feet
  if (R > 0.5) {
    h += R + det * 3 * SM(5, 80, R);
    const on = SM(10, 45, R); rock = Math.max(rock, on); gravel = Math.max(gravel * (1 - on), SM(0, 4, R) * (1 - on) * 0.8); flat = Math.min(flat, 1 - on);
  }
  // the edge of the world
  const eA = r[a + 19], eR = eA > 0 ? eA * terrace(r[a + 18], 3) + r[a + 10] : r[a + 10];
  if (eR > 0.5) { const top = L + eR + det * 4 * SM(10, 100, eR); if (top > h) { const on = SM(2, 25, top - h); h = top; rock = Math.max(rock, on); flat = Math.min(flat, 1 - on); } }
  o[0] = h; o[2] = rock; o[3] = gravel; o[18] = flat; o[19] = foot;
}
function worldSand(r, a, x, z, wx, wz, sd, fine, o) {
  const L = r[a], Eg = r[a + 6], nA = r[a + 12], nB = r[a + 13], nT = r[a + 14], nS = r[a + 15], nP = r[a + 16] * 0.65, flat = o[18], foot = o[19];
  let h = o[0], rock = o[2], gravel = o[3], sand = 0, mud = 0;
  // (in the erg the world's edge is the erg piled up against it into mountains of sand: its floor rises, the dunes
  // on it grow)
  const eS = r[a + 11];
  if (eS > 0.5 && L + eS > h) { const s = SM(0, 25, L + eS - h); h = L + eS; rock *= 1 - s; gravel *= 1 - s; }
  // ---- the erg's dunes (their bodies are firm sand, the ground; a loose cover of some metres lies on them)
  if (Eg > 0.01) {
    const u = x * wx + z * wz, c = -x * wz + z * wx;
    const warp = r[a + 7], Ad = r[a + 8] * Eg, star = r[a + 9] * Eg;
    // long dunes, 1300 m apart, their crests swinging and sharp, dying out and starting again, with flat corridors
    // between them. (They trend a little north of the wind, as long dunes do where it swings between two quarters.)
    const lu = x * LX + z * LZ, lc = -x * LZ + z * LX;
    const phi = (lc + warp + 70 * Math.sin(lu / 640 + warp / 290)) / 1300, k = Math.floor(phi), t = phi - k;
    const tc = 0.5 + 0.13 * Math.sin(lu / 430 + k * 2.1);
    const tri = t < tc ? t / tc : (1 - t) / (1 - tc), body = tri > 0.32 ? (tri - 0.32) / 0.68 : 0;
    const life = SM(-0.45, 0.25, noise2(lu / 2600 + k * 7.31, k * 3.17, sd + 71));
    let D = Ad * (1 + 0.4 * SM(10, 200, eS)) * Math.pow(body, 1.35) * (0.3 + 0.7 * life);
    // in the south, great crescent ridges across the wind instead
    const south = SM(14600, 17000, z);
    if (south > 0) {
      const ph3 = (u + 160 * Math.sin(c / 720 + nP * 2) + warp * 0.4) / 640, k3 = Math.floor(ph3), s3 = ph3 - k3;
      const seg = SM(-0.35, 0.2, noise2(c / 1500 + k3 * 3.7, k3 * 1.91, sd + 72));     // (each ridge in lengths, en echelon)
      const T3 = (s3 < 0.72 ? Math.pow(s3 / 0.72, 1.3) : (1 - s3) / 0.28) * (28 + 30 * SM(-0.3, 0.4, nP)) * (0.3 + 0.7 * seg) * Eg;
      D = D * (1 - south) + T3 * south;
    }
    // star dunes rise over them
    if (star > 0) D = star + D * (1 - SM(0, 40, star) * 0.8);
    // smaller dunes across the wind on their flanks and between them (too fine to see from far off)
    let small = 0;
    if (fine) {
      const ph2 = (u + 25 * Math.sin(c / 170) + 60 * nA + warp * 0.3) / 110, s2 = ph2 - Math.floor(ph2);
      small = (s2 < 0.74 ? s2 / 0.74 : (1 - s2) / 0.26) * (1 + 3 * body) * SM(-0.1, 0.25, nA) * Eg * (1 - SM(20, 60, star));
    }
    const low = Eg * (1 - SM(0.3, 0.9, rock)) * (1 - r[a + 17]);
    h += D * low;
    sand = (1.5 + 0.045 * D + small) * low;
    // salt flats in some of the corridors between the long dunes
    mud = SM(0.36, 0.26, tri) * SM(0.1, 0.3, nP) * SM(0.4, 0.8, Eg) * (1 - south) * SM(20, 5, star);
    sand *= 1 - mud * 0.9;
    rock *= 1 - SM(0.3, 0.8, Eg) * SM(4, 20, D * low);
    gravel *= 1 - Eg;
  }
  // sheets of sand on the lowland in broad swathes (thin between them, where the gravel shows), more toward the erg;
  // drifts at the foot of cliffs
  const keep = 1 - SM(0.35, 0.75, rock);
  const sheet = keep * (0.1 + 0.12 * SM(-0.1, 0.4, nA) + 1.3 * SM(0.02, 0.4, nS + 0.08 * nA)) * (1 + 1.5 * SM(-0.3, 0.3, Eg - 0.2)) * (1 - mud);
  if (sheet > sand) sand = sheet;
  sand += foot * 1.8 * keep;
  gravel *= 1 - SM(0.3, 1.2, sand);
  // ---- plants: tufts of grass on the open lowland, aloes on stony ground, thorn trees here and there
  const tufts = SM(0.26, 0.42, nB) * SM(1.2, 0.35, sand) * keep * flat * 0.24 * (1 - Eg);
  const aloe = SM(0.2, 0.42, -nB) * Math.min(1, SM(0.05, 0.3, rock) * SM(0.7, 0.35, rock) + gravel * 0.35) * (1 - Eg) * 0.8;
  const thorn = SM(0.32, 0.5, nT) * SM(1.0, 0.4, sand) * keep * flat * 0.18 * (1 - SM(0.2, 0.5, Eg)) * SM(85, 60, h - L);
  o[0] = h; o[1] = sand; o[2] = rock; o[3] = gravel; o[4] = mud; o[5] = 0; o[6] = 0;
  o[7] = 0; o[8] = 0; o[9] = 0; o[10] = thorn; o[11] = aloe; o[12] = 0;
  o[13] = Math.max(tufts, aloe * 0.3) * (1 - SM(0.3, 0.6, rock)); o[14] = tufts; o[15] = 0; o[16] = 0; o[17] = keep;
}
