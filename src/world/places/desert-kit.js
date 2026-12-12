// Tools the desert's world is built with, made for speed (a window of 1152 x 1152 cells in well under 3 s):
//   Grid        : numbers worked out on a lattice anchored to the world and blended to every cell of a row at once
//   scatterFast : the same plants as scatter.js would place (same jittered grid, same numbers), but squares that lie
//                 where nothing of that kind grows are skipped without working out where their point would be
//   terrace     : rock that rises in steps
import { rand2 } from '../region.js';
import { CHUNK } from '../scatter.js';

export const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);

// noise.js's gradient noise, fbm and ridged, the same numbers, but in one piece each (no calls inside, the gradient
// from a table instead of a switch): about three times faster, and nothing is left for the garbage collector.
const GX = new Float64Array([1, 1, -1, -1, 1.4142, -1.4142, 0, 0]), GY = new Float64Array([1, -1, 1, -1, 0, 0, 1.4142, -1.4142]);
export function noise2F(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const sx0 = Math.imul(ix, 0x27d4eb2d), sx1 = Math.imul(ix + 1, 0x27d4eb2d), sy0 = Math.imul(iy, 0x165667b1), sy1 = Math.imul(iy + 1, 0x165667b1), ss = Math.imul(seed, 0x9e3779b1);
  let h = sx0 ^ sy0 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
  const a = GX[h] * fx + GY[h] * fy;
  h = sx1 ^ sy0 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
  const b = GX[h] * (fx - 1) + GY[h] * fy;
  h = sx0 ^ sy1 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
  const c = GX[h] * fx + GY[h] * (fy - 1);
  h = sx1 ^ sy1 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
  const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
export function fbmF(x0, y0, octaves = 5, seed0 = 0) {
  let s = 0, amp = 0.5, f = 1;
  for (let o = 0; o < octaves; o++) {
    const x = x0 * f, y = y0 * f, seed = seed0 + o * 131;
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const sx0 = Math.imul(ix, 0x27d4eb2d), sx1 = Math.imul(ix + 1, 0x27d4eb2d), sy0 = Math.imul(iy, 0x165667b1), sy1 = Math.imul(iy + 1, 0x165667b1), ss = Math.imul(seed, 0x9e3779b1);
    let h = sx0 ^ sy0 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
    const a = GX[h] * fx + GY[h] * fy;
    h = sx1 ^ sy0 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
    const b = GX[h] * (fx - 1) + GY[h] * fy;
    h = sx0 ^ sy1 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
    const c = GX[h] * fx + GY[h] * (fy - 1);
    h = sx1 ^ sy1 ^ ss; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) & 7;
    const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
    s += amp * ((a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071);
    f *= 2; amp *= 0.5;
  }
  return s;
}
export function ridgedF(x0, y0, octaves = 5, seed0 = 0) {
  let s = 0, amp = 0.5, f = 1, wgt = 1;
  for (let o = 0; o < octaves; o++) {
    let nn = 1 - Math.abs(noise2F(x0 * f, y0 * f, seed0 + o * 197)); nn *= nn; s += nn * amp * wgt;
    wgt = Math.min(1, Math.max(0, nn * 1.6)); f *= 2; amp *= 0.5;
  }
  return s;
}
// smoothstep, as noise.js's smooth (inlined copies of it are what the hot loops use)
export const sm = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// Rock that rises in steps: w 0..1 from foot to top gives cliffs with ledges between them.
export function terrace(w, steps) {
  const t = (w < 0 ? 0 : w > 0.9999 ? 0.9999 : w) * steps, f = Math.floor(t), r = t - f;
  let u = (r - 0.30) / 0.32; u = u < 0 ? 0 : u > 1 ? 1 : u;
  return (f + u * u * (3 - 2 * u) * 0.9 + r * 0.1) / steps;
}
// How much of a cliff's face a point of such steps is on (0 on a ledge, 1 halfway up a face)
export function riser(w, steps) {
  const t = (w < 0 ? 0 : w > 0.9999 ? 0.9999 : w) * steps, r = t - Math.floor(t);
  let a = (r - 0.24) / 0.14, b = (0.70 - r) / 0.14;
  a = a < 0 ? 0 : a > 1 ? 1 : a; b = b < 0 ? 0 : b > 1 ? 1 : b;
  return w <= 0 || w >= 0.9999 ? 0 : Math.min(a, b);
}

// A lattice of `ch` numbers per node, nodes at whole multiples of `step` metres of the world (or of the view's own
// cell where that is coarser), over the cells i0..i1-1, j0..j1-1 of view v and a node beyond. fn(x, z, out) fills
// out[0..ch-1] for the node at world x, z. row(j, dst) fills dst[(i - i0) * ch + c] for every cell of row j between
// i0 and i1 with the values blended between nodes (exactly the same for the same spot whatever the view: the
// positions are whole multiples of 1/8 m, which floating point holds exactly).
export class Grid {
  constructor(v, step, ch, fn, i0 = 0, j0 = 0, i1 = v.n, j1 = v.n) {
    const st = Math.max(step, v.cell);
    this.v = v; this.st = st; this.ch = ch; this.i0 = i0; this.i1 = i1; this.j0 = j0; this.j1 = j1;
    const gi0 = Math.floor((v.x0 + i0 * v.cell) / st) - 1, gj0 = Math.floor((v.z0 + j0 * v.cell) / st) - 1;
    const ni = Math.ceil((v.x0 + i1 * v.cell) / st) + 2 - gi0, nj = Math.ceil((v.z0 + j1 * v.cell) / st) + 2 - gj0;
    this.gi0 = gi0; this.gj0 = gj0; this.ni = ni; this.nj = nj;
    const a = this.a = new Float32Array(ni * nj * ch), tmp = new Float64Array(ch);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      fn((gi0 + i) * st, (gj0 + j) * st, tmp);
      const o = (j * ni + i) * ch; for (let c = 0; c < ch; c++) a[o + c] = tmp[c];
    }
    const m = i1 - i0;
    this.ix = new Int32Array(m); this.fx = new Float32Array(m);
    for (let i = 0; i < m; i++) { const f = (v.x0 + (i0 + i + 0.5) * v.cell) / st - gi0, q = Math.floor(f); this.ix[i] = q; this.fx[i] = f - q; }
    this.col = new Float32Array(ni * ch);
  }
  // (blended along z once for each node of the row, then along x for each cell; only cells ia..ib-1 if given)
  row(j, dst, ia = this.i0, ib = this.i1) {
    const { a, ch, ni, ix, fx, col } = this, f = (this.v.z0 + (j + 0.5) * this.v.cell) / this.st - this.gj0, jj = Math.floor(f), w = f - jj;
    const m0 = ia - this.i0, m1 = ib - this.i0;
    if (m1 <= m0) return;
    const na = ix[m0], nb = ix[m1 - 1] + 1, r0 = jj * ni * ch, r1 = r0 + ni * ch;
    for (let k = na * ch; k < (nb + 1) * ch; k++) { const p = a[r0 + k]; col[k] = p + (a[r1 + k] - p) * w; }
    for (let i = m0; i < m1; i++) {
      const u = fx[i], k = ix[i] * ch, o = i * ch;
      for (let c = 0; c < ch; c++) { const p = col[k + c]; dst[o + c] = p + (col[k + ch + c] - p) * u; }
    }
  }
  // the value at any world point inside the lattice (for single look-ups)
  at(x, z, c = 0) {
    const fxx = x / this.st - this.gi0, fz = z / this.st - this.gj0, i = Math.floor(fxx), j = Math.floor(fz), u = fxx - i, w = fz - j;
    const ch = this.ch, a = this.a, k0 = (j * this.ni + i) * ch + c, k1 = k0 + this.ni * ch;
    const top = a[k0] + (a[k0 + ch] - a[k0]) * u; return top + (a[k1] + (a[k1 + ch] - a[k1]) * u - top) * w;
  }
}

