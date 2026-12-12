// The dune desert: a world 21.5 km across with the old hand-made map, a basin 2.4 km across ringed by sandstone
// cliffs, at its middle (desert-home.js), and round it a rocky plateau cut by canyons, a great erg of mega-dunes,
// playas, mesas and buttes, rocky ranges, oases, and an escarpment at the world's edge (desert-world.js).
// generate(view, ...) builds any part of it (see region.js): the same spot comes out the same in every view.
//   1. lattices anchored to the world (the land's shape, the home rule's noise, the drainage network's lines)
//   2. every cell: the home rule near the old map, the world's rule beyond, blended over a few hundred metres
//      outside the old map's edge; then the wadis and canyons cut, the playas laid flat, the oases hollowed
//   3. (fine views) the sand settled, the plants placed
// Heights are metres: playas at 12 to 44 m, the plateau 110 to 160, the erg's floor 35 to 60 with dunes to about
// 230 on it, the ranges and the jebel to about 540, and the escarpment at the world's edge to about 700.
import { WORLD, HOME } from '../region.js';
import { settle } from '../settle.js';
import { scatterFast } from './desert-kit.js';
import { homeRange, homeSetup, homeRow, homeCell, NO, POOL, OASIS, SIZE } from './desert-home.js';
import { worldGrid, worldCell, drainGrid, cutAt, macro, PLAYAS, OASES, WCH } from './desert-world.js';
export { WADI } from './desert-home.js';

export const meta = {
  id: 'desert', name: 'Dune desert', size: 3072, n: 1024, seaLevel: -500,
  world: WORLD, home: [HOME, HOME],
  start: [734, 2236], startYaw: 0.82,          // on the rock above the oasis (from the home corner)
  wind: [6.0, 1.7],           // prevailing wind, m/s (x, z): from the west-north-west. Under what lifts sand on the flat
                              // (7 m/s) but for the strongest gusts, so that it streams off the windward slopes and crests,
                              // where the air speeds up, while the plain between lies still
  airTemp: 33, snowLine: 6000,
  look: 'desert', devils: true,
  // late afternoon: a low sun in the west-north-west, so the slip faces stand in shade
  sky: { sunDir: [-0.80, 0.36, -0.30], sunColor: [1.0, 0.80, 0.56, 2.30], skyTop: [0.08, 0.24, 0.60], skyMid: [0.52, 0.66, 0.78], skyHorizon: [0.94, 0.64, 0.38], fog: [0.88, 0.64, 0.42, 0.00015], hazeHeight: 420, hazeFloor: 18, farHaze: 13000, exposure: 0.41, leaf: [0.11, 0.16, 0.05, 0.22] },     // leaf: torn palm fronds are green, a few straw
  weather: { cloudiness: 0.16, humidity: 0.30, gust: 0.3, shed: 0 },      // shed: how readily crowns drop leaves in a calm (palms do not)
  // none grow here by themselves; these are what the bloom power brings up: a desert after rain (poppy orange,
  // sand verbena purple, desert marigold yellow), and bunch grass, dry and pale
  flowers: { colors: [[0.86, 0.44, 0.08], [0.54, 0.25, 0.68], [0.88, 0.72, 0.14]], centre: [0.34, 0.21, 0.05], stem: [0.18, 0.23, 0.10], cup: 0.35, head: 0.10, height: 0.40 },
  grass: { green: [0.17, 0.20, 0.085], dry: [0.48, 0.40, 0.22] },
  poolLevel: POOL,
};

const SM = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
// the oases beyond the home basin: the level each is laid out at (from the land's shape there), worked out once
let OAS = null;
// (each drawn out along a way of its own, as a grove spreads along a shallow valley: ca, sa)
const oases = seed => OAS && OAS.seed === seed ? OAS.list : (OAS = { seed, list: OASES.map(([x, z], q) => { const lo = macro(x, z, seed, seed + 1000), a = 6.283 * ((Math.sin(q * 12.9898 + seed * 0.37) * 43758.5453) % 1); return { x, z, lo, pool: lo - 1.3, ca: Math.cos(a), sa: Math.sin(a) }; }) }).list;

// A lone spike (a cell more than 1.5 m above all four of its neighbours: where a canyon's stepped wall crosses a
// cliff, or at the peak of a dune whose sides meet sharply across the cells) is taken down to a metre above the
// highest of them, the loose sand first: a rule of each cell and its neighbours alone.
function trim(n, ground, layers) {
  const T = new Float32Array(n * n); for (let k = 0; k < n * n; k++) T[k] = ground[k] + layers[k * 4];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, m = Math.max(T[k - 1], T[k + 1], T[k - n], T[k + n]), ex = T[k] - m - 1;
    if (ex > 0.2) { const s = Math.min(layers[k * 4], ex); layers[k * 4] -= s; ground[k] -= ex - s; }
  }
}

