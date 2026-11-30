// Deterministic noise for building maps (runs in a worker). No tables: a small integer hash.
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) {
  // 8 directions
  switch (h & 7) {
    case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y;
    case 4: return x * 1.4142; case 5: return -x * 1.4142; case 6: return y * 1.4142; default: return -y * 1.4142;
  }
}
// Gradient noise, about -1..1.
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fade(fx), v = fade(fy);
  const a = grad(hash2(ix, iy, seed), fx, fy), b = grad(hash2(ix + 1, iy, seed), fx - 1, fy);
  const c = grad(hash2(ix, iy + 1, seed), fx, fy - 1), d = grad(hash2(ix + 1, iy + 1, seed), fx - 1, fy - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 0.7071;
}
export function fbm(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2.0) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { s += a * noise2(x * f, y * f, seed + i * 131); f *= lac; a *= gain; }
  return s;
}
// Sharp crests, 0..1.
export function ridged(x, y, octaves = 5, seed = 0, gain = 0.5, lac = 2.0) {
  let s = 0, a = 0.5, f = 1, w = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x * f, y * f, seed + i * 197)); n *= n; s += n * a * w; w = Math.min(1, Math.max(0, n * 1.6)); f *= lac; a *= gain;
  }
  return s;
}
export const rand01 = (i, seed = 0) => hash2(i, i * 7 + 3, seed) / 4294967296;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
