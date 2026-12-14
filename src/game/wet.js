// Wet and dry (physics round L3): puddles and wet ground dry as fast as the sun, the air and the wind can carry the
// water off (Penman's energy balance for open water), and wet ground gives less grip. wgsl/sim.js evapOf and GROUND use
// these numbers; player.js and folk.js the grip.
// ?wet=0: as it was (a puddle at 20 C gone at 86 mm an hour, open water 7 mm, wet ground dry in some four minutes; the
// same grip wet or dry).
import { MELT } from './lift.js';
const MELT_SKIN = MELT.skin, MELT_HOLD = MELT.hold;
export const WET = typeof location === 'undefined' || new URLSearchParams(location.search).get('wet') !== '0';

export const PEN = {
  lambda: 2.45e6,     // J/kg: latent heat of vaporisation near 20 C
  gamma: 0.066,       // kPa/K: the psychrometric constant near sea level
  sun: 1000,          // W/m2: the sun's light on ground facing it under a clear sky (at the top of the sky)
  albedo: 0.08,       // water's (and wet ground's) share of it sent back
  longwave: 60,       // W/m2: what open ground under a clear sky loses to it in long waves (FAO 56: 40-100); a quarter
                      // of it under full cloud
  windAt2m: 0.748,    // the wind 2 m up as a share of the open (10 m) wind: the log profile over short grass (FAO 56 eq. 47)
  // a wet skin of ground holds this much water when soaked (m): the rain already wets it at 400 a second for each m/s
  // of rain, i.e. full after 2.5 mm
  film: 0.0025,
};
// Saturation vapour pressure (kPa) at t C (Tetens, FAO 56 eq. 11), and its slope (kPa/K, eq. 13).
export const esat = t => 0.6108 * Math.exp(17.27 * t / (t + 237.3));
export const esatSlope = t => 4098 * esat(t) / ((t + 237.3) * (t + 237.3));
// The sun's net radiation on open water or wet ground, W/m2: `sunUp` the sine of the sun's height (its direction's y),
// `light` the share of its light the sky lets through (the sky field's .y: 1 clear, less under cloud and smoke).
export function netRadiation(sunUp, light) {
  return (1 - PEN.albedo) * PEN.sun * Math.max(sunUp, 0) * light - PEN.longwave * (0.25 + 0.75 * light);
}
// Penman (1948) for open water: the water evaporated, m/s, from the net radiation rn (W/m2), the air at tAir C and
// relative humidity rh (0..1), the open wind u (m/s). E = (D Rn + gamma lambda Ea) / (lambda (D + gamma)), with Penman's
// wind function Ea = 0.26 (1 + 0.54 u2) (es - ea) mm a day for (es - ea) in hPa. Never below nought (dew is not
// laid down here).
export function penman(rn, tAir, rh, u) {
  const t = Math.min(Math.max(tAir, -40), 60), es = esat(t), D = esatSlope(t), u2 = PEN.windAt2m * Math.max(u, 0);
  const ea = es * Math.min(Math.max(rh, 0), 1);
  const aero = 0.26 * (1 + 0.54 * u2) * (es - ea) * 10 / 86400;        // kg/(m2 s)
  const E = (D * rn / PEN.lambda + PEN.gamma * aero) / (D + PEN.gamma);   // kg/(m2 s) = mm/s
  return Number.isFinite(E) ? Math.max(E, 0) / 1000 : 0;
}
// Wet ground's skin dries as open water would while it is soaked, and slower as it dries (its water is held in the
// pores, not standing: the second stage of soil drying), so wetness w falls at E / film x w a second.
export function dryRate(E, w) { return E / PEN.film * Math.min(Math.max(w, 0), 1); }

// The water a hot skin boils off its wet ground in a step, m: the heat it holds beyond what the sun and the air give
// it (`excess` K: a fire's, a power's) handed over in the same 0.4 s as snow takes it (game/lift.js MELT.hold), over
// rho_w lambda / (the skin's 160 J/m2 K) degrees for each metre; never more than the water there (wet x film). The skin
// pays that heat (wgsl/sim.js GROUND).
export const BOIL = 1000 * PEN.lambda / MELT_SKIN;
export function boilStep(wet, excess, dt) {
  return Math.min(Math.min(Math.max(wet, 0), 1) * PEN.film, Math.max(excess, 0) * Math.min(dt / MELT_HOLD, 1) / BOIL);
}

// ---- grip
// A foot can push off the ground no harder than mu g before it slips, so the player takes up the speed it wants at a rate
// that goes with mu (player.js: its grip rate times mu / mu dry, dry ground as it always was; a cap at mu g itself
// would bind on dry ground too and change how every walk feels). A shoe on dry earth and grass about 0.9, on wet grass
// and mud about 0.35 (slip-resistance tables for rubber soles; grass and mud vary widely); in between with how wet the
// skin is.
export const GRIP = { dry: 0.9, wet: 0.35, g: 9.81 };
export function footMu(wet) { return WET ? GRIP.dry + (GRIP.wet - GRIP.dry) * Math.min(Math.max(wet, 0), 1) : Infinity; }
// A body sliding (a thrown villager's skid): the folk's dry ground friction (folk.js LAND.mu, 0.6) falls to about 0.35
// on soaked ground.
export const SKID_WET = 0.35;
