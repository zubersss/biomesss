// The Jungle (the owner, 2026-12-07: "add different trees of different shapes have monkeys that climb some of the
// trees call this biome the jungle with a lot of trees of different kinds and animals and natives as well").
// A world of steep green hills under an unbroken roof of forest: the canopy trees (gpu/plants.js broadleaf) stand
// close, giant emergents (kapok) rise over the roof here and there, tree ferns, banana plants and scrub fill the shade
// under them, and palms lean over the water. Lakes lie in the hollows, each with a band of open meadow round it, and
// glades open in the forest here and there: there the natives build their villages (game/villages.js finds them:
// low canopy, water near) and the tall grass and the flowers grow. The air is warm, wet and hazy, the clouds low.
// The start is in a glade on a low rise, a lake below it in the way the player first looks.
import { fbm, ridged, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { WORLD, HOME, lattice, features, nearEdge } from '../region.js';

const START = [1536, 1536], YAW = 0.6;
export const meta = {
  id: 'jungle', name: 'Jungle', size: 3072, n: 1024, seaLevel: -500,
  world: WORLD, home: [HOME, HOME], start: START, startYaw: YAW,
  wind: [2.2, 0.9],          // (the forest's air is still: a breath from the west)
  airTemp: 29, snowLine: 9000,
  look: 'prairie',
  // a hot, wet late morning: the sun high, the light white-gold, a pale blue sky going milky at the horizon, a green
  // haze over the far ridges
  sky: { sunDir: [-0.42, 0.64, 0.30], sunColor: [1.0, 0.92, 0.78, 2.30], skyTop: [0.08, 0.24, 0.54], skyMid: [0.44, 0.60, 0.78], skyHorizon: [0.80, 0.85, 0.82],
    fog: [0.60, 0.70, 0.67, 0.00028], hazeHeight: 300, hazeFloor: 30, farHaze: 9000, exposure: 0.41, leaf: [0.09, 0.18, 0.045, 0.3], dust: [0.34, 0.28, 0.20] },     // leaf: what a storm tears loose here is green leaves
  weather: { cloudiness: 0.6, humidity: 0.88, gust: 0.4, shed: 0 },
  // rich damp rainforest red-umber soil, dark mossy basalt rock, deep forest humus floor (no neon lime!)
  palette: { rockDark: [0.13, 0.14, 0.12], rockLight: [0.25, 0.26, 0.22], rockPale: [0.38, 0.38, 0.33], banding: 0.25,
    earthDark: [0.11, 0.068, 0.040], earthLight: [0.22, 0.135, 0.074], sandDark: [0.30, 0.20, 0.12], sandLight: [0.44, 0.31, 0.19],
    gravelDark: [0.20, 0.18, 0.15], gravelLight: [0.32, 0.30, 0.25], turfDry: [0.125, 0.145, 0.058], turfGreen: [0.042, 0.112, 0.036] },
  // the small flowers: hibiscus red, orchid purple, a warm tropical orange
  flowers: { colors: [[0.76, 0.14, 0.24], [0.54, 0.20, 0.64], [0.84, 0.46, 0.09]], centre: [0.80, 0.70, 0.25], stem: [0.07, 0.17, 0.05], cup: 0.3, head: 0.08, height: 0.5 },
  grass: { green: [0.050, 0.130, 0.040], dry: [0.165, 0.185, 0.075] },
};

export function generate(v, seed = 7, progress, info) {
  const n = v.n, cell = v.cell, N = n * n, coarse = !!(info && info.coarse);
  const ground = new Float32Array(N), layers = new Float32Array(N * 4), soil = new Float32Array(N * 4), paint = new Uint8Array(N * 4);
  const bloom = new Uint8Array(N), bloomKind = new Uint8Array(N), tall = new Uint8Array(N), damp = new Uint8Array(N);
  const veg = new Uint8Array(N * 5);      // how thickly each grows: canopy trees, emergents, the understorey, palms, grass
  // steep rounded hills (the ridged noise gives them crests), on long swells
  const big = lattice(v, 48, (x, z) => fbm(x / 2600, z / 2600, 4, seed + 21) * 120 + ridged(x / 950, z / 950, 3, seed + 22) * 55);
  const mid = lattice(v, 12, (x, z) => fbm(x / 170, z / 170, 3, seed + 23) * 6);
  const nG = lattice(v, 12, (x, z) => fbm(x / 650, z / 650, 3, seed + 24));      // where glades open
  const nT = lattice(v, 12, (x, z) => fbm(x / 230, z / 230, 2, seed + 25));      // which trees, and how thick
  const sx = HOME + START[0], sz = HOME + START[1];
  const land0 = (x, z) => 70 + big(x, z) + mid(x, z) + 300 * nearEdge(x, z, 1200);
  // (the start stands on a low rise: the land round it eased toward a gentle mound)
  const land = (x, z) => { const d = Math.hypot(x - sx, z - sz), k = smooth(380, 120, d); return land0(x, z) * (1 - k) + (land0(sx, sz) + 4 * smooth(220, 0, d)) * k; };
  // lakes: one chance in each 1100 m square, and one below the start in the way the player first looks
  const lakes = features(v, 1100, seed + 31, 420, (x, z, rnd) => {
    if (rnd(2) > 0.6 || Math.hypot(x - sx, z - sz) < 700) return null;
    return { x, z, r: 70 + rnd(3) * 150, level: land(x, z) - 2 };
  });
  { const lx = sx + Math.sin(YAW) * 460, lz = sz - Math.cos(YAW) * 460; lakes.push({ x: lx, z: lz, r: 150, level: land(lx, lz) - 2.5 }); }
  for (let j = 0; j < n; j++) {
    // (the lakes this row passes near: the whole world, coarsely, holds a few hundred)
    const zr = v.z0 + (j + 0.5) * cell, row = lakes.filter(p => Math.abs(zr - p.z) < p.r * 2.6);
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = v.x0 + (i + 0.5) * cell, z = zr;
      let h = land(x, z), water = 0, shore = 1e9;
      for (const p of row) {
        if (Math.abs(x - p.x) > p.r * 2.6) continue;
        const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 2.6) continue;
        const bowl = p.level - 4 * smooth(p.r, 0, d) - 0.5;
        h = h + (Math.min(h, bowl + (d / p.r) * 2) - h) * smooth(p.r * 1.8, p.r * 0.9, d);
        // (a low bank round it, so that it does not spill down the hillside: the land below its level raised to a
        // rim, eased back to the land as it is further out (raised to the level all the way out, it stood as a cliff
        // where the lake's reach ended)
        if (d > p.r * 1.02) h += Math.max(0, p.level + 0.6 - h) * smooth(p.r * 2.4, p.r * 1.3, d);
        // (water only in its own bowl: low land round it stays dry behind the bank)
        if (h < p.level && d < p.r * 1.1) water = Math.max(water, p.level - h);
        shore = Math.min(shore, d - p.r);
      }
      ground[k] = h; layers[k * 4 + 3] = water;
      const t = nT(x, z), gd = Math.hypot(x - sx, z - sz);
      // open ground: the glades, the start's clearing, a meadow round each lake
      let open = smooth(0.1, 0.3, nG(x, z));
      open = Math.max(open, smooth(330, 170, gd), smooth(130, 30, shore) * 0.9);
      const wet = water > 0 ? 1 : smooth(110, 0, shore);
      const wood = water > 0 ? 0 : 1 - open;
      // (palms: along the shores, inside the meadow, and here and there at a glade's edge)
      const palm = water > 0 ? 0 : Math.max(smooth(60, 8, shore), 0.25 * open * (1 - open) * 4 * smooth(-0.2, 0.3, t));
      const trees = wood * (0.75 + 0.25 * smooth(-0.5, 0.5, t));
      veg[k * 5] = Math.round(255 * trees);
      veg[k * 5 + 1] = Math.round(255 * wood * (0.3 + 0.7 * smooth(-0.1, 0.35, t)));
      veg[k * 5 + 2] = Math.round(255 * Math.min(1, wood * 0.8 + open * (1 - open) * 1.6));
      veg[k * 5 + 3] = Math.round(255 * palm);
      veg[k * 5 + 4] = water > 0 ? 0 : Math.round(255 * open * smooth(-0.6, 0.1, t + 0.3));
      soil[k * 4] = water > 0 ? 0 : 0.55 + 0.35 * wood;                  // fuel: thick, but wet
      soil[k * 4 + 2] = water > 0 ? 1 : 0.7 + 0.25 * wet;                 // moisture: it seldom burns well
      // (a palm alone at a glade's edge keeps a living crown, 0.34, and still leaves the spot open enough to build on)
      soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, Math.max(trees * 0.95 + palm * 0.7, smooth(0.02, 0.15, palm) * 0.34));
      layers[k * 4 + 2] = water > 0 ? 0 : 0.05 * wood;                   // fallen leaves under the trees
      paint[k * 4 + 3] = Math.round(255 * (0.78 + 0.18 * t));
      tall[k] = water > 0 ? 0 : Math.round(255 * Math.min(1, 0.25 + 0.75 * open) * smooth(-0.7, 0.2, t + 0.2));
      damp[k] = water > 0 ? 255 : Math.round(255 * (0.5 + 0.4 * wet));
      // flowers in the glades
      const fl = water > 0 ? 0 : open * smooth(0.0, 0.5, fbm(x / 90, z / 90, 2, seed + 26) + 0.2);
      bloom[k] = Math.round(255 * fl * 0.5); bloomKind[k] = 0;
    }
    if (progress && (j & 63) === 0) progress(j / n * 0.8);
  }
  // rock on the steep faces (the slope over a cell either way), wet and dark, no trees on it
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, gx = (ground[k + 1] - ground[k - 1]) / (2 * cell), gz = (ground[k + n] - ground[k - n]) / (2 * cell);
    const rock = smooth(0.75, 1.3, Math.hypot(gx, gz));
    if (rock <= 0) continue;
    soil[k * 4 + 1] = rock; paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(120 * rock);
    const keep = 1 - rock; for (let c = 0; c < 5; c++) veg[k * 5 + c] = Math.round(veg[k * 5 + c] * keep);
    soil[k * 4 + 3] *= keep; tall[k] = Math.round(tall[k] * keep);
  }
  const live = k => smooth(0.26, 0.3, soil[k * 4 + 3]);
  const plants = coarse ? null : scatter(v, [
    // Dense unbroken shoulder-to-shoulder rainforest mahogany/fig canopy with hanging vines (locked-30fps budgeted!)
    { name: 'broadleaf', spacing: 8.2, of: k => live(k) * veg[k * 5] / 255 * 0.85, size: [0.84, 1.48], seed: seed + 201,
      siblings: { max: 1, radius: [3.2, 6.0], sizeScale: [0.58, 0.84], chance: 0.16 } },
    // Colossal pale-barked Kapok emergents with fork epiphyte ferns & long draping leafy vines!
    { name: 'kapok', spacing: 42, of: k => live(k) * veg[k * 5 + 1] / 255 * 0.78, size: [0.85, 1.30], seed: seed + 203 },
    // Tall slender tropical rainforest palms framing lakeshores, glades & sunlit forest pockets
    { name: 'junglepalm', spacing: 7.8, of: k => live(k) * veg[k * 5 + 3] / 255 * 0.72, size: [0.78, 1.34], seed: seed + 209,
      siblings: { max: 1, radius: [2.8, 5.4], sizeScale: [0.60, 0.86], chance: 0.36 } },
    // Rich tropical mid-understorey: giant tree ferns & banana groves
    { name: 'fern', spacing: 6.8, of: k => live(k) * veg[k * 5 + 2] / 255 * 0.54, size: [0.78, 1.38], seed: seed + 205 },
    { name: 'banana', spacing: 9.5, of: k => live(k) * veg[k * 5 + 2] / 255 * 0.24, size: [0.82, 1.28], seed: seed + 207 },
    // Lush rainforest floor carpet: big tropical bushes & floor sword ferns budgeted for locked 30 fps!
    { name: 'bush', spacing: 5.8, of: k => veg[k * 5 + 2] / 255 * 0.50, size: [0.95, 1.75], seed: seed + 211 },
    { name: 'woodfern', spacing: 5.8, of: k => Math.min(1, veg[k * 5] / 255 * 0.52 + veg[k * 5 + 2] / 255 * 0.42), size: [1.05, 1.85], seed: seed + 215 },
    { name: 'grass', spacing: 1.7, of: k => veg[k * 5 + 4] / 255 * 0.56, size: [0.70, 1.30], seed: seed + 213 },
  ]);
  if (progress) progress(1);
  return { ground, layers, soil, paint, sources: [], plants, bloom, bloomKind, tall, damp };
}
