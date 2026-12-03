// The snow mountain's hand-made home map (the first map of the place, 3072 m across, now the middle of a world):
// a glacial valley that climbs from the south-west past a frozen lake behind a moraine to a cirque under the peak
// in the north-east. Everything here is worked out in the home map's own coordinates (metres from its north-west
// corner, which lies at HOME, HOME in the world), exactly as the map was first made, so that it comes out the same.
import { HOME } from '../region.js';
import { curve } from '../line.js';
import { noise2, fbm, ridged, smooth } from './snow-noise.js';

export const SIZE = 3072;
export const VALLEY = [[2420, 560], [2160, 800], [1900, 1080], [1660, 1340], [1500, 1560], [1340, 1790], [1150, 2060], [930, 2330], [700, 2600], [440, 2860], [150, 3110]];
export const LAKE = [1560, 1470], PEAK = [2620, 420];
export const LAKE_LEVEL = 121;
export const vs = curve(VALLEY), vlen = vs[vs.length - 1];
export const sLake = (() => { let best = 1e9, s = 0; for (let k = 0; k < vs.length; k += 3) { const d = Math.hypot(vs[k] - LAKE[0], vs[k + 1] - LAKE[1]); if (d < best) { best = d; s = vs[k + 2]; } } return s; })();
// the valley floor falls from the head to the mouth, with a level step where the lake lies
export function floorAt(s) {
  const head = 250 - (250 - 124) * smooth(0, sLake - 150, s);                      // down to the lake
  const below = 113 - (113 - 18) * smooth(sLake + 190, vlen - 250, s);             // from the moraine to the mouth
  return s < sLake + 150 ? head : below + (124 - 113) * (1 - smooth(sLake + 150, sLake + 230, s));
}
// the stream's bed starts below the moraine; it comes out of the ground where the floor is warm enough (55 m)
export const sBed = sLake + 160;
export const SPRING = (() => { for (let k = 0; k < vs.length; k += 3) if (vs[k + 2] > sBed && floorAt(vs[k + 2]) <= 55) return [vs[k], vs[k + 1], vs[k + 2]]; return [vs[vs.length - 3], vs[vs.length - 2], vlen]; })();

// How far a spot (home coordinates) is from the valley's line, and how far along it the nearest point is.
export function nearValley(x, z) {
  let best = 1e18, s = 0;
  for (let k = 0; k < vs.length; k += 3) { const dx = x - vs[k], dz = z - vs[k + 1], d = dx * dx + dz * dz; if (d < best) { best = d; s = vs[k + 2]; } }
  return [Math.sqrt(best), s];
}

// How much of the home map shows at a world spot: all of it inside, but for its last `BAND` metres, where it begins to
// give way to the world round it; outside, its ground carried on (the same valley walls and ridges) gives way to the
// world's over `OUT` metres more, so that the map's ridges run on into the range and the world's valleys climb to
// them. (At the valley's mouth the world's valley carries the map's on: there the map's ground, whose valley ends
// at the mouth, gives way within a few hundred metres.)
export const BAND = 300, OUT = 1000;
const MOUTH_H = VALLEY[VALLEY.length - 1];
export function homeWeight(x, z) {
  const dx = Math.max(HOME - x, x - HOME - SIZE), dz = Math.max(HOME - z, z - HOME - SIZE);
  if (dx >= OUT || dz >= OUT) return 0;
  const sd = dx <= 0 && dz <= 0 ? -Math.max(dx, dz) : -Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dz, 0) ** 2);     // (inside > 0)
  const w = smooth(-OUT, BAND, sd);
  if (w <= 0) return 0;
  const mx = x - HOME - MOUTH_H[0], mz = z - HOME - MOUTH_H[1], m2 = mx * mx + mz * mz;
  return m2 >= 450 * 450 ? w : w * smooth(100, 450, Math.sqrt(m2));
}

// The slow parts of the home map over the part of a view within OUT of it, on the lattice it was made on (12 m, in
// its own coordinates; blended between nodes as it was). Returns null if the view does not come that near.
export function homeFields(v, seed) {
  const x1 = v.x0 + v.n * v.cell, z1 = v.z0 + v.n * v.cell;
  if (x1 <= HOME - OUT || z1 <= HOME - OUT || v.x0 >= HOME + SIZE + OUT || v.z0 >= HOME + SIZE + OUT) return null;
  const st = Math.max(12, v.cell);
  const cl = q => Math.min(SIZE + OUT, Math.max(-OUT, q));
  const ax = cl(v.x0 - HOME), az = cl(v.z0 - HOME), bx = cl(x1 - HOME), bz = cl(z1 - HOME);
  const i0 = Math.floor(ax / st) - 1, j0 = Math.floor(az / st) - 1, ni = Math.ceil(bx / st) + 2 - i0, nj = Math.ceil(bz / st) + 2 - j0;
  const C = 6, a = new Float32Array(ni * nj * C);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const x = (i0 + i) * st, z = (j0 + j) * st, o = (j * ni + i) * C;
    const [d, s] = nearValley(x, z);
    a[o] = d; a[o + 1] = s;
    a[o + 2] = ridged(x / 900, z / 900, 5, seed + 3); a[o + 3] = fbm(x / 1100, z / 1100, 3, seed + 5); a[o + 4] = fbm(x / 300, z / 300, 3, seed + 7);
    a[o + 5] = fbm(x / 90, z / 90, 2, seed + 17);
  }
  // blended between nodes; x, z in home coordinates
  const get = (x, z, c) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx; fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * C + c, kx = k + C, kz = k + ni * C;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C] - a[kz] - a[kx] + a[k]) * u) * w;
  };
  // (every field at once into `out`, the very same numbers as get gives, for the ground's own use)
  const all = (x, z, out) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx; fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k0 = (j * ni + i) * C;
    for (let c = 0; c < C; c++) {
      const k = k0 + c, kx = k + C, kz = k + ni * C;
      out[c] = a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C] - a[kz] - a[kx] + a[k]) * u) * w;
    }
  };
  return { get, all };
}
const FV = new Float64Array(6);

