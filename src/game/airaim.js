// Aiming in the air (the owner: "use it on the clouds as well or just in the air"): where the middle of the picture
// meets a cloud, or, looking up at open sky, the clouds' base, as a point in the air beside the ground aim the camera
// finds. CPU only, from the clouds' seeds (gpu/cloudseeds.js: the same seeds the cloud body grows its cloud in), no
// read-back, no garbage.
//
// A seed's cloud is taken as the seed map paints it (gpu/wgsl/cloudbody.js CLOUD_SEEDS): over its base a cluster of
// domes, a tall one in the middle (thickness h there, out to 0.71 of the radius r) and three lower shoulders round it
// (a deck: nearly the same thickness out to half its radius, with holes between its domes; both thin to nothing at the rim), standing where s > MIN_S. Its base is the layer's
// (engine.cloudBase, window y) plus the seed's own offset. (Until 2026-12-06 it was one dome as wide as r: with the
// sky fuller of seeds those domes reach into each other, and a flyer in clear air between two heaps counted as inside
// a cloud.) Seeds live in a frame that drifts with the wind aloft: a seed at x in that frame is at
// x + drift - corner in the window (corner: where the window lies in the world), wrapped at the seeds' period.
import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_FLOATS, SEED_COUNT } from '../gpu/cloudseeds.js';

export const AIR_REACH = 2500;       // m along the ray: how far an aim in the air may be
// An aim in the air nearer than this is none (m), and the eye inside a seed's cloud aims at no cloud at all. The seeds
// know nothing of the land, and their domes are wider than the cloud the body grows in them: standing on high ground
// or flying low among the clouds (they stand 100 m over the land now, 70 until build 950), the eye is "in a cloud" where none shows, the
// point came out on the eye itself, and the held powers then went to the sky alone and no longer reached the ground.
export const AIR_NEAR = 40;
const MIN_S = 0.1, STEP = 30;        // a seed counts as cloud where this much of it stands; the march's step (m)
const DECK_MIN = 0.45;               // a patch of deck holding less of its cloud than this at a spot has a hole there
const MIN_TH = 25, RIM = 0.85;       // a seed's cloud thinner than this (m) is none; nor beyond this share of r squared (its rim fades out there)
const mod = (a, m) => a - Math.floor(a / m) * m;
// The three shoulders of a heap at (ux, uz) = (its middle - the point) / r: the tallest of them there, as a share of
// the seed's height (the seed's own number places and sizes them: the same sums as the seed map's shader).
function shoulders(ux, uz, lump) {
  let top = 0;
  for (let k = 0; k < 3; k++) {
    const hk = (lump * 7.31 + k * 0.37) % 1, an = lump * 6.2832 + k * 2.0944 + 0.6 * Math.sin(lump * 17 + k * 3.1);
    const c = 0.42 + 0.12 * hk, rk = 0.5 + 0.12 * hk, ax = ux + Math.cos(an) * c, az = uz + Math.sin(an) * c;
    const dk = (ax * ax + az * az) / (rk * rk);
    if (dk < 1) top = Math.max(top, (0.5 + 0.3 * hk) * Math.sqrt(1 - dk));
  }
  return top;
}

