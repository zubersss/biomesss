// Storm downbursts (physics round W10; ?downburst=0 for the build before). The Storm power's cloud sends down a
// microburst: a column of cooled, rain-laden air that hits the ground and spreads out from under it as a ring of wind,
// strongest a little outside the column, running out and dying within some fifteen seconds. Read by the powers (which
// make them, and the fireball's air), the simulation's powerWind (wgsl/sim.js: everything that feels a power's wind)
// and the plants' facts; tools/tests/downburst.test.mjs checks the numbers.
//
// The downdraft: the cooled air falls as fast as its buoyancy over the height takes it, W = sqrt(2 g H B / T), the
// form of the rain's downdraft in game/lift.js (downSpeed; branch claude/phys-lift: import it from there at the merge)
// with its numbers: cooled to the wet bulb, 3 K. A downburst's core also carries its rain and hail, whose weight adds
// as much again as g q_l with q_l some 8 g/kg (Srivastava 1985): 2.3 K of buoyancy more. H is the storm cloud's base
// over the ground (1 to 3 km): so W is some 19 to 25 m/s, as measured in strong downbursts (Fujita 1985: 10 to 30).
// The outflow near the ground (Vicroy 1992's analytic microburst, after Oseguera and Bowles 1988):
//   u(r) = U_max F(r / R) / F(1.12),   F(x) = (1 - exp(-x2)) / x
// which is still under the column (the air is still coming down there), peaks at r = 1.12 R and falls as 1 / r
// beyond (what spreads out keeps its volume), with U_max = 1.35 W (observed 1.2 to 1.5). R, the column's radius,
// grows by half as the front runs out; the burst comes up over 2 s and is gone by its 12th.
// (a downburst is a wind brush of this mode: a stream to everything that reads one, with its column's radius in the
// brush's height lane, y; the simulation passes it in the stream's spare lane)
export const BURST_MODE = 0.375;      // (exact in the brushes' 32-bit floats, as GUST's 0.25 is: 0.4 is not)
export const DOWNBURST = typeof location === 'undefined' || new URLSearchParams(location.search).get('downburst') !== '0';
const G = 9.81;
export const BURST = { wetBulb: 3, loadK: 2.3, T: 285, outflow: 1.35, peakX: 1.12, rise: 2, life: 12, grow: 0.6,
  rMin: 60, rMax: 400, every: 14 };
const F = x => x > 1e-6 ? (1 - Math.exp(-x * x)) / x : x;
export const F_PEAK = F(BURST.peakX);
// The downdraft (m/s) from a cloud base H m over the ground
export const downdraft = H => Math.sqrt(2 * G * Math.max(H, 0) * (BURST.wetBulb + BURST.loadK) / BURST.T);
// The outflow's speed (m/s) at r m from the middle of a column of radius R with peak U
export const outflowAt = (r, R, U) => U * F(Math.max(r, 0) / Math.max(R, 1)) / F_PEAK;
// How strong a burst is at age t s (0..1), and how wide its column (R0: at its start)
export const burstEnv = t => (t < 0 || t > BURST.life) ? 0 : Math.min(1, t / BURST.rise) * Math.min(1, (BURST.life - t) / (0.4 * BURST.life));
export const burstR = (R0, t) => R0 * (1 + BURST.grow * Math.min(Math.max(t, 0), BURST.life) / BURST.life);
// The same profile as WGSL, for powerWind: fn burstAt(d : f32, R : f32, U : f32) -> f32
export const BURST_WGSL = `fn burstAt(d : f32, R : f32, U : f32) -> f32 {
  let x = max(d, 0.0) / max(R, 1.0);
  return U * select(x, (1.0 - exp(-x * x)) / x, x > 1e-6) / ${F_PEAK.toFixed(6)};
}`;
