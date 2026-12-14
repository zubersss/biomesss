// How fast a fire runs over the ground (physics round L2, "fire that spreads like fire"): Rothermel's (1972) spread
// model with Albini's (1976) corrections, for two of Anderson's fuel models: tall grass (3) in the open, which the
// meadows, prairie and desert scrub are, and hardwood litter (9) under the trees' crowns, which the jungle's and the
// snow forest's floors are. wgsl/sim.js GROUND brings a cell beside a burning one to ignition in (its size / the spread
// toward it): Rothermel's own reading of spread, the heat to ignite the fuel ahead (rho_b eps Q_ig) delivered by the
// front's propagating flux (I_R xi (1 + phi)). The shape: an ellipse about its head, R(theta) = R_head (1 - e) /
// (1 - e cos theta), its length to breadth from the effective midflame wind (Anderson 1983).
// ?spread=0: the spread as it was (125 degrees a second from each burning neighbour, times its own wind and slope rule).
// ?plume=0: the plume's source as it was (the ground's temperature, (T - 60) 0.02 m/s and more over white heat)
export const HEAT_PLUME = typeof location === 'undefined' || new URLSearchParams(location.search).get('plume') !== '0';
// ?powerfuel=0: only what the fuel can carry burns, even under a Fire cast. With it (the game's choice), the Fire power is
// its own fuel: where it acts it burns whatever the moisture, and its plume is a set release (PLUME.power), so a cast
// shows fire and a rising plume in every biome; once it ends the cell lives or dies by Rothermel and the moisture.
export const POWER_FUEL = typeof location === 'undefined' || new URLSearchParams(location.search).get('powerfuel') !== '0';
export const SPREAD = typeof location === 'undefined' || new URLSearchParams(location.search).get('spread') !== '0';

// Anderson's fuel models in Rothermel's units: the fine dead load lb/ft2 (1 h fuels; the models' heavier classes, which
// a passing front hardly burns, are left out), surface to volume 1/ft, depth ft, dead fuel moisture of extinction, heat
// content BTU/lb; total and effective mineral content and particle density are Rothermel's standard values for all.
// `wind`: the midflame wind as a share of the open 10 m wind (Albini and Baughman 1979: unsheltered fuel 0.36 of the
// 20 ft wind, 0.31 of the 10 m one; under a closed canopy about 0.1 to 0.2: 0.15).
export const FUELS = [
  { name: 'tall grass (3)', w0: 0.1382, sigma: 1500, depth: 2.5, mx: 0.25, heat: 8000, wind: 0.31 },
  { name: 'hardwood litter (9)', w0: 0.1341, sigma: 2500, depth: 0.2, mx: 0.25, heat: 8000, wind: 0.15 },
];
export const GRASS = 0, LITTER = 1;
// a cell is litter under this much canopy (wgsl/sim.js GROUND's x0.y: leaves still on the trees, 0..1)
export const UNDER_CANOPY = 0.25;
const ST = 0.0555, SE = 0.010, RHO_P = 32, FT_MIN = 0.3048 / 60;          // (ft/min in m/s)

// Rothermel's terms for a fuel model that do not change with moisture, wind or slope
function rothermel(F) {
  const beta = F.w0 / F.depth / RHO_P, rhoB = F.w0 / F.depth;
  const betaOp = 3.348 * Math.pow(F.sigma, -0.8189), A = 133 * Math.pow(F.sigma, -0.7913);
  const gMax = Math.pow(F.sigma, 1.5) / (495 + 0.0594 * Math.pow(F.sigma, 1.5));
  const gamma = gMax * Math.pow(beta / betaOp, A) * Math.exp(A * (1 - beta / betaOp));
  const etaS = Math.min(1, 0.174 * Math.pow(SE, -0.19)), wn = F.w0 * (1 - ST);
  const xi = Math.exp((0.792 + 0.681 * Math.sqrt(F.sigma)) * (beta + 0.1)) / (192 + 0.2595 * F.sigma);
  const eps = Math.exp(-138 / F.sigma);
  return {
    mx: F.mx, wind: F.wind,
    ir0: gamma * wn * F.heat * etaS,                          // reaction intensity with no moisture, BTU/ft2/min
    k0: gamma * wn * F.heat * etaS * xi / (rhoB * eps),       // R0 = k0 etaM / Q_ig, ft/min with Q_ig in BTU/lb
    cw: 7.47 * Math.exp(-0.133 * Math.pow(F.sigma, 0.55)) * Math.pow(beta / betaOp, -0.715 * Math.exp(-3.59e-4 * F.sigma)),
    b: 0.02526 * Math.pow(F.sigma, 0.54),                     // phi_w = cw U^b, U in ft/min
    cs: 5.275 * Math.pow(beta, -0.3),                         // phi_s = cs tan^2
    res: 384 / F.sigma * 60,                                  // Anderson's (1969) flame residence time, s
  };
}
export const ROTH = FUELS.map(rothermel);

