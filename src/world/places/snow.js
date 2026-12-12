// The snow mountains: a range 21.5 km across, its valleys draining branch by branch to lakes in the low basins, the
// first hand-made map of the place (3 km) in its middle.
//   the home map : a glacial valley that climbs from the south-west (below the snow line: bare ground, a melt
//                  stream, pines) past a frozen lake behind a moraine (120 m up; the player starts on the moraine)
//                  to a cirque under a peak in the north-east. Its stream goes on out of the map's south-west
//                  corner, down a valley to the big lake
//   the range    : valleys carved into it (troughs with level floors, steep walls, ridges and cols where two meet,
//                  couloirs down their sides, crags), its peaks 1000 to 1800 m over the valley floors; the highest
//                  stand in a wall along the world's edge
//   the lakes    : four in the low basins, open water (above freezing), with rivers running into them from where
//                  the valley floors are warm enough; two high up, frozen. Glaciers lie in the high valleys
// Freezing begins 70 m up: above that snow lies and water turns to ice, below it the snow melts and runs.
// Heights are metres. See snow-net.js (the valleys), snow-world.js (the ground at large), snow-home.js (the home
// map), snow-rivers.js (the running water).
import { WORLD, HOME, STEP, lattice } from '../region.js';
import { scatter } from '../scatter.js';
import { drain } from '../settle.js';
import { fbm, smooth, cubicLattice, cubicAt, noiseOf } from './snow-noise.js';
import { SIZE as HSIZE, BAND, OUT, sLake, SPRING, LAKE_LEVEL, homeWeight, homeFields, homeGround, homeLakeIce } from './snow-home.js';
import { worldOf, W_CHANNELS, W_H, W_U, W_LAKE, W_GLACIER, W_ICE, W_RIDGE } from './snow-world.js';
import { LAKES } from './snow-net.js';
import { coursesOf, carveCourses } from './snow-rivers.js';

export const meta = {
  id: 'snow', name: 'Snow mountain', size: 3072, n: 1024, seaLevel: -500,
  world: WORLD, home: [HOME, HOME],
  start: [1404, 1716], startYaw: 0.72,          // on the moraine below the lake (on the bank of the frozen creek), looking up the valley to the peak
  wind: [4.5, 1.0],           // prevailing wind, m/s (x, z): from the west. Under the 5 m/s that moves loose snow on the
                              // flat but for the gusts, so that it smokes off the ridges and windward slopes, where the air
                              // speeds up, while the valley floor lies still
  airTemp: 5, snowLine: 70,   // +5 degrees at height nought, freezing from 70 m up
  look: 'snow', lakeLevel: 121,
  // a cold bright afternoon: the sun in the west-south-west, the valley floor in light, long blue shadows
  sky: { sunDir: [-0.70, 0.50, 0.42], sunColor: [1.0, 0.92, 0.82, 2.15], skyTop: [0.08, 0.22, 0.55], skyMid: [0.46, 0.64, 0.84], skyHorizon: [0.88, 0.79, 0.74],
    fog: [0.76, 0.82, 0.90, 0.00022], hazeHeight: 320, hazeFloor: 30, farHaze: 16500, exposure: 0.39, leaf: [0.06, 0.11, 0.06, 0.15], dust: [0.90, 0.93, 0.98] },
  weather: { cloudiness: 0.50, humidity: 0.80, gust: 0.35, shed: 0 },
  // the colours of the bare land here (see the palette in the frame's numbers): deep alpine granite, scree, cold moss/turf
  palette: { rockDark: [0.14, 0.15, 0.17], rockLight: [0.33, 0.34, 0.36], rockPale: [0.48, 0.49, 0.50], banding: 0.08,
    earthDark: [0.13, 0.11, 0.09], earthLight: [0.24, 0.21, 0.17], sandDark: [0.34, 0.31, 0.26], sandLight: [0.48, 0.44, 0.38],
    gravelDark: [0.21, 0.21, 0.22], gravelLight: [0.36, 0.36, 0.37], turfDry: [0.25, 0.22, 0.12], turfGreen: [0.068, 0.112, 0.055] },
  // none grow here by themselves; these are what the bloom power brings up: alpine flowers (gentian blue, white,
  // alpenrose pink), and short mountain grass
  flowers: { colors: [[0.16, 0.28, 0.78], [0.90, 0.91, 0.90], [0.78, 0.30, 0.48]], centre: [0.80, 0.64, 0.18], stem: [0.09, 0.17, 0.07], cup: 0.45, head: 0.08, height: 0.28 },
  grass: { green: [0.072, 0.132, 0.056], dry: [0.31, 0.28, 0.14] },
};

