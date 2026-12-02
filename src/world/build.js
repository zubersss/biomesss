// Builds a view of a place (see region.js): with a margin of cells round it, cut off again afterwards, so that what
// a place works out over a whole view (sand settling, a stream's bed drained) does not see the view's own edge, and
// the same spot comes out the same in every view that holds it. Used by the map worker and by the tools.
import { view as makeView, HOME } from './region.js';
import { cropPlants } from './scatter.js';

// What a place's own hand-made map covers: for a place that is a world, its home window (the old map, unchanged);
// for one that is not (the test grounds), the map itself.
export function homeView(meta) {
  return meta.world ? makeView(meta.home ? meta.home[0] : HOME, meta.home ? meta.home[1] : HOME, meta.n, meta.size / meta.n) : makeView(0, 0, meta.n, meta.size / meta.n);
}

const CHANNELS = { ground: 1, layers: 4, soil: 4, paint: 4, ice: 1, bloom: 1, bloomKind: 1, tall: 1, damp: 1 };

export function buildView(place, v, seed = 7, margin = 0, coarse = false, progress = null) {
  const meta = place.meta;
  if (!v) v = homeView(meta);
  if (!meta.world) { v = homeView(meta); margin = 0; }        // (the test grounds are one map, built whole)
  const m = margin | 0, big = m ? makeView(v.x0 - m * v.cell, v.z0 - m * v.cell, v.n + 2 * m, v.cell) : v;
  const info = { coarse };
  const out = place.generate(big, seed, progress, info);
  out.view = { x0: v.x0, z0: v.z0, n: v.n, cell: v.cell };
  if (info.beds) out.beds = info.beds;
  if (!m) return out;
  // cut the margin off
  const N = big.n, n = v.n;
  for (const [k, ch] of Object.entries(CHANNELS)) {
    const a = out[k]; if (!a) continue;
    const b = new a.constructor(n * n * ch);
    for (let j = 0; j < n; j++) b.set(a.subarray(((j + m) * N + m) * ch, ((j + m) * N + m + n) * ch), j * n * ch);
    out[k] = b;
  }
  if (out.beds) for (const [k, a] of Object.entries(out.beds)) { const b = new a.constructor(n * n); for (let j = 0; j < n; j++) b.set(a.subarray((j + m) * N + m, (j + m) * N + m + n), j * n); out.beds[k] = b; }
  const ox = m * v.cell;
  if (out.sources) out.sources = out.sources.map(s => ({ ...s, x: s.x - ox, z: s.z - ox })).filter(s => s.x >= 0 && s.z >= 0 && s.x < n * v.cell && s.z < n * v.cell);
  if (out.plants) out.plants = cropPlants(out.plants, v.cell, m, m, n);
  return out;
}
