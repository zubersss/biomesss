// Noise for the snow world, made fast enough to build a window of the world (1152 x 1152 cells) and the whole world
// at a coarse grain in a few seconds on a phone.
//   noise2, fbm, ridged : the very same numbers as noise.js gives (the hand-made home map is built from those), a
//                         little faster (the gradient from a table rather than a switch)
//   gn, gfbm, gridged   : gradient noise of the world's own, from a table of 1024 gradients (about four times faster)
//   bicubic lattices    : something smooth worked out on a lattice anchored to the world, read back with smooth
//                         (cubic) blending, so that a coarse lattice shows no diamonds or creases in the light
const GX = new Float64Array([1, 1, -1, -1, 1.4142, -1.4142, 0, 0]);
const GY = new Float64Array([1, -1, 1, -1, 0, 0, 1.4142, -1.4142]);

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
// As noise.js's noise2, to the last bit.
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const sa = Math.imul(seed, 0x9e3779b1), hx0 = Math.imul(ix, 0x27d4eb2d), hx1 = Math.imul(ix + 1, 0x27d4eb2d), hy0 = Math.imul(iy, 0x165667b1), hy1 = Math.imul(iy + 1, 0x165667b1);
  let h = hx0 ^ hy0 ^ sa; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); const ga = (h ^ (h >>> 16)) & 7;
  h = hx1 ^ hy0 ^ sa; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); const gb = (h ^ (h >>> 16)) & 7;
  h = hx0 ^ hy1 ^ sa; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); const gc = (h ^ (h >>> 16)) & 7;
  h = hx1 ^ hy1 ^ sa; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); const gd = (h ^ (h >>> 16)) & 7;
  const a = gr(ga, fx, fy), b = gr(gb, fx - 1, fy), c = gr(gc, fx, fy - 1), d = gr(gd, fx - 1, fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
// (the gradients exactly as noise.js works them out: a sum or difference, or one coordinate times 1.4142)
function gr(g, x, y) {
  switch (g) {
    case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y;
    case 4: return x * 1.4142; case 5: return -x * 1.4142; case 6: return y * 1.4142; default: return -y * 1.4142;
  }
}
export function fbm(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2.0) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { s += a * noise2(x * f, y * f, seed + i * 131); f *= lac; a *= gain; }
  return s;
}
export function ridged(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2.0) {
  let s = 0, a = 0.5, f = 1, w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x * f, y * f, seed + i * 197)); n *= n; s += n * a * w; w = Math.min(1, Math.max(0, n * 1.6)); f *= lac; a *= gain;
  }
  return s;
}

// ---- the world's own gradient noise: a table of gradients and a table of shuffled indices per seed
const TABLES = new Map();
function tables(seed) {
  let t = TABLES.get(seed);
  if (t) return t;
  const P = new Int32Array(2048), G = new Float64Array(2048);
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < 1024; i++) P[i] = i;
  for (let i = 1023; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const q = P[i]; P[i] = P[j]; P[j] = q; }
  for (let i = 0; i < 1024; i++) { P[i + 1024] = P[i]; const a = (i + rnd() * 0.6) / 1024 * Math.PI * 2 * 7; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  t = { P, G }; TABLES.set(seed, t);
  if (TABLES.size > 64) TABLES.delete(TABLES.keys().next().value);
  return t;
}
// Gradient noise, about -1..1 (a square of 1024 cells repeats: far more than the world is wide at any scale used).
// noiseOf(seed) gives the noise function with that seed's tables, and octave sums of it.
export function noiseOf(seed = 0) {
  const { P, G } = tables(seed | 0);
  const gn = (x, y) => {
    const fx0 = Math.floor(x), fy0 = Math.floor(y), fx = x - fx0, fy = y - fy0;
    const ix = fx0 & 1023, iy = fy0 & 1023;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const p0 = P[ix], p1 = P[ix + 1];
    const a = P[p0 + iy] << 1, b = P[p1 + iy] << 1, c = P[p0 + iy + 1] << 1, d = P[p1 + iy + 1] << 1;
    const na = G[a] * fx + G[a + 1] * fy, nb = G[b] * (fx - 1) + G[b + 1] * fy;
    const nc = G[c] * fx + G[c + 1] * (fy - 1), nd = G[d] * (fx - 1) + G[d + 1] * (fy - 1);
    const ab = na + (nb - na) * u;
    return (ab + (nc + (nd - nc) * u - ab) * v) * 1.4142;
  };
  // octaves, each moved off the last so that they do not line up
  const fbm = (x, y, octaves, gain = 0.5, lac = 2.0) => {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < octaves; i++) { s += a * gn(x * f + i * 17.31, y * f - i * 9.17); f *= lac; a *= gain; }
    return s;
  };
  // sharp crests 0..1 (each octave weighted by the one before: crests carry finer crests, hollows stay smooth)
  const ridged = (x, y, octaves, gain = 0.5, lac = 2.0) => {
    let s = 0, a = 0.5, f = 1, w = 1;
    for (let i = 0; i < octaves; i++) {
      let n = 1 - Math.abs(gn(x * f + i * 17.31, y * f - i * 9.17)); n *= n; s += n * a * w; w = n * 1.8; if (w > 1) w = 1; f *= lac; a *= gain;
    }
    return s;
  };
  return { gn, fbm, ridged };
}

