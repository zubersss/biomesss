// A place is now a whole world (about 21.5 km across) that is built in parts: the window the simulation holds
// round the player (1024 cells of 3 m), the strips that come into that window as it follows the player, and the
// whole world at a coarse grain (21 m) for what is seen far off. Each part is a view:
//   { x0, z0, n, cell } : the world position of its corner (m), cells per side, and the size of one cell (m).
// Cell (i, j) of a view has its middle at x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell (world metres).
// A place's generate(view, seed, progress, info) fills n * n cells and gives every position it returns (plants,
// springs) relative to the view's corner. Whatever view it is asked for, the same spot of the world must come out
// the same (up to what the grain can show): so everything that is worked out on a grid of its own (slow noise,
// distances to a line, where plants stand, where features lie) is anchored to the world, never to the view.
import { fbm } from './noise.js';

export const WORLD = 21504;          // metres across (7 maps of 3072: 49 times the area of one)
export const HOME = 9216;            // the hand-made map of each place lies with its corner here (3 maps in)
export const STEP = 384;             // the window moves in steps of this; every grid of the game divides it

export const view = (x0, z0, n, cell) => ({ x0, z0, n, cell, size: n * cell });

// A smaller hash than noise.js's, for integers (world grid indices may be negative).
export function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const rand2 = (ix, iy, seed) => hash2(ix, iy, seed) / 4294967296;

// Something worked out on a lattice anchored to the world (nodes at whole multiples of `step` metres), over the
// view and a node beyond it, and blended between nodes: fn(xWorld, zWorld) is called once per node and may return
// a number or, with channels > 1, an array of that many. Returns get(xWorld, zWorld, channel = 0).
// (A view of coarser grain than the step uses a step of its own grain: there is nothing finer to see.)
export function lattice(v, step, fn, channels = 1) {
  const st = Math.max(step, v.cell);
  const i0 = Math.floor(v.x0 / st) - 1, j0 = Math.floor(v.z0 / st) - 1;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 2 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 2 - j0;
  const a = new Float32Array(ni * nj * channels);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
    const r = fn((i0 + i) * st, (j0 + j) * st), o = (j * ni + i) * channels;
    if (channels === 1) a[o] = r; else for (let c = 0; c < channels; c++) a[o + c] = r[c];
  }
  return (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx; fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * channels + c, kx = k + channels, kz = k + ni * channels;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + channels] - a[kz] - a[kx] + a[k]) * u) * w;
  };
}
// Slow fbm noise on such a lattice (a 12 m lattice by default: five times faster than working it out per cell).
export const slowNoise = (v, scale, octaves, seed, step = 12) => lattice(v, step, (x, z) => fbm(x / scale, z / scale, octaves, seed));

// Features scattered over the world on a jittered grid: one chance per square of `spacing` metres. For every square
// whose feature could reach into the view (within `reach` metres of it), make(x, z, rnd, gi, gj) is called with a
// spot in the square and rnd(k) giving that square's own numbers 0..1; it returns a feature or null. The same
// square always makes the same feature, whatever the view.
export function features(v, spacing, seed, reach, make) {
  const out = [];
  const i0 = Math.floor((v.x0 - reach) / spacing), i1 = Math.floor((v.x0 + v.n * v.cell + reach) / spacing);
  const j0 = Math.floor((v.z0 - reach) / spacing), j1 = Math.floor((v.z0 + v.n * v.cell + reach) / spacing);
  for (let gj = j0; gj <= j1; gj++) for (let gi = i0; gi <= i1; gi++) {
    const rnd = k => rand2(gi, gj, seed + k * 7919);
    const f = make((gi + 0.1 + 0.8 * rnd(0)) * spacing, (gj + 0.1 + 0.8 * rnd(1)) * spacing, rnd, gi, gj);
    if (f) out.push(f);
  }
  return out;
}

// The world's edge: 0 well inside, rising to 1 at the rim (over `width` metres).
export function nearEdge(x, z, width) {
  const d = Math.min(x, z, WORLD - x, WORLD - z);
  const t = Math.min(1, Math.max(0, 1 - d / width));
  return t * t * (3 - 2 * t);
}
