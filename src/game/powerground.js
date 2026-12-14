// WHAT THE POWERS LEAVE ON THE GROUND (physics round G4). The owner: the powers should make sense for what they do, and
// the ground is where they leave their mark. What each did was audited (NOTES.md); this is what was missing or wrong.
// ICE: damp ground freezes hard. As its pores' water freezes (fully at -1 degree, see thawStep), with water in its
// pores (the wetness over 0.15, fully by 0.4) it is cemented: its sand stands (the grip, as glass's), the wind takes none of it and a foot kicks none
// up (wgsl/sim.js GROUND, GRANULAR's openSand). Freezing or thawing it takes the water's latent heat: through a band
// of `band` degrees under nought the water's latent heat goes in or out (thawStep: through the enthalpy), with C = 2.0 MJ/m3K
// (moist soil, volumetric), theta = 0.3 x wetness (the pores' water, m3/m3), rho_w L = 334 MJ/m3: `latent` = rho_w L
// 0.3 / (C band) = 50.1 degrees' worth per unit of wetness. Soaked ground lingers at freezing as the ice forms or melts.
export const PG = { band: 1, Csoil: 2.0e6, theta: 0.3, rhoL: 334e6, latent: 334e6 * 0.3 / (2.0e6 * 1) };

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