// Rothermel's moisture damping for a fuel's moisture m against its moisture of extinction mx (none past it).
export function etaM(m, mx) { const r = Math.max(m / mx, 0); return r >= 1 ? 0 : Math.max(0, 1 - 2.59 * r + 5.11 * r * r - 3.52 * r * r * r); }

// ---- the dead fine fuel's moisture (a fraction of its dry weight)
// At rest with the air: Simard's (1968) equilibrium moisture content, from the air's temperature (C) and relative
// humidity (0..1), as the US fire danger rating system takes it for 1 h fuels.
export function emc(tAir, rh) {
  const H = Math.min(Math.max(rh, 0), 1) * 100, T = Math.min(Math.max(tAir, -40), 60) * 1.8 + 32;
  const e = H < 10 ? 0.03229 + 0.281073 * H - 0.000578 * H * T : H < 50 ? 2.22749 + 0.160107 * H - 0.01478 * T : 21.0606 + 0.005565 * H * H - 0.00035 * H * T - 0.483199 * H;
  return Math.max(e, 0.5) / 100;
}
// And what else wets it, each at once (the fine fuel has no store of its own in the simulation: a 1 h fuel takes some
// tens of minutes to come to a change, and the game takes it at once, a game choice): the soil's wetness a little (8 per
// cent at soaked ground); soaked ground (a pour, standing water), falling rain and a thick fog soak it (to 30 per cent,
// past every model's extinction); frozen ground (the Ice power's cold) the same. `wet` the ground's wetness 0..1,
// `rain` m/s of water (the game's), `fog` 0..1, `temp` the ground's temperature C.
export const SOAKED = 0.30;
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export function fuelMoisture(tAir, rh, wet, rain, fog, temp) {
  let m = emc(tAir, rh) + 0.08 * Math.min(Math.max(wet, 0), 1);
  const soak = Math.max(ss(0.6, 1, wet), ss(0, 1e-4, rain), ss(0.1, 0.6, fog), ss(0, -10, temp));
  m = Math.max(m, SOAKED * soak);
  return Number.isFinite(m) ? m : SOAKED;
}