const FINE = 12, COARSE = 42;      // the world's lattice (m): for a window of the game; for the whole at a coarse grain
const MARGIN = 64;                 // cells: the margin the game builds a window with (where water comes in from up stream)

// how far a spot lies inside the home map (m; below 0 outside it)
const inside = (x, z) => Math.min(x - HOME, z - HOME, HOME + HSIZE - x, HOME + HSIZE - z);
// (the world's lattice is not worked out deep inside the home map, where only the map shows)
const needed = (x, z, st) => inside(x, z) < BAND + 3 * st;

// The ground at a spot (world x, z) from its parts: w how much of the home map shows there; hw, u the world's ground
// there and how far up its valley side (m out from the floor's edge), from its lattice; F the home map's fields.
// Both get fine detail of the same kind: rough knolls on the slopes, hummocks on the floors (the home map's from the
// noise it was made with, the world's from its own, quicker). fine = false: the coarse whole (the 110 m noise only).
function compose(x, z, w, hw, u, F, seed, fine, D) {
  let h = 0;
  if (w < 1) {
    const t = u / 900;
    h = hw + D.fbm(x / 110, z / 110, fine ? 4 : 3) * 16 * smooth(0, 0.4, t);
    if (fine) {
      h += D.fbm(x / 34 + 50, z / 34, 3) * 3.5 * smooth(0.02, 0.3, t);
      if (t < 0.2) h += D.fbm(x / 60 - 70, z / 60, 3) * 2.2 * (1 - smooth(0, 0.2, t));
    }
  }
  if (w > 0) {
    const xh = x - HOME, zh = z - HOME, hh = homeGround(F, xh, zh, seed, fine, fine ? NaN : fbm(xh / 110, zh / 110, 3, seed + 9));
    h = w >= 1 ? hh : h + (hh - h) * w;
  }
  return h;
}

// The world's ground at any spot, exactly as a window of the game builds it (before the beds are carved): for the
// rivers' courses, which are worked out once for the whole world. The lattice's nodes are kept as they are made.
const points = new Map();
function pointGround(seed) {
  let g = points.get(seed);
  if (g) return g;
  const W = worldOf(seed), cache = new Map(), tmp = new Float32Array(W_CHANNELS), D = noiseOf(seed + 9);
  const F = homeFields({ x0: HOME - OUT, z0: HOME - OUT, n: (HSIZE + 2 * OUT) / FINE, cell: FINE }, seed);
  const node = (i, j) => {
    const key = (i + 64) * 8192 + j + 64;
    let a = cache.get(key);
    if (!a) {
      a = new Float32Array(2);
      if (needed(i * FINE, j * FINE, FINE)) { W.node(i * FINE, j * FINE, tmp, 0); a[0] = tmp[W_H]; a[1] = tmp[W_U]; }
      cache.set(key, a);
    }
    return a;
  };
  const hAt = (i, j) => node(i, j)[0];
  g = (x, z) => {
    const w = homeWeight(x, z);
    let hw = 0, u = 0;
    if (w < 1) {
      hw = cubicAt(x, z, FINE, hAt);
      // (blended as the lattice's lin does)
      const fx = x / FINE, fz = z / FINE, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
      const p = node(i, j)[1], q = node(i + 1, j)[1], r = node(i, j + 1)[1], s = node(i + 1, j + 1)[1];
      u = p + (q - p) * a + (r - p + (s - r - q + p) * a) * b;
    }
    return compose(x, z, w, hw, u, F, seed, true, D);
  };
  points.set(seed, g); if (points.size > 4) points.delete(points.keys().next().value);
  return g;
}

// No lone towers of rock: a cell stands no more than 1.2 m above the highest of its four neighbours (a needle so
// thin would have broken off). (Two cells side by side cannot both stand above all their neighbours, and one brought
// down still stands above the neighbours it stood over: one sweep does it.)
function untower(n, ground) {
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, m = Math.max(ground[k - 1], ground[k + 1], ground[k - n], ground[k + n]);
    if (ground[k] > m + 1.2) ground[k] = m + 1.2;
  }
}

