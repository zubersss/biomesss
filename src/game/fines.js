// SAND AND DUST, TWO SIZES (physics round G7). The owner's deserts throw up sand that falls again within seconds;
// what makes a dust storm's wall and the haze that hangs for hours after is the fine dust, which the air holds up.
// Two classes of grain, as Bagnold and Shao have them:
// SAND (d ~ 250 um) moves in saltation: it hops along the ground, a metre or two up, and falls back in a second or two
// (the stage's A.x and its loft, game/drift.js: Owen's flux).
// FINES (d ~ 20 um, silt and clay) are too small and too cohesive for the wind to lift alone: the threshold for a grain
// of size d (Shao & Lu 2000) is u*t = sqrt(A_N (rho_p g d / rho_a + gamma / (rho_a d))), A_N 0.0123, gamma 3e-4 kg/s2,
// which for 20 um is 0.40 m/s against 0.28 for sand (it rises again below ~75 um: the cohesion term). So fines go up
// where saltating sand knocks them loose (sandblasting): a vertical flux F = alpha q out of the bed, the sand's
// horizontal flux q times alpha, which grows with the soil's clay (Marticorena & Bergametti 1995: alpha = 10^(0.134
// clay% - 6) per cm; 5 % clay, 4.7e-4 per m). Once up they fall at Stokes' speed, w_s = (rho_p - rho_a) g d^2 / (18
// mu): 3.2 cm/s for 20 um. They are mixed up through the air by its turbulence, a layer deepening at the wind's
// kappa u* (0.28 m/s in a 17 m/s wind) and the day's convection, Deardorff's w* (1..2 m/s over a hot desert; 1 taken),
// to the depth of the mixed layer (1000 m by day), so a dust layer a kilometre deep takes some nine hours to settle
// out: it hangs. Rain washes it out (below-cloud scavenging, Lambda = 1e-4 s^-1 per
// mm/h of rain to the 0.8). What falls lies down as sand again: the dust is a part of the bed's sand, not a new kind,
// and nothing is made or lost (the bed's fines are taken to be inexhaustible: a real desert armours as it loses
// them; not modelled). No acceleration (MORFAC) on any of it: the air's load is not the bed's shape, and a real
// storm's wall comes up in minutes on its own.
// Units: the fines' load is kept as mm of the bed's sand (rho_bed 1600 kg/m3), as the sand's is; their layer's depth
// in m. Concentration = load / 1000 x rho_bed / depth (kg/m3).
import { DRIFT, USTAR_PER_U, owenFlux } from './drift.js';
export const FINES = {
  d: 20e-6, rhoP: 2650, rhoA: 1.2, mu: 1.8e-5, g: 9.81,
  AN: 0.0123, gamma: 3e-4,
  clay: 5,                    // % clay of the desert's soil (a sandy loam's lower end): a stated game choice per place
  kappa: 0.4, top: 1000,      // the mixed layer's depth (m)
  wStar: 1,                   // the convective velocity scale (m/s): a stated choice, the low end over a hot desert by day
  start: 2,                   // the depth new dust starts in (m: the saltation layer it is knocked loose in)
  washA: 1e-4, washB: 0.8,    // below-cloud scavenging: Lambda = washA x (rain in mm/h)^washB per s
  rhoBed: DRIFT.sand.rho,
};
// The clay of each place's open sand (%), for its sandblasting efficiency alpha = 10^(0.134 clay - 6) per cm
// (Marticorena & Bergametti 1995, fitted for 0..20 % clay, where alpha spans ~1e-5..1e-2 per m). Stated game choices,
// each inside that range: dune sand is nearly clean (1..5 % clay), a desert's floor and the lab's dunes a little
// more; prairie and jungle soils are loams and clays, kept at 12 % so alpha stays under the fit's 1e-2 per m (it is
// their open sand alone that blows: grass and the jungle's wet hold the rest). Snow emits none: under snow and on
// frozen ground nothing lifts (the stage's open sand and frozenOf), whatever its clay.
export const FINES_CLAY = { desert: 3, lab: 5, prairie: 12, jungle: 12, snow: 5, proto: 5, test: 5 };
export function alphaFor(place) { return alphaOf(FINES_CLAY[place] ?? FINES.clay); }
// The threshold friction speed (m/s) for a grain of diameter d (m), Shao & Lu 2000.
export function shaoLu(d, rhoP = FINES.rhoP) { return Math.sqrt(FINES.AN * (rhoP * FINES.g * d / FINES.rhoA + FINES.gamma / (FINES.rhoA * d))); }
// Stokes' settling speed (m/s) of a grain of diameter d (m).
export function stokes(d = FINES.d) { return (FINES.rhoP - FINES.rhoA) * FINES.g * d * d / (18 * FINES.mu); }
// The sandblasting efficiency (per m) for a soil of `clay` % clay (Marticorena & Bergametti 1995, per cm x 100).
export function alphaOf(clay = FINES.clay) { return Math.pow(10, 0.134 * clay - 6) * 100; }
// The dust knocked up a second (mm of bed per s) under a wind of u m/s at 10 m: alpha x Owen's sand flux, in volume of
// the bed. Real time, as its fall is: MORFAC (game/drift.js) speeds the bed's shape, and the dust's two sides, up and
// down, are both the air's; speeding one alone would hold MORFAC times the dust in the air (the steady load is
// F h / w_s whatever the factor on both, and the twin test checks it).
export function emission(u, clay = FINES.clay) { return alphaOf(clay) * owenFlux(USTAR_PER_U * u, DRIFT.sand.ust) / FINES.rhoBed * 1000; }
// The share of the load that settles out in dt s from a layer h m deep, and that rain of `rain` mm/h washes out.
export function settleShare(dt, h, rain = 0) { return 1 - Math.exp(-dt * (stokes() / Math.max(h, FINES.start) + FINES.washA * Math.pow(Math.max(rain, 0), FINES.washB))); }
// One step of a cell's fines: load L (mm), depth h (m), the wind u (m/s at 10 m), the rain (mm/h). New dust starts in
// the saltation layer and mixes with what is there by mass; the layer deepens at kappa u* + w* to the mixed layer's top.
// Returns { L, h, up, down } (up, down: what came up and went down, mm).
export function finesStep(L, h, u, dt, rain = 0, clay = FINES.clay) {
  const up = emission(u, clay) * dt, Ln = L + up;
  let hn = Ln > 0 ? (L * h + up * FINES.start) / Ln : FINES.start;
  hn = Math.min(hn + dt * (FINES.kappa * USTAR_PER_U * Math.max(u, 0) + FINES.wStar), FINES.top);
  const down = Ln * settleShare(dt, hn, rain);
  return { L: Ln - down, h: hn, up, down };
}
// The mass concentration (kg/m3) of a load L (mm of bed) spread through h m, and how far one sees through it (m):
// Koschmieder, V = 3.9 / extinction, with a mass extinction of `ext` m2/kg (mineral dust ~ 0.6 m2/g).
export function concentration(L, h) { return L / 1000 * FINES.rhoBed / Math.max(h, FINES.start); }
export function visibility(L, h, ext = 600) { const c = concentration(L, h); return c > 0 ? 3.9 / (ext * c) : Infinity; }
