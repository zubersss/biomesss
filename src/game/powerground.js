// WHAT THE POWERS LEAVE ON THE GROUND (physics round G4). The owner: the powers should make sense for what they do, and
// the ground is where they leave their mark. What each did was audited (NOTES.md); this is what was missing or wrong.
// ICE: damp ground freezes hard. As its pores' water freezes (fully at -1 degree, see thawStep), with water in its
// pores (the wetness over 0.15, fully by 0.4) it is cemented: its sand stands (the grip, as glass's), the wind takes none of it and a foot kicks none
// up (wgsl/sim.js GROUND, GRANULAR's openSand). Freezing or thawing it takes the water's latent heat: through a band
// of `band` degrees under nought the water's latent heat goes in or out (thawStep: through the enthalpy), with C = 2.0 MJ/m3K
// (moist soil, volumetric), theta = 0.3 x wetness (the pores' water, m3/m3), rho_w L = 334 MJ/m3: `latent` = rho_w L
// 0.3 / (C band) = 50.1 degrees' worth per unit of wetness. Soaked ground lingers at freezing as the ice forms or melts.
// MIST: fog wets the ground only as fast as its droplets settle and drip, 0.05..0.5 mm of water an hour; the game
// takes ten times the top of that (5 mm/h, labelled a game choice), and the ground takes water as rain does (400 x m:
// 2.5 mm soaks dry ground): `fogWet` = 400 x 5e-3 / 3600 = 5.6e-4 a second at full fog.
// GRAVITY: a crush presses its hollow as deep as it did, but only the first `compact` m of it is compaction (the top
// ~3 m of loose ground giving up 15 % of its pores: 0.45 m, taken as 0.5); the rest is a bearing-capacity failure,
// the ground pushed out sideways and up into a heaved rim round the load, as much as was pushed out (wgsl/sim.js
// GROUND, CRUSH_RING below; ringFix: the fixed point the rim's shape is summed in).
export const PG = { compact: 0.5, ringFix: 65536, band: 1, Csoil: 2.0e6, theta: 0.3, rhoL: 334e6, latent: 334e6 * 0.3 / (2.0e6 * 1), fogWet: 400 * 5e-3 / 3600 };

// The ground's temperature after a step that, without the ice in its pores, would take it from T0 to T1 (degrees), with
// L degrees' worth of latent heat in the band under nought (L = latent x wetness): spent through the enthalpy
// h = T + L clamp((T + band) / band, 0, 1), which the step changes by T1 - T0; inside the band the temperature says how
// much of the ice has melted.
export function thawStep(T0, T1, L) {
  const b = PG.band, h0 = T0 + L * Math.min(Math.max((T0 + b) / b, 0), 1), h1 = h0 + (T1 - T0);
  if (h1 <= -b) return h1;
  if (h1 >= L) return h1 - L;
  return -b + (h1 + b) / (1 + L / b);
}
// How frozen hard ground at T degrees and wetness w is, 0..1 (not under water): as much as its ice has formed.
export function frozenOf(T, w) {
  const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  return Math.min(Math.max(-T / PG.band, 0), 1) * ss(0.15, 0.4, w);
}

// The rim a crush heaves (round G4 review): on a ring just outside its footprint, from 1 to 1.6 times its radius, high
// at 1.15 (the press reaches no further than the radius, so the rim is never laid where the same load presses it down
// again). Each run's push is laid, on the next run, on the ring it was counted against: Sim keeps that ring (crushPick
// of the brushes on the run that counted) for one run more, and the stage adds up the ring's shape over the cells on
// the run that counts, so what is laid is what was pushed, however the crush has since moved, faded or let go.
export const CRUSH_RING = { inner: 1.0, crest: 1.15, outer: 1.6 };
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export function crushRingAt(d) { return ss(CRUSH_RING.inner, CRUSH_RING.crest, d) * (1 - ss(CRUSH_RING.crest, CRUSH_RING.outer, d)); }
// The ring a crush counts against this run, from the brushes (12 floats each, as Sim writes them: x, z, radius, kind |
// -, -, strength, mode | -, -, -, the Slam's pulse or a Throw's fade): the strongest gravity brush that presses (held,
// mode 1, not a Slam's pulse; or landing, mode 3, by its fade), as { x, z, R }; null when none presses.
export function crushPick(b, count, slamMark) {
  let best = null, top = 0;
  for (let i = 0; i < count; i++) {
    const k = i * 12; if (b[k + 3] !== 4) continue;
    const mode = b[k + 7], held = mode > 0.5 && mode < 1.5;
    if (held && b[k + 11] > slamMark * 0.5) continue;
    const s = held ? b[k + 6] : mode > 2.5 ? Math.max(b[k + 11], 0) * b[k + 6] : 0;
    if (s > top) { top = s; best = { x: b[k], z: b[k + 1], R: Math.max(b[k + 2], 0.01) }; }
  }
  return best;
}

// The CPU twin of a crush's runs (wgsl/sim.js GROUND, round G4), without the rounding, on an n x n grid of `cell` m
// cells: `down` the marks, `brushes` [{ x, z, R, s }] the gravity brushes that press (heavyAt's x: s inside half the
// radius, easing to nought at it; at most 5.5), `lay` the ring the last run counted against (or null) and `last` its
// sums { pushed, ring }. Each run presses toward the target (at dt x press x 1.3 a run), held to 1.2 cells' step
// against the neighbours as they were (the stage's clamp, which takes its share off the press first); of what it
// pressed, the part between the land as built and PG.compact under it is compaction (a rim pressed back down above
// the built land is pushed, never compacted), the rest pushed out; then the last run's push is laid on its ring (after the clamp: the rim
// is not held back). Returns this run's { pushed, ring, compacted, laid, count } (count: this run's ring, for the next).
export function crushRun(down, n, cell, brushes, lay, last, dt) {
  const old = Float64Array.from(down), count = brushes.length ? brushes.reduce((a, b) => (b.s > a.s ? b : a)) : null;
  let pushed = 0, ring = 0, compacted = 0, laid = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = (i + 0.5) * cell, z = (j + 0.5) * cell;
    let hz = 0; for (const b of brushes) hz += b.s * (1 - ss(0.5, 1, Math.hypot(x - b.x, z - b.z) / b.R));
    const pressD = Math.max(Math.min(hz, 5.5) - 0.6, 0), d0 = old[k];
    let d = d0;
    if (pressD > 0) d = Math.max(d, Math.min(pressD, d + dt * pressD * 1.3));
    const pressTo = d;
    if (d !== d0) {
      const nb = [i > 0 ? old[k - 1] : d0, i < n - 1 ? old[k + 1] : d0, j > 0 ? old[k - n] : d0, j < n - 1 ? old[k + n] : d0], sm = 1.2 * cell;
      d = Math.min(Math.max(d, Math.min(d0, Math.max(...nb) - sm)), Math.max(d0, Math.min(...nb) + sm));
    }
    const inc = Math.max(Math.min(d, pressTo) - d0, 0), c = Math.min(Math.max(d0 + inc, 0), PG.compact) - Math.min(Math.max(d0, 0), PG.compact);
    pushed += inc - c; compacted += c;
    if (lay && last.ring > 0) { const w = crushRingAt(Math.hypot(x - lay.x, z - lay.z) / lay.R) * last.pushed / last.ring; d -= w; laid += w; }
    if (count) ring += crushRingAt(Math.hypot(x - count.x, z - count.z) / count.R);
    down[k] = d;
  }
  return { pushed, ring, compacted, laid, count: count ? { x: count.x, z: count.z, R: count.R } : null };
}