// The snow comes to rest before the game opens: none standing more than tan x cell over any of its four neighbours
// (the simulation's own rule, as settle.js has it: the tops of ground, sand and snow), and no lone column of it (none
// more than 1.2 m above the highest of its four neighbours, ice counted: one so thin would blow away). Snow is taken
// off until both hold, looking again only at the neighbours of a cell that lost some. (The edge of the view holds.)
function restSnow(n, cell, ground, layers, ice, tan) {
  const N = n * n, T = tan * cell, list = new Int32Array(N), queued = new Uint8Array(N);
  let head = 0, count = 0;
  const add = k => { if (queued[k] || layers[k * 4 + 1] <= 0) return; queued[k] = 1; list[(head + count) % N] = k; count++; };
  for (let k = 0; k < N; k++) add(k);
  while (count > 0) {
    const k = list[head]; head = (head + 1) % N; count--; queued[k] = 0;
    const i = k % n, j = (k - i) / n;
    let low = Infinity, high = -Infinity;
    if (i > 0) { const q = k - 1, t = ground[q] + layers[q * 4] + layers[q * 4 + 1]; if (t < low) low = t; if (t + ice[q] > high) high = t + ice[q]; }
    if (i < n - 1) { const q = k + 1, t = ground[q] + layers[q * 4] + layers[q * 4 + 1]; if (t < low) low = t; if (t + ice[q] > high) high = t + ice[q]; }
    if (j > 0) { const q = k - n, t = ground[q] + layers[q * 4] + layers[q * 4 + 1]; if (t < low) low = t; if (t + ice[q] > high) high = t + ice[q]; }
    if (j < n - 1) { const q = k + n, t = ground[q] + layers[q * 4] + layers[q * 4 + 1]; if (t < low) low = t; if (t + ice[q] > high) high = t + ice[q]; }
    const base = ground[k] + layers[k * 4];
    let most = low + T - base;
    if (i > 0 && j > 0 && i < n - 1 && j < n - 1 && high + 1.2 - base - ice[k] < most) most = high + 1.2 - base - ice[k];
    if (layers[k * 4 + 1] <= most + 1e-4) continue;
    layers[k * 4 + 1] = most > 0 ? most : 0;
    if (i > 0) add(k - 1); if (i < n - 1) add(k + 1); if (j > 0) add(k - n); if (j < n - 1) add(k + n);
  }
}

