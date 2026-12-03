// How well the coarse whole agrees with windows of the game built elsewhere in a world (the land beyond the window is
// drawn from the coarse whole and blended into the window's own over its last 64 m): each 21 m cell against the mean
// of the 7 x 7 cells of 3 m inside it, for windows round the given spots (world metres; default: a few of each place's
// landmarks). Usage: node tools/coarse-match.mjs <place> [x,z ...]
import { buildView } from '../src/world/build.js';
import { view, WORLD, STEP } from '../src/world/region.js';
const [id = 'prairie', ...pts] = process.argv.slice(2);
const SPOTS = { prairie: ['13350,8150', '17700,5900', '10500,13800', '11000,6500'], desert: ['16880,8140', '16900,5000', '13800,7900', '8000,8500'], snow: ['6000,9000', '13500,13500', '4300,7500', '12700,17000'] };
const place = await import(`../src/world/places/${id}.js`);
const cw = buildView(place, view(0, 0, 1024, WORLD / 1024), 7, 0, true), cc = WORLD / 1024;
const ctop = k => cw.ground[k] + cw.layers[k * 4] + cw.layers[k * 4 + 1] + (cw.ice ? cw.ice[k] : 0);
for (const p of pts.length ? pts : SPOTS[id]) {
  const [x, z] = p.split(',').map(Number), n = 512, cell = 3, size = n * cell;
  const x0 = Math.max(0, Math.min(WORLD - size, Math.round((x - size / 2) / STEP) * STEP)), z0 = Math.max(0, Math.min(WORLD - size, Math.round((z - size / 2) / STEP) * STEP));
  const out = buildView(place, view(x0, z0, n, cell), 7, 64, false);
  const top = k => out.ground[k] + out.layers[k * 4] + out.layers[k * 4 + 1] + (out.ice ? out.ice[k] : 0);
  const r = 7, diffs = []; let snowF = 0, snowC = 0, rockF = 0, rockC = 0, m = 0;
  for (let cj = Math.ceil(z0 / cc); (cj + 1) * cc <= z0 + size; cj++) for (let ci = Math.ceil(x0 / cc); (ci + 1) * cc <= x0 + size; ci++) {
    const i0 = Math.round((ci * cc - x0) / cell), j0 = Math.round((cj * cc - z0) / cell);
    let s = 0, sn = 0, rk = 0; for (let j = j0; j < j0 + r; j++) for (let i = i0; i < i0 + r; i++) { const k = j * n + i; s += top(k); sn += out.layers[k * 4 + 1] > 0.1 ? 1 : 0; rk += out.soil[k * 4 + 1]; }
    const kc = cj * 1024 + ci; diffs.push(Math.abs(ctop(kc) - s / (r * r)));
    snowF += sn / (r * r); snowC += cw.layers[kc * 4 + 1] > 0.1 ? 1 : 0; rockF += rk / (r * r); rockC += cw.soil[kc * 4 + 1]; m++;
  }
  diffs.sort((a, b) => a - b);
  const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  console.log(`${id} window at ${x0}, ${z0} (${size} m): height differs by ${mean.toFixed(2)} m on average, ${diffs[Math.floor(diffs.length * 0.99)].toFixed(1)} m at the 99th percentile; snow over 10 cm on ${(100 * snowF / m).toFixed(0)}% fine / ${(100 * snowC / m).toFixed(0)}% coarse; rock ${(100 * rockF / m).toFixed(0)}% / ${(100 * rockC / m).toFixed(0)}%`);
}
