// The prairie: rolling grassland under a big sky. It is the one place where flowers grow.
//   everywhere : tall, very dense grass, in swathes of taller and shorter, greener and drier, waving in a steady wind
//   drifts     : wild flowers in broad drifts (bluebonnet blue, paintbrush red, coreopsis yellow), with shorter
//                grass among them; a carpet of them round the hill where the game opens
//   six fields of giant flowers, each kind by itself and well apart: sunflowers, dandelions and daisies near the
//                start (the sunflowers straight ahead in the opening view), and one more of each further out
//   three ponds in hollows, ringed with reeds; six rocky knolls; thorn trees standing alone and in small groves
//   a creek that spills from the north-west pond, winds down to the pond below the start, out over its south rim
//                and on off the map; reeds and lush wet grass along it
// Heights are metres: the land rolls between about 15 and 75 m.
import { fbm, noise2, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { giantField } from '../giants.js';
import { curve, carve } from '../line.js';
import { drain } from '../settle.js';

export const meta = {
  id: 'prairie', name: 'Prairie', size: 3072, n: 1024, seaLevel: -500,
  start: [1536, 1560], startYaw: 0.785,          // on a low hill, looking north-east over the flowers to the sunflowers
  wind: [5.4, 1.4],           // a steady wind from the west, m/s: the grass waves in it; under what tears petals off (9)
                              // or lifts a dandelion's down (8)
  airTemp: 24, snowLine: 6000,
  look: 'prairie',
  // a late summer afternoon: the sun low in the west, to the left of the opening view, so the swells of the land
  // and the waves in the grass are drawn by light and shade; a deep blue sky, warm haze along the horizon
  sky: { sunDir: [-0.78, 0.34, 0.12], sunColor: [1.0, 0.80, 0.56, 2.6], skyTop: [0.09, 0.27, 0.66], skyMid: [0.46, 0.63, 0.86], skyHorizon: [0.96, 0.84, 0.68],
    fog: [0.86, 0.80, 0.70, 0.00014], hazeHeight: 260, hazeFloor: 20, exposure: 0.45, leaf: [0.55, 0.50, 0.22, 0.25], dust: [0.74, 0.68, 0.52] },      // leaf: what a storm tears loose here is dry grass
  weather: { cloudiness: 0.42, humidity: 0.55, gust: 0.6, shed: 0 },
  palette: { rockDark: [0.33, 0.30, 0.26], rockLight: [0.56, 0.52, 0.45], rockPale: [0.70, 0.66, 0.58], banding: 0.45,     // (weathered limestone, warm grey)
    earthDark: [0.20, 0.15, 0.10], earthLight: [0.34, 0.26, 0.17], sandDark: [0.55, 0.47, 0.33], sandLight: [0.72, 0.64, 0.46],
    gravelDark: [0.30, 0.28, 0.24], gravelLight: [0.46, 0.43, 0.37], turfDry: [0.56, 0.47, 0.20], turfGreen: [0.15, 0.30, 0.07] },
  // the small flowers: bluebonnet blue, paintbrush red, coreopsis yellow; open heads standing as high as the short grass round them
  // (small and not too bright: from a little way off a meadow is grass with a tint of colour over it, not confetti)
  flowers: { colors: [[0.30, 0.38, 0.80], [0.86, 0.34, 0.16], [0.95, 0.78, 0.22]], centre: [0.30, 0.16, 0.05], stem: [0.17, 0.35, 0.10], cup: 0.25, head: 0.075, height: 0.55 },
  // the tall grass: where it is green, and where it is dry (and its tips)
  grass: { green: [0.10, 0.30, 0.05], dry: [0.52, 0.47, 0.24] },     // (a deep green in the swales, gold on the crests)
};

// Fields of giant flowers (1 dandelion, 2 daisy, 3 sunflower): three near the start, three further out.
const GIANTS = [{ kind: 3, x: 1642, z: 1454, r: 66 }, { kind: 1, x: 1830, z: 1700, r: 62 }, { kind: 2, x: 1290, z: 1300, r: 60 },
  { kind: 3, x: 2360, z: 2250, r: 74 }, { kind: 1, x: 900, z: 1900, r: 70 }, { kind: 2, x: 2250, z: 900, r: 66 }];
const PONDS = [[1480, 1900, 44], [820, 1050, 60], [2620, 1560, 55]];                                       // x, z, radius
const KNOLLS = [[1150, 1650, 60, 14], [2080, 1180, 80, 22], [1700, 2350, 70, 18], [2500, 620, 90, 26], [560, 560, 80, 24], [700, 2500, 80, 20]];   // x, z, radius, height
// The creek: out of the north-west pond over a notch in its rim, down the low ground (clear of the daisies) into
// the pond below the start, out of that over its south rim, and on south off the map.
export const CREEK = [[820, 1050], [930, 1045], [1040, 1030], [1130, 1035], [1210, 1070], [1290, 1130], [1360, 1200], [1400, 1280], [1395, 1380],
  [1370, 1480], [1360, 1580], [1365, 1680], [1415, 1735], [1460, 1800], [1480, 1900], [1470, 1975], [1420, 2050], [1390, 2140], [1385, 2230],
  [1350, 2320], [1310, 2420], [1300, 2560], [1295, 2700], [1285, 2840], [1265, 2960], [1250, 3120]];

export function generate(v, seed, progress, info) {
  const n = v.n, size = v.n * v.cell;           // STOPGAP: still the old map, whatever the view (to be made a world)
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves (here: dry grass lying loose), water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const paint = new Uint8Array(n * n * 4);        // for the picture: rock, gravel, -, how green
  const veg = new Uint8Array(n * n * 4);          // how thickly plants stand: thorn trees, reeds, shrubs, scrub
  const bloom = new Uint8Array(n * n);            // how thickly flowers grow
  const bloomKind = new Uint8Array(n * n);        // which kind: 0 the small flowers, 1 giant dandelions, 2 giant daisies, 3 sunflowers
  const tall = new Uint8Array(n * n);             // how tall the grass grows (0: none)
  const damp = new Uint8Array(n * n);             // the water table: the least wetness each cell keeps (0..255 = 0..1)

  // slow noises on a coarse grid, blended between
  const cn = 257, cstep = size / (cn - 1);
  const coarse = (a, x, z) => {
    const fx = Math.min(cn - 1.001, Math.max(0, x / cstep)), fz = Math.min(cn - 1.001, Math.max(0, z / cstep)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * cn + i;
    return a[k] + (a[k + 1] - a[k]) * u + (a[k + cn] - a[k] + (a[k + cn + 1] - a[k + cn] - a[k + 1] + a[k]) * u) * v;
  };
  const slow = (scale, octaves, sd) => {
    const a = new Float32Array(cn * cn);
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) a[j * cn + i] = fbm(i * cstep / scale, j * cstep / scale, octaves, sd);
    return (x, z) => coarse(a, x, z);
  };
  const nBig = slow(850, 3, seed + 3), nMid = slow(240, 3, seed + 5), nSwell = slow(110, 2, seed + 17), nBloom = slow(190, 3, seed + 93), nTree = slow(260, 2, seed + 87), nTall = slow(170, 3, seed + 41);
  // the land itself, before ponds and knolls: long rolls, and a low hill where the game opens
  // (bold enough to be seen: rolls of the land some tens of metres high over a kilometre, swells of a few metres
  // between them; it read as flat with half of that)
  const roll = (x, z) => 42 + nBig(x, z) * 32 + nMid(x, z) * 16 + nSwell(x, z) * 4.5 + 9 * smooth(300, 0, Math.hypot(x - meta.start[0], z - meta.start[1]));
  // each pond lies a little below the land round it, which is levelled toward its shore
  const ponds = PONDS.map(p => ({ x: p[0], z: p[1], r: p[2], level: roll(p[0], p[1]) - 1.6 }));

  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
      let h = roll(x, z) + fbm(x / 60, z / 60, 3, seed + 7) * 1.2;
      let rock = 0, gravel = 0, water = 0, wetNear = 0, shore = 0, pondLevel = -Infinity;
      // ---- knolls: grassy hills in steps, rock breaking through in ledges and patches (more of it toward the top),
      // the grass between (one slab of bare rock over the whole top read as a grey pad from afar)
      for (const b of KNOLLS) {
        const d = Math.hypot(x - b[0], z - b[1]);
        if (d < b[2] * 1.5) {
          const w = smooth(b[2] * 1.25, b[2] * 0.25, d + fbm(x / 22, z / 22, 3, seed + 11) * b[2] * 0.3);
          if (w > 0) {
            const st = Math.floor(w * 3) / 3 + smooth(0.55, 1, (w * 3) % 1) / 3; h += (w * 0.45 + st * 0.55) * b[3];
            const ledge = smooth(0.30, 0.75, (w * 3) % 1) * smooth(0.05, 0.25, w);               // (the risers of the steps)
            const patchy = smooth(0.02, 0.22, fbm(x / 13, z / 13, 3, seed + 23) + (w - 0.55) * 0.35);
            rock = Math.max(rock, smooth(0.10, 0.34, w) * Math.max(patchy, ledge * 0.85));
          }
        }
      }
      // ---- ponds: a level margin and a bowl of water
      for (const p of ponds) {
        const d = Math.hypot(x - p.x, z - p.z) + fbm(x / 34, z / 34, 2, seed + 13) * p.r * 0.22;
        if (d < p.r * 2.4) {
          const lvl = smooth(p.r * 2.4, p.r * 1.15, d);
          h = h * (1 - lvl) + (p.level + 0.5) * lvl;
          h -= smooth(p.r * 1.05, p.r * 0.2, d) * 3.4;
          if (d < p.r * 1.3 && h < p.level) water = p.level - h;
          wetNear = Math.max(wetNear, smooth(p.r * 2.6, p.r * 1.1, d));
          shore = Math.max(shore, smooth(p.r * 1.45, p.r * 1.1, d) * smooth(p.r * 0.8, p.r * 1.02, d));
          gravel = Math.max(gravel, smooth(p.r * 1.22, p.r * 1.04, d) * 0.7);
          pondLevel = p.level;
        }
      }
      const open = (1 - smooth(0.2, 0.5, rock)) * (water > 0 ? 0 : 1);          // ground where things can grow
      const patch = fbm(x / 34, z / 34, 3, seed + 81);

      // ---- the fields of giant flowers: nothing else tall grows in them, and the small flowers keep off
      const gf = open < 0.5 || wetNear > 0.6 ? null : giantField(GIANTS, x, z, patch);
      const giant = gf ? gf[1] : 0, off = gf ? 1 - gf[2] : 1;
      // ---- small flowers: broad drifts over the whole prairie, and a carpet round the start
      const drift = smooth(-0.10, 0.22, fbm(x / 58, z / 58, 3, seed + 91));
      const dStart = Math.hypot(x - meta.start[0], z - meta.start[1]);
      const bloomHere = Math.min(1, Math.max(smooth(0.08, 0.36, nBloom(x, z)) * (0.30 + 0.90 * drift), smooth(190, 70, dStart) * (0.55 + 0.6 * drift))) * open * off * (1 - shore);
      // ---- tall grass: everywhere things grow; shorter among the flowers, short turf under the giants and on the shores
      let grass = (0.52 + 0.48 * smooth(-0.25, 0.3, nTall(x, z))) * (0.85 + 0.15 * smooth(-0.3, 0.3, patch));
      grass *= 1 - 0.62 * Math.min(1, bloomHere * 1.4);
      grass = grass * (1 - giant) + 0.10 * giant;
      grass *= open * (1 - 0.7 * shore) * (1 - 0.55 * smooth(0.02, 0.2, rock));
      // ---- thorn trees: alone on the open prairie, in small groves round the ponds; reeds on the shores; shrubs and
      // dry scrub about the knolls
      const thorn = Math.max(smooth(0.04, 0.34, nTree(x, z)) * 0.8, wetNear * smooth(0.95, 0.5, wetNear) * 2.2 * smooth(-0.2, 0.2, patch)) * open * off;
      const reed = shore * (0.5 + 0.5 * smooth(-0.3, 0.2, patch)) * (water > 0.5 ? 0 : 1);
      const about = smooth(0.0, 0.12, rock) * smooth(0.6, 0.25, rock);
      const shrub = about * smooth(0.0, 0.3, patch + 0.1) * off, scrub = about * smooth(0.1, -0.2, patch) * off;
      // ---- the water table: wet swales between the rolls and wet pond shores (by how little they stand above the
      // water), dry crests
      const wet = water > 0 ? 1 : Math.max(0.05, 0.75 * smooth(1.2, 0.15, h - pondLevel), 0.45 * smooth(0.05, 0.35, -nMid(x, z)));

      ground[k] = h;
      // (dry grass lies loose only where the grass is short: under tall grass it is held in the stems)
      layers[k * 4] = shore * 0.12 * (1 - gravel); layers[k * 4 + 2] = water > 0 ? 0 : grass * 0.003 * (1 - smooth(0.25, 0.6, grass)); layers[k * 4 + 3] = water;
      damp[k] = Math.round(255 * wet);
      soil[k * 4] = water > 0 ? 0 : Math.min(1, Math.max(grass * 0.85, bloomHere * 0.45, giant * 0.55, reed * 0.5, shrub * 0.5, scrub * 0.6));
      soil[k * 4 + 1] = rock; soil[k * 4 + 2] = damp[k] / 255; soil[k * 4 + 3] = water > 0 ? 0 : Math.min(1, thorn * 0.55);
      veg[k * 4] = Math.round(255 * Math.min(1, thorn)); veg[k * 4 + 1] = Math.round(255 * Math.min(1, reed));
      veg[k * 4 + 2] = Math.round(255 * Math.min(1, shrub)); veg[k * 4 + 3] = Math.round(255 * Math.min(1, scrub));
      bloom[k] = Math.round(255 * (giant > 0.02 ? giant : bloomHere)); bloomKind[k] = giant > 0.02 ? gf[0] : 0;
      tall[k] = Math.round(255 * Math.min(1, Math.max(0, grass)));
      paint[k * 4] = Math.round(255 * rock); paint[k * 4 + 1] = Math.round(255 * Math.min(1, gravel));
      paint[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0.45 + 0.35 * smooth(-0.3, 0.3, nTall(x, z)) + wetNear * 0.3, giant * 0.95)));
    }
  }

  // ---- the creek: a bed 4 m wide and 0.8 m deep that never rises down stream, notched through the rims of the two
  // ponds at their levels (so that they keep them), and up stream of the pond below the start never under its level
  const cs = curve(CREEK), alongAt = ([x, z]) => { let best = 1e9, s = 0; for (let k = 0; k < cs.length; k += 3) { const d = Math.hypot(cs[k] - x, cs[k + 1] - z); if (d < best) { best = d; s = cs[k + 2]; } } return s; };
  const lower = ponds[0], sLower = alongAt([lower.x, lower.z]), sOut = alongAt(CREEK[1]);
  const creek = carve(n, cell, ground, cs, { half: 2.2, bank: 2, depth: 0.8, side: 0.12, fall: 0.0005,
    water: k => layers[k * 4 + 3], atLeast: s => s < sLower ? lower.level : -Infinity });
  const mark = new Uint8Array(n * n);
  for (let c = 0; c < creek.cells.length; c++) {
    const k = creek.cells[c], d = creek.dist[c], i = k % n, j = (k - i) / n;
    if (layers[k * 4 + 3] > 0) { if (creek.along[c] > sOut) mark[k] = 2; continue; }          // (the ponds: left as they are)
    const above = ground[k] - creek.level[c];
    // the bed: pebbles, and the creek running in it; reeds and lush wet grass on its banks
    const inBed = smooth(2.6, 1.6, d), bank = smooth(1.5, 2.5, d) * smooth(8, 4, d);
    if (d <= 2.5) mark[k] = i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 2 : 1;
    if (d < 2 && mark[k] === 1) layers[k * 4 + 3] = 0.06;          // (the rim of the map drains at once: none there)
    const wet = Math.max(damp[k] / 255, 0.85 * smooth(1.5, 0.2, above) * smooth(25, 5, d), inBed);
    damp[k] = Math.round(255 * wet); soil[k * 4 + 2] = damp[k] / 255;
    tall[k] = Math.round(tall[k] * (1 - inBed)); bloom[k] = Math.round(bloom[k] * smooth(2, 4, d));
    layers[k * 4] *= 1 - inBed; layers[k * 4 + 2] *= 1 - inBed;
    soil[k * 4] *= 1 - inBed;
    veg[k * 4] = Math.round(veg[k * 4] * smooth(4, 10, d));
    veg[k * 4 + 1] = Math.max(veg[k * 4 + 1], Math.round(255 * bank * 0.45 * smooth(-0.15, 0.25, fbm(i / 9, j / 9, 2, seed + 115))));
    paint[k * 4 + 1] = Math.max(paint[k * 4 + 1], Math.round(255 * 0.75 * inBed));
  }
  // every hollow along the bed filled to its sill, from where it runs out (the pond below the start, the map's edge)
  drain(n, cell, ground, layers, null, mark);
  if (info) info.beds = { creek: mark };

  // each pond is held at its level by a spring (boiled, lifted or blown away, it fills again in a few minutes); the
  // creek has a spring of its own, just below the north-west pond: about a cubic metre a second (the rate is metres of
  // water a second at its middle), of which a good part dries off along the way (the sun is warm)
  const sources = ponds.map(p => ({ x: p.x, z: p.z, rate: 0.03, radius: 12, level: p.level }));
  { let q = 0; while (q + 3 < cs.length && cs[q + 2] < sOut + 25) q += 3; sources.push({ x: cs[q], z: cs[q + 1], rate: 0.05, radius: 6 }); }   // (about 1.7 m3/s: what the sun and the ground take from the creek on its way is about 0.8)
  const plants = scatter({ x0: 0, z0: 0, n, cell: size / n }, [
    { name: 'thorn', spacing: 17, of: k => veg[k * 4] / 255 * 0.8, size: [0.8, 1.6], seed: seed + 107 },
    { name: 'reed', spacing: 1.25, of: k => veg[k * 4 + 1] / 255 * 0.85, size: [0.9, 1.7], seed: seed + 111 },
    { name: 'shrub', spacing: 4, of: k => veg[k * 4 + 2] / 255 * 0.8, size: [0.7, 1.6], seed: seed + 109 },
    { name: 'scrub', spacing: 3.6, of: k => veg[k * 4 + 3] / 255, size: [0.7, 1.5], seed: seed + 103 },
  ]);
  return { ground, layers, soil, paint, sources, plants, bloom, bloomKind, tall, damp };
}