// Is the point (x, y, z) (window metres) inside a seed's cloud? seeds: the CloudSeeds; base: the layer's base (window
// y); ox, oz: drift - corner (m).
export function inCloud(seeds, base, ox, oz, x, y, z) {
  const d = seeds.data, fx = mod(x - ox, SEED_PERIOD), fz = mod(z - oz, SEED_PERIOD);
  const ci = Math.floor(fx / SEED_CELL), cj = Math.floor(fz / SEED_CELL);
  // (the nine cells round the point, then the clouds the powers have taken off the grid: gpu/cloudbodies.js)
  for (let n = 0, nn = 9 + (seeds.nFree || 0); n < nn; n++) {
    const o = (n < 9 ? mod(cj + ((n / 3) | 0) - 1, SEED_GRID) * SEED_GRID + mod(ci + n % 3 - 1, SEED_GRID) : SEED_COUNT + n - 9) * SEED_FLOATS;
    if (d[o + 4] < MIN_S) continue;
    let dx = d[o] - fx, dz = d[o + 1] - fz;
    dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
    const r = d[o + 2], q = (dx * dx + dz * dz) / (r * r);
    if (q >= RIM) continue;
    const y0 = base + d[o + 5], h = d[o + 3], fl = d[o + 6];
    if (y < y0 || y > y0 + h) continue;
    // (the middle dome first: the shoulders' sums only where it does not already hold the point)
    let dome = q < 0.5 ? Math.sqrt(1 - 2 * q) : 0;
    if (fl > 0.5 || y > y0 + h * dome) dome = Math.max(dome, shoulders(dx / r, dz / r, d[o + 7]));
    // (a deck is cloud where one of its domes stands and thins to gaps between them and toward its rim: as the seed map
    // has it, a patch of deck holds under half its cloud there, which the body draws as a hole)
    // (its cover fades from 0.6 of its radius: 0.7 until build 1016, as the seed map's)
    const dd = Math.sqrt(q);
    if (fl > 0.5) { const e = Math.min(1, Math.max(0, (dd - 0.6) / 0.4)), u = Math.min(1, Math.max(0, (dome - 0.05) / 0.35));
      if (d[o + 4] * (1 - e * e * (3 - 2 * e)) * (0.35 + 0.65 * u * u * (3 - 2 * u)) < DECK_MIN) continue; }
    // (heap and deck alike come down to nothing at the rim, rounded as a pillow's edge, from 0.55 of the radius on a
    // heap and 0.5 on a deck: the seed map's rimH. Until build 1016 a deck kept 1 - 0.3 q^2 of its thickness there and a
    // heap its full dome: the aim met cloud the seed map no longer draws)
    const e0 = 0.55 - 0.05 * fl, rs = Math.min(1, Math.max(0, (dd - e0) / (1 - e0))), rimH = Math.sqrt(1 - rs * rs * (3 - 2 * rs));
    const th = h * ((1 - fl) * dome + fl * (0.55 + 0.45 * Math.min(dome * 1.4, 1))) * rimH;
    if (th >= MIN_TH && y <= y0 + th) return true;
  }
  return false;
}

// The point in the air the eye's middle ray meets, into out = { on, cloud, x, y, z, dist }: a cloud nearer than
// `limit` (the ground aim's distance, or AIR_REACH), else, looking up at open sky (no ground met), the clouds' base
// within AIR_REACH; else nothing (on = false). (ex, ey, ez): the eye; (dx, dy, dz): the way it looks (unit).
// band: [low, high] window y of the clouds; base: their base; ox, oz: drift - corner.
export function airAim(seeds, band, base, ox, oz, ex, ey, ez, dx, dy, dz, limit, groundHit, out) {
  out.on = false; out.cloud = false;
  if (!seeds) return out;
  const lim = Math.min(limit, AIR_REACH);
  // the stretch of the ray inside the band
  let t0 = 0, t1 = lim;
  if (Math.abs(dy) < 1e-6) { if (ey < band[0] || ey > band[1]) t1 = -1; }
  else {
    const a = (band[0] - ey) / dy, b = (band[1] - ey) / dy;
    t0 = Math.max(0, Math.min(a, b)); t1 = Math.min(lim, Math.max(a, b));
  }
  if (t0 < AIR_NEAR) t0 = AIR_NEAR;
  if (t1 > t0 && !inCloud(seeds, base, ox, oz, ex, ey, ez)) {
    let prev = t0, hit = -1;
    for (let t = t0; t <= t1; t += STEP) {
      if (inCloud(seeds, base, ox, oz, ex + dx * t, ey + dy * t, ez + dz * t)) { hit = t; break; }
      prev = t;
    }
    if (hit >= 0) {
      let lo = prev, hi = hit;
      for (let k = 0; k < 6; k++) { const m = 0.5 * (lo + hi); if (inCloud(seeds, base, ox, oz, ex + dx * m, ey + dy * m, ez + dz * m)) hi = m; else lo = m; }
      out.on = true; out.cloud = true; out.dist = hi; out.x = ex + dx * hi; out.y = ey + dy * hi; out.z = ez + dz * hi;
      return out;
    }
  }
  // open sky above: where the ray meets the clouds' base
  if (!groundHit && dy > 0.02) {
    // (the base as it is over the land here: each cloud's follows its own land, see CloudSeeds.one)
    const by = base + (seeds.liftHere || 0), t = (by - ey) / dy;
    if (t >= AIR_NEAR && t <= AIR_REACH) { out.on = true; out.dist = t; out.x = ex + dx * t; out.y = by; out.z = ez + dz * t; }
  }
  return out;
}