// ---- the spread
// The head's spread (m/s), its way (o[1], o[2]) and the ellipse's eccentricity (o[3]): the wind (wx, wz: the open wind
// with the powers', m/s) and the ground's rise (gx, gz, rise per metre) add as Rothermel's vectors (phi_w along the wind,
// phi_s up the slope); the effective midflame wind that gives their sum sets the ellipse's length to breadth (Anderson
// 1983: LB = 0.936 e^(0.2566 U) + 0.461 e^(-0.1548 U) - 0.397, U in mi/h). Into o[0..3]; returns o.
export function head(model, m, wx, wz, gx, gz, o) {
  const R = ROTH[model], em = etaM(m, R.mx);
  o[0] = 0; o[1] = 1; o[2] = 0; o[3] = 0;
  if (!(em > 0)) return o;
  const r0 = R.k0 * em / (250 + 1116 * m);
  const ws = Math.hypot(wx, wz) || 0;
  // (the wind limit: past it the midflame wind does no more. Rothermel's 0.9 I_R stops a grass fire near 2 m/s, which
  // real grass fires outrun; Andrews, Cruz and Rothermel 2013 give 96.8 I_R^(1/3) ft/min)
  const U = Math.min(ws * R.wind / FT_MIN, 96.8 * Math.cbrt(R.ir0 * em));
  const pw = U > 0 ? R.cw * Math.pow(U, R.b) : 0, t2 = gx * gx + gz * gz, ps = R.cs * t2;
  const vx = (ws > 0 ? pw * wx / ws : 0) + (t2 > 0 ? ps * gx / Math.sqrt(t2) : 0), vz = (ws > 0 ? pw * wz / ws : 0) + (t2 > 0 ? ps * gz / Math.sqrt(t2) : 0);
  const phi = Math.hypot(vx, vz);
  o[0] = r0 * (1 + phi) * FT_MIN;
  if (phi > 0) { o[1] = vx / phi; o[2] = vz / phi; }
  const ue = phi > 0 ? Math.pow(phi / R.cw, 1 / R.b) / 88 : 0;            // ft/min to mi/h
  const lb = Math.max(1, 0.936 * Math.exp(0.2566 * ue) + 0.461 * Math.exp(-0.1548 * ue) - 0.397);
  o[3] = Math.sqrt(lb * lb - 1) / lb;
  return o;
}
// The spread along a way (ux, uz unit) from the head's: R_head (1 - e) / (1 - e cos theta), the ignition point at a focus.
export function along(h, ux, uz) { const c = ux * h[1] + uz * h[2]; return h[0] * (1 - h[3]) / (1 - h[3] * c); }
// The rate the grid takes along one of its eight ways (round L4): the fastest of the ellipse within half the angle to
// the next way, 22.5 degrees either side. Eight ways cannot hold a long thin ellipse lying between two of them: taken
// along the way alone, a fire with the wind 22.5 degrees off the grid's axes ran its head at a fifth of Rothermel's
// rate at 10 m/s (the twin). Taken so, the octagon round the ellipse carries the head at 0.87 to 1.15 of the rate at
// every wind and angle, but the burnt shape comes out fatter than Anderson's: L/B 0.3 to 0.7 of his, the narrowest
// ellipses (strong wind) the worst; no correction of eight ways got both within a quarter (tools/tests/fire-spread)
const C8 = Math.cos(Math.PI / 8), S8 = Math.sin(Math.PI / 8);
export function alongGrid(h, ux, uz) {
  return Math.max(along(h, ux, uz), along(h, ux * C8 - uz * S8, ux * S8 + uz * C8), along(h, ux * C8 + uz * S8, -ux * S8 + uz * C8));
}
// The plain rate along the wind with a slope along it (the twins and the tables): the head's spread.
const H = [0, 0, 0, 0];
export function spreadRate(windAlong, tan, m, model = GRASS) {
  if (!Number.isFinite(windAlong) || !Number.isFinite(tan) || !Number.isFinite(m)) return 0;
  return head(model, m, Math.max(windAlong, 0), 0, Math.max(tan, 0), 0, H)[0];
}

// Spot fires (wgsl/sim.js GROUND): a cell beyond the front's reach catches from the embers in the smoke over it by chance,
// at `rate` a second for each unit of the smoke's embers (the air's .w), times Rothermel's moisture damping. Set, not
// derived: the smoke's units are not firebrands, so this is chosen to give a grass fire an occasional spot fire a few tens
// of metres ahead of its head (grass throws few, short-lived embers), not a second front.
export const SPOT = { rate: 0.002 };
// A cell lit (by the front, an ember or a power) starts at this much fire and stays out of the air's cooling until it
// burns at `held`: from there its own heat holds it over ignition (220 fire room K/s against the cooling, wgsl/sim.js)
export const CATCH = { seed: 0.3, held: 0.5 };

