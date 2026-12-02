// Lines drawn across a map (a riverbed, a valley, a creek): a smooth curve through a few points, how far each spot
// is from it and how far along it, and a stream's bed carved into the land along it.
import { smooth } from './noise.js';

// Points along a smooth curve through P (16 to each stretch between two of them), each with its distance along the
// curve: a flat list of x, z, s.
export function curve(P) {
  const out = [];
  let s = 0, px = P[0][0], pz = P[0][1];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 16; k++) {
      const t = k / 16, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3);
      const z = 0.5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3);
      s += Math.hypot(x - px, z - pz); px = x; pz = z;
      out.push(x, z, s);
    }
  }
  return out;
}

// How far each point of a coarse grid (cn x cn over the map) is from the nearest point of the curve, and how far
// along the curve that point is. The place blends between the grid's points itself.
export function nearLine(pts, size, cn) {
  const cstep = size / (cn - 1), dist = new Float32Array(cn * cn), along = new Float32Array(cn * cn);
  for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) {
    const x = i * cstep, z = j * cstep; let best = 1e9, s = 0;
    for (let k = 0; k < pts.length; k += 3) { const d = (x - pts[k]) * (x - pts[k]) + (z - pts[k + 1]) * (z - pts[k + 1]); if (d < best) { best = d; s = pts[k + 2]; } }
    dist[j * cn + i] = Math.sqrt(best); along[j * cn + i] = s;
  }
  return [dist, along];
}

// A stream's bed carved into the land along a curve (pts, from curve()), from `from` metres along it to `to` (or
// to where it leaves the map). Across it: a flat bottom `half` m either side of the line, banks that rise `depth` m
// over the next `bank` m, and beyond them, where the bed is cut into higher land, sides that climb at `side` (rise
// over run) until they meet it. Along it the bottom never rises: it lies `depth` below the lowest the land across
// the bottom has been so far up stream, and falls at least `fall` in every metre; `atLeast(s)`, if given, is a
// level it may not go below there (so that it does not dip under a pond it runs into). Where it crosses standing
// water (water(k): how deep it stands in cell k; a pond) it lies at the water's level, so that the far rim is notched
// at the level and no lower, and the land under the water is left alone. Only lowers the ground.
// Returns the cells it reached: { cells, dist (from the line, m), level (of the bottom there), along (m) }.
export function carve(n, cell, ground, pts, o) {
  const { from = 0, to = Infinity, half, bank, depth, side, fall = 0.0005, water = null, atLeast = null } = o;
  const size = n * cell, step = cell * 0.5;
  const cellOf = (x, z) => Math.min(n - 1, Math.max(0, Math.floor(z / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / cell)));
  // points along the line every half cell, while it is on the map
  const X = [], Z = [], S = [];
  along: for (let k = 0; k + 3 < pts.length; k += 3) {
    const s0 = pts[k + 2], s1 = pts[k + 5];
    if (s1 < from || s0 > to) continue;
    const m = Math.max(1, Math.ceil((s1 - s0) / step));
    for (let q = 0; q < m; q++) {
      const t = q / m, s = s0 + (s1 - s0) * t;
      if (s < from || s > to) continue;
      const x = pts[k] + (pts[k + 3] - pts[k]) * t, z = pts[k + 1] + (pts[k + 4] - pts[k + 1]) * t;
      if (x < 0 || z < 0 || x > size || z > size) { if (X.length) break along; continue; }
      X.push(x); Z.push(z); S.push(s);
    }
  }
  if (X.length < 2) return { cells: new Int32Array(0), dist: new Float32Array(0), level: new Float32Array(0), along: new Float32Array(0) };
  // the bottom's level all along: under the lowest land across it so far, and always falling
  const P = new Float32Array(X.length);
  let lvl = Infinity, left = -Infinity;
  for (let i = 0; i < X.length; i++) {
    const ds = i ? S[i] - S[i - 1] : 0;
    // (out of a pond the bed cuts in by degrees over 30 m, so that it crosses the rim at the water's level)
    const deep = depth * smooth(0, 30, S[i] - left);
    // (the lowest of the land across the bottom here; where there is standing water, its level)
    const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
    let dry = Infinity, pond = Infinity;
    for (let w = -half; w <= half + 0.01; w += Math.max(half / 2, 0.5)) {
      const x = X[i] - nz / nl * w, z = Z[i] + nx / nl * w, k = cellOf(x, z);
      const dw = water ? water(k) : 0;
      if (dw > 0) pond = Math.min(pond, ground[k] + dw); else dry = Math.min(dry, ground[k] - deep);
    }
    const standing = pond < Infinity;
    if (standing) left = S[i];
    lvl = Math.min(standing ? lvl : lvl - fall * ds, standing ? pond : dry);          // (level across standing water)
    if (atLeast) lvl = Math.max(lvl, atLeast(S[i]));
    P[i] = lvl;
  }
  // how far out from the line the sides reach before they meet the land, either way, at every point
  const reach = new Float32Array(X.length);
  for (let i = 0; i < X.length; i++) {
    const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
    for (const way of [-1, 1]) {
      let d = half + bank;
      for (; d < 60; d += step) {
        const k = cellOf(X[i] - nz / nl * d * way, Z[i] + nx / nl * d * way);
        if (P[i] + depth + side * (d - half - bank) >= ground[k]) break;
      }
      reach[i] = Math.max(reach[i], d + cell);
    }
  }
  // each cell near the line takes the nearest stretch of it
  const N = n * n, best = new Float32Array(N).fill(Infinity), which = new Float32Array(N), list = [];
  for (let i = 0; i + 1 < X.length; i += 2) {          // (every other point: the two stretches after it are looked at)
    let R = 0; for (let q = Math.max(0, i - 3); q <= Math.min(X.length - 1, i + 3); q++) R = Math.max(R, reach[q]);
    const r = Math.ceil(R / cell) + 1, ci = Math.floor(X[i] / cell), cj = Math.floor(Z[i] / cell);
    for (let j = Math.max(0, cj - r); j <= Math.min(n - 1, cj + r); j++) for (let ii = Math.max(0, ci - r); ii <= Math.min(n - 1, ci + r); ii++) {
      const x = (ii + 0.5) * cell, z = (j + 0.5) * cell, k = j * n + ii;
      for (let q = i; q < Math.min(i + 2, X.length - 1); q++) {
        const qx = X[q], qz = Z[q], ux = X[q + 1] - qx, uz = Z[q + 1] - qz, ul = ux * ux + uz * uz || 1;
        const t = Math.min(1, Math.max(0, ((x - qx) * ux + (z - qz) * uz) / ul));
        const d = Math.hypot(x - qx - ux * t, z - qz - uz * t);
        if (d > R || d >= best[k]) continue;
        if (best[k] === Infinity) list.push(k);
        best[k] = d; which[k] = q + Math.min(t, 0.999);
      }
    }
  }
  const cells = Int32Array.from(list), dist = new Float32Array(list.length), level = new Float32Array(list.length), along = new Float32Array(list.length);
  for (let c = 0; c < list.length; c++) {
    const k = list[c], q = Math.floor(which[k]), t = which[k] - q, d = best[k];
    dist[c] = d; level[c] = P[q] + (P[q + 1] - P[q]) * t; along[c] = S[q] + (S[q + 1] - S[q]) * t;
    if (water && water(k) > 0) continue;
    const want = level[c] + depth * smooth(half, half + bank, d) + side * Math.max(0, d - half - bank);
    if (ground[k] > want) ground[k] = want;
  }
  return { cells, dist, level, along };
}
