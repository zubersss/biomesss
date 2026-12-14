// DRIFTING SAND AND SNOW (physics round G2). The wind moves a bed of loose grains by saltation: grains hop, and each
// one that lands knocks others up. How much it carries, a mass per metre of width per second, is Owen's (1964) flux
//   q = C (rho_air / g) u*^3 (1 - u*t^2 / u*^2)          (kg/m/s, nought below the threshold u*t)
// (the game's snow is one material of 350 kg/m3, snow settled a little: what falls, what melts (0.35 m of water a
// metre, wgsl/sim.js meltOf's use) and what drifts are the same snow; fresh powder is lighter, 50..150)
// with u* the friction velocity, from the wind by the log law u* = kappa u / ln(z / z0), kappa = 0.4, the wind taken
// at z = 10 m over a bed of roughness z0 = 1e-4 m (sand about d / 30; fresh snow 1e-4 .. 1e-3): u* = 0.0347 u.
// C = 2.6 (Owen's, as Sorensen 2004 fits it). Thresholds: dry sand of 0.25 mm u*t = 0.22 m/s (Bagnold 1941: the wind
// at 10 m 6.3 m/s); fresh snow 0.20 m/s (Li & Pomeroy 1997: 0.15..0.25), packed snow far more.
// The load in the air (as a depth of bed, mm) moves with the wind, so in equilibrium it is q / (rho_bed u) with u the
// speed it is carried at. It does not jump to that: the air takes up grains, or drops them, over the saturation length
// L_s (Andreotti et al. 2010: about 1..2 m for sand; Sauermann et al. 2001), and a grain falling out of a still wind
// settles at its fall speed (0.25 mm sand some 2 m/s; snow 0.5..1 m/s). So where the wind slows, in the lee of a
// crest or behind anything that shelters it, the flux falls and what it can no longer carry comes down: a drift; the
// windward face is scoured. Over the bed and the air together nothing is made or lost.
//   load' = load_eq + (load - load_eq) exp(-dt (u + w_fall) / L_s)
// (the same at every step: the GPU's stage and the test below use these numbers; wgsl/sim.js GRANULAR reads them)
// MORFAC. Real, it is slow: at 12 m/s q = 0.017 kg/m/s, a load in the air of a thousandth of a millimetre, a lee that
// fills by some 0.3 mm a minute and dunes that move a few metres a year: in a game's minutes nothing would stir. So the
// wind's work on loose ground runs `morfac` times as fast as real: the morphological acceleration factor of coastal
// and dune models (Delft3D, Lesser et al. 2004), an acceleration of what the bed exchanges with the air. Here it is
// applied to the flux as a whole (the load carried as well), because the air's sand is one field shared with what
// blasts, feet and slides throw up, one for one: multiplying the bed's side alone would make sand of that as it came
// down. Same law, same threshold, same lee, and nothing made or lost. 100 by default (a minute of play is 100 of
// wind: drifts of some 3 cm a minute in a strong wind on sand, more on snow); ?morfac=N to set it (1 is real time).
// PICTURE: the grains drawn are a picture of the flux, not one each: their birth weight per mm of load is
// picture / morfac (wgsl/sim.js PARTICLES), so the picture is the same at any morfac and the grains stream at 12 m/s
// as thickly as they have since build 1124 (the birth cap per cell is reached from about 9 m/s).
const ask = typeof location === 'undefined' ? NaN : +new URLSearchParams(location.search).get('morfac');
export const DRIFT = { C: 2.6, rhoAir: 1.2, g: 9.81, kappa: 0.4, zRef: 10, z0: 1e-4,
  sand: { ust: 0.22, rho: 1600, fall: 2.0 }, snow: { ust: 0.20, rho: 350, fall: 0.7 }, Ls: 2.0, snowRho: 350,
  morfac: Number.isFinite(ask) && ask >= 1 ? Math.min(ask, 1e5) : 100, picture: 400 };

export const USTAR_PER_U = DRIFT.kappa / Math.log(DRIFT.zRef / DRIFT.z0);

// Owen's flux, kg/m/s, for a friction velocity us and threshold ust (m/s).
export function owenFlux(us, ust) {
  if (!(us > ust)) return 0;
  return DRIFT.C * DRIFT.rhoAir / DRIFT.g * us * us * us * (1 - (ust * ust) / (us * us));
}
// The load in the air in equilibrium (mm of bed) for a wind of u m/s (at 10 m), carried at uT m/s, over a bed of
// density rho with threshold ust.
export function loadEq(u, uT, mat, morfac = DRIFT.morfac) { return morfac * owenFlux(USTAR_PER_U * u, mat.ust) / (mat.rho * Math.max(uT, 0.5)) * 1000; }
// The share of the way to equilibrium taken in dt s at a carrying speed uT.
export function relax(dt, uT, mat) { return 1 - Math.exp(-dt * (Math.max(uT, 0) + mat.fall) / DRIFT.Ls); }

// One step of a strip of cells along the wind (the CPU twin of the stage's sand): bed (m), air (mm), wind u per cell
// (m/s), the wind carrying the air from cell i to i+1 at uT (limited to 0.45 of a cell a step, as the stage does), the
// air coming in at the first cell as `inflow` (mm). Exchange first, then the air moves (donor cell). Returns what left
// at the end (mm x cells).
export function stripStep(bed, air, u, dt, cell, mat = DRIFT.sand, inflow = 0, morfac = DRIFT.morfac) {
  const n = bed.length, lim = 0.45 * cell / dt;
  for (let i = 0; i < n; i++) {
    const uT = Math.min(u[i], lim), eq = loadEq(u[i], uT, mat, morfac), k = relax(dt, uT, mat);
    let d = (eq - air[i]) * k;                            // > 0: taken up from the bed, < 0: laid down
    if (d > 0) d = Math.min(d, bed[i] * 1000);
    air[i] += d; bed[i] -= d / 1000;
  }
  const f = air.map((a, i) => a * Math.min(u[i], lim) * dt / cell), out = f[n - 1];
  for (let i = n - 1; i > 0; i--) air[i] += f[i - 1] - f[i];
  air[0] += inflow - f[0];
  return out;
}
