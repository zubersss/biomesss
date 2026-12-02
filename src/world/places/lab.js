// A small lab for testing the physics quickly: 768 m square at the same 3 m cells as the real maps.
//   hollow with a low lip at (200, 200); dunes in the east; a steep snowy hill in the north;
//   a meadow with leaves in the south-west; a pond in the south; sea all round.
import { fbm, noise2, smooth } from '../noise.js';
import { giantField } from '../giants.js';

// Small fields of giant flowers in the meadow, for the tests: dandelions (1), daisies (2), sunflowers (3).
const GIANTS = [{ kind: 1, x: 130, z: 600, r: 26 }, { kind: 2, x: 270, z: 600, r: 26 }, { kind: 3, x: 200, z: 468, r: 26 }];

export const meta = {
  id: 'lab', name: 'Lab', size: 768, n: 256, seaLevel: 0,
  start: [384, 420], startYaw: 0, wind: [3.0, 1.0], airTemp: 12, snowLine: 60,
};

export function generate(v, seed, progress) {
  const n = v.n, size = v.n * v.cell;           // (a single map: the view is always the whole of it, corner at 0, 0)
  const cell = size / n;
  const ground = new Float32Array(n * n), layers = new Float32Array(n * n * 4), soil = new Float32Array(n * n * 4);
  const bloom = new Uint8Array(n * n);            // how thickly flowers grow: all over the meadow in the south-west
  const bloomKind = new Uint8Array(n * n);        // which kind grows there (0: small flowers)
  const tall = new Uint8Array(n * n);             // how tall grass grows: a belt of it round the meadow, for the tests
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + i;
    const dx = (x - size / 2) / (size / 2), dz = (z - size / 2) / (size / 2);
    const land = smooth(0.97, 0.78, Math.max(Math.abs(dx), Math.abs(dz)));
    let h = -8 + land * 16 + fbm(x / 160, z / 160, 4, seed) * 5 * land;
    // hollow
    const bx = x - 200, bz = z - 200, bd = Math.hypot(bx, bz);
    const lipDir = Math.max(0, (bx + bz) * 0.7071 / (bd + 1));
    h += -smooth(40, 14, bd) * 5 + smooth(30, 42, bd) * smooth(62, 42, bd) * 2.2 * (1 - lipDir * lipDir * lipDir * 0.85);
    const along = (bx + bz) * 0.7071, across = Math.abs((bx - bz) * 0.7071);
    if (along > 38) h -= smooth(14, 4, across) * 2.6 * smooth(38, 70, along) * smooth(330, 240, along);
    // hill with steep faces
    const md = Math.hypot(x - 384, (z - 150) * 1.2), mt = smooth(150, 0, md);
    h += mt * mt * 95 + mt * 6;
    // dunes
    const dune = smooth(520, 580, x) * smooth(740, 700, x) * smooth(120, 180, z) * smooth(660, 600, z);
    let sand = 0;
    if (dune > 0) {
      h = h * (1 - dune * 0.85) + 7 * dune * 0.85;
      const ph = (x * 0.94 + z * 0.34 + fbm(x / 200, z / 200, 2, seed + 31) * 60) / 75, saw = ph - Math.floor(ph);
      const profile = saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28;
      sand = dune * (0.5 + profile * profile * 8);
    }
    sand += smooth(4, 0.4, Math.abs(h - 1.0)) * 0.8 * smooth(0, 0.3, land);
    const snow = smooth(meta.snowLine - 12, meta.snowLine + 20, h + noise2(x / 40, z / 40, seed + 41) * 6) * (1.0 + mt * 1.5);
    const gd = Math.hypot(x - 200, z - 540);
    const meadow = smooth(170, 110, gd) * smooth(1.5, 4, h);
    const grove = meadow * smooth(0.0, 0.25, fbm(x / 60, z / 60, 3, seed + 51) + 0.1);
    // pond
    const pd = Math.hypot(x - 420, z - 640);
    h -= smooth(60, 20, pd) * 5 * (1 - dune);
    let water = Math.max(0, meta.seaLevel - h);
    if (pd < 70 && h < 4.4) water = Math.max(water, 4.4 - h);
    ground[k] = h;
    layers[k * 4] = Math.max(0, sand); layers[k * 4 + 1] = Math.max(0, snow); layers[k * 4 + 2] = grove * 0.07; layers[k * 4 + 3] = water;
    soil[k * 4] = Math.max(meadow * 0.8, smooth(2, 5, h) * smooth(70, 50, h) * (1 - dune) * 0.3) * (snow > 0.05 ? 0 : 1);
    soil[k * 4 + 1] = mt * mt; soil[k * 4 + 2] = water > 0 ? 1 : 0; soil[k * 4 + 3] = grove;
    bloom[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * meadow * (0.35 + 0.65 * smooth(-0.2, 0.2, fbm(x / 40, z / 40, 3, seed + 61))));
    tall[k] = water > 0 || snow > 0.05 ? 0 : Math.round(255 * 0.8 * smooth(0.0, 0.2, meadow) * smooth(0.95, 0.6, meadow));
    const gf = water > 0 || snow > 0.05 || meadow < 0.5 ? null : giantField(GIANTS, x, z, noise2(x / 20, z / 20, seed + 63));
    if (gf) { if (gf[1] > 0.02) { bloom[k] = Math.round(255 * gf[1]); bloomKind[k] = gf[0]; } else bloom[k] = Math.round(bloom[k] * (1 - gf[2])); }
  }
  return { ground, layers, soil, sources: [], bloom, bloomKind, tall };
}
