// The dune desert: a basin about 2.4 km across, ringed by sandstone cliffs.
//   north-west : a slot canyon through the cliffs; a dry riverbed (wadi) leaves it and winds south-east
//   south-east : the playa, a dead-flat pan of cracked mud at the lowest point, where the wadi ends
//   south-west : the oasis: a spring-fed pool in a hollow, palms, grass, and rock outcrops to its west
//   centre, east, north : the dune field, crests across the prevailing wind (which blows from the west-north-west),
//                 gentle windward sides and slip faces at the angle of repose; one great star dune as a landmark
//   north      : a mesa standing in the basin
// Heights are metres; the basin floor lies between 12 and 34 m, the cliff tops near 130 m.
import { fbm, noise2, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { curve, nearLine } from '../line.js';
import { settle, drain } from '../settle.js';

export const meta = {
  id: 'desert', name: 'Dune desert', size: 3072, n: 1024, seaLevel: -500,
  start: [734, 2236], startYaw: 0.82,          // on the rock above the oasis
  wind: [6.0, 1.7],           // prevailing wind, m/s (x, z): from the west-north-west. Under what lifts sand on the flat
                              // (7 m/s) but for the strongest gusts, so that it streams off the windward slopes and crests,
                              // where the air speeds up, while the plain between lies still
  airTemp: 33, snowLine: 6000,
  look: 'desert', devils: true,
  // late afternoon: a low sun in the west-north-west, so the slip faces stand in shade
  sky: { sunDir: [-0.80, 0.36, -0.30], sunColor: [1.0, 0.76, 0.50, 2.5], skyTop: [0.09, 0.26, 0.66], skyMid: [0.56, 0.70, 0.82], skyHorizon: [1.0, 0.66, 0.36], fog: [0.95, 0.66, 0.42, 0.00017], hazeHeight: 200, hazeFloor: 18, exposure: 0.44, leaf: [0.16, 0.24, 0.06, 0.22] },     // leaf: torn palm fronds are green, a few straw
  weather: { cloudiness: 0.16, humidity: 0.30, gust: 0.3, shed: 0 },      // shed: how readily crowns drop leaves in a calm (palms do not)
  // none grow here by themselves; these are what the bloom power brings up: a desert after rain (poppy orange,
  // sand verbena purple, desert marigold yellow), and bunch grass, dry and pale
  flowers: { colors: [[1.0, 0.52, 0.08], [0.62, 0.30, 0.78], [1.0, 0.86, 0.16]], centre: [0.42, 0.26, 0.06], stem: [0.30, 0.36, 0.16], cup: 0.35, head: 0.10, height: 0.40 },
  grass: { green: [0.30, 0.34, 0.12], dry: [0.70, 0.60, 0.34] },
};

export const WADI = [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
const OASIS = [900, 2080], PLAYA = [2350, 2440], STAR = [1960, 1240], MESA = [1560, 660];
const BUTTES = [[640, 1930, 58, 46], [548, 2046, 36, 30], [730, 2240, 46, 27], [2640, 1690, 64, 56], [1250, 1150, 34, 26]];   // x, z, radius, height

// Rock that rises in steps: w 0..1 from foot to top gives cliffs with ledges between them.
function terrace(w, steps) {
  const t = Math.min(0.9999, Math.max(0, w)) * steps, f = Math.floor(t), r = t - f;
  return (f + smooth(0.30, 0.62, r) * 0.9 + r * 0.1) / steps;
}

export function generate(v, seed, progress, info) {
  const n = v.n, size = v.n * v.cell;           // STOPGAP: still the old map, whatever the view (to be made a world)
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(n * n * 4);        // for the picture: rock, gravel, cracked mud, how green
  const veg = new Uint8Array(n * n * 6);          // how thickly plants stand: palms, scrub, grass, thorn trees, aloes, reeds
  const damp = new Uint8Array(n * n);             // the water table: the least wetness each cell keeps (0..255 = 0..1)
  const bed01 = new Uint8Array(n * n);            // the wadi's bed (1) and the playa it runs out onto (2)
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;

  // ---- the wadi: distance to it and distance along it, worked out on a coarse grid and blended between
  const ws = curve(WADI), wlen = ws[ws.length - 1];
  const cn = 257, cstep = size / (cn - 1), [wd, wa] = nearLine(ws, size, cn);
  // (beyond its head, toward the map's edge, the distance along it runs on below nought)
  const hx = ws[3] - ws[0], hz = ws[4] - ws[1], hl = Math.hypot(hx, hz), headX = hx / hl, headZ = hz / hl;
  const coarse = (a, x, z) => {
    const fx = Math.min(cn - 1.001, Math.max(0, x / cstep)), fz = Math.min(cn - 1.001, Math.max(0, z / cstep)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * cn + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + cn] - a[k] + (a[k + cn + 1] - a[k + cn] - a[k + 1] + a[k]) * u) * v;
  };
  // Noise that varies slowly is worked out on the same coarse grid (12 m) and blended between: five times faster.
  const slow = (scale, octaves, sd) => {
    const a = new Float32Array(cn * cn);
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) a[j * cn + i] = fbm(i * cstep / scale, j * cstep / scale, octaves, sd);
    return (x, z) => coarse(a, x, z);
  };
  const nFloor = slow(620, 4, seed), nRimA = slow(520, 3, seed + 11), nTop = slow(500, 3, seed + 19), nPlaya = slow(170, 3, seed + 47);
  const nErg = slow(760, 3, seed + 61), nWarp = slow(430, 3, seed + 63), nLife = slow(900, 2, seed + 69), nGully = slow(200, 2, seed + 15), nBend = slow(330, 2, seed + 77);
  const nThorn = slow(72, 2, seed + 87);       // where thorn trees stand
  const MOUTH = 400;                              // metres along the bed where the canyon opens into the basin
  // the bed falls all the way: down the slot canyon from the map's edge (about 65 m) to its mouth (33 m), then gently
  // across the basin to the playa (12.6 m)
  const fallBasin = 20.4 / (wlen - MOUTH);
  const bedAt = s => 33 - fallBasin * (s - MOUTH) + (s < MOUTH ? 24 * Math.pow((MOUTH - s) / MOUTH, 1.6) : 0);

  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const dx = (x - size / 2) / (size / 2), dz = (z - size / 2) / (size / 2);
      const dWadi = coarse(wd, x, z), s0 = coarse(wa, x, z);
      const sWadi = s0 < 30 ? Math.min(s0, (x - ws[0]) * headX + (z - ws[1]) * headZ) : s0;

      // ---- the basin floor: tilted toward the playa, gently rolling
      const tilt = ((x - 300) + (z - 600)) / 4300;
      let h = 33 - 19 * Math.min(1, Math.max(0, tilt)) + nFloor(x, z) * 9 + fbm(x / 140, z / 140, 3, seed + 3) * 1.6;
      let rock = 0, gravel = 0, mud = 0;
      // (the slot canyon's floor climbs toward the map's edge: the land round it is raised to it, cliffs and all)
      if (sWadi < MOUTH + 40 && dWadi < 230) h += smooth(230, 110, dWadi) * smooth(MOUTH + 40, MOUTH - 60, sWadi) * Math.max(0, bedAt(sWadi) + 1 - h);

      // ---- the cliffs all round: three bands of sandstone with ledges between, cut by gullies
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

      // ---- the mesa and the buttes standing in the basin
      {
        const mx = x - MESA[0], mz = z - MESA[1], md0 = Math.hypot(mx * 0.72, mz * 1.15);
        if (md0 < 230) {
          const w = smooth(175, 70, md0 + fbm(x / 110, z / 110, 3, seed + 23) * 34);
          if (w > 0) { h += terrace(w, 2) * 78 + w * 4; rock = Math.max(rock, smooth(0.03, 0.25, w)); }
        }
        for (const b of BUTTES) {
          const bd0 = Math.hypot(x - b[0], z - b[1]);
          if (bd0 > b[2] * 1.5) continue;
          const bw = smooth(b[2], b[2] * 0.3, bd0 + fbm(x / 40, z / 40, 3, seed + 29) * b[2] * 0.3);
          if (bw > 0) { h += terrace(bw, 2) * b[3] + bw * 3; rock = Math.max(rock, smooth(0.04, 0.3, bw)); }
        }
      }

      // ---- the oasis: level ground with a hollow in it
      const od0 = Math.hypot(x - OASIS[0], z - OASIS[1]), od = od0 < 420 ? od0 + fbm(x / 60, z / 60, 2, seed + 41) * 12 : od0;
      const oasis = smooth(340, 160, od);
      h = h * (1 - oasis * (1 - rock)) + 24.2 * oasis * (1 - rock);
      h -= smooth(96, 18, od) * 4.6;
      h += smooth(140, 104, od) * smooth(72, 104, od) * 0.7;

      // ---- the playa: dead flat, the lowest ground
      const pd = Math.hypot(x - PLAYA[0], (z - PLAYA[1]) * 1.25) + nPlaya(x, z) * 70;
      const playa = smooth(330, 215, pd);
      h = h * (1 - playa) + (12.5 - 0.5 * smooth(260, 0, pd)) * playa;
      mud = playa;

      // ---- the wadi: a flat gravel bed between cut banks, always going down (the banks are rough, the bed smooth)
      const hw = 15 + 9 * smooth(MOUTH, MOUTH + 600, sWadi) + noise2(sWadi / 90, 3.7, seed + 51) * 5;
      const bed = bedAt(sWadi);
      const inWadi = smooth(hw + 70, hw + 8, dWadi) * (1 - playa);
      const cut = bed + 3.3 * smooth(hw - 2, hw + 9, dWadi) + 0.25 * noise2(x / 14, z / 14, seed + 53) * smooth(hw - 2, hw + 4, dWadi);
      if (inWadi > 0) { const hc = Math.min(h, cut + (1 - inWadi) * 6); h = h * (1 - inWadi) + hc * inWadi; }
      const bedMask = smooth(hw + 6, hw - 4, dWadi) * (1 - playa);
      bed01[k] = playa >= 0.5 ? 2 : bedMask > 0.5 ? 1 : 0;
      gravel = Math.max(bedMask, smooth(0.0, 0.5, inWadi) * 0.45 * (1 - playa));
      rock *= 1 - bedMask;

      // ---- sand
      const flatRock = 1 - smooth(0.05, 0.5, rock);
      const keep = flatRock * (1 - playa) * (1 - smooth(hw + 90, hw + 20, dWadi)) * (1 - smooth(300, 185, od));
      // where the dunes stand high and where only a thin sheet of sand lies
      const erg = smooth(-0.13, 0.16, nErg(x, z) + 0.07) * keep * smooth(150, 420, edge);
      // crests bend into crescents: their line swings to and fro along its length
      const acr0 = -x * wz + z * wx;
      const warp = nWarp(x, z) * 210 + fbm(x / 120, z / 120, 2, seed + 65) * 24 + Math.sin(acr0 / 105 + nBend(x, z) * 7) * 26;
      const lambda = 178;
      const ph = (x * wx + z * wz + warp) / lambda, saw = ph - Math.floor(ph);
      const profile = saw < 0.75 ? Math.pow(saw / 0.75, 1.35) : (1 - saw) / 0.25;
      // crests rise and die out along their length
      const acr = acr0 / 300;
      const life = smooth(-0.35, 0.45, noise2(acr + Math.floor(ph) * 7.31, Math.floor(ph) * 3.17, seed + 67) + nLife(x, z) * 0.8);
      let sand = erg * (0.9 + profile * (4 + 17 * life));
      // smaller dunes riding on the big ones
      const ph2 = (x * wx + z * wz + warp * 0.6 + fbm(x / 70, z / 70, 2, seed + 71) * 16) / 46, saw2 = ph2 - Math.floor(ph2);
      sand += erg * (saw2 < 0.72 ? saw2 / 0.72 : (1 - saw2) / 0.28) * 1.5 * smooth(0.0, 0.5, profile) * (1 - smooth(0.8, 1.0, profile));
      // the great star dune
      {
        const sx = x - STAR[0], sz = z - STAR[1], sd = Math.hypot(sx, sz), th = Math.atan2(sz, sx);
        const arms = 1 - 0.34 * Math.cos(3 * th + 0.7 + sd / 260) - 0.08 * Math.cos(5 * th);
        // (the arms that face the wind run out long and low: the wind climbs them gently instead of hitting a wall)
        const upw = Math.max(0, -(sx * wx + sz * wz) / Math.max(sd, 1));
        const star = Math.max(0, 1 - sd * arms / (205 * (1 + 1.6 * upw * upw)));
        sand = Math.max(sand, keep * 62 * Math.pow(star, 1.15) + sand * (1 - star));
      }
      // a thin sheet nearly everywhere else; drifts against the foot of the rocks; almost none in the riverbed
      sand = Math.max(sand, keep * (0.25 + 0.3 * Math.max(0, fbm(x / 95, z / 95, 3, seed + 73) + 0.3)));
      sand += smooth(0.0, 0.25, rock) * smooth(0.6, 0.25, rock) * 2.2;
      sand = sand * (1 - bedMask * 0.93) * (1 - playa) + smooth(1.0, 0.55, playa) * playa * 0.2;
      sand *= 1 - smooth(75, 40, od) * 0.8;
      if (rock > 0.5) sand *= smooth(0.95, 0.5, rock) * 0.5;

      // ---- plants: grass and palms at the oasis, dry scrub along the wadi, a tuft here and there
      const patch = fbm(x / 34, z / 34, 3, seed + 81);
      const lush = smooth(270, 120, od) * smooth(48, 64, od);
      const grass = lush * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      const scrub = smooth(hw - 3, hw + 6, dWadi) * smooth(hw + 60, hw + 16, dWadi) * smooth(0.02, 0.32, patch + 0.12) * (1 - playa) * (sWadi > MOUTH - 150 ? 1 : 0) * 0.7;
      const tufts = smooth(0.26, 0.42, fbm(x / 21, z / 21, 2, seed + 83)) * smooth(1.2, 0.35, sand) * flatRock * (1 - playa) * 0.28;
      // (palms: a thick grove round the pool thinning outward, and a long line of them down the wadi from its mouth)
      const palms = smooth(52, 68, od) * smooth(250, 120, od) * smooth(-0.22, 0.14, fbm(x / 48, z / 48, 2, seed + 85) + 0.08)
        + smooth(hw + 40, hw + 10, dWadi) * smooth(hw - 2, hw + 8, dWadi) * smooth(MOUTH + 760, MOUTH + 260, sWadi) * smooth(MOUTH - 120, MOUTH + 20, sWadi) * smooth(-0.1, 0.3, patch) * 0.8;
      // thorn trees: flat-topped, standing apart on the plain round the oasis and back from the wadi's banks
      const thorn = (smooth(hw + 170, hw + 50, dWadi) * smooth(hw + 6, hw + 24, dWadi) * (sWadi > MOUTH - 100 ? 0.7 : 0) + smooth(600, 320, od) * smooth(170, 250, od) * 0.65)
        * smooth(0.0, 0.34, nThorn(x, z) + 0.12) * smooth(1.6, 0.6, sand) * flatRock * (1 - playa);
      // aloes: rosettes of thick leaves on stony ground and at the foot of the rocks
      const aloe = smooth(0.18, 0.40, fbm(x / 26, z / 26, 2, seed + 89)) * Math.min(1, smooth(0.02, 0.2, rock) * smooth(0.6, 0.3, rock) + gravel * 0.5 + 0.22 * smooth(0.8, 0.3, sand) * flatRock) * (1 - playa) * (1 - bedMask);
      // reeds: a belt of them round the pool, in the shallows and on the wet margin
      const reed = smooth(104, 86, od) * smooth(56, 70, od) * (0.5 + 0.5 * smooth(-0.3, 0.2, patch));
      const fuel = Math.min(1, Math.max(grass * 0.9, scrub, tufts, aloe * 0.3, reed * 0.5)) * (1 - smooth(0.3, 0.6, rock));

      // ---- water: the oasis pool, filled to the level its spring holds
      let water = 0;
      if (od < 110 && h < meta.poolLevel) water = meta.poolLevel - h;
      // the water table: the ground round the pool stays damp, the more the nearer it lies to the water's level
      const wetHere = water > 0 ? 1 : 0.8 * smooth(2.5, 0.3, h - meta.poolLevel) * smooth(200, 100, od);
      damp[k] = Math.round(255 * wetHere);

      ground[k] = h;
      layers[k * 4] = Math.max(0, sand); layers[k * 4 + 3] = water;
      soil[k * 4] = water > 0 ? 0 : fuel; soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = damp[k] / 255;
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(palms, thorn * 0.55));
      const dry = water > 0 || rock > 0.4 ? 0 : 1;
      veg[k * 6] = Math.round(255 * Math.min(1, palms) * dry); veg[k * 6 + 1] = Math.round(255 * Math.min(1, scrub * 1.4) * dry);
      veg[k * 6 + 2] = Math.round(255 * Math.min(1, Math.max(grass * 0.9, tufts * 0.09)) * dry);
      veg[k * 6 + 3] = Math.round(255 * Math.min(1, thorn) * dry); veg[k * 6 + 4] = Math.round(255 * Math.min(1, aloe) * dry);
      veg[k * 6 + 5] = Math.round(255 * Math.min(1, reed) * (water > 0.45 || rock > 0.4 ? 0 : 1));
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 2] = Math.round(255 * mud); paint[k * 4 + 3] = Math.round(255 * Math.min(1, lush * (0.6 + 0.4 * smooth(-0.2, 0.4, patch)) + palms * 0.5));
    }
  }
  // The sand comes to rest before the game opens: none stands steeper than it can (0.66 dry; a little under that,
  // so that a slip face does not start to run the moment the game opens), and none lies on rock too steep to hold it.
  settle(n, cell, ground, layers, 0, 0.60);
  // A flash flood in the wadi runs all the way to the playa: every hollow along the bed is filled to its sill.
  drain(n, cell, ground, layers, null, bed01);
  if (info) info.beds = { wadi: bed01 };
  // The spring wells up only while the pool stands below its level: the water table holds it there.
  // (It wells up slowly: boiled or lifted away, the pool takes a couple of minutes to come back.)
  const sources = [{ x: OASIS[0], z: OASIS[1], rate: 0.035, radius: 14, level: meta.poolLevel }];
  // Plants, placed by rule from how thickly each kind stands: x, z, size, a number of its own (0..1)
  const plants = scatter({ x0: 0, z0: 0, n, cell: size / n }, [
    { name: 'palm', spacing: 7, of: k => veg[k * 6] / 255 * 0.85, size: [0.6, 1.4], seed: seed + 101 },
    { name: 'thorn', spacing: 15, of: k => veg[k * 6 + 3] / 255 * 0.8, size: [0.7, 1.35], seed: seed + 107 },
    { name: 'scrub', spacing: 3.4, of: k => veg[k * 6 + 1] / 255, size: [0.7, 1.6], seed: seed + 103 },
    { name: 'aloe', spacing: 3.6, of: k => veg[k * 6 + 4] / 255 * 0.8, size: [0.7, 1.7], seed: seed + 109 },
    { name: 'reed', spacing: 1.25, of: k => veg[k * 6 + 5] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: 'grass', spacing: 1.25, of: k => veg[k * 6 + 2] / 255, size: [0.75, 1.5], seed: seed + 105 },
  ]);
  return { ground, layers, soil, paint, sources, plants, damp };
}
meta.poolLevel = 22.9;