// The home map's ground at a spot (home coordinates), as it was first made: the valley's floor, its walls, the
// horn over its head, rough ridges, hummocks, the moraine and the lake's basin. `F` from homeFields.
// fine = false leaves out the detail finer than about 30 m (for the coarse whole: it takes the 110 m noise only if
// given); n110, n34: the two finest noises at the spot if already worked out (fbm of x / 110, 4 octaves, seed + 9;
// of x / 34, 3 octaves, seed + 11).
export function homeGround(F, x, z, seed, fine = true, n110 = NaN, n34 = NaN) {
  F.all(x, z, FV);
  const d = FV[0], s0 = FV[1], n90 = FV[5];
  // (a glacial trough, not a canal. The noises here are all of 90 m or more, which the coarse whole's lattice carries
  // too; their spread is about +-0.27, hence the large factors.)
  // the valley is a trough: a nearly level floor, then walls that steepen and ease off toward the ridges; each wall
  // wanders on its own (a 300 m noise, read on each side) and the floor widens and narrows slowly (an 1100 m noise);
  // (142: the floor a little narrower on the whole than the canal's 150, so that about as many pines stand on it)
  const half = 142 + 60 * smooth(0, vlen * 0.5, s0) + FV[4] * 150 + FV[3] * 60;
  // (the floor's edge, never nearer the line than 45 m, and a soft start to the wall over 30 m either side of it,
  // moved in and out a little by the 90 m noise: the floor's edge, the forest's and the rock's are no longer one
  // ruled crease)
  const e = Math.max(45, half * 0.5 + 15 * n90), u = d - e;
  // (on the floor, away from the valley's line, the distance along it is shifted by the 90 m noise, so the floor's
  // steps and the moraine end on ragged lines, not straight cuts across the valley; within 30 m of the line, where the
  // stream, the spring and the start lie, nothing moves, and up the wall the shift fades out over 80 m, so the walls
  // are not tilted or the moraine's end made a steep face by it)
  const s = s0 + 110 * n90 * smooth(30, 90, d) * (1 - smooth(e + 15, e + 95, d));
  const fl = floorAt(s);
  const t = (u <= -15 ? 0 : u < 15 ? (u + 15) * (u + 15) / 60 : u) / 900;
  const wall = 300 * (1 - Math.exp(-t * 1.8)) + 60 * t;
  // the mountains themselves: ridges and a horn over the head of the valley
  const pk = Math.hypot(x - PEAK[0], z - PEAK[1]);
  const horn = 170 * Math.pow(Math.max(0, 1 - pk / 900), 1.6) + 60 * Math.max(0, 1 - pk / 260);
  const st = smooth(0.04, 0.5, t);
  let rough = (FV[2] * 330 + FV[3] * 90) * st;
  if (fine) {
    if (n110 !== n110) n110 = fbm(x / 110, z / 110, 4, seed + 9);
    if (n34 !== n34) n34 = fbm(x / 34, z / 34, 3, seed + 11);
    rough += n110 * 16 * smooth(0, 0.4, t) + n34 * 3.5 * smooth(0.02, 0.3, t);
  } else if (n110 === n110) rough += n110 * 16 * smooth(0, 0.4, t);       // (coarse: the 110 m noise if given)
  let h = fl + wall + horn * smooth(0.0, 0.5, t) + rough;
  // (the heights above the valley floor are eased off toward 700 m)
  if (h > fl) h = fl + 700 * (1 - Math.exp(-(h - fl) / 700));
  // the floor: hummocks, and the moraine that dams the lake
  if (fine && t < 0.2) h += fbm(x / 60, z / 60, 3, seed + 13) * 2.2 * (1 - smooth(0, 0.2, t));
  const mo = Math.abs(s - (sLake + 150));
  if (mo < 70 && t < 0.5) h += 11 * smooth(70, 0, mo) * (1 - smooth(0.0, 0.5, t)) * (1 - 0.75 * smooth(26, 8, d));     // (a notch where the outflow goes)
  // the lake's basin
  const lx = (x - LAKE[0]) * 0.8, lz = (z - LAKE[1]) * 1.15;
  if (t < 0.25 && lx * lx + lz * lz < 240 * 240) {
    const ld = Math.hypot(lx, lz) + fbm(x / 90, z / 90, 3, seed + 15) * 30;
    h -= smooth(175, 50, ld) * 7.5 * (1 - smooth(0.0, 0.25, t));
  }
  return h;
}

// Where the home map's lake lies (home coordinates; d, s from the fields): its ice to its level, from 0.4 m thick
// toward the moraine to 1.5 m at its head. Returns the ice's thickness (0: not the lake).
export function homeLakeIce(h, d, s) {
  if (h < LAKE_LEVEL && s > sLake - 330 && s < sLake + 112 && d < 330) {
    const depth = LAKE_LEVEL - h;
    return Math.min(depth, 0.4 + 1.1 * smooth(0.5, 3, depth) * smooth(sLake + 100, sLake - 100, s));
  }
  return 0;
}
