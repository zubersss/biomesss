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
import { giantField } from '../giants.js';

export const meta = {
  id: 'desert', name: 'Dune desert', size: 3072, n: 1024, seaLevel: -500,
  start: [734, 2236], startYaw: 0.82,          // on the rock above the oasis
  wind: [6.5, 1.85],          // prevailing wind, m/s (x, z): from the west-north-west. Just under what lifts sand on the
                              // flat (7 m/s), so that it streams off the windward slopes and crests, where the air speeds up
  airTemp: 33, snowLine: 6000,
  look: 'desert', devils: true,
  // late afternoon: a low sun in the west-north-west, so the slip faces stand in shade
  sky: { sunDir: [-0.80, 0.36, -0.30], sunColor: [1.0, 0.76, 0.50, 2.5], skyTop: [0.09, 0.26, 0.66], skyMid: [0.56, 0.70, 0.82], skyHorizon: [1.0, 0.66, 0.36], fog: [0.95, 0.66, 0.42, 0.00017], hazeHeight: 200, hazeFloor: 18, exposure: 0.44, leaf: [0.16, 0.24, 0.06, 0.22] },     // leaf: torn palm fronds are green, a few straw
  weather: { cloudiness: 0.16, humidity: 0.30, gust: 0.35, shed: 0 },      // shed: how readily crowns drop leaves in a calm (palms do not)
  // the desert in bloom: desert gold, sand verbena's magenta, the pale cream of dune primrose; open, low, on grey-green stems
  flowers: { colors: [[1.0, 0.70, 0.08], [0.82, 0.15, 0.50], [0.99, 0.93, 0.76]], centre: [0.42, 0.22, 0.04], stem: [0.30, 0.36, 0.17], cup: 0.16, head: 0.10, height: 0.33 },
};

const WADI = [[40, 500], [170, 560], [300, 640], [520, 760], [760, 980], [900, 1250], [1010, 1560], [1120, 1800], [1330, 1960], [1600, 2040], [1880, 2160], [2140, 2330], [2330, 2420]];
const OASIS = [900, 2080], PLAYA = [2350, 2440], STAR = [1960, 1240], MESA = [1560, 660];
// Fields of giant flowers, each kind by itself, hundreds of metres apart round the oasis: dandelions (1) south of it,
// daisies (2) west of the rock where the game opens, sunflowers (3) beyond the palms to the north-east.
const GIANTS = [{ kind: 1, x: 900, z: 2470, r: 72 }, { kind: 2, x: 520, z: 2300, r: 66 }, { kind: 3, x: 1190, z: 2010, r: 74 }];
const BUTTES = [[640, 1930, 58, 46], [548, 2046, 36, 30], [730, 2240, 46, 27], [2640, 1690, 64, 56], [1250, 1150, 34, 26]];   // x, z, radius, height

// Points along the wadi (a smooth curve through WADI), each with its distance along the bed.
function wadiSamples() {
  const P = WADI, out = [];
  let s = 0, px = P[0][0], pz = P[0][1];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 16; k++) {
      const t = k / 16, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3);
      const z = 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3);
      s += Math.hypot(x - px, z - pz); px = x; pz = z;
      out.push(x, z, s);
    }
  }
  return out;
}

// Rock that rises in steps: w 0..1 from foot to top gives cliffs with ledges between them.
function terrace(w, steps) {
  const t = Math.min(0.9999, Math.max(0, w)) * steps, f = Math.floor(t), r = t - f;
  return (f + smooth(0.30, 0.62, r) * 0.9 + r * 0.1) / steps;
}