// ---- lattices anchored to the world, read with cubic blending
// fn(xWorld, zWorld, out, o) writes `channels` numbers at out[o..]; nodes at whole multiples of `step` metres over
// the view and two nodes beyond it. Returns { get(x, z, c) cubic, lin(x, z, c) bilinear, step }.
export function cubicLattice(v, step, fn, channels = 1) {
  const st = step;
  const i0 = Math.floor(v.x0 / st) - 2, j0 = Math.floor(v.z0 / st) - 2;
  const ni = Math.ceil((v.x0 + v.n * v.cell) / st) + 3 - i0, nj = Math.ceil((v.z0 + v.n * v.cell) / st) + 3 - j0;
  const a = new Float32Array(ni * nj * channels);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) fn((i0 + i) * st, (j0 + j) * st, a, (j * ni + i) * channels);
  const C = channels;
  // Catmull-Rom across four nodes
  const get = (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 1 ? 1 : fx > ni - 2.001 ? ni - 2.001 : fx; fz = fz < 1 ? 1 : fz > nj - 2.001 ? nj - 2.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j;
    const u2 = u * u, u3 = u2 * u, w2 = w * w, w3 = w2 * w;
    const ax = -0.5 * u3 + u2 - 0.5 * u, bx = 1.5 * u3 - 2.5 * u2 + 1, cx = -1.5 * u3 + 2 * u2 + 0.5 * u, dx = 0.5 * u3 - 0.5 * u2;
    const az = -0.5 * w3 + w2 - 0.5 * w, bz = 1.5 * w3 - 2.5 * w2 + 1, cz = -1.5 * w3 + 2 * w2 + 0.5 * w, dz = 0.5 * w3 - 0.5 * w2;
    let k = ((j - 1) * ni + i - 1) * C + c, s = 0;
    s += az * (ax * a[k] + bx * a[k + C] + cx * a[k + 2 * C] + dx * a[k + 3 * C]); k += ni * C;
    s += bz * (ax * a[k] + bx * a[k + C] + cx * a[k + 2 * C] + dx * a[k + 3 * C]); k += ni * C;
    s += cz * (ax * a[k] + bx * a[k + C] + cx * a[k + 2 * C] + dx * a[k + 3 * C]); k += ni * C;
    s += dz * (ax * a[k] + bx * a[k + C] + cx * a[k + 2 * C] + dx * a[k + 3 * C]);
    return s;
  };
  const lin = (x, z, c = 0) => {
    let fx = x / st - i0, fz = z / st - j0;
    fx = fx < 0 ? 0 : fx > ni - 1.001 ? ni - 1.001 : fx; fz = fz < 0 ? 0 : fz > nj - 1.001 ? nj - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = (j * ni + i) * C + c, kx = k + C, kz = k + ni * C;
    return a[k] + (a[kx] - a[k]) * u + (a[kz] - a[k] + (a[kz + C] - a[kz] - a[kx] + a[k]) * u) * w;
  };
  // the nearest node's values (for what must not be blended, such as which lake a spot belongs to)
  const near = (x, z, c = 0) => {
    let fx = Math.round(x / st) - i0, fz = Math.round(z / st) - j0;
    fx = fx < 0 ? 0 : fx > ni - 1 ? ni - 1 : fx; fz = fz < 0 ? 0 : fz > nj - 1 ? nj - 1 : fz;
    return a[(fz * ni + fx) * C + c];
  };
  return { get, lin, near, step: st, data: a, ni, nj, i0, j0 };
}

export const smooth = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// The same blend as cubicLattice's get, at one spot, from the nodes' values: at(i, j) is the value at the node at
// (i * step, j * step). (For working out a spot exactly as a view would, without building a lattice round it.)
export function cubicAt(x, z, st, at) {
  const fx = x / st, fz = z / st, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
  const u2 = u * u, u3 = u2 * u, w2 = w * w, w3 = w2 * w;
  const ax = -0.5 * u3 + u2 - 0.5 * u, bx = 1.5 * u3 - 2.5 * u2 + 1, cx = -1.5 * u3 + 2 * u2 + 0.5 * u, dx = 0.5 * u3 - 0.5 * u2;
  const az = -0.5 * w3 + w2 - 0.5 * w, bz = 1.5 * w3 - 2.5 * w2 + 1, cz = -1.5 * w3 + 2 * w2 + 0.5 * w, dz = 0.5 * w3 - 0.5 * w2;
  const row = q => ax * at(i - 1, q) + bx * at(i, q) + cx * at(i + 1, q) + dx * at(i + 2, q);
  return az * row(j - 1) + bz * row(j) + cz * row(j + 1) + dz * row(j + 2);
}
