// ICE UNDER LOAD (physics round F5). Thin ice gives way under the player: Gold's rule for a floating ice sheet, a load
// P (kg) is borne by ice h (cm) thick while P < A h^2, with A some 3.5 kg/cm2 for going safely and some 17.5 where
// sheets were seen to fail (Gold 1971, the field reports behind the ice-road tables). So 80 kg goes through ice under
// sqrt(80 / 17.5) = 2.1 cm. The sheet bends over its characteristic length l = (E h^3 / (12 (1 - nu^2) rho_w g))^(1/4),
// some 0.8 m for 2 cm of lake ice (E 5 GPa): it breaks over a couple of metres, the water's 3 m cell under the foot,
// and its ice becomes water there (it refreezes as any open water does). WATER_DEPTH in gpu/wgsl/sim.js.
// ?iceload=0: the player walks on any ice, as before.
export const ICELOAD = typeof location === 'undefined' || new URLSearchParams(location.search).get('iceload') !== '0';
export const ICE = { load: 80, failA: 17.5, safeA: 3.5 };
// Thickness (m) under which ice gives way under `kg` (A in kg/cm2).
export function iceFails(kg = ICE.load, A = ICE.failA) { return Math.sqrt(Math.max(kg, 0) / A) / 100; }
// The plate's characteristic length (m) for ice h m thick.
export function iceLength(h, E = 5e9, nu = 0.33, rhoW = 1000) { return Math.pow(E * h * h * h / (12 * (1 - nu * nu) * rhoW * 9.81), 0.25); }
