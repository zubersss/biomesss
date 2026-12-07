// The shape of a bend of space (the Space power: see BEND in powers.js), shared by the picture and by what moves.
//
// A bend is a lane from a (where the player stood) to b (the aim). Along it, t metres from a, and s metres to one
// side of its line, a point is DRAWN moved along the lane by G(s) O(t):
//   - from a to b (0 .. L) every metre is drawn as 1/k of a metre: folded (k > 1) b comes k times as near; stretched
//     (k < 1) it goes 1/k times as far;
//   - beyond b, over a run F of the lane, the land gives the difference back: folded it is drawn spread out, stretched
//     squeezed, until it meets the land beyond in its own place;
//   - behind a, and beyond the run, nothing is moved.
// The knees (at a, at b, at the run's end) are rounded, so the land bends there and does not break. Across the lane
// the move is whole up to (1 - EDGE) of the half width and eases out to nothing at the half width.
//
// The picture moves everything by this (gpu/wgsl/common.js: bendWarp), less what it moves the player by, so that
// the player and the eye stay where they are and the world is bent round them. A creature, the player or a tree
// inside the lane is drawn as the land under it: squeezed along the lane in a fold, drawn out in a stretch. What
// moves through the lane moves as it is drawn: a step that is drawn as a metre is a metre where it is drawn, so in
// a fold it carries k metres of the land (Powers.bendAt: 1 / the drawn length of a metre).
//
// The same numbers go to the GPU in the frame (slots 424..431: a.x, a.z, u.x, u.z | L, k, half width, on).

export const BENDW = {
  edge: 0.65,      // the share of the half width over which it eases out across the lane
  knee: 6,         // m: how far round the knees at a and b are rounded (no more than a quarter of the lane)
  run: 1.5,        // the run beyond b, in times the difference it gives back (at least the lane's own length)
  kneeF: 0.25,     // the knee at the run's end, as a share of the run
};

const hk = (x, e) => (x <= -e ? 0 : x >= e ? x : (x + e) * (x + e) / (4 * e));      // a rounded max(x, 0)
const hd = (x, e) => (x <= -e ? 0 : x >= e ? 1 : (x + e) / (2 * e));                  // its slope
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The lane's numbers: written into out (8: a.x, a.z, u.x, u.z, L, k, w, on), or null if it is too short.
export function bendParams(b, out) {
  const ex = b.bx - b.ax, ez = b.bz - b.az, L = Math.hypot(ex, ez);
  if (L < 1 || !(b.on > 0)) return null;
  out[0] = b.ax; out[1] = b.az; out[2] = ex / L; out[3] = ez / L; out[4] = L; out[5] = b.k; out[6] = b.w; out[7] = b.on;
  return out;
}

// For a lane (p as bendParams wrote it) and a point (x, z): how far it is drawn moved along the lane (o, m), and how
// long a metre along the lane is drawn there (dl: 1 none; less than 1 squeezed). Into res (3: o, dl, G).
export function bendAtPoint(p, x, z, res) {
  res[0] = 0; res[1] = 1; res[2] = 0;
  const rx = x - p[0], rz = z - p[1], t = rx * p[2] + rz * p[3], s = Math.abs(rx * p[3] - rz * p[2]);
  const w = p[6];
  if (s >= w) return res;
  const L = p[4], k = p[5], r = 1 / k - 1, D = L * r, F = Math.max(L, BENDW.run * Math.abs(D)), q = D / F;
  const e = Math.min(BENDW.knee, 0.25 * L), eF = BENDW.kneeF * F;
  if (t <= -e || t >= L + F + eF) return res;
  const G = (1 - ss(w * (1 - BENDW.edge), w, s)) * p[7];
  const o = r * hk(t, e) - (r + q) * hk(t - L, e) + q * hk(t - L - F, eF);
  const d = r * hd(t, e) - (r + q) * hd(t - L, e) + q * hd(t - L - F, eF);
  res[0] = G * o; res[1] = 1 + G * d; res[2] = G;
  return res;
}

// Where a point drawn at (x, z) truly is, the picture being bent round the player at (px, pz): into out (2). (The
// bend moves only along the lane, and keeps the order of the land along it, so the place is found by halving.)
const TMP = new Float32Array(3);
export function bendUnwarp(p, px, pz, x, z, out) {
  out[0] = x; out[1] = z;
  if (!p || !(p[7] > 0)) return out;
  const oa = bendAtPoint(p, px, pz, TMP)[0];
  const ux = p[2], uz = p[3], tq = (x - p[0]) * ux + (z - p[1]) * uz, bx = x - ux * tq, bz = z - uz * tq;
  const M = bendMost(p) + Math.abs(oa) + 1;
  let lo = tq - M, hi = tq + M;
  for (let i = 0; i < 28; i++) {
    const m = (lo + hi) * 0.5;
    if (m + bendAtPoint(p, bx + ux * m, bz + uz * m, TMP)[0] - oa < tq) lo = m; else hi = m;
  }
  const t = (lo + hi) * 0.5;
  out[0] = bx + ux * t; out[1] = bz + uz * t;
  return out;
}
// Where a point truly at (x, z) is drawn (the picture bent round the player at (px, pz)): into out (2).
export function bendWarpXZ(p, px, pz, x, z, out) {
  out[0] = x; out[1] = z;
  if (!p || !(p[7] > 0)) return out;
  const d = bendAtPoint(p, x, z, TMP)[0] - bendAtPoint(p, px, pz, TMP)[0];
  out[0] += p[2] * d; out[1] += p[3] * d;
  return out;
}

// The most any point is drawn moved by a lane (m): the difference given back at b.
export function bendMost(p) { return p ? Math.abs(p[4] * (1 / p[5] - 1)) * p[7] : 0; }
