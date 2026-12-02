// A plain world for trying out how the window follows the player through a world (open it with ?place=proto):
// rolling grassland with the prairie's look, ponds here and there, trees and scrub. Not one of the owner's places.
import { fbm, smooth } from '../noise.js';
import { scatter } from '../scatter.js';
import { WORLD, HOME, lattice, features, nearEdge } from '../region.js';
import { meta as prairie } from './prairie.js';

export const meta = { ...prairie, id: 'proto', name: 'Proto world', world: WORLD, home: [HOME, HOME], start: [1536, 1536], startYaw: 0 };

export function generate(v, seed = 7, progress, info) {
  const n = v.n, cell = v.cell, N = n * n;
  const ground = new Float32Array(N), layers = new Float32Array(N * 4), soil = new Float32Array(N * 4), paint = new Uint8Array(N * 4);
  const bloom = new Uint8Array(N), bloomKind = new Uint8Array(N), tall = new Uint8Array(N), damp = new Uint8Array(N), veg = new Uint8Array(N * 2);
  const big = lattice(v, 48, (x, z) => fbm(x / 2400, z / 2400, 4, seed + 1) * 90 + fbm(x / 600, z / 600, 3, seed + 2) * 22);
  const mid = lattice(v, 12, (x, z) => fbm(x / 140, z / 140, 3, seed + 3) * 5);
  const nT = lattice(v, 12, (x, z) => fbm(x / 200, z / 200, 2, seed + 4));
  // ponds: one chance per 900 m square, each with a level of its own
  const land = (x, z) => 60 + big(x, z) + mid(x, z) + 300 * nearEdge(x, z, 1200);
  const ponds = features(v, 900, seed + 11, 200, (x, z, rnd) => rnd(2) < 0.6 ? { x, z, r: 50 + rnd(3) * 90, level: land(x, z) - 1.5 } : null);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = v.x0 + (i + 0.5) * cell, z = v.z0 + (j + 0.5) * cell;
    let h = land(x, z), water = 0;
    for (const p of ponds) {
      const d = Math.hypot(x - p.x, z - p.z); if (d > p.r * 1.8) continue;
      const bowl = p.level - 3.5 * smooth(p.r, 0, d) - 0.5;
      h = h + (Math.min(h, bowl + (d / p.r) * 2) - h) * smooth(p.r * 1.8, p.r * 0.9, d);
      if (h < p.level) water = Math.max(water, p.level - h);
    }
    ground[k] = h; layers[k * 4 + 3] = water;
    const t = nT(x, z);
    soil[k * 4] = water > 0 ? 0 : 0.7; soil[k * 4 + 2] = water > 0 ? 1 : 0.3 + 0.2 * t; soil[k * 4 + 3] = smooth(0.25, 0.45, t) * 0.8;
    paint[k * 4 + 3] = Math.round(255 * (0.5 + 0.4 * t));
    tall[k] = water > 0 ? 0 : Math.round(255 * smooth(-0.2, 0.3, t));
    damp[k] = water > 0 ? 255 : 60;
    veg[k * 2] = Math.round(255 * smooth(0.25, 0.45, t)); veg[k * 2 + 1] = water > 0 ? 0 : 120;
  }
  const plants = info && info.coarse ? null : scatter(v, [
    { name: 'thorn', spacing: 17, of: k => veg[k * 2] / 255 * 0.8, size: [0.8, 1.6], seed: seed + 107 },
    { name: 'scrub', spacing: 3.6, of: k => veg[k * 2 + 1] / 255 * 0.3, size: [0.7, 1.5], seed: seed + 103 },
  ]);
  return { ground, layers, soil, paint, sources: [], plants, bloom, bloomKind, tall, damp };
}