export function generate(v, seed, progress, info) {
  const n = v.n, cell = v.cell, N = n * n, coarse = !!(info && info.coarse), fine = !coarse;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(N * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(N * 4);        // for the picture: rock, gravel, cracked mud, how green
  const veg = fine ? new Uint8Array(N * 7) : null;   // palms, scrub, grass, desert acacia(thorn), aloes, reeds, leaning oasis palms
  const damp = new Uint8Array(N);             // the water table: the least wetness each cell keeps (0..255 = 0..1)
  const bed01 = new Uint8Array(N);            // the home wadi's bed (1) and the playa it runs out onto (2)
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;
  const sd = seed + 1000;

  // ---- 1. the lattices
  const hr = homeRange(v), HS = hr ? homeSetup(v, seed, hr) : null;
  const WG = worldGrid(v, seed, coarse), rowW = new Float32Array(n * WCH);
  const DG = drainGrid(v, seed), rowD = new Float32Array(n * 3);
  const OA = oases(seed).filter(o => o.x > v.x0 - 1000 && o.z > v.z0 - 1000 && o.x < v.x0 + n * cell + 1000 && o.z < v.z0 + n * cell + 1000);
  const x1 = v.x0 + n * cell, z1 = v.z0 + n * cell;
  const PL = PLAYAS.filter(b => { const R = Math.max(b.a, b.b) * 1.45; return b.x + R > v.x0 && b.x - R < x1 && b.z + R > v.z0 && b.z - R < z1; });
  const oh = new Float64Array(NO), ow = new Float64Array(NO);
  const hc = HOME + SIZE / 2;

  // ---- 2. every cell
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    const z = v.z0 + (j + 0.5) * cell;
    DG.row(j, rowD);
    const homeRowOn = HS && j >= hr.j0 && j < hr.j1;
    if (homeRowOn) homeRow(HS, j);
    // (the world's rule is not needed well inside the old map, where the home rule has it all)
    if (z > HOME - 20 && z < HOME + SIZE + 20) {
      const ia = Math.max(0, Math.min(n, Math.ceil((HOME - 20 - v.x0) / cell - 0.5))), ib = Math.max(ia, Math.min(n, Math.ceil((HOME + SIZE + 20 - v.x0) / cell - 0.5)));
      WG.row(j, rowW, 0, ia); WG.row(j, rowW, ib, n);
    } else WG.row(j, rowW);
    for (let i = 0; i < n; i++) {
      const x = v.x0 + (i + 0.5) * cell, k = j * n + i;
      // how much of the home rule: all of it in the old map and up to about 90 m beyond, none 380 m out
      let wH = 0;
      if (homeRowOn && i >= hr.i0 && i < hr.i1) {
        const ax = Math.abs(x - hc) - SIZE / 2, az = Math.abs(z - hc) - SIZE / 2;
        const out = ax > 0 || az > 0 ? Math.sqrt((ax > 0 ? ax * ax : 0) + (az > 0 ? az * az : 0)) : Math.max(ax, az);
        wH = out < 0 ? 1 : SM(380, 90, out + 50 * HS.rs[(i - hr.i0) * 12 + 1]);
      }
      let o;
      if (wH > 0) homeCell(HS, i - hr.i0, x, z, wx, wz, oh);
      if (wH < 1) worldCell(rowW, i, x, z, wx, wz, sd, fine, ow);
      if (wH >= 1) o = oh; else if (wH <= 0) o = ow;
      else { for (let s = 0; s < NO; s++) ow[s] = oh[s] * wH + ow[s] * (1 - wH); ow[16] = wH >= 0.5 ? oh[16] : 0; o = ow; }
      let h = o[0], sand = o[1], rock = o[2], gravel = o[3], mud = o[4], green = o[5], water = o[6];
      let palm = o[7], scrub = o[8], grass = o[9], thorn = o[10], aloe = o[11], reed = o[12], fuel = o[13], tufts = o[14], wet = o[15];
      bed01[k] = o[16];

      // ---- the wadis and canyons: cut through rock and sand alike down to their beds
      const dd = rowD[i * 3];
      if (dd < 1e3) {
        const B = rowD[i * 3 + 1], hw = rowD[i * 3 + 2], cut = cutAt(dd, B, hw), top = h + sand;
        const inc = h - B;          // (how deep the land round it stands over the bed: shallow wadis on open ground grow scrub)
        if (cut < top) {
          if (cut < h) { h = cut; sand = 0; } else sand = cut - h;
          const inBed = SM(hw + 4, hw - 2, dd), wallUp = cut - B - 2.6;
          gravel = Math.max(gravel * (1 - inBed), inBed * 0.9, SM(hw + 12, hw, dd) * 0.6);
          rock = Math.max(rock * (1 - inBed), SM(2, 10, wallUp) * (1 - inBed));
          mud *= 1 - inBed; tufts *= 1 - inBed; aloe *= 1 - inBed * 0.7; thorn *= 1 - inBed;
        }
        // (in the coarse whole too: from the air a wadi is a pale line of gravel between dotted lines of thorn trees)
        if (wH < 1) {
          const lowW = SM(35, 8, inc) * (1 - wH);
          const nB = rowW[i * WCH + 13], nT = rowW[i * WCH + 14];
          scrub = Math.max(scrub, SM(hw - 3, hw + 5, dd) * SM(hw + 50, hw + 14, dd) * SM(-0.05, 0.3, nB + 0.1) * lowW * 0.6);
          thorn = Math.max(thorn, SM(hw + 150, hw + 40, dd) * SM(hw + 4, hw + 22, dd) * SM(0.0, 0.3, nT + 0.12) * lowW * 0.6 * SM(1.6, 0.6, sand));
          fuel = Math.max(fuel, scrub);
        }
      }

      // ---- the playas: dead flat pans of cracked mud, some with a shallow lake
      for (let q = 0; q < PL.length; q++) {
        const b = PL[q], ax = x - b.x, az = z - b.z;
        const R = (b.a > b.b ? b.a : b.b) * 1.45; if (ax > R || ax < -R || az > R || az < -R) continue;
        const u = (ax * b.c + az * b.s) / b.a, w = (-ax * b.s + az * b.c) / b.b, e = Math.sqrt(u * u + w * w) + rowW[i * WCH + 16] + rowW[i * WCH + 12] * 0.03;
        const pw = SM(1.0, 0.86, e) * SM(24, 8, h - b.level);     // (not up the cliffs that stand at some playas' rims)
        if (pw <= 0) continue;
        const lev = b.level - 0.45 * SM(1.0, 0.1, e);
        h = h * (1 - pw) + lev * pw; sand *= 1 - pw; rock *= 1 - pw; gravel *= 1 - pw; mud = Math.max(mud, pw);
        tufts *= 1 - pw; aloe *= 1 - pw; thorn *= 1 - pw; scrub *= 1 - pw; fuel *= 1 - pw;
        if (b.lake > 0) { const lk = b.level - 0.45 + b.lake; if (h < lk && pw > 0.98) water = lk - h; wet = Math.max(wet, water > 0 ? 1 : 0.7 * SM(0.6, 0.05, h - lk)); }
      }

      // ---- the oases out in the world: level ground with a hollow, a pool, palms, grass and reeds
      // (big enough to be seen from the air: a grove of palms some 800 m across in clumps, a green ring of grass round
      // it, thorn trees scattered beyond; the ground made level only where it lies near the oasis's own level, so that
      // a cliff or a dune near by is left standing)
      for (let q = 0; q < OA.length; q++) {
        const oa = OA[q], ax = x - oa.x, az = z - oa.z, d2 = ax * ax + az * az;
        if (d2 > 960 * 960) continue;
        const nB = rowW[i * WCH + 13], nT = rowW[i * WCH + 14], nA = rowW[i * WCH + 12];
        const ou = (ax * oa.ca + az * oa.sa) / 1.8, ow2 = (az * oa.ca - ax * oa.sa) / 0.85, odP = Math.sqrt(d2) + nB * 12;
        const od = Math.min(Math.sqrt(ou * ou + ow2 * ow2), Math.sqrt(d2) * 1.4) + nB * 12 + nA * 60, near = SM(30, 10, Math.abs(h - oa.lo)), oasis = SM(420, 190, od) * (1 - rock * 0.6) * Math.max(near, SM(260, 140, od));
        h = h * (1 - oasis) + oa.lo * oasis;
        h -= SM(150, 26, odP) * 4.6;
        h += SM(200, 160, odP) * SM(120, 160, odP) * 0.7;
        const open = oasis * near;
        sand *= (1 - SM(470, 280, od) * near) * (1 - SM(110, 60, odP) * 0.8);
        rock *= 1 - SM(300, 170, od) * near; gravel *= 1 - SM(300, 150, od) * near;
        const patch = nB, lush = SM(440, 200, od) * SM(70, 92, odP) * Math.max(open, SM(260, 160, od));
        // (grass the game draws clump by clump only near the pool, as the oasis was; further out green turf)
        grass = Math.max(grass, lush * (0.55 + 0.45 * SM(-0.3, 0.3, patch)) * SM(290, 210, odP));
        green = Math.max(green, lush * 0.8); fuel = Math.max(fuel, lush * 0.5);
        palm = Math.max(palm, SM(76, 96, odP) * SM(410, 220, od) * SM(-0.22, 0.14, nT + 0.08 + 0.15 * SM(320, 120, od)) * Math.max(open, SM(260, 160, od)));
        reed = Math.max(reed, SM(150, 124, odP) * SM(80, 100, odP) * (0.5 + 0.5 * SM(-0.3, 0.2, patch)));
        thorn = Math.max(thorn, SM(950, 560, od) * SM(300, 420, od) * 0.65 * SM(0.0, 0.34, nT + 0.12));
        green = Math.max(green, lush * (0.6 + 0.4 * SM(-0.2, 0.4, patch)) + palm * 0.5);
        fuel = Math.max(fuel, grass * 0.9, reed * 0.5);
        if (odP < 158 && h < oa.pool) water = oa.pool - h;
        wet = Math.max(wet, water > 0 ? 1 : 0.8 * SM(2.5, 0.3, h - oa.pool) * SM(320, 160, od));
      }

      ground[k] = h;
      layers[k * 4] = sand > 0 ? sand : 0; layers[k * 4 + 3] = water;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = water > 0 ? 0 : Math.min(1, fuel); soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(palm, thorn * 0.55));
      if (veg) {
        const dry = water > 0 || rock > 0.4 ? 0 : 255;
        const leanP = palm * SM(0.24, 0.72, Math.max(wet, reed * 0.9));
        veg[k * 7] = Math.round(Math.min(1, palm) * dry);
        veg[k * 7 + 1] = Math.round(Math.min(1, scrub * 1.4) * dry);
        veg[k * 7 + 2] = Math.round(Math.min(1, Math.max(grass * 0.9, tufts * 0.09)) * dry);
        veg[k * 7 + 3] = Math.round(Math.min(1, thorn) * dry);
        veg[k * 7 + 4] = Math.round(Math.min(1, aloe) * dry);
        veg[k * 7 + 5] = Math.round(255 * Math.min(1, reed) * (water > 0.45 || rock > 0.4 ? 0 : 1));
        veg[k * 7 + 6] = Math.round(Math.min(1, leanP * 1.15) * dry);
      }
      paint[k * 4] = Math.round(255 * Math.min(1, rock)); paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 2] = Math.round(255 * Math.min(1, mud)); paint[k * 4 + 3] = Math.round(255 * Math.min(1, green));
    }
  }
  // ---- 3. the sand comes to rest before the game opens: none stands steeper than it can (0.66 dry; a little under
  // that, so that a slip face does not start to run the moment the game opens), and none lies on rock too steep to
  // hold it. (A local rule: the margin round a window hides its edge.)
  if (fine) {
    trim(n, ground, layers);
    settle(n, cell, ground, layers, 0, 0.60);
    trim(n, ground, layers);
  }
  if (info) info.beds = { wadi: bed01 };
  // The springs: each wells up only while its pool stands below its level (the water table holds it there; boiled
  // or lifted away, a pool takes a couple of minutes to come back). The home oasis first.
  const sources = [];
  const spring = (x, z, level) => { if (x >= v.x0 && z >= v.z0 && x < x1 && z < z1) sources.push({ x: x - v.x0, z: z - v.z0, rate: 0.035, radius: 14, level }); };
  spring(HOME + OASIS[0], HOME + OASIS[1], POOL);
  for (const oa of OA) spring(oa.x, oa.z, oa.pool);
  // Plants, placed by ecological rule: dense Oasis Palm brotherhoods, sweeping Leaning Oasis Palms along pools,
  // gnarled multi-stem Desert Acacia families along wadis, plus Desert Scrub, Aloe, Reeds & Grass!
  const SC = [0.88, 0.96, 0.82, 1, 0.8, 0.85, 1], IX = [0, 6, 3, 1, 4, 5, 2];
  const plants = fine ? scatterFast(v, [
    { name: 'palm', spacing: 6.4, size: [0.68, 1.38], seed: seed + 101,
      siblings: { max: 1, radius: [2.8, 5.8], sizeScale: [0.58, 0.86], chance: 0.52 } },
    { name: 'leanpalm', spacing: 7.0, size: [0.76, 1.30], seed: seed + 115 },
    { name: 'thorn', spacing: 13.8, size: [0.72, 1.38], seed: seed + 107,
      siblings: { max: 2, radius: [3.8, 8.8], sizeScale: [0.46, 0.76], chance: 0.56 } },
    { name: 'scrub', spacing: 3.4, size: [0.7, 1.6], seed: seed + 103 },
    { name: 'aloe', spacing: 3.6, size: [0.7, 1.7], seed: seed + 109 },
    { name: 'reed', spacing: 1.25, size: [0.9, 1.7], seed: seed + 111 },
    { name: 'grass', spacing: 1.25, size: [0.75, 1.5], seed: seed + 105 },
  ], (q, k) => veg[k * 7 + IX[q]] / 255 * SC[q]) : null;
  return { ground, layers, soil, paint, sources, plants, damp };
}
