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
// GROUND; ringFix: the fixed point the rim's shape is summed in).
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

// The CPU twin of a crush's runs (wgsl/sim.js GROUND, round G4), without the rounding: on cells k with the press's
// target depth press[k] (m, already x soft) and its rim's shape ring[k] (heavyAt's ring), the marks `down`, and the
// last run's sums `last` = { pushed, ring }. Each run presses toward the target (at `rate` m a run at most), counts
// what went past the first PG.compact m as pushed out, and raises the rim by the last run's pushed over its ring sum.
// Returns this run's sums (for the next) and what it compacted (m x cells).
export function crushRun(down, press, ring, last, rate) {
  let pushed = 0, ringSum = 0, compacted = 0;
  for (let k = 0; k < down.length; k++) {
    const d0 = down[k];
    if (press[k] > 0) down[k] = Math.max(down[k], Math.min(press[k], down[k] + rate));
    const inc = Math.max(down[k] - d0, 0), c = Math.min(inc, Math.max(PG.compact - Math.max(d0, 0), 0));
    pushed += inc - c; compacted += c;
    if (ring[k] > 0) { ringSum += ring[k]; if (last.ring > 0) down[k] -= ring[k] * last.pushed / last.ring; }
  }
  return { pushed, ring: ringSum, compacted };
}
