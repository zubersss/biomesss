// PRINTS THAT FILL (physics round F9). A print in sand or snow is a small lee: the grains the wind carries over it in
// saltation, Owen's flux q (kg/m/s), drop out over the saturation length L_s, as in any lee (the ground round's
// drift law). Over a print of length L that leaves q L / L_s of the flux per metre of width, spread over L: so it fills
// at dh/dt = morfac q / (rho_bed L_s) (m/s), whatever its length, and not at all below the threshold wind. On sand at
// 12 m/s some 3 cm a minute (with the game's morfac of 100, as the drifts round it), on snow faster (it is lighter).
// Used by gpu/wgsl/sim.js FINE (FILL_WGSL, the same numbers) and tools/tests/printfill.test.mjs.
//
// STAND-INS: DRIFT, USTAR_PER_U and owenFlux below are copies, with the same names, numbers and signatures, of the
// ground round's game/drift.js (claude/phys-ground): swap them for its import at the merge.
// ?fill=0: prints filled by the wind as before F9 (0.002 of their depth a second per m/s of wind over 5 m/s).
export const FILL = typeof location === 'undefined' || new URLSearchParams(location.search).get('fill') !== '0';
export const DRIFT = { C: 2.6, rhoAir: 1.2, g: 9.81, kappa: 0.4, zRef: 10, z0: 1e-4,
  sand: { ust: 0.22, rho: 1600, fall: 2.0 }, snow: { ust: 0.20, rho: 350, fall: 0.7 }, Ls: 2.0, morfac: 100 };
export const USTAR_PER_U = DRIFT.kappa / Math.log(DRIFT.zRef / DRIFT.z0);
// Owen's flux, kg/m/s, for a friction velocity us and threshold ust (m/s).
export function owenFlux(us, ust) {
  if (!(us > ust)) return 0;
  return DRIFT.C * DRIFT.rhoAir / DRIFT.g * us * us * us * (1 - (ust * ust) / (us * us));
}
// How fast a print fills (m/s) in a wind of u m/s (at 10 m), on a bed of material mat (DRIFT.sand or DRIFT.snow).
export function fillRate(u, mat, morfac = DRIFT.morfac) { return morfac * owenFlux(USTAR_PER_U * Math.max(u, 0), mat.ust) / (mat.rho * DRIFT.Ls); }
const f = v => v.toPrecision(8);
export const FILL_WGSL = /* wgsl */`
// (prints filling with what the wind carries: game/printfill.js, the ground round's Owen flux)
fn owenFlux(us : f32, ust : f32) -> f32 {
  if (us <= ust) { return 0.0; }
  return ${f(DRIFT.C * DRIFT.rhoAir / DRIFT.g)} * us * us * us * (1.0 - ust * ust / (us * us));
}
fn printFill(u : f32, sandy : f32, snowy : f32) -> f32 {
  let us = ${f(USTAR_PER_U)} * max(u, 0.0);
  let sand = owenFlux(us, ${DRIFT.sand.ust}) / ${f(DRIFT.sand.rho * DRIFT.Ls)};
  let snow = owenFlux(us, ${DRIFT.snow.ust}) / ${f(DRIFT.snow.rho * DRIFT.Ls)};
  return ${f(DRIFT.morfac)} * max(sandy * sand, snowy * snow);
}
`;
