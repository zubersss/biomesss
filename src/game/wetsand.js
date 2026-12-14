// WET SAND AND MUD (physics round F4). How water in the ground changes how it holds and how it is walked: the curve of
// the grip water gives sand (capillary: the ground round's slide law takes it, as cohesion over a face's height), the
// fine window (FINE: prints in saturated sand) and the player (game/player.js: mud), with tools/tests/wetsand.test.mjs.
//
// Sand holds by the bridges of water between its grains (capillary cohesion): none dry, the most at some tenths of
// its pores full, and none again as they fill (the bridges merge; full, the water bears on the grains and they float
// apart: quicksand, a beach's swash line). So its grip rises from 3% to 20% wetness, holds to 70% and falls to
// nothing by 97%. ?wetsand=0 turns F4 off (the print slump and the mud here; the ground round's grip uses the name too).
export const WETSAND = typeof location === 'undefined' || new URLSearchParams(location.search).get('wetsand') !== '0';
export const SAND_WET = {
  bridgeFrom: 0.03, bridgeFull: 0.2,     // wetness where the bridges form, and where they hold fully
  floodFrom: 0.7, flooded: 0.97,         // where the pores start to fill, and where nothing holds
  slump: 0.5,                            // a print in saturated sand fills at this share of its depth a second
  mud: 0.35,                             // at most this share of the player's speed is lost in mud (bare soil, wet)
};
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
// Grip 0..1 that water gives loose sand at wetness s (0..1): the ground state's `hold` before roots and glass.
export function capillary(s) { return smooth(SAND_WET.bridgeFrom, SAND_WET.bridgeFull, s) * (1 - smooth(SAND_WET.floodFrom, SAND_WET.flooded, s)); }
// The share of the player's speed kept on ground of this wetness, sand and snow depth (m): mud is wet bare soil.
// (Walking in mud costs about half as much work again as on firm ground, the boot sinks and is sucked back: some
// 30% slower at the same effort; wet sand is firm, so sand or snow over it takes that away.) Not on ice (a frozen
// pond keeps its wetness 1), not where it wades (wading has its own slowing), not on fallen leaves (the litter of a
// forest floor holds the boot up): ice and water depth in m, leaves in m of litter. (Grass, rock and roads are not
// told apart from bare soil here: the probe has no lane for them.)
export function mudKeep(wet, sand, snow, ice = 0, water = 0, leaves = 0, temp = 10) {
  if (ice > 0.005 || water >= 0.02 || leaves > 0.01) return 1;
  return 1 - SAND_WET.mud * smooth(0.55, 0.95, wet) * (1 - smooth(0.02, 0.1, sand + snow)) * (1 - frozenOf(temp, wet, 0));
}
// The WGSL of capillary(), with the same numbers.
export const CAPILLARY_WGSL = `fn capillary(s : f32) -> f32 { return smoothstep(${SAND_WET.bridgeFrom.toFixed(3)}, ${SAND_WET.bridgeFull.toFixed(3)}, s) * (1.0 - smoothstep(${SAND_WET.floodFrom.toFixed(3)}, ${SAND_WET.flooded.toFixed(3)}, s)); }`;

// Frozen ground (wet soil under -0.5 to -2 C binds hard): a stand-in, with the same name and signature, for the ground
// round's frozenOf (claude/phys-ground): swap for its import at the merge. It takes no mud print and does not hold the
// boot (the review of F6). T deg C, wet 0..1, underWater 0..1.
export function frozenOf(T, wet, underWater = 0) { return smooth(-0.5, -2, T) * smooth(0.15, 0.4, wet) * (1 - Math.min(Math.max(underWater, 0), 1)); }
export const FROZEN_WGSL = `fn frozenOf(T : f32, wet : f32, underWater : f32) -> f32 { return smoothstep(-0.5, -2.0, T) * smoothstep(0.15, 0.4, wet) * (1.0 - clamp(underWater, 0.0, 1.0)); }`;