// The place's dead fine fuel (the 1 h fuels) as one store (round L5): its moisture follows its equilibrium with the air
// (Simard, at the place's sea-level air and humidity) with the 1 h fuels' own time lag, one hour of game time, and falling
// rain over the whole place (the weather's) soaks it toward SOAKED as fast as a 1 h fuel takes up rain, about ten
// minutes (a set value: wetting runs faster than drying). One number for the whole place, kept by the game (main.js) and
// handed to the simulation as how far the fuel stands from its equilibrium (U.fuel.x); each cell adds its own air
// (the height's cooling), its soil's wetness and the at-once soaks of a fog, frost or soaked ground (fuelMoisture).
export const FUEL1H = { tau: 3600, rainTau: 600, rain: 1e-5 };
export class Fuel1h {
  constructor(tAir, rh) { this.m = emc(tAir, rh); }
  // dt: game seconds; rain: the rain falling over the whole place (m/s of water). Returns how far it stands from its
  // equilibrium with the air (a fraction of its dry weight)
  step(dt, tAir, rh, rain) {
    const eq = emc(tAir, rh), wetting = rain > FUEL1H.rain, target = wetting ? Math.max(SOAKED, eq) : eq;
    if (!Number.isFinite(eq)) return 0;
    const k = 1 - Math.exp(-Math.max(dt, 0) / (wetting ? FUEL1H.rainTau : FUEL1H.tau));
    if (Number.isFinite(k)) this.m += (target - this.m) * k;
    if (!Number.isFinite(this.m)) this.m = eq;
    return this.m - eq;
  }
}

// ---- the heat a fire gives the air (round L6, planned; not yet in the WIND stage)
// The heat a burning patch releases, kW/m2: Rothermel's reaction intensity, I_R = ir0 etaM (BTU/ft2/min x 0.18914), times
// how much of it is alight (fire 0..1). Byram's fireline intensity follows from it: I = I_R R t_res = H w R (kW/m).
export const BTU_FT2_MIN = 0.18914;         // kW/m2
export function reaction(model, m) { const R = ROTH[model]; return R.ir0 * etaM(m, R.mx) * BTU_FT2_MIN; }
export function byram(model, m, R) { return reaction(model, m) * R * ROTH[model].res; }
// What of it lifts the air (kW/m2): the convective share of the fire's heat (about 0.7: the rest is radiated), and hot
// ground that is not burning (a power's heat, white heat) by convection, h (T - Tair) with h 25 W/(m2 K) as game/lift.js
// flameFlux has it, plus the share of its radiation the air within a wind cell takes up (`absorbed`, 0.3: a guess at the
// smoke-laden air's optical depth over 12 m, labelled)
// power: a Fire cast's own release that lifts the air, kW/m2 (a set number, a game choice: the convective share of dry tall
// grass's reaction intensity, 0.7 x 550)
export const PLUME = { convective: 0.7, h: 25, absorbed: 0.3, cell: 12, most: 26, sun: 30, power: 385 };
export function airHeat(model, m, fire, temp, tAir) {
  const fireQ = PLUME.convective * reaction(model, m) * Math.min(Math.max(fire, 0), 1);
  // (only what is beyond the sun's warmth, 30 K over the air: that is the thermals' own, game/lift.js convective)
  const dT = Math.max(temp - tAir - PLUME.sun, 0), T = Math.max(temp, 0) + 273.15, Ta = Math.max(tAir + PLUME.sun, -60) + 273.15;
  const radiated = 0.9 * 5.670e-8 * (T ** 4 - Ta ** 4) / 1000;
  const q = fireQ + (PLUME.h * dT) / 1000 + PLUME.absorbed * Math.max(radiated, 0) * (fire > 0 ? 0 : 1);
  return Number.isFinite(q) ? q : 0;
}
// The speed heat rising there reaches (m/s): Deardorff's convective scale, w = (g / T q / (rho cp) L)^(1/3), over the
// depth the wind grid resolves a plume in (its 12 m cell); the same law as game/lift.js convective
export function plumeSource(q, tAir) {
  const T = Math.max(tAir, -60) + 273.15, w = Math.cbrt(9.81 / T * Math.max(q, 0) * 1000 / (1.2 * 1005) * PLUME.cell);
  return Number.isFinite(w) ? Math.min(w, PLUME.most) : 0;
}
