// The snow world's running water: the home map's stream, on down its valley out of the map to the big lake, and the
// rivers on the floors of the low valleys near the open lakes (where the air is above freezing). Each is a course
// worked out once for the whole world: a smooth line, and the level of its bed all along it, which never rises
// (so it does not depend on which part of the world is being built). A view carves the beds that cross it.
import { HOME } from '../region.js';
import { curve } from '../line.js';
import { smooth } from './snow-noise.js';
import { LAKES } from './snow-net.js';
import { vs as HOME_VS, sBed, SPRING } from './snow-home.js';

export const RIVER_TOP = 58;      // rivers run where the valley floor is below this (m): the air there is above freezing
const RIVER_A = 70;               // and the valley drains at least this many points of the grid

// coursesOf(seed, net, groundAt) -> [{ X, Z, S, P (bed level), half, bank, depth, side, from (m along it where the
//   bed begins), springS (m along it where water comes out: frozen above), spring: [x, z] of its spring or null }]
// groundAt(x, z): the world's ground at a spot, as a view would build it (worked out exactly).
const cache = new Map();
export function coursesOf(seed, net, groundAt) {
  let c = cache.get(seed);
  if (!c) { c = make(net, groundAt); cache.set(seed, c); if (cache.size > 4) cache.delete(cache.keys().next().value); }
  return c;
}

function make(net, groundAt) {
  const { px, pz, floor, down, A, main, basin, mouth } = net;
  const out = [];
  // a course from a list of points (x, z): smoothed, sampled every 1.5 m, its bed's level worked out from the ground
  // across its bottom, never rising, falling at least `fall` a metre
  const course = (pts, o) => {
    const cv = curve(pts), X = [], Z = [], S = [];
    for (let k = 0; k + 3 < cv.length; k += 3) {
      const s0 = cv[k + 2], s1 = cv[k + 5], m = Math.max(1, Math.ceil((s1 - s0) / 1.5));
      for (let q = 0; q < m; q++) { const t = q / m; X.push(cv[k] + (cv[k + 3] - cv[k]) * t); Z.push(cv[k + 1] + (cv[k + 4] - cv[k + 1]) * t); S.push(s0 + (s1 - s0) * t); }
    }
    X.push(cv[cv.length - 3]); Z.push(cv[cv.length - 2]); S.push(cv[cv.length - 1]);
    const n = X.length, P = new Float32Array(n);
    let lvl = Infinity;
    for (let i = 0; i < n; i++) {
      const nx = i + 1 < n ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < n ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
      let lo = Infinity;
      for (let w = -o.half; w <= o.half + 0.01; w += o.half) lo = Math.min(lo, groundAt(X[i] - nz / nl * w, Z[i] + nx / nl * w));
      lvl = Math.min(lvl - o.fall * (i ? S[i] - S[i - 1] : 0), lo - o.depth);
      if (o.lake !== undefined) lvl = Math.max(lvl, LAKES[o.lake].level - 1.5);       // (no deeper than just under the lake it runs into)
      P[i] = lvl;
    }
    // (the box it lies in, for a quick test against a view)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, X[i]); z0 = Math.min(z0, Z[i]); x1 = Math.max(x1, X[i]); z1 = Math.max(z1, Z[i]); }
    return { X: Float32Array.from(X), Z: Float32Array.from(Z), S: Float32Array.from(S), P, box: [x0, z0, x1, z1], ...o };
  };
  // the points of the grid down from k to where its floor goes under its lake's level
  const downTo = (k, lake) => { const p = []; for (; k >= 0; k = down[k]) { p.push([px[k], pz[k]]); if (floor[k] < LAKES[lake].level - 3) break; } return p; };

  // ---- the home stream: from below the moraine down the home valley, out of its mouth, down to the big lake
  const N = px.length, used = new Uint8Array(N);
  {
    const pts = [];
    // (it starts just below the moraine, where the home map's bed always began)
    for (let k = 3; k < HOME_VS.length; k += 3) {
      const s0 = HOME_VS[k - 1], s1 = HOME_VS[k + 2];
      if (s1 >= sBed && s0 < sBed) { const t = (sBed - s0) / (s1 - s0); pts.push([HOME + HOME_VS[k - 3] + (HOME_VS[k] - HOME_VS[k - 3]) * t, HOME + HOME_VS[k - 2] + (HOME_VS[k + 1] - HOME_VS[k - 2]) * t]); }
      else if (s0 >= sBed && (k / 3) % 4 === 0) pts.push([HOME + HOME_VS[k], HOME + HOME_VS[k + 1]]);
    }
    pts.push([HOME + HOME_VS[HOME_VS.length - 3], HOME + HOME_VS[HOME_VS.length - 2]]);
    for (const p of downTo(mouth, 0)) pts.push(p);
    for (let k = mouth; k >= 0; k = down[k]) used[k] = 1;
    const c = course(pts, { half: 3, bank: 6, depth: 1.2, side: 0.3, fall: 0.002, lake: 0 });
    // (it runs from the spring down, and is frozen above it)
    const sp = [HOME + SPRING[0], HOME + SPRING[1]];
    let iS = 0, best = 1e9; for (let i = 0; i < c.X.length; i++) { const d = Math.hypot(c.X[i] - sp[0], c.Z[i] - sp[1]); if (d < best) { best = d; iS = i; } }
    c.from = 0; c.springS = c.S[iS]; c.spring = null; c.home = true;
    out.push(c);
  }
  // ---- the rivers: valleys that drain enough, on floors under RIVER_TOP, down to the open lake they drain to
  for (let o = 0; o < net.no; o++) {
    const k = net.order[o];
    const L = LAKES[basin[k]];
    if (L.level >= 60 || A[k] < RIVER_A || floor[k] >= RIVER_TOP || floor[k] < L.level + 2 || k === mouth) continue;
    // (a river's head: no point above it on its own chain still under RIVER_TOP with enough water)
    const up = main[k];
    if (up >= 0 && A[up] >= RIVER_A && floor[up] < RIVER_TOP) continue;
    // its points: from the head down, until it reaches the lake or a course already made (it joins it there)
    const pts = []; let q = k, joined = false;
    for (; q >= 0; q = down[q]) { pts.push([px[q], pz[q]]); if (floor[q] < L.level - 3) break; if (used[q] && q !== k) { joined = true; break; } used[q] = 1; }
    if (pts.length < 3) continue;
    const c = course(pts, { half: 2 + Math.min(2.5, Math.sqrt(A[k]) / 18), bank: 6, depth: 1.0, side: 0.3, fall: 0.002, lake: basin[k] });
    c.from = c.S[0]; c.springS = c.S[0]; c.spring = [px[k], pz[k]]; c.joined = joined;
    out.push(c);
  }
  return out;
}

