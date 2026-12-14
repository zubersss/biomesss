// PRINTS THAT FILL (physics round F9). The game runs the wind's work on sand and snow at MORFAC times real (the ground
// round's game/drift.js): a print must fill at that same rate, or it would outlive the drifts round it a hundredfold. A
// print is a depression shallower than a saltating grain's hop (0.1 to 0.3 m long, a few cm high): of the flux q
// crossing it (Owen's, kg/m/s), the share that comes down inside it is TRAP, its length over the saturation length L_s
// over which the air gives up what it can no longer carry (as in any lee: 0.3 m / 2 m = 0.15; a hop is as long as the
// print, so the grains that land in it are about its length's share of the settling). Spread over its length:
//   dh/dt = morfac q TRAP / (rho_bulk L_print)     (m/s; = morfac q / (rho_bulk L_s), whatever the print's length)
// On sand some 3 cm a minute at 12 m/s, none under the threshold wind; snow by the same law with snow's numbers.
// Used by gpu/wgsl/sim.js FINE (FILL_WGSL, the same numbers) and tools/tests/printfill.test.mjs.
//
// STAND-INS: DRIFT, USTAR_PER_U, owenFlux and loadEq below are copies, with the same names, numbers and signatures, of the
// ground round's game/drift.js (claude/phys-ground): swap them for its import at the merge.
// ?fill=0: prints filled by the wind as before F9 (0.002 of their depth a second per m/s of wind over 5 m/s).
export const FILL = typeof location === 'undefined' || new URLSearchParams(location.search).get('fill') !== '0';
export const DRIFT = { C: 2.6, rhoAir: 1.2, g: 9.81, kappa: 0.4, zRef: 10, z0: 1e-4,
  sand: { ust: 0.22, rho: 1600, fall: 2.0 }, snow: { ust: 0.20, rho: 350, fall: 0.7 }, Ls: 2.0,      // (snow's rho: SNOW_RHO)
  morfac: 100 };
export const USTAR_PER_U = DRIFT.kappa / Math.log(DRIFT.zRef / DRIFT.z0);
// Owen's flux, kg/m/s, for a friction velocity us and threshold ust (m/s).
export function owenFlux(us, ust) {
  if (!(us > ust)) return 0;
  return DRIFT.C * DRIFT.rhoAir / DRIFT.g * us * us * us * (1 - (ust * ust) / (us * us));
}
// The load the wind carries in equilibrium (mm of bed): the ground round's signature only, so the import swaps in
// cleanly; its body here is a placeholder (flux over a threshold speed), not used by the prints.
export function loadEq(u, uT, mat, morfac = DRIFT.morfac) { return morfac * owenFlux(USTAR_PER_U * u, mat.ust) / (mat.rho * Math.max(uT, 0.5)) * 1000; }
// The print: its length and the share of the passing flux it traps (see above).
export const PRINT = { long: 0.3 }; PRINT.trap = PRINT.long / DRIFT.Ls;
// How fast a print fills (m/s) in a wind of u m/s (at 10 m), on a bed of material mat (DRIFT.sand or DRIFT.snow).
export function fillRate(u, mat, morfac = DRIFT.morfac) { return morfac * owenFlux(USTAR_PER_U * Math.max(u, 0), mat.ust) * PRINT.trap / (mat.rho * PRINT.long); }
const f = v => v.toPrecision(8);
export const FILL_WGSL = /* wgsl */`
// (prints filling with what the wind carries: game/printfill.js, the ground round's Owen flux)
fn owenFlux(us : f32, ust : f32) -> f32 {
  if (us <= ust) { return 0.0; }
  return ${f(DRIFT.C * DRIFT.rhoAir / DRIFT.g)} * us * us * us * (1.0 - ust * ust / (us * us));
}
fn printFill(u : f32, sandy : f32, snowy : f32) -> f32 {
  let us = ${f(USTAR_PER_U)} * max(u, 0.0);
  let sand = owenFlux(us, ${DRIFT.sand.ust}) * ${f(PRINT.trap)} / ${f(DRIFT.sand.rho * PRINT.long)};
  let snow = owenFlux(us, ${DRIFT.snow.ust}) * ${f(PRINT.trap)} / ${f(DRIFT.snow.rho * PRINT.long)};
  return ${f(DRIFT.morfac)} * max(sandy * sand, snowy * snow);
}
`;
