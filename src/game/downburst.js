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
// grows by 60 % as the front runs out; the burst comes up over 2 s and is gone by its 12th.
// The form is parcel theory, with nothing mixed into the falling air and no push of pressure against it: an upper
// bound. W is held to 25 m/s, the observed range near the ground (Fujita 1985; Wilson et al. 1984, JAWS: 10 to 25).
// And the outflow is not strongest at the ground: it is at z_m, some tens of metres up, under it held back by the
// ground, over it by the still air (Vicroy 1992): u(z) = U_max (exp(c1 z / z_m) - exp(c2 z / z_m)) / V(1), c1 = -0.15,
// c2 = -3.2175 (its peak is at z_m), z_m = 0.025 R, at least 30 m. Each reader takes it at its own height: the wind
// grid and most stages at 10 m (0.74 of the peak), the crowns' felling at 13 m (0.84), the player at 1.5 m (0.17),
// the folk at 1 m (0.12), a particle at its own.
// (a downburst is a wind brush of this mode: a stream to everything that reads one, with its column's radius in the
// brush's height lane, y; the simulation passes it in the stream's spare lane)
export const BURST_MODE = 0.375;      // (exact in the brushes' 32-bit floats, as GUST's 0.25 is: 0.4 is not)
export const DOWNBURST = typeof location === 'undefined' || new URLSearchParams(location.search).get('downburst') !== '0';
const G = 9.81;
export const BURST = { wetBulb: 3, loadK: 2.3, T: 285, outflow: 1.35, peakX: 1.12, rise: 2, life: 12, grow: 0.6,
  rMin: 60, rMax: 400, every: 14, wCap: 25, c1: -0.15, c2: -3.2175, zmShare: 0.025, zmMin: 30 };
const F = x => x > 1e-6 ? (1 - Math.exp(-x * x)) / x : x;
export const F_PEAK = F(BURST.peakX);
// The downdraft (m/s) from a cloud base H m over the ground: the bare form, and held to the observed range
export const downdraftBare = H => Math.sqrt(2 * G * Math.max(H, 0) * (BURST.wetBulb + BURST.loadK) / BURST.T);
export const downdraft = H => Math.min(downdraftBare(H), BURST.wCap);
// The outflow at height z (m) as a share of its peak, for a column of radius R
const V = s => Math.exp(BURST.c1 * s) - Math.exp(BURST.c2 * s), V_PEAK = V(1);
export const zmOf = R => Math.max(BURST.zmShare * R, BURST.zmMin);
export const heightShare = (z, R) => Math.max(V(Math.max(z, 0) / zmOf(R)), 0) / V_PEAK;
// The outflow's speed (m/s) at r m from the middle of a column of radius R with peak U
export const outflowAt = (r, R, U) => U * F(Math.max(r, 0) / Math.max(R, 1)) / F_PEAK;
// How strong a burst is at age t s (0..1), and how wide its column (R0: at its start)
export const burstEnv = t => (t < 0 || t > BURST.life) ? 0 : Math.min(1, t / BURST.rise) * Math.min(1, (BURST.life - t) / (0.4 * BURST.life));
export const burstR = (R0, t) => R0 * (1 + BURST.grow * Math.min(Math.max(t, 0), BURST.life) / BURST.life);
// The same as WGSL, for powerWind: fn burstAt(d : f32, R : f32, U : f32, z : f32) -> f32, at height z
export const BURST_WGSL = `fn burstAt(d : f32, R : f32, U : f32, z : f32) -> f32 {
  let x = max(d, 0.0) / max(R, 1.0);
  let s = max(z, 0.0) / max(${BURST.zmShare} * R, ${BURST.zmMin.toFixed(1)});
  let vz = max(exp(${BURST.c1} * s) - exp(${BURST.c2} * s), 0.0) / ${V_PEAK.toFixed(6)};
  return U * vz * select(x, (1.0 - exp(-x * x)) / x, x > 1e-6) / ${F_PEAK.toFixed(6)};
}`;
// The share at 10 m of a column of zm = 30 m (every burst the Storm makes: R at most 640 m): for the drawings' own
// stream loops, which read a power's wind at the grid's height
export const AT_TEN = heightShare(10, 0);

// The dust wall (round W11; ?dustwall=0 for the build before). The gust front of a downburst is the head of a density
// current: its air rises over the head at about a third of the speed the current runs at (Simpson 1997), and takes up
// what the outflow has picked up to the head's height, about twice the outflow's own depth (z_m): so the wall rises
// as the front passes and runs out with it. The front is the band just outside the column, x = r / R from 1 to 2.5.
// What it lifted comes down at sand's own fall speed once the front has gone (the sand stage's 1.5 m/s, a 0.2 mm
// grain's).
export const DUSTWALL = typeof location === 'undefined' || new URLSearchParams(location.search).get('dustwall') !== '0';
export const WALL = { rise: 0.3, headZm: 2, top: 40, from: 1.0, to: 2.5 };
// The head's updraft (m/s) at x = r / R, for an outflow u there (m/s)
export const wallUp = (x, u) => WALL.rise * u * smooth(WALL.from, WALL.from + 0.3, x) * (1 - smooth(WALL.to - 0.5, WALL.to, x));
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
