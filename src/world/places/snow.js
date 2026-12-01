// The snow mountain: a glacial valley that climbs from the south-west (below the snow line: bare ground, a melt
// stream, pines) to a cirque under the main peak in the north-east.
//   south-west : the valley mouth, 20 m up: turf, scree, the stream running out, the last pines
//   middle     : a frozen lake behind a moraine, 120 m up; the player starts on the moraine looking up the valley
//   north-east : the head of the valley and the peak (about 500 m), with steep faces that hold little snow
//   both sides : ridges with deep snow on their lee (east) flanks, ready to slide; rock where it is too steep
// Freezing begins 70 m up: above that snow lies and water turns to ice, below it the snow melts and runs.
// Heights are metres.
import { fbm, ridged, noise2, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { giantField } from '../giants.js';

export const meta = {
  id: 'snow', name: 'Snow mountain', size: 3072, n: 1024, seaLevel: -500,
  start: [1392, 1716], startYaw: 0.72,          // on the moraine below the lake, looking up the valley to the peak
  wind: [4.9, 1.1],           // prevailing wind, m/s (x, z): from the west. Just under the 5 m/s that moves loose snow on the
                              // flat, so that it smokes off the ridges and windward slopes, where the air speeds up
  airTemp: 5, snowLine: 70,   // +5 degrees at height nought, freezing from 70 m up
  look: 'snow', lakeLevel: 121,
  // a cold bright afternoon: the sun in the west-south-west, the valley floor in light, long blue shadows
  sky: { sunDir: [-0.70, 0.50, 0.42], sunColor: [1.0, 0.90, 0.78, 2.3], skyTop: [0.10, 0.27, 0.62], skyMid: [0.50, 0.68, 0.88], skyHorizon: [0.92, 0.80, 0.74],
    fog: [0.80, 0.86, 0.94, 0.00022], hazeHeight: 320, hazeFloor: 30, exposure: 0.42, leaf: [0.10, 0.17, 0.10, 0.15], dust: [0.94, 0.96, 1.0] },
  weather: { cloudiness: 0.50, humidity: 0.80, gust: 0.5, shed: 0 },
  // flowers of the cold: gentian blue, the rose of alpine primrose, the violet of crocus (colours that show on snow);
  // small cups on short dark stems, a yellow eye
  flowers: { colors: [[0.13, 0.26, 0.86], [0.97, 0.60, 0.74], [0.58, 0.30, 0.84]], centre: [0.98, 0.76, 0.12], stem: [0.12, 0.26, 0.10], cup: 0.62, head: 0.105, height: 0.26 },
  // the colours of the bare land here (see the palette in the frame's numbers): granite, scree, cold turf
  palette: { rockDark: [0.20, 0.21, 0.23], rockLight: [0.42, 0.43, 0.45], rockPale: [0.58, 0.58, 0.58], banding: 0.25,
    earthDark: [0.17, 0.15, 0.12], earthLight: [0.30, 0.27, 0.22], sandDark: [0.42, 0.38, 0.32], sandLight: [0.58, 0.54, 0.46],
    gravelDark: [0.26, 0.26, 0.27], gravelLight: [0.44, 0.44, 0.45], turfDry: [0.36, 0.33, 0.18], turfGreen: [0.14, 0.22, 0.09] },
};

const VALLEY = [[2420, 560], [2160, 800], [1900, 1080], [1660, 1340], [1500, 1560], [1340, 1790], [1150, 2060], [930, 2330], [700, 2600], [440, 2860], [150, 3110]];
const LAKE = [1560, 1470], PEAK = [2620, 420];
// Fields of giant flowers, each kind by itself, down the valley from the start: dandelions (1) just below the
// moraine, daisies (2) a few hundred metres further down, sunflowers (3) where the valley turns green.
// Each stands in a clearing: the snow has gone from it and no trees grow in it.
const GIANTS = [{ kind: 1, x: 1329, z: 1883, r: 58 }, { kind: 2, x: 1060, z: 2099, r: 58 }, { kind: 3, x: 900, z: 2440, r: 62 }];

function valleySamples() {
  const P = VALLEY, out = [];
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

export function generate(n, size, seed, progress) {
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(n * n * 4);        // for the picture: rock, scree, -, how green
  const ice = new Float32Array(n * n);            // ice lying on the ground as the place opens (the lake)
  const veg = new Uint8Array(n * n * 3);          // how thickly plants stand: pines, grass, low shrubs
  const bloom = new Uint8Array(n * n);            // how thickly flowers grow
  const bloomKind = new Uint8Array(n * n);        // which kind: 0 the mountain's small flowers, 1 giant dandelions, 2 giant daisies, 3 sunflowers
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;

  // ---- the valley: distance to its line and distance along it, on a coarse grid and blended between
  const vs = valleySamples(), vlen = vs[vs.length - 1];
  const cn = 257, cstep = size / (cn - 1), vd = new Float32Array(cn * cn), va = new Float32Array(cn * cn);
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
    const x = i * cstep, z = j * cstep; let best = 1e9, along = 0;
    for (let k = 0; k < vs.length; k += 3) { const d = (x - vs[k]) * (x - vs[k]) + (z - vs[k + 1]) * (z - vs[k + 1]); if (d < best) { best = d; along = vs[k + 2]; } }
    vd[j * cn + i] = Math.sqrt(best); va[j * cn + i] = along;
  }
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
  // the valley floor falls from the head to the mouth, with a level step where the lake lies
  let sLake = 0; { let best = 1e9; for (let k = 0; k < vs.length; k += 3) { const d = Math.hypot(vs[k] - LAKE[0], vs[k + 1] - LAKE[1]); if (d < best) { best = d; sLake = vs[k + 2]; } } }
  const floorAt = s => {
    const head = 250 - (250 - 124) * smooth(0, sLake - 150, s);                      // down to the lake
    const below = 113 - (113 - 18) * smooth(sLake + 190, vlen - 250, s);             // from the moraine to the mouth
    return s < sLake + 150 ? head : below + (124 - 113) * (1 - smooth(sLake + 150, sLake + 230, s));
  };

  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n * 0.6);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const d = coarse(vd, x, z), s = coarse(va, x, z);
      const fl = floorAt(s);
      // the valley is a trough: a nearly level floor, then walls that steepen and ease off toward the ridges
      const half = 150 + 60 * smooth(0, vlen * 0.5, s) + nWide(x, z) * 45;
      const t = Math.max(0, d - half * 0.5) / 900;
      const wall = 300 * (1 - Math.exp(-t * 1.8)) + 60 * t;
      // the mountains themselves: ridges and a horn over the head of the valley
      const pk = Math.hypot(x - PEAK[0], z - PEAK[1]);
      const horn = 170 * Math.pow(Math.max(0, 1 - pk / 900), 1.6) + 60 * Math.max(0, 1 - pk / 260);
      const rough = (nRidge(x, z) * 330 + nBig(x, z) * 90) * smooth(0.04, 0.5, t) + fbm(x / 110, z / 110, 4, seed + 9) * 16 * smooth(0, 0.4, t) + fbm(x / 34, z / 34, 3, seed + 11) * 3.5 * smooth(0.02, 0.3, t);
      let h = fl + wall + horn * smooth(0.0, 0.5, t) + rough;
      // (the heights above the valley floor are eased off toward 700 m)
      if (h > fl) h = fl + 700 * (1 - Math.exp(-(h - fl) / 700));
      // the floor: hummocks, and the moraine that dams the lake
      h += fbm(x / 60, z / 60, 3, seed + 13) * 2.2 * (1 - smooth(0, 0.2, t));
      const mo = Math.abs(s - (sLake + 150));
      h += 11 * smooth(70, 0, mo) * (1 - smooth(0.0, 0.5, t)) * (1 - 0.75 * smooth(26, 8, d));     // (a notch where the outflow goes)
      // the lake's basin
      const ld = Math.hypot((x - LAKE[0]) * 0.8, (z - LAKE[1]) * 1.15) + fbm(x / 90, z / 90, 3, seed + 15) * 30;
      h -= smooth(175, 50, ld) * 7.5 * (1 - smooth(0.0, 0.25, t));
      // the stream's bed below the moraine
      if (s > sLake + 150) h -= smooth(13, 3, d) * 1.8 * smooth(sLake + 150, sLake + 230, s);
      ground[k] = h;
    }
  }

  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(0.6 + j / n * 0.4);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      const iL = Math.max(0, i - 1), iR = Math.min(n - 1, i + 1), jD = Math.max(0, j - 1), jU = Math.min(n - 1, j + 1);
      const gx = (ground[j * n + iR] - ground[j * n + iL]) / ((iR - iL) * cell), gz = (ground[jU * n + i] - ground[jD * n + i]) / ((jU - jD) * cell);
      const slope = Math.hypot(gx, gz), h = ground[k];
      const d = coarse(vd, x, z), s = coarse(va, x, z);
      // ---- the lake: ice to its level
      let iceHere = 0;
      if (h < meta.lakeLevel && s > sLake - 330 && s < sLake + 112 && d < 330) iceHere = meta.lakeLevel - h;
      // ---- snow: above the snow line, deepest on gentle ground and on the lee of the ridges, little on steep rock
      const cold = smooth(meta.snowLine - 22, meta.snowLine + 26, h + noise2(x / 70, z / 70, seed + 21) * 12);
      const lee = Math.max(0, -(gx * wx + gz * wz));                                 // ground falling away down wind
      const holds = smooth(0.95, 0.5, slope);
      let snow = cold * holds * (0.7 + 1.5 * smooth(90, 330, h) + 2.6 * smooth(0.12, 0.5, lee) * smooth(150, 260, h) + fbm(x / 45, z / 45, 3, seed + 23) * 0.5);
      snow += cold * smooth(0.75, 0.55, slope) * smooth(0.55, 0.75, slope) * 0.0;
      if (iceHere > 0) snow = 0.06 + 0.10 * Math.max(0, noise2(x / 25, z / 25, seed + 25));  // a dusting on the ice, blown into drifts
      snow = Math.max(0, snow);
      // ---- bare land
      const rock = Math.max(smooth(0.75, 1.15, slope), smooth(0.5, 0.9, slope) * smooth(0.2, 0.6, fbm(x / 38, z / 38, 3, seed + 27) + 0.3));
      const scree = smooth(0.38, 0.62, slope) * (1 - rock) + smooth(13, 4, d) * (s > sLake + 150 ? 1 : 0) * 0.9;
      const low = 1 - smooth(meta.snowLine - 30, meta.snowLine + 5, h);
      const patch = fbm(x / 40, z / 40, 3, seed + 31);
      const green = low * smooth(0.5, 0.2, slope) * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      // ---- plants: pines from the valley mouth up to the tree line, on ground that is not too steep; grass low down
      // (a thick forest low down, thinning to the tree line at about 200 m; the stream's bed is kept clear)
      const clear = smooth(8, 22, d + (s > sLake + 150 ? 0 : 100));
      const treeBand = smooth(16, 30, h) * smooth(205, 135, h);
      const pines = treeBand * smooth(0.66, 0.36, slope) * smooth(-0.24, 0.10, fbm(x / 85, z / 85, 3, seed + 33) + 0.05) * (iceHere > 0 ? 0 : 1) * clear;
      const grass = green * clear;
      // low shrubs: dark mounds of juniper among and above the trees, up to where only snow and rock are left
      const shrub = smooth(20, 40, h) * smooth(250, 190, h) * smooth(0.6, 0.3, slope) * smooth(0.10, 0.34, fbm(x / 30, z / 30, 2, seed + 35) + 0.1) * (iceHere > 0 ? 0 : 1) * clear;
      // ---- flowers: alpine meadows in the low valley; higher up, the flowers that come up through the snow, on the
      // gentle ground of the valley floor and round the lake
      const drift = smooth(-0.12, 0.2, fbm(x / 52, z / 52, 3, seed + 41));
      const halfW = 150 + 60 * smooth(0, vlen * 0.5, s) + nWide(x, z) * 45;
      const snowBloom = cold * smooth(0.36, 0.14, slope) * smooth(235, 175, h) * smooth(halfW * 1.5, halfW * 0.7, d);
      // (thick nearly everywhere they grow, with thinner stretches between the drifts; only the stream's own bed is bare)
      // ---- the fields of giant flowers (not on rock, on steep ground or in the stream's bed)
      const gf = rock > 0.3 || slope > 0.5 || iceHere > 0 ? null : giantField(GIANTS, x, z, patch);
      const giant = gf ? gf[1] * smooth(4, 11, d + (s > sLake + 150 ? 0 : 100)) : 0, off = gf ? 1 - gf[2] : 1;       // off: 0 in and round a field, 1 away from it
      snow *= 1 - 0.94 * giant;
      const bloomHere = Math.min(1, Math.max(green * smooth(0.45, 0.2, slope), snowBloom) * (0.42 + 0.85 * drift)) * (1 - rock) * (1 - Math.min(1, scree)) * (iceHere > 0 ? 0 : 1) * smooth(3, 9, d + (s > sLake + 150 ? 0 : 100));
      ground[k] = h;
      layers[k * 4 + 1] = snow; ice[k] = iceHere;
      soil[k * 4] = Math.max(Math.min(1, grass * 0.8 + (pines * 0.5 + shrub * 0.5 + bloomHere * 0.3) * off) * (snow > 0.3 ? 0.4 : 1) * (iceHere > 0 ? 0 : 1), giant * 0.55);
      soil[k * 4 + 1] = rock; soil[k * 4 + 2] = low * 0.4; soil[k * 4 + 3] = Math.min(1, pines) * off;
      veg[k * 3] = Math.round(255 * Math.min(1, pines) * off * (rock > 0.4 ? 0 : 1)); veg[k * 3 + 1] = Math.round(255 * Math.min(1, Math.max(grass, giant * 0.45)) * (rock > 0.4 || snow > 0.25 ? 0 : 1));
      veg[k * 3 + 2] = Math.round(255 * Math.min(1, shrub) * off * (rock > 0.4 ? 0 : 1));
      bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bloomHere * off)); bloomKind[k] = giant > 0.02 ? gf[0] : 0;
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, scree) * (1 - giant)); paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(green, giant * 0.95)));
    }
  }
  const plants = scatter(n, size, [
    { name: 'pine', spacing: 5.2, of: k => veg[k * 3] / 255 * 0.9, size: [0.4, 1.5], seed: seed + 101 },
    { name: 'shrub', spacing: 3.3, of: k => veg[k * 3 + 2] / 255 * 0.8, size: [0.6, 1.5], seed: seed + 107 },
    { name: 'grass', spacing: 1.5, of: k => veg[k * 3 + 1] / 255 * 0.8, size: [0.7, 1.3], seed: seed + 105 },
  ]);
  // The melt water gathers below the moraine: a spring where the stream begins.
  let sx = 0, sz = 0; { let best = 1e9; for (let k = 0; k < vs.length; k += 3) { const dd = Math.abs(vs[k + 2] - (sLake + 215)); if (dd < best) { best = dd; sx = vs[k]; sz = vs[k + 1]; } } }
  const sources = [{ x: sx, z: sz, rate: 0.30, radius: 7 }];
  return { ground, layers, soil, paint, ice, sources, plants, bloom, bloomKind };
}
