// WET SAND HOLDS, AS FAR AS IT REALLY DOES (physics round G4w; the slide law of GROUND's grip and GRANULAR's tanSand).
// Bridges of water between grains hold them (capillary cohesion): none dry, most at some tenths of the pores full,
// none again full (the fine helper's curve, game/wetsand.js capillary(), on its branch: one wetness law). The most it
// gives sand is about c = 1 kPa (Lu & Likos 2006), and a cohesive face stands upright to H_c = 4 c / gamma
// tan(45 + phi / 2) = 4 x 1000 / 18600 x tan(61.7 deg) = 0.40 m. So damp sand holds a step of 0.40 m x c / c_max
// more than dry: between two cells `cell` m apart, an angle 0.40 c / cell more (3 m cells: 0.66 -> 0.79, 33 -> 38
// degrees). A step of up to 0.40 m between neighbours stands; a tall slope does not (a print is finer than the
// grid; until this round any damp sand stood at 65 degrees). Saturated (under water, under a running sheet, or
// wetter than 0.97) it stands at rest as dry sand under water does, and once moving it flows as a liquid: 0.18 (10
// degrees).
export const WETSLOPE = { hcoh: 0.40, liquid: 0.18, rest: 0.66, running: 0.51, rootGain: 2.2 * 0.66 };
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
// = wetsand.js capillary()
export function capillary(s) { return ss(0.03, 0.2, s) * (1 - ss(0.7, 0.97, s)); }
// The grip GROUND stores (X.w) for wetness w, fuel (roots), glass, on cells of `cell` m; saturated: below nought.
export function gripOf(w, fuel, cell, saturated = false, glass = 0) {
  return (saturated ? -1 : Math.min(0.5 * ss(0.2, 0.7, fuel) + WETSLOPE.hcoh / WETSLOPE.rootGain * capillary(w) / cell, 1)) + Math.max(glass, 0) * 4;
}
// The steepest the sand stands (rise over run) for that grip, how much of it is running 0..1, at 1 g (tanSand).
export function tanOf(hold, slide) {
  const base = WETSLOPE.rest + (WETSLOPE.running - WETSLOPE.rest) * slide;
  if (hold < -0.5) return WETSLOPE.rest + (WETSLOPE.liquid - WETSLOPE.rest) * slide;
  return Math.min(base + WETSLOPE.rootGain * Math.min(hold, 1) + Math.max(hold - 1, 0) * 60, 2.5);
}
