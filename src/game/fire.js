// How fast a grass fire runs (physics round L2, "fire that spreads like fire"): Rothermel's (1972) spread model with
// Albini's (1976) corrections, for Anderson's fuel model 1 (short grass, a foot tall), which the meadows, prairie and
// desert scrub are. wgsl/sim.js GROUND heats a cell beside a burning one at the rate that brings it to ignition in
// (its size / this spread rate): Rothermel's own reading of spread, the heat to ignite the fuel ahead (rho_b eps Q_ig)
// delivered by the front's propagating flux (I_R xi (1 + phi_w + phi_s)).
// ?spread=0: the spread as it was (125 degrees a second from each burning neighbour, times its own wind and slope rule).
export const SPREAD = typeof location === 'undefined' || new URLSearchParams(location.search).get('spread') !== '0';

// Anderson's fuel model 1 in Rothermel's units: load lb/ft2, surface to volume 1/ft, depth ft, dead fuel moisture of
// extinction, heat content BTU/lb, total and effective mineral content, particle density lb/ft3.
export const FUEL = { w0: 0.034, sigma: 3500, depth: 1.0, mx: 0.12, heat: 8000, st: 0.0555, se: 0.010, rhoP: 32 };
// The midflame wind is this share of the wind the grid holds (some 10 m up): Albini and Baughman's adjustment for
// fuel standing in the open, 0.36 for short grass (rounded to 0.4: the grid's wind is lower than 20 ft over open land).
export const MIDFLAME = 0.4;
// The wetness of the ground (0 dry .. 1 soaked) as the dead fine fuel's moisture content (a fraction of its dry
// weight): 4 per cent on a dry day, 34 soaked (fine dead grass holds about a third of its weight after rain).
export const fuelMoisture = wet => 0.04 + 0.30 * Math.min(Math.max(wet, 0), 1);

const FT_MIN = 0.3048 / 60;          // ft/min in m/s
const F = FUEL, beta = F.w0 / F.depth / F.rhoP, rhoB = F.w0 / F.depth;
const betaOp = 3.348 * Math.pow(F.sigma, -0.8189), A = 133 * Math.pow(F.sigma, -0.7913);
const gMax = Math.pow(F.sigma, 1.5) / (495 + 0.0594 * Math.pow(F.sigma, 1.5));
const gamma = gMax * Math.pow(beta / betaOp, A) * Math.exp(A * (1 - beta / betaOp));
const etaS = Math.min(1, 0.174 * Math.pow(F.se, -0.19));
const wn = F.w0 * (1 - F.st);
const xi = Math.exp((0.792 + 0.681 * Math.sqrt(F.sigma)) * (beta + 0.1)) / (192 + 0.2595 * F.sigma);
const eps = Math.exp(-138 / F.sigma);
// the reaction intensity with no moisture (BTU/ft2/min) and the spread with no wind or slope, less its moisture terms
export const ROTH = {
  ir0: gamma * wn * F.heat * etaS,
  // R0 = k0 etaM / Q_ig, in ft/min with Q_ig in BTU/lb
  k0: gamma * wn * F.heat * etaS * xi / (rhoB * eps),
  // phi_w = cw U^b (U in ft/min), phi_s = cs tan^2
  cw: 7.47 * Math.exp(-0.133 * Math.pow(F.sigma, 0.55)) * Math.pow(beta / betaOp, -0.715 * Math.exp(-3.59e-4 * F.sigma)),
  b: 0.02526 * Math.pow(F.sigma, 0.54),
  cs: 5.275 * Math.pow(beta, -0.3),
};
// Rothermel's moisture damping for the fuel's moisture m against its moisture of extinction (none past it).
export function etaM(m) { const r = Math.max(m / F.mx, 0); return r >= 1 ? 0 : Math.max(0, 1 - 2.59 * r + 5.11 * r * r - 3.52 * r * r * r); }
// The spread (m/s) with the wind along the way `along` m/s (the grid's wind; below nought it does not help) and the
// ground rising `tan` along it (falling: no help), the fuel `wet` (0..1).
export function spreadRate(along, tan, wet) {
  const m = fuelMoisture(wet), em = etaM(m);
  if (!(em > 0)) return 0;
  const qig = 250 + 1116 * m;
  const r0 = ROTH.k0 * em / qig;
  // (the wind limit: past it the midflame wind does no more. Rothermel's 0.9 I_R stops a grass fire near 2 m/s, which
  // real grass fires outrun; Andrews, Cruz and Rothermel 2013 give 96.8 I_R^(1/3) ft/min, some 5.6 m/s at midflame)
  const U = Math.min(Math.max(along, 0) * MIDFLAME / FT_MIN, 96.8 * Math.cbrt(ROTH.ir0 * em));
  const t = Math.max(tan, 0);
  return r0 * (1 + ROTH.cw * Math.pow(U, ROTH.b) + ROTH.cs * t * t) * FT_MIN;
}

// Spot fires (wgsl/sim.js GROUND): a cell beyond the front's reach catches from the embers in the smoke over it by chance,
// at `rate` a second for each unit of the smoke's embers (the air's .w), times Rothermel's moisture damping. Set, not
// derived: the smoke's units are not firebrands, so this is chosen to give a grass fire an occasional spot fire a few tens
// of metres ahead of its head (grass throws few, short-lived embers), not a second front.
export const SPOT = { rate: 0.002 };
// How long the flames stand in a spot of grass once the front has passed: Anderson's (1969) residence time, 384 / sigma
// minutes with sigma in 1/ft (wgsl/sim.js GROUND burns a cell's fuel over its size / spread plus this).
export const FIRE_RES = 384 / FUEL.sigma * 60;
