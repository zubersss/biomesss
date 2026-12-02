// The snow mountain: a glacial valley that climbs from the south-west (below the snow line: bare ground, a melt
// stream, pines) to a cirque under the main peak in the north-east.
//   south-west : the valley mouth, 20 m up: turf, scree, the stream running out off the map, the last pines
//   middle     : a frozen lake behind a moraine, 120 m up; the player starts on the moraine looking up the valley;
//                below it a frozen creek runs down the valley until, where it is warm enough, the stream comes out
//   north-east : the head of the valley and the peak (about 500 m), with steep faces that hold little snow
//   both sides : ridges with deep snow on their lee (east) flanks, ready to slide; rock where it is too steep
// Freezing begins 70 m up: above that snow lies and water turns to ice, below it the snow melts and runs.
// Heights are metres.
import { fbm, ridged, noise2, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { curve, nearLine, carve } from '../line.js';
import { settle, drain } from '../settle.js';

export const meta = {
  id: 'snow', name: 'Snow mountain', size: 3072, n: 1024, seaLevel: -500,
  start: [1404, 1716], startYaw: 0.72,          // on the moraine below the lake (on the bank of the frozen creek), looking up the valley to the peak
  wind: [4.5, 1.0],           // prevailing wind, m/s (x, z): from the west. Under the 5 m/s that moves loose snow on the
                              // flat but for the gusts, so that it smokes off the ridges and windward slopes, where the air
                              // speeds up, while the valley floor lies still
  airTemp: 5, snowLine: 70,   // +5 degrees at height nought, freezing from 70 m up
  look: 'snow', lakeLevel: 121,
  // a cold bright afternoon: the sun in the west-south-west, the valley floor in light, long blue shadows
  sky: { sunDir: [-0.70, 0.50, 0.42], sunColor: [1.0, 0.90, 0.78, 2.3], skyTop: [0.10, 0.27, 0.62], skyMid: [0.50, 0.68, 0.88], skyHorizon: [0.92, 0.80, 0.74],
    fog: [0.80, 0.86, 0.94, 0.00022], hazeHeight: 320, hazeFloor: 30, exposure: 0.42, leaf: [0.10, 0.17, 0.10, 0.15], dust: [0.94, 0.96, 1.0] },
  weather: { cloudiness: 0.50, humidity: 0.80, gust: 0.35, shed: 0 },
  // the colours of the bare land here (see the palette in the frame's numbers): granite, scree, cold turf
  palette: { rockDark: [0.20, 0.21, 0.23], rockLight: [0.42, 0.43, 0.45], rockPale: [0.58, 0.58, 0.58], banding: 0.25,
    earthDark: [0.17, 0.15, 0.12], earthLight: [0.30, 0.27, 0.22], sandDark: [0.42, 0.38, 0.32], sandLight: [0.58, 0.54, 0.46],
    gravelDark: [0.26, 0.26, 0.27], gravelLight: [0.44, 0.44, 0.45], turfDry: [0.36, 0.33, 0.18], turfGreen: [0.14, 0.22, 0.09] },
  // none grow here by themselves; these are what the bloom power brings up: alpine flowers (gentian blue, white,
  // alpenrose pink), and short mountain grass
  flowers: { colors: [[0.16, 0.30, 0.92], [0.97, 0.97, 0.95], [0.92, 0.36, 0.56]], centre: [0.90, 0.74, 0.20], stem: [0.16, 0.30, 0.12], cup: 0.45, head: 0.08, height: 0.28 },
  grass: { green: [0.14, 0.28, 0.08], dry: [0.46, 0.44, 0.22] },
};

export const VALLEY = [[2420, 560], [2160, 800], [1900, 1080], [1660, 1340], [1500, 1560], [1340, 1790], [1150, 2060], [930, 2330], [700, 2600], [440, 2860], [150, 3110]];
const LAKE = [1560, 1470], PEAK = [2620, 420];

export function generate(v, seed, progress, info) {
  const n = v.n, size = v.n * v.cell;           // STOPGAP: still the old map, whatever the view (to be made a world)
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(n * n * 4);        // for the picture: rock, scree, -, how green
  const ice = new Float32Array(n * n);            // ice lying on the ground as the place opens (the lake, the frozen creek)
  const veg = new Uint8Array(n * n * 3);          // how thickly plants stand: pines, grass, low shrubs
  const damp = new Uint8Array(n * n);             // the water table: the least wetness each cell keeps (0..255 = 0..1)
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;
  const lapse = meta.airTemp / meta.snowLine;

  // ---- the valley: distance to its line and distance along it, on a coarse grid and blended between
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
      ground[k] = h;
    }
  }

  // ---- the stream's bed below the moraine, down the valley and off the map at its mouth: a trough that never
  // rises, cut through the hummocks where it must
  const sBed = sLake + 160;
  const bed = carve(n, cell, ground, vs, { from: sBed, half: 3, bank: 6, depth: 1.2, side: 0.3, fall: 0.002 });
  const bedOf = new Int32Array(n * n).fill(-1);
  for (let c = 0; c < bed.cells.length; c++) bedOf[bed.cells[c]] = c;
  // the stream comes out where the valley floor is warm enough for water to run (55 m, a degree above freezing)
  let sSpring = vlen, sx = 0, sz = 0;
  for (let k = 0; k < vs.length; k += 3) if (vs[k + 2] > sBed && floorAt(vs[k + 2]) <= 55) { sSpring = vs[k + 2]; sx = vs[k]; sz = vs[k + 1]; break; }

  // ---- how the prevailing wind meets the land (as the simulation's wind stage works it out, on its 12 m grid):
  // faster up a windward face, slack below a step down from up wind
  const expo = new Float32Array(cn * cn);
  {
    const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, (z / cell) | 0)) * n + Math.min(n - 1, Math.max(0, (x / cell) | 0))];
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
      const x = i * cstep, z = j * cstep, h0 = gAt(x, z), up = f => gAt(x - wx * cstep * f, z - wz * cstep * f);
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
      // the stream's bed: how far from its middle, how high above its bottom, and how far down the valley
      const b = bedOf[k], sd = b >= 0 ? bed.dist[b] : 1e9, above = b >= 0 ? h - bed.level[b] : 1e9, sAlong = b >= 0 ? bed.along[b] : 0;
      // ---- the lake: ice to its level, from 0.4 m thick toward the moraine to 1.5 m at the head of the lake, on a
      // bed of stones raised under it
      let iceHere = 0;
      if (h < meta.lakeLevel && s > sLake - 330 && s < sLake + 112 && d < 330) {
        const depth = meta.lakeLevel - h;
        iceHere = Math.min(depth, 0.4 + 1.1 * smooth(0.5, 3, depth) * smooth(sLake + 100, sLake - 100, s));
        h = meta.lakeLevel - iceHere;
      }
      // ---- the frozen creek: where the air over the bed is below freezing, a thin band of ice in its bottom
      if (b >= 0 && sAlong < sSpring) iceHere = Math.max(iceHere, 0.3 * smooth(4, 1.5, sd) * smooth(66, 76, h) * smooth(sBed, sBed + 30, sAlong));
      // ---- snow: above the snow line, deepest on gentle ground and on the lee of the ridges, little on steep rock
      const cold = smooth(meta.snowLine - 22, meta.snowLine + 26, h + noise2(x / 70, z / 70, seed + 21) * 12);
      const lee = Math.max(0, -(gx * wx + gz * wz));                                 // ground falling away down wind
      const holds = smooth(0.95, 0.5, slope);
      let snow = cold * holds * (0.7 + 1.5 * smooth(90, 330, h) + 2.6 * smooth(0.12, 0.5, lee) * smooth(150, 260, h) + fbm(x / 45, z / 45, 3, seed + 23) * 0.5);
      snow += cold * smooth(0.75, 0.55, slope) * smooth(0.55, 0.75, slope) * 0.0;
      // the wind takes some off the faces it climbs (a third is left: packed, it holds) and leaves more where it slackens
      const ex = coarse(expo, x, z);
      snow *= (0.35 + 0.65 * smooth(7.0, 5.0, ex * wl)) * (1 + 0.35 * smooth(0.8, 0.4, ex));
      // none in the stream's bed below the moraine; little near the map's down-wind (east and south) edges, where the
      // wind would carry it off the map
      snow *= smooth(3, 10, sd) * smooth(0, 150, Math.min(size - x, size - z));
      if (iceHere > 0 && sd > 6) snow = 0.06 + 0.10 * Math.max(0, noise2(x / 25, z / 25, seed + 25));  // a dusting on the ice, blown into drifts
      else if (iceHere > 0) snow = 0;
      snow = Math.max(0, snow);
      // ---- bare land
      const rock = Math.max(smooth(0.75, 1.15, slope), smooth(0.5, 0.9, slope) * smooth(0.2, 0.6, fbm(x / 38, z / 38, 3, seed + 27) + 0.3));
      const scree = smooth(0.38, 0.62, slope) * (1 - rock) + smooth(10, 3, sd) * 0.9;
      const low = 1 - smooth(meta.snowLine - 30, meta.snowLine + 5, h);
      const patch = fbm(x / 40, z / 40, 3, seed + 31);
      const green = low * smooth(0.5, 0.2, slope) * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      // ---- plants: pines from the valley mouth up to the tree line, on ground that is not too steep; grass low down
      // (a thick forest low down, thinning to the tree line at about 200 m; the stream's bed is kept clear)
      const clear = Math.min(smooth(8, 22, d + (s > sLake + 150 ? 0 : 100)), smooth(6, 14, sd));
      const treeBand = smooth(16, 30, h) * smooth(205, 135, h);
      const pines = treeBand * smooth(0.66, 0.36, slope) * smooth(-0.24, 0.10, fbm(x / 85, z / 85, 3, seed + 33) + 0.05) * (iceHere > 0 ? 0 : 1) * clear;
      const grass = green * clear;
      // low shrubs: dark mounds of juniper among and above the trees, up to where only snow and rock are left
      const shrub = smooth(20, 40, h) * smooth(250, 190, h) * smooth(0.6, 0.3, slope) * smooth(0.10, 0.34, fbm(x / 30, z / 30, 2, seed + 35) + 0.1) * (iceHere > 0 ? 0 : 1) * clear;
      // ---- the water table: damp low ground, wet along the running stream and round the lake (less where frozen)
      const warm = smooth(-0.5, 0.5, meta.airTemp - lapse * h);
      const lakeSide = d < 330 && s > sLake - 330 && s < sLake + 150 ? 1 : 0;
      const wet = Math.max(low * 0.3,
        (sAlong >= sSpring ? 0.85 : 0.45) * smooth(2.5, 0.3, above) * smooth(30, 8, sd),
        0.6 * (iceHere > 0 && sd > 6 ? 1 : smooth(1.5, 0.2, h - meta.lakeLevel) * lakeSide)) * (0.5 + 0.5 * warm);
      ground[k] = h;
      layers[k * 4 + 1] = snow; ice[k] = iceHere;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = Math.min(1, grass * 0.8 + pines * 0.5 + shrub * 0.5) * (snow > 0.3 ? 0.4 : 1) * (iceHere > 0 ? 0 : 1);
      soil[k * 4 + 1] = rock; soil[k * 4 + 2] = damp[k] / 255; soil[k * 4 + 3] = Math.min(1, pines);
      veg[k * 3] = Math.round(255 * Math.min(1, pines) * (rock > 0.4 ? 0 : 1)); veg[k * 3 + 1] = Math.round(255 * Math.min(1, grass) * (rock > 0.4 || snow > 0.25 ? 0 : 1));
      veg[k * 3 + 2] = Math.round(255 * Math.min(1, shrub) * (rock > 0.4 ? 0 : 1));
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, scree)); paint[k * 4 + 3] = Math.round(255 * Math.min(1, green));
    }
  }
  // The snow comes to rest before the game opens: none steeper than it stands (0.84; a little under that, so that
  // no slope is on the point of letting go the moment the game opens).
  settle(n, cell, ground, layers, 1, 0.78);
  // The stream's bed runs all the way down: every hollow in it filled to its sill, from the map's edge up.
  const mark = new Uint8Array(n * n);
  for (let c = 0; c < bed.cells.length; c++) {
    if (bed.dist[c] > 3) continue;
    const k = bed.cells[c], i = k % n, j = (k - i) / n;
    mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 2 : 1;
  }
  drain(n, cell, ground, layers, ice, mark);
  if (info) info.beds = { stream: mark };
  // Water running in the bed from the spring down, as it will once the spring has filled it.
  for (let c = 0; c < bed.cells.length; c++) if (mark[bed.cells[c]] === 1 && bed.along[c] >= sSpring) layers[bed.cells[c] * 4 + 3] = 0.08;
  const plants = scatter({ x0: 0, z0: 0, n, cell: size / n }, [
    { name: 'pine', spacing: 5.2, of: k => veg[k * 3] / 255 * 0.9, size: [0.4, 1.5], seed: seed + 101 },
    { name: 'shrub', spacing: 3.3, of: k => veg[k * 3 + 2] / 255 * 0.8, size: [0.6, 1.5], seed: seed + 107 },
    { name: 'grass', spacing: 1.5, of: k => veg[k * 3 + 1] / 255 * 0.8, size: [0.7, 1.3], seed: seed + 105 },
  ]);
  // The melt water comes out of the scree where the valley floor is warm enough: a spring of about a cubic metre a
  // second (the rate is metres of water a second at its middle).
  const sources = [{ x: sx, z: sz, rate: 0.03, radius: 6 }];
  return { ground, layers, soil, paint, ice, sources, plants, damp };
}