export function generate(n, size, seed, progress) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(n * n * 4);        // for the picture: rock, gravel, cracked mud, how green
  const veg = new Uint8Array(n * n * 6);          // how thickly plants stand: palms, scrub, grass, thorn trees, aloes, reeds
  const bloom = new Uint8Array(n * n);            // how thickly flowers grow
  const bloomKind = new Uint8Array(n * n);        // which kind: 0 the desert's small flowers, 1 giant dandelions, 2 giant daisies, 3 sunflowers
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;

  // ---- the wadi: distance to it and distance along it, worked out on a coarse grid and blended between
  const ws = wadiSamples(), wlen = ws[ws.length - 1];
  const cn = 257, cstep = size / (cn - 1), wd = new Float32Array(cn * cn), wa = new Float32Array(cn * cn);
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
    const x = i * cstep, z = j * cstep; let best = 1e9, along = 0;
    for (let k = 0; k < ws.length; k += 3) { const d = (x - ws[k]) * (x - ws[k]) + (z - ws[k + 1]) * (z - ws[k + 1]); if (d < best) { best = d; along = ws[k + 2]; } }
    wd[j * cn + i] = Math.sqrt(best); wa[j * cn + i] = along;
  }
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
  const nBloom = slow(190, 3, seed + 93), nThorn = slow(72, 2, seed + 87);       // where flowers drift over the open desert; where thorn trees stand
  const MOUTH = 400;                              // metres along the bed where the canyon opens into the basin
  const bedAt = s => s < MOUTH ? 74 - 41 * smooth(0, MOUTH, s) : 33 - 20.4 * ((s - MOUTH) / (wlen - MOUTH));

  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const dx = (x - size / 2) / (size / 2), dz = (z - size / 2) / (size / 2);
      const dWadi = coarse(wd, x, z), sWadi = coarse(wa, x, z);

      // ---- the basin floor: tilted toward the playa, gently rolling
      const tilt = ((x - 300) + (z - 600)) / 4300;
      let h = 33 - 19 * Math.min(1, Math.max(0, tilt)) + nFloor(x, z) * 9 + fbm(x / 140, z / 140, 3, seed + 3) * 1.6;
      let rock = 0, gravel = 0, mud = 0;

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

      // ---- the wadi: a flat gravel bed between cut banks, always going down
      const hw = 15 + 9 * smooth(MOUTH, MOUTH + 600, sWadi) + noise2(sWadi / 90, 3.7, seed + 51) * 5;
      const bed = bedAt(sWadi);
      const inWadi = smooth(hw + 70, hw + 8, dWadi) * (1 - playa);
      const cut = bed + 3.3 * smooth(hw - 2, hw + 9, dWadi) + 0.25 * noise2(x / 14, z / 14, seed + 53);
      if (inWadi > 0 && sWadi > 30) { const hc = Math.min(h, cut + (1 - inWadi) * 6); h = h * (1 - inWadi) + hc * inWadi; }
      const bedMask = smooth(hw + 6, hw - 4, dWadi) * (1 - playa) * (sWadi > 30 ? 1 : 0);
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
        const star = Math.max(0, 1 - sd * arms / 205);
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
      // ---- flowers: the desert in bloom. Carpets round the oasis and along the wadi's banks, and drifts of them over
      // the thin sand between the dunes; none on rock, in the riverbed, on the playa or on deep sand
      const drift = smooth(-0.10, 0.22, fbm(x / 58, z / 58, 3, seed + 91));
      const bloomAt = Math.max(smooth(540, 260, od) * smooth(56, 86, od), smooth(hw + 150, hw + 40, dWadi) * smooth(hw - 2, hw + 10, dWadi) * (sWadi > MOUTH - 200 ? 0.9 : 0),
        smooth(0.06, 0.32, nBloom(x, z)) * 0.9);
      const bloomHere = Math.min(1, bloomAt * (0.30 + 0.90 * drift)) * smooth(2.6, 1.0, sand) * flatRock * (1 - playa) * (1 - bedMask);
      // ---- the fields of giant flowers: level green ground with hardly any sand on it, and nothing else growing tall
      const gf = rock > 0.3 || playa > 0.05 || bedMask > 0.05 ? null : giantField(GIANTS, x, z, patch);
      const giant = gf ? gf[1] : 0, off = gf ? 1 - gf[2] : 1;          // off: 0 in and round a field, 1 away from it
      sand *= 1 - 0.93 * giant;
      const fuel = Math.max(Math.min(1, Math.max(grass * 0.9, scrub * off, tufts * off, aloe * 0.3 * off, reed * 0.5, bloomHere * 0.42 * off)) * (1 - smooth(0.3, 0.6, rock)), giant * 0.55);

      // ---- water: the oasis pool, filled to the level its spring holds
      let water = 0;
      if (od < 110 && h < meta.poolLevel) water = meta.poolLevel - h;

      ground[k] = h;
      layers[k * 4] = Math.max(0, sand); layers[k * 4 + 3] = water;
      soil[k * 4] = water > 0 ? 0 : fuel; soil[k * 4 + 1] = rock;
      soil[k * 4 + 2] = water > 0 ? 1 : Math.max(smooth(150, 60, od) * 0.75, 0);
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(palms, thorn * 0.55)) * off;
      const dry = water > 0 || rock > 0.4 ? 0 : 1;
      veg[k * 6] = Math.round(255 * Math.min(1, palms) * dry * off); veg[k * 6 + 1] = Math.round(255 * Math.min(1, scrub * 1.4) * dry * off);
      veg[k * 6 + 2] = Math.round(255 * Math.min(1, Math.max(grass * 0.9, tufts * 0.09 * off, giant * 0.3)) * dry);
      veg[k * 6 + 3] = Math.round(255 * Math.min(1, thorn) * dry * off); veg[k * 6 + 4] = Math.round(255 * Math.min(1, aloe) * dry * off);
      veg[k * 6 + 5] = Math.round(255 * Math.min(1, reed) * (water > 0.45 || rock > 0.4 ? 0 : 1));
      bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bloomHere * off) * dry); bloomKind[k] = giant > 0.02 ? gf[0] : 0;
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 2] = Math.round(255 * mud); paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(lush * (0.6 + 0.4 * smooth(-0.2, 0.4, patch)) + palms * 0.5, giant * 0.95)));
    }
  }
  // Sand does not lie on rock too steep to hold it: take it off the cliffs, so nothing is sliding when the game opens.
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i; if (layers[k * 4] <= 0) continue;
    const g = ground[k], s = Math.max(Math.abs(ground[k + 1] - g), Math.abs(ground[k - 1] - g), Math.abs(ground[k + n] - g), Math.abs(ground[k - n] - g)) / cell;
    layers[k * 4] *= smooth(0.85, 0.4, s);
  }
  // The spring wells up only while the pool stands below its level: the water table holds it there.
  // (It wells up slowly: boiled or lifted away, the pool takes a couple of minutes to come back.)
  const sources = [{ x: OASIS[0], z: OASIS[1], rate: 0.035, radius: 14, level: meta.poolLevel }];
  // Plants, placed by rule from how thickly each kind stands: x, z, size, a number of its own (0..1)
  const plants = scatter(n, size, [
    { name: 'palm', spacing: 7, of: k => veg[k * 6] / 255 * 0.85, size: [0.6, 1.4], seed: seed + 101 },
    { name: 'thorn', spacing: 15, of: k => veg[k * 6 + 3] / 255 * 0.8, size: [0.7, 1.35], seed: seed + 107 },
    { name: 'scrub', spacing: 3.4, of: k => veg[k * 6 + 1] / 255, size: [0.7, 1.6], seed: seed + 103 },
    { name: 'aloe', spacing: 3.6, of: k => veg[k * 6 + 4] / 255 * 0.8, size: [0.7, 1.7], seed: seed + 109 },
    { name: 'reed', spacing: 1.25, of: k => veg[k * 6 + 5] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: 'grass', spacing: 1.25, of: k => veg[k * 6 + 2] / 255, size: [0.75, 1.5], seed: seed + 105 },
  ]);
  return { ground, layers, soil, paint, sources, plants, bloom, bloomKind };
}
meta.poolLevel = 22.9;