// The range beyond the home map as it looks from afar, late in the season (the home map is as it was): from a cell's
// height h, the lie of its ground (gx, gz, slope), how near a ridge it is (ridge: how far above it the next valley's
// side would stand, near 0 on a crest), how far a glacier's surface stands above it (glac), what stands on it (on)
// and what has been worked out for it so far: what lies on it instead.
//   - a snow line: below it the slopes are bare (scree and alpine turf, the rock showing), snow left only in drifts;
//     lower on the faces turned from the sun (it is in the west-south-west) and higher on those turned to it, and
//     wandering with the country; glaciers reach down below it
//   - bands of harder rock crossing the steeper faces, each at its own level, too steep for the snow to stay on
//   - crests scoured bare by the wind (from the west) on their windward side
//   - the margins of the glaciers: moraines of dark scree where the ice thins out at its edge
// (Every term is a function of the spot and the ground there, the same in a window of the game and in the coarse
// whole: the coarse whole's wide cells see gentler slopes, so it is given a little more slope to match.)
const BL = { snow: 0, rock: 0, scree: 0, green: 0, turf: 0 };
const SUNX = -0.857, SUNZ = 0.514;
function beyondLook(x, z, h, gx, gz, slope, ridge, glac, on, iceHere, snow, rock, scree, green, M, coarse) {
  const sl = coarse ? slope * 1.2 : slope;
  const sunny = slope > 0.02 ? -(gx * SUNX + gz * SUNZ) / slope * smooth(0.06, 0.3, sl) : 0;
  const line = 560 + 230 * sunny + 150 * M.gn(x / 2600 + 7.1, z / 2600);
  const above = smooth(line - 140, line + 40, h);
  // (below the line: snow only in drifts, more of them near the line; the ground bare scree and turf)
  const drift = smooth(0.1, 0.5, M.gn(x / 160 - 3.3, z / 160)) * smooth(line - 300, line - 40, h);
  let sn = snow * (above + (1 - above) * 0.55 * drift);
  let rk = rock, sc = scree, gr = green, tf = 0;
  if (sl > 0.45) rk = Math.max(rk, smooth(0.62, 1.0, sl));
  const bare = (1 - above) * (on === 0 ? 1 : 0) * (1 - drift);
  sc = Math.max(sc, bare * (0.35 + 0.4 * smooth(0.3, 0.6, sl)));
  if (h > 60) { const alp = bare * smooth(0.7, 0.3, sl) * smooth(60, 120, h) * (0.6 + 0.4 * smooth(-0.3, 0.3, M.gn(x / 420 + 1.7, z / 420))); gr = Math.max(gr, 0.38 * alp); tf = 0.22 * alp; }
  // rock bands: beds some 30 m thick every 90-130 m up, their levels wandering slowly (thick enough for the coarse
  // whole's 21 m cells to show)
  if (sl > 0.36 && on === 0) {
    const ph = (h + 40 * M.gn(x / 1100 - 9.2, z / 1100)) / (110 + 20 * M.gn(x / 3000, z / 3000 + 4.4)), t = ph - Math.floor(ph);
    const band = smooth(0.0, 0.04, t) * smooth(0.32, 0.24, t) * smooth(0.36, 0.6, sl) * smooth(120, 260, h);
    sn *= 1 - 0.9 * band; rk = Math.max(rk, 0.95 * band);
  }
  // wind-scoured crests (the windward side most, rising with the wind from the west)
  if (ridge < 40 && h > 150) {
    const crest = smooth(40, 6, ridge) * smooth(150, 400, h), windward = smooth(-0.1, 0.25, gx * 0.976 + gz * 0.217);
    const scour = crest * (0.45 + 0.55 * windward);
    sn *= 1 - 0.85 * scour; rk = Math.max(rk, 0.75 * scour * smooth(0.15, 0.4, sl)); sc = Math.max(sc, 0.6 * scour);
  }
  // a glacier's margins: lateral moraines, its own scree, no snow
  if (glac > -8 && glac < 5 && (on === 3 || on === 0) && iceHere < 6) {
    const mor = smooth(-8, -2, glac) * smooth(5, 1, glac);
    sn *= 1 - 0.9 * mor; sc = Math.max(sc, mor); rk = Math.max(rk, 0.3 * mor);
  }
  BL.snow = sn; BL.rock = Math.min(1, rk); BL.scree = Math.min(1, sc); BL.green = gr; BL.turf = tf;     // (green: the turf's colour only)
  return BL;
}

