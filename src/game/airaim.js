// Aiming in the air (the owner: "use it on the clouds as well or just in the air"): where the middle of the picture
// meets a cloud, or, looking up at open sky, the clouds' base, as a point in the air beside the ground aim the camera
// finds. CPU only, from the clouds' seeds (gpu/cloudseeds.js: the same seeds the cloud body grows its cloud in), no
// read-back, no garbage.
//
// A seed's cloud is taken as a dome over its base: radius r on the map, thickness h at its middle (a deck: the same
// thickness out to its rim), standing where s > MIN_S. Its base is the layer's (engine.cloudBase, window y) plus the
// seed's own offset. Seeds live in a frame that drifts with the wind aloft: a seed at x in that frame is at
// x + drift - corner in the window (corner: where the window lies in the world), wrapped at the seeds' period.
import { SEED_GRID, SEED_CELL, SEED_PERIOD, SEED_FLOATS } from '../gpu/cloudseeds.js';

export const AIR_REACH = 2500;       // m along the ray: how far an aim in the air may be
// An aim in the air nearer than this is none (m), and the eye inside a seed's cloud aims at no cloud at all. The seeds
// know nothing of the land, and their domes are wider than the cloud the body grows in them: standing on high ground
// or flying low among the clouds (they stand 70 m over the land now), the eye is "in a cloud" where none shows, the
// point came out on the eye itself, and the held powers then went to the sky alone and no longer reached the ground.
export const AIR_NEAR = 40;
const MIN_S = 0.1, STEP = 30;        // a seed counts as cloud where this much of it stands; the march's step (m)
const mod = (a, m) => a - Math.floor(a / m) * m;

// Is the point (x, y, z) (window metres) inside a seed's cloud? seeds: the CloudSeeds; base: the layer's base (window
// y); ox, oz: drift - corner (m).
export function inCloud(seeds, base, ox, oz, x, y, z) {
  const d = seeds.data, fx = mod(x - ox, SEED_PERIOD), fz = mod(z - oz, SEED_PERIOD);
  const ci = Math.floor(fx / SEED_CELL), cj = Math.floor(fz / SEED_CELL);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const o = (mod(j, SEED_GRID) * SEED_GRID + mod(i, SEED_GRID)) * SEED_FLOATS;
    if (d[o + 4] < MIN_S) continue;
    let dx = d[o] - fx, dz = d[o + 1] - fz;
    dx -= SEED_PERIOD * Math.round(dx / SEED_PERIOD); dz -= SEED_PERIOD * Math.round(dz / SEED_PERIOD);
    const r = d[o + 2], q = (dx * dx + dz * dz) / (r * r);
    if (q >= 1) continue;
    const y0 = base + d[o + 5], th = d[o + 3] * (d[o + 6] + (1 - d[o + 6]) * Math.sqrt(1 - q));
    if (y >= y0 && y <= y0 + th) return true;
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
    const t = (base - ey) / dy;
    if (t >= AIR_NEAR && t <= AIR_REACH) { out.on = true; out.dist = t; out.x = ex + dx * t; out.y = base; out.z = ez + dz * t; }
  }
  return out;
}