// The plants scatter.js would place in view v (the same world-anchored jittered grid, the same random numbers, so
// the same plants), sorted into the same chunks. dens(kind, k) is the density at cell k; squares whose point can only
// fall in blocks of 8 x 8 cells where that kind does not grow at all are not looked at.
export function scatterFast(v, kinds, dens) {
  const { n, cell } = v, size = n * cell, perRow = Math.ceil(size / CHUNK), B = 8, nb = Math.ceil(n / B), bs = B * cell;
  const all = [], out = [];
  let first = 0;
  const mask = new Uint8Array(nb * nb);
  for (let q = 0; q < kinds.length; q++) {
    const kind = kinds[q], sp = kind.spacing, sd = kind.seed;
    mask.fill(0);
    for (let j = 0; j < n; j++) { const rb = ((j / B) | 0) * nb; for (let i = 0; i < n; i++) if (dens(q, j * n + i) > 0) mask[rb + ((i / B) | 0)] = 1; }
    const buckets = new Map();
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      if (!mask[bj * nb + bi]) continue;
      // the squares whose point may lie in this block; a point is taken only in its own block (so once)
      const xa = v.x0 + bi * bs, za = v.z0 + bj * bs;
      const gi0 = Math.floor(xa / sp), gi1 = Math.floor((xa + bs) / sp), gj0 = Math.floor(za / sp), gj1 = Math.floor((za + bs) / sp);
      for (let gj = gj0; gj <= gj1; gj++) for (let gi = gi0; gi <= gi1; gi++) {
        const x = (gi + rand2(gi, gj, sd)) * sp - v.x0, z = (gj + rand2(gi, gj, sd + 1)) * sp - v.z0;
        if (x < bi * bs || z < bj * bs || x >= (bi + 1) * bs || z >= (bj + 1) * bs || x >= size || z >= size) continue;
        const k = Math.min(n - 1, Math.floor(z / cell)) * n + Math.min(n - 1, Math.floor(x / cell));
        const d = dens(q, k);
        if (d <= 0 || rand2(gi, gj, sd + 2) > d) continue;
        const own = rand2(gi, gj, sd + 3);
        const sz = kind.size[0] + (kind.size[1] - kind.size[0]) * rand2(gi, gj, sd + 4) * (0.5 + 0.5 * d);
        const c = Math.floor(z / CHUNK) * perRow + Math.floor(x / CHUNK);
        let b = buckets.get(c); if (!b) { b = []; buckets.set(c, b); }
        b.push(x, z, sz, own);
        const sib = kind.siblings;
        if (sib && (sib.sparseMax === undefined || d <= sib.sparseMax)) {
          const minD = sib.minOf !== undefined ? sib.minOf : 0.02;
          for (let s = 0; s < sib.max; s++) {
            if (rand2(gi, gj, sd + 11 + s * 5) > sib.chance) continue;
            const r = sib.radius[0] + (sib.radius[1] - sib.radius[0]) * rand2(gi, gj, sd + 12 + s * 5);
            const ang = rand2(gi, gj, sd + 13 + s * 5) * Math.PI * 2;
            const sx = x + Math.cos(ang) * r, sz2 = z + Math.sin(ang) * r;
            if (sx < 0 || sz2 < 0 || sx >= size || sz2 >= size) continue;
            const sk = Math.min(n - 1, Math.floor(sz2 / cell)) * n + Math.min(n - 1, Math.floor(sx / cell));
            if (dens(q, sk) <= minD) continue;
            const sScale = sib.sizeScale[0] + (sib.sizeScale[1] - sib.sizeScale[0]) * rand2(gi, gj, sd + 14 + s * 5);
            const sOwn = rand2(gi, gj, sd + 15 + s * 5);
            const sc = Math.floor(sz2 / CHUNK) * perRow + Math.floor(sx / CHUNK);
            let sb = buckets.get(sc); if (!sb) { sb = []; buckets.set(sc, sb); }
            sb.push(sx, sz2, Math.max(kind.size[0] * 0.72, sz * sScale), sOwn);
          }
        }
      }
    }
    const chunks = [];
    for (const [c, b] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
      chunks.push(first, b.length / 4, ((c % perRow) + 0.5) * CHUNK, (Math.floor(c / perRow) + 0.5) * CHUNK);
      for (const val of b) all.push(val);
      first += b.length / 4;
    }
    out.push({ name: kind.name, chunks: new Float32Array(chunks) });
  }
  return { data: new Float32Array(all), kinds: out, chunk: CHUNK };
}