export function generate(v, seed, progress, info) {
  const coarse = !!(info && info.coarse), fine = !coarse;
  const n = v.n, cell = v.cell, x0 = v.x0, z0 = v.z0, size = n * cell, N = n * n;
  const ground = new Float32Array(N);
  const layers = new Float32Array(N * 4);       // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(N * 4);         // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(N * 4);          // for the picture: rock, scree, -, how green
  const ice = new Float32Array(N);              // ice lying on the ground as the place opens (lakes, glaciers, the frozen creek)
  const veg = fine ? new Uint8Array(N * 6) : null;   // pines(spruce), grass, juniper shrub, douglas fir, alpine larch, forest understorey
  const damp = new Uint8Array(N);               // the water table: the least wetness each cell keeps (0..255 = 0..1)
  const wl = Math.hypot(meta.wind[0], meta.wind[1]), wx = meta.wind[0] / wl, wz = meta.wind[1] / wl;
  const lapse = meta.airTemp / meta.snowLine;

  // ---- the world at large, on its lattice; the home map's fields where the view reaches it
  const W = worldOf(seed), st = fine ? FINE : COARSE, D = noiseOf(seed + 9), M = noiseOf(seed + 21);
  const L = cubicLattice(v, st, (x, z, out, o) => { if (needed(x, z, st)) W.node(x, z, out, o); else out[o + W_LAKE] = -1; }, W_CHANNELS);
  const F = homeFields(v, seed);
  if (progress) progress(0.3);

  // ---- the ground
  const Wt = new Float32Array(N);
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, k = j * n + i, w = homeWeight(x, z);
      let hw = 0, u = 0;
      if (w < 1) { hw = L.get(x, z, W_H); u = L.lin(x, z, W_U); }
      ground[k] = compose(x, z, w, hw, u, F, seed, fine, D);
      Wt[k] = w;
    }
  }
  if (progress) progress(0.55);

  // ---- the beds of the running water (the home stream, the rivers), carved in
  let courses = null, bed = null, bedDist = null, bedLevel = null, bedAlong = null;
  if (fine) {
    courses = coursesOf(seed, W.net, pointGround(seed));
    bed = new Int16Array(N); bedDist = new Float32Array(N).fill(Infinity); bedLevel = new Float32Array(N); bedAlong = new Float32Array(N);
    carveCourses(courses, v, ground, bed, bedDist, bedLevel, bedAlong);
    untower(n, ground);
  }
  if (progress) progress(0.6);

  // ---- lakes and glaciers: what stands on each cell (0 nothing, 1 a frozen lake, 2 open water, 3 a glacier)
  const what = new Uint8Array(N), lakeLvl = new Float32Array(N).fill(-1e9);
  for (let j = 0; j < n; j++) {
    const z = z0 + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * cell, k = j * n + i, w = Wt[k];
      let h = ground[k];
      // the home map's lake: ice to its level, on a bed of stones raised under it
      if (w > 0 && F) {
        const li = homeLakeIce(h, F.get(x - HOME, z - HOME, 0), F.get(x - HOME, z - HOME, 1));
        if (li > 0) { ice[k] = li; ground[k] = LAKE_LEVEL - li; what[k] = 1; lakeLvl[k] = LAKE_LEVEL; continue; }
      }
      if (w >= 1) continue;
      // the world's lakes: open water where the air is above freezing, ice up high
      const lk = L.near(x, z, W_LAKE);
      if (lk >= 0) {
        const lv = LAKES[lk].level;
        lakeLvl[k] = lv;
        if (h < lv) {
          if (lv < meta.snowLine) { layers[k * 4 + 3] = lv - h; what[k] = 2; }
          else { const t = Math.min(lv - h, 0.4 + 1.1 * smooth(0.5, 3, lv - h)); ice[k] = t; ground[k] = lv - t; what[k] = 1; }
          continue;
        }
      }
      // a glacier
      // (its surface smooth over the ground's hummocks, but no deeper than it is at the nodes round about: no pockets
      // of ice on the steep ground between them)
      const gl = Math.min(60, L.lin(x, z, W_GLACIER) - h, L.lin(x, z, W_ICE) + 3) * (1 - w);
      if (gl > 0.05) { ice[k] = gl; what[k] = 3; }
    }
  }
  if (progress) progress(0.65);

  // ---- how the prevailing wind meets the land (as the simulation's wind stage works it out, on its 12 m grid):
  // faster up a windward face, slack below a step down from up wind
  const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, Math.floor((z - z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor((x - x0) / cell)))];
  const expo = fine ? lattice(v, 12, (x, z) => {
    const h0 = gAt(x, z), up = f => gAt(x - wx * 12 * f, z - wz * 12 * f);
    const rise = (gAt(x + wx * 18, z + wz * 18) - up(1.5)) / 36;
    const shade = Math.max((up(1.5) - h0) / 18, (up(4) - h0) / 48, (up(9) - h0) / 108) - 0.1;
    return Math.min(1.7, Math.max(0.45, 1 + 2 * rise)) * (1 - 0.88 * Math.min(1, Math.max(0, shade * 3.5)));
  }) : null;

  // ---- what lies on the land, and what grows on it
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
      // the bed of running water here: how far from its middle, how high above its bottom, how far along it
      const b = bed ? bed[k] : 0, c = b ? courses[b - 1] : null;
      const sd = b ? bedDist[k] : 1e9, above = b ? h - bedLevel[k] : 1e9, sAlong = b ? bedAlong[k] : 0;
      // the home map's valley (where it shows): how far from its line, how far along it
      const hd = w > 0 ? F.get(xh, zh, 0) : 1e9, hs = w > 0 ? F.get(xh, zh, 1) : 0;
      // ---- the frozen creek: where the air over the home stream's bed is below freezing, a thin band of ice in its
      // bottom (above where the stream comes out)
      if (c && c.home && sAlong < c.springS && on === 0) iceHere = Math.max(iceHere, 0.3 * smooth(4, 1.5, sd) * smooth(66, 76, h) * smooth(0, 30, sAlong));
      // ---- snow: above the snow line, deepest on gentle ground and on the lee of the ridges, little on steep rock
      let snow = 0;
      const cold = h < 35 ? 0 : h > 109 ? 1 : smooth(meta.snowLine - 22, meta.snowLine + 26, h + M.gn(x / 70 + 11.3, z / 70) * 12);
      const holds = smooth(0.95, 0.5, slope);
      if (cold > 0 && holds > 0) {
        const lee = Math.max(0, -(gx * wx + gz * wz));                               // ground falling away down wind
        snow = cold * holds * (0.7 + 1.5 * smooth(90, 330, h) + 2.6 * smooth(0.12, 0.5, lee) * smooth(150, 260, h) + (fine ? M.fbm(x / 45 - 23.1, z / 45, 3) * 0.5 : 0));
        // the wind takes some off the faces it climbs (a third is left: packed, it holds) and leaves more where it slackens
        const ex = expo ? expo(x, z) : 1;
        snow *= (0.35 + 0.65 * smooth(7.0, 5.0, ex * wl)) * (1 + 0.35 * smooth(0.8, 0.4, ex));
        // none in the beds of running water
        snow *= smooth(3, 10, sd);
      }
      // on lake ice and glaciers a dusting, blown into drifts; none on the frozen creek or on open water
      if ((on === 1 || on === 3) && sd > 6) snow = 0.06 + 0.10 * Math.max(0, M.gn(x / 25 + 35.7, z / 25));
      else if (on === 1 || on === 2 || iceHere > 0 && on === 0) snow = 0;
      snow = Math.max(0, snow);
      // ---- bare land
      let rock = slope < 0.5 ? 0 : Math.max(smooth(0.75, 1.15, slope), smooth(0.5, 0.9, slope) * smooth(0.2, 0.6, (fine ? M.fbm(x / 38 - 47.9, z / 38, 3) : 0) + 0.3));
      let scree = smooth(0.38, 0.62, slope) * (1 - rock) + smooth(10, 3, sd) * 0.9;
      const low = 1 - smooth(meta.snowLine - 30, meta.snowLine + 5, h);
      const patch = low > 0 && fine ? M.fbm(x / 40 + 59.5, z / 40, 3) : 0;
      let green = on === 2 ? 0 : low * smooth(0.5, 0.2, slope) * (0.55 + 0.45 * smooth(-0.3, 0.3, patch));
      // ---- the range beyond the home map as it is seen from afar (see beyondLook)
      let turf = 0, alpG = 0;
      const far = smooth(0, 500, -inside(x, z));
      if (far > 0) {
        const B = beyondLook(x, z, h, gx, gz, slope, L.lin(x, z, W_RIDGE), on === 3 || on === 0 ? L.lin(x, z, W_GLACIER) - h : -99, on, iceHere, snow, rock, scree, green, M, coarse);
        snow += (B.snow - snow) * far; rock += (B.rock - rock) * far; scree += (B.scree - scree) * far; alpG = B.green * far; turf = B.turf * far;
      }
      // ---- plants: pines from the valley floors up to the tree line, on ground that is not too steep; grass low down
      // (a thick forest low down, thinning to the tree line at about 200 m; the beds of running water are kept clear,
      // and the middle of the home valley below the moraine)
      let clear = smooth(6, 14, sd);
      if (w > 0) clear += (Math.min(smooth(8, 22, hd + (hs > sLake + 150 ? 0 : 100)), clear) - clear) * w;
      const bare = on === 1 || on === 2 || iceHere > 0 ? 0 : 1;
      const treeBand = smooth(16, 30, h) * smooth(205, 135, h);
      // (how steep they climb wanders with a 60-150 m noise, the same in a window of the game and in the coarse whole:
      // the forest's edge at the foot of a valley wall is ragged, here a tongue of trees up the wall, there a bay of
      // open snow, not a ruler-straight line where the slope steepens)
      // (scaled to fill -1..1: the two octaves' sum alone is mostly within +-0.36)
      const edgeN = Math.max(-1, Math.min(1, 2.6 * (M.gn(x / 130 + 31.7, z / 130 - 12.9) * 0.6 + M.gn(x / 62 - 8.3, z / 62 + 44.1) * 0.4)));
      // (and where it is low, bays of open snow reach in from the foot of a wall: the slope over 36 m each way, which
      // climbs over the last 30 m of a flat floor before the wall, the same as a coarse cell's own slope)
      let bay = 1;
      if (edgeN < 0 && treeBand > 0) {
        const o = Math.max(1, Math.round(36 / cell)), iW = Math.max(0, i - o), iE = Math.min(n - 1, i + o), jS = Math.max(0, j - o), jN = Math.min(n - 1, j + o);
        const wide = Math.hypot((ground[j * n + iE] - ground[j * n + iW]) / ((iE - iW) * cell), (ground[jN * n + i] - ground[jS * n + i]) / ((jN - jS) * cell));
        bay = 1 + edgeN * smooth(0.05, 0.22, wide);
      }
      const pines = treeBand > 0 && slope < 0.95 && bare ? treeBand * smooth(0.75 + 0.20 * edgeN, 0.35 + 0.25 * edgeN, slope) * bay * smooth(-0.24, 0.10, (fine ? M.fbm(x / 85 - 71.3, z / 85, 3) : 0) + 0.05) * clear : 0;
      const grass = green * clear * bare;
      // low shrubs: dark mounds of juniper among and above the trees, up to where only snow and rock are left
      const shrub = h > 20 && h < 250 && slope < 0.6 && bare ? smooth(20, 40, h) * smooth(250, 190, h) * smooth(0.6, 0.3, slope) * smooth(0.10, 0.34, (fine ? M.fbm(x / 30 + 83.1, z / 30, 2) : 0) + 0.1) * clear : 0;
      // ---- the water table: damp low ground, wet along running water and round the lakes (less where frozen)
      const warm = smooth(-0.5, 0.5, meta.airTemp - lapse * h);
      const shore = on === 1 || on === 2 ? 1 : smooth(1.5, 0.2, h - lakeLvl[k]);
      const homeShore = w > 0 && hd < 330 && hs > sLake - 330 && hs < sLake + 150 ? 1 : 0;
      const wet = on === 2 ? 1 : Math.max(low * 0.3,
        c ? (sAlong >= c.springS ? 0.85 : 0.45) * smooth(2.5, 0.3, above) * smooth(30, 8, sd) : 0,
        0.6 * (on === 1 && sd > 6 ? 1 : Math.max(shore * (1 - w), smooth(1.5, 0.2, h - LAKE_LEVEL) * homeShore * w))) * (0.5 + 0.5 * warm);
      layers[k * 4 + 1] = snow; ice[k] = iceHere;
      damp[k] = Math.round(255 * Math.min(1, wet));
      soil[k * 4] = Math.min(1, grass * 0.8 + pines * 0.5 + shrub * 0.5 + turf) * (snow > 0.3 ? 0.4 : 1) * bare;
      soil[k * 4 + 1] = rock; soil[k * 4 + 2] = damp[k] / 255; soil[k * 4 + 3] = Math.min(1, pines);
      if (veg) {
        const ok = rock > 0.4 ? 0 : 1;
        const specN = M.gn(x / 170 + 19.3, z / 170 - 41.7);
        const dougW = smooth(158, 78, h) * smooth(0.06, -0.24, specN);
        const larchW = Math.max(smooth(86, 152, h) * 0.72 * smooth(-0.18, 0.14, specN), smooth(0.14, 0.36, specN));
        const spruceW = Math.max(0.28, 1.0 - dougW * 0.80 - larchW * 0.74);
        const pTot = Math.min(1, pines);
        veg[k * 6] = Math.round(255 * Math.min(1, pTot * spruceW * 1.15) * ok);
        veg[k * 6 + 1] = Math.round(255 * Math.min(1, grass) * (rock > 0.4 || snow > 0.25 ? 0 : 1));
        veg[k * 6 + 2] = Math.round(255 * Math.min(1, shrub) * ok);
        veg[k * 6 + 3] = Math.round(255 * Math.min(1, pTot * dougW * 1.35) * ok);
        veg[k * 6 + 4] = Math.round(255 * Math.min(1, pTot * larchW * 1.30) * ok);
        veg[k * 6 + 5] = Math.round(255 * Math.min(1, pTot * 0.85 + shrub * 0.45) * (rock > 0.4 || snow > 0.35 ? 0 : 1));
      }
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, scree)); paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(green, alpG)));
    }
  }
  if (progress) progress(0.9);
  if (coarse) return { ground, layers, soil, paint, ice, sources: [], plants: null, damp };

  // The snow comes to rest before the game opens (it stands at 0.84; a little under that, so that no slope is on the
  // point of letting go the moment the game opens).
  restSnow(n, cell, ground, layers, ice, 0.78);
  if (progress) progress(0.93);
  // The beds run all the way down: every hollow in them filled to its sill, from where the water leaves them (the
  // view's edge, a lake; and, so that any window cut out of the view has its own, every line of the world's grid
  // of steps that a bed crosses)
  const mark = new Uint8Array(N), per = STEP / cell, ci0 = Math.round(x0 / cell), cj0 = Math.round(z0 / cell);
  const onStep = q => { const r = ((q % per) + per) % per; return r === 0 || r === per - 1; };
  for (let k = 0; k < N; k++) {
    if (!bed[k] || bedDist[k] > 3) continue;
    const i = k % n, j = (k - i) / n;
    const out = i === 0 || j === 0 || i === n - 1 || j === n - 1 || (Number.isInteger(per) && (onStep(ci0 + i) || onStep(cj0 + j))) || what[k] === 2;
    mark[k] = out ? 2 : 1;
  }
  drain(n, cell, ground, layers, ice, mark);
  if (info) info.beds = { stream: mark };
  if (progress) progress(0.95);
  // Water running in the beds from the springs down, as it will once the springs have filled them.
  for (let k = 0; k < N; k++) if (mark[k] === 1 && bedAlong[k] >= courses[bed[k] - 1].springS) layers[k * 4 + 3] = 0.08;
  const plants = scatter(v, [
    // Alpine Norway Spruce: dense valley & flank forests + lone meadow spruces with young sibling saplings!
    { name: 'pine', spacing: 5.4, of: k => veg[k * 6] / 255 * 0.90, size: [0.55, 1.48], seed: seed + 101,
      siblings: { max: 2, radius: [3.0, 6.8], sizeScale: [0.46, 0.76], chance: 0.62, sparseMax: 0.42 } },
    // Towering Redwood / Douglas Fir cathedral stands on sheltered lower & mid valley slopes!
    { name: 'douglas', spacing: 7.4, of: k => veg[k * 6 + 3] / 255 * 0.86, size: [0.76, 1.36], seed: seed + 119,
      siblings: { max: 1, radius: [3.6, 7.2], sizeScale: [0.55, 0.84], chance: 0.48 } },
    // Feathery golden-green Alpine Mountain Larch groves on sunlit upper ridges & glade borders!
    { name: 'larch', spacing: 6.4, of: k => veg[k * 6 + 4] / 255 * 0.86, size: [0.64, 1.38], seed: seed + 123,
      siblings: { max: 1, radius: [3.0, 6.2], sizeScale: [0.54, 0.82], chance: 0.50 } },
    // Undergrowth clustered under conifer canopies & timberline: Alpine Juniper, Forest Bushes, Sword Ferns & Grass
    { name: 'shrub', spacing: 3.4, of: k => veg[k * 6 + 2] / 255 * 0.82, size: [0.65, 1.50], seed: seed + 107 },
    { name: 'bush', spacing: 4.4, of: k => veg[k * 6 + 5] / 255 * 0.52, size: [0.65, 1.35], seed: seed + 127 },
    { name: 'woodfern', spacing: 3.8, of: k => veg[k * 6 + 5] / 255 * 0.62, size: [0.72, 1.35], seed: seed + 131 },
    { name: 'grass', spacing: 1.5, of: k => veg[k * 6 + 1] / 255 * 0.80, size: [0.70, 1.30], seed: seed + 105 },
  ]);
  if (progress) progress(0.99);
  // The springs: the melt water comes out of the scree where a valley floor is warm enough, about a cubic metre a
  // second (the rate is metres of water a second at its middle). Where a course comes into the window from a spring
  // outside it, the water coming down it wells up where it comes in. (The home map's spring first: the simulation
  // takes the first four.)
  const sources = [], inset = MARGIN * cell;
  const within = (x, z, m) => x >= x0 + m && z >= z0 + m && x < x0 + size - m && z < z0 + size - m;
  const springs = [], entries = [];
  for (const c of courses) {
    const sp = c.home ? [HOME + SPRING[0], HOME + SPRING[1]] : c.spring;
    if (within(sp[0], sp[1], inset)) { const s = { x: sp[0] - x0, z: sp[1] - z0, rate: 0.03, radius: 6 }; if (c.home) springs.unshift(s); else springs.push(s); continue; }
    for (let q = 0; q < c.X.length; q++) if (c.S[q] >= c.springS && within(c.X[q], c.Z[q], inset)) { entries.push({ x: c.X[q] - x0, z: c.Z[q] - z0, rate: 0.03, radius: 6 }); break; }
  }
  for (const s of springs.concat(entries)) sources.push(s);
  return { ground, layers, soil, paint, ice, sources, plants, damp };
}
