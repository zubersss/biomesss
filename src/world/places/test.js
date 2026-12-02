// The grey test ground: one map with a sample of everything the physics has to handle.
//   centre : gentle hills and a start point
//   north  : a mountain with a snow cap and steep faces
//   east   : a field of sand dunes with a dry riverbed through it
//   south-west: a meadow and a grove, with dry grass and fallen leaves (fuel)
//   west   : a lake fed by a spring, with a stream running out to the sea
//   near the start: a round hollow to fill with water, with one low lip and a channel leading away from it
//   all round: the land sinks into the sea
import { fbm, ridged, noise2, smooth } from '../noise.js';

export const meta = {
  id: 'test', name: 'Test ground', size: 3072, n: 1024, seaLevel: 0,
  start: [1536, 1500], startYaw: 0.6,
  wind: [3.0, 1.0],           // prevailing wind, m/s (x, z)
  airTemp: 12,                // deg C at sea level
  snowLine: 170,              // m
};

export function generate(v, seed, progress) {
  const n = v.n, size = v.n * v.cell;           // (a single map: the view is always the whole of it, corner at 0, 0)
  const cell = size / n;
  const ground = new Float32Array(n * n);
  const layers = new Float32Array(n * n * 4);     // sand, snow, leaves, water (depths in m)
  const soil = new Float32Array(n * n * 4);       // fuel 0..1, rock 0..1, moisture 0..1, canopy 0..1
  const cx = size / 2, cz = size / 2;
  for (let j = 0; j < n; j++) {
    if (progress && (j & 63) === 0) progress(j / n);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell, z = (j + 0.5) * cell;
      const k = j * n + i;
      // island: high in the middle, under the sea at the rim
      const dx = (x - cx) / (size * 0.5), dz = (z - cz) / (size * 0.5);
      const rim = Math.max(Math.abs(dx), Math.abs(dz)) * 0.55 + Math.hypot(dx, dz) * 0.45;
      const coast = fbm(x / 420, z / 420, 4, seed + 11) * 0.12;
      const land = smooth(0.97 + coast, 0.70 + coast, rim);                 // 1 inland, 0 at sea
      let h = -14 + land * 34 + fbm(x / 560, z / 560, 5, seed) * 30 * land + fbm(x / 90, z / 90, 4, seed + 5) * 4 * land;

      // mountain in the north
      const mx = x - 1536, mz = z - 560, md = Math.hypot(mx * 0.9, mz * 1.15);
      const mt = smooth(620, 0, md);
      const rock = ridged(x / 380, z / 380, 5, seed + 21);
      h += mt * mt * (110 + rock * 260) + mt * 20;

      // round hollow near the start (small enough to fill in half a minute), with a low lip to the south-east
      // and a channel leading away from it down to the sea
      const bx = x - 1470, bz = z - 1580, bd = Math.hypot(bx, bz);
      const lipDir = Math.max(0, (bx * 0.7071 + bz * 0.7071) / (bd + 1));     // 1 toward south-east
      h += -smooth(62, 22, bd) * 6.5 + smooth(48, 66, bd) * smooth(98, 66, bd) * 2.6 * (1 - lipDir * lipDir * lipDir * 0.85);
      const ch = Math.abs((bx - bz) * 0.7071);                                 // distance from the SE diagonal
      const along = (bx + bz) * 0.7071;
      if (along > 60) h -= smooth(20, 5, ch) * 3.2 * smooth(60, 110, along) * smooth(1400, 900, along);
      // lake in the west, spring above it, stream to the sea
      const lx = x - 620, lz = z - 1500, ld = Math.hypot(lx * 1.0, lz * 0.75);
      h -= smooth(260, 90, ld) * 16;
      const sx = Math.abs(z - (1500 + Math.sin(x / 130) * 40));                // stream running west from the lake
      if (x < 520) h -= smooth(22, 5, sx) * 5 * smooth(520, 420, x);

      // dunes in the east: sand lies on a flat hard floor
      const dune = smooth(1900, 2150, x) * smooth(3000, 2750, x) * smooth(700, 950, z) * smooth(2900, 2600, z);
      let sand = 0;
      if (dune > 0) {
        h = h * (1 - dune * 0.85) + 9 * dune * 0.85;
        const warp = fbm(x / 300, z / 300, 3, seed + 31) * 140;
        const ph = (x * 0.94 + z * 0.34 + warp) / 150;                         // crests across the prevailing wind
        const saw = ph - Math.floor(ph);                                       // 0..1 along the wind
        const profile = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28;            // gentle up-wind side, steep lee side
        sand = dune * (0.6 + profile * profile * (9 + fbm(x / 500, z / 500, 2, seed + 37) * 6));
        // dry riverbed winding through the dunes
        const rb = Math.abs(z - (1750 + Math.sin(x / 210) * 160));
        const bed = smooth(46, 14, rb);
        sand *= 1 - bed * 0.92; h -= bed * 2.2 * dune;
      }
      // beaches: a little sand everywhere near sea level
      sand += smooth(6, 0.5, Math.abs(h - 1.2)) * 1.2 * smooth(0, 0.3, land);

      // snow above the snow line
      const snow = smooth(meta.snowLine - 25, meta.snowLine + 40, h + noise2(x / 60, z / 60, seed + 41) * 14) * (1.2 + mt * 1.6);

      // meadow and grove in the south-west
      const gx = x - 900, gz = z - 2250, gd = Math.hypot(gx, gz * 1.1);
      const meadow = smooth(640, 380, gd) * smooth(2, 5, h) * (1 - dune);
      const grove = meadow * smooth(0.0, 0.25, fbm(x / 140, z / 140, 3, seed + 51) + 0.08) * smooth(520, 320, gd);
      const grass = Math.max(meadow * 0.75, smooth(3, 8, h) * smooth(150, 110, h) * (1 - dune) * 0.35 * (0.6 + 0.4 * noise2(x / 45, z / 45, seed + 53)));
      const leaves = grove * (0.06 + 0.05 * Math.max(0, noise2(x / 22, z / 22, seed + 55)));

      // water: sea, and the lake filled to its brim
      let water = Math.max(0, meta.seaLevel - h);
      if (ld < 300 && h < 6.5) water = Math.max(water, 6.5 - h);

      ground[k] = h;
      layers[k * 4] = Math.max(0, sand); layers[k * 4 + 1] = Math.max(0, snow); layers[k * 4 + 2] = Math.max(0, leaves); layers[k * 4 + 3] = water;
      const steep = Math.min(1, mt * mt * 1.4 + (h > 120 ? 0.3 : 0));
      soil[k * 4] = Math.min(1, grass + grove * 0.6) * (snow > 0.05 ? 0 : 1);   // fuel
      soil[k * 4 + 1] = steep;                                                   // rock
      soil[k * 4 + 2] = water > 0 ? 1 : smooth(4, 0, h) * 0.6;                    // moisture
      soil[k * 4 + 3] = grove;                                                   // canopy
    }
  }
  // springs: places where water keeps welling up (x, z, litres per second per square metre of source, radius m)
  const sources = [{ x: 760, z: 1380, rate: 0.9, radius: 9 }];
  return { ground, layers, soil, sources };
}