// The beds of the courses that cross a view, carved into its ground (n x n cells, world corner x0, z0): a flat
// bottom `half` m either side of the line, banks `depth` m high over the next `bank` m, sides climbing at `side`
// until they meet the land. Lowers the ground only. Fills bed (n*n: index of the course + 1 nearest within the
// bank, else 0), bedDist, bedLevel, bedAlong (per cell).
export function carveCourses(courses, v, ground, bed, bedDist, bedLevel, bedAlong) {
  const n = v.n, cell = v.cell, x0 = v.x0, z0 = v.z0, size = n * cell;
  const best = bedDist;
  for (let ci = 0; ci < courses.length; ci++) {
    const c = courses[ci], X = c.X, Z = c.Z, P = c.P, S = c.S;
    if (c.box[2] < x0 - 80 || c.box[0] > x0 + size + 80 || c.box[3] < z0 - 80 || c.box[1] > z0 + size + 80) continue;
    const { half, bank, depth } = c, sideK = c.side;
    // the stretch of it inside the view (and a little beyond)
    let a = -1, b = -1;
    for (let i = 0; i < X.length; i++) if (X[i] > x0 - 60 && Z[i] > z0 - 60 && X[i] < x0 + size + 60 && Z[i] < z0 + size + 60 && S[i] >= c.from) { if (a < 0) a = i; b = i; }
    if (a < 0 || b - a < 2) continue;
    const gAt = (x, z) => ground[Math.min(n - 1, Math.max(0, Math.floor((z - z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor((x - x0) / cell)))];
    // how far out the sides reach before they meet the land, at every point
    const reach = new Float32Array(b - a + 1);
    for (let i = a; i <= b; i++) {
      const nx = i + 1 < X.length ? X[i + 1] - X[i] : X[i] - X[i - 1], nz = i + 1 < X.length ? Z[i + 1] - Z[i] : Z[i] - Z[i - 1], nl = Math.hypot(nx, nz) || 1;
      for (const way of [-1, 1]) {
        let d = half + bank;
        for (; d < 60; d += 1.5) if (P[i] + depth + sideK * (d - half - bank) >= gAt(X[i] - nz / nl * d * way, Z[i] + nx / nl * d * way)) break;
        reach[i - a] = Math.max(reach[i - a], d + cell);
      }
    }
    // each cell near the line takes the nearest stretch of it
    for (let i = a; i < b; i += 2) {
      let R = 0; for (let q = Math.max(a, i - 3); q <= Math.min(b, i + 3); q++) R = Math.max(R, reach[q - a]);
      const r = Math.ceil(R / cell) + 1, ci0 = Math.floor((X[i] - x0) / cell), cj0 = Math.floor((Z[i] - z0) / cell);
      for (let j = Math.max(0, cj0 - r); j <= Math.min(n - 1, cj0 + r); j++) for (let ii = Math.max(0, ci0 - r); ii <= Math.min(n - 1, ci0 + r); ii++) {
        const x = x0 + (ii + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * n + ii;
        for (let q = i; q < Math.min(i + 2, b); q++) {
          const qx = X[q], qz = Z[q], ux = X[q + 1] - qx, uz = Z[q + 1] - qz, ul = ux * ux + uz * uz || 1;
          const t = Math.min(1, Math.max(0, ((x - qx) * ux + (z - qz) * uz) / ul));
          const d = Math.hypot(x - qx - ux * t, z - qz - uz * t);
          if (d > R || d >= best[k]) continue;
          best[k] = d; bed[k] = ci + 1; bedLevel[k] = P[q] + (P[q + 1] - P[q]) * t; bedAlong[k] = S[q] + (S[q + 1] - S[q]) * t;
        }
      }
    }
  }
  // the carving itself
  for (let k = 0; k < n * n; k++) {
    if (!bed[k]) continue;
    const c = courses[bed[k] - 1], d = best[k];
    const want = bedLevel[k] + c.depth * smooth(c.half, c.half + c.bank, d) + c.side * Math.max(0, d - c.half - c.bank);
    if (ground[k] > want) ground[k] = want;
  }
}
