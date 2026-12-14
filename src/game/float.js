// THINGS THAT FLOAT (physics round F3). A body in water: Archimedes' lift, the water it drags along (added mass) and
// the water's drag, one vertical degree of freedom about where it comes to rest. Used by game/folk.js for villagers and
// animals in deep water (a plunge goes under, slows, rises and bobs to its waterline instead of being set there), with
// tools/tests/float.test.mjs. And the drift of what lies on the water (leaves, petals, twigs), whose GPU form is in
// gpu/wgsl/sim.js PARTICLES with the same numbers.
//
// The body is a column of height E (m: standing or treading water, its height; lying, the depth of its chest), density
// rhoB, of even section. Submerged to depth d it is lifted by rho g (d / E) and weighs rhoB g, per unit of its volume:
//   a = [ g (rho / rhoB) (d / E) - g + kick (while any of it is wet) - drag ] / (1 + Ca d / E)
//   drag = (rho / rhoB) (Cd' / (2 E)) |v| v + 2 zeta omega v,   Cd' = Cd x (frontal area / mean section),
//   omega = sqrt(g (rho / rhoB) / (E (1 + Ca dRest / E))) its bob's own frequency
// with d = clamp(dRest - y, 0, E), y its height over where it rests (m, up). A swimmer kicks to hold its chin up:
// `kick` is what makes it rest at dRest = 0.55 E (g (1 - (rho / rhoB) 0.55)); one knocked down floats as its
// density says, dRest = (rhoB / rho) E. Integrated in substeps of 1/120 s at most, the drag implicitly, so the result
// is the same at every frame rate.
// ?float=0: bodies set at their waterline, and what lies on the water carried at the current's speed, as until F3
export const FLOATS = typeof location === 'undefined' || new URLSearchParams(location.search).get('float') !== '0';
export const FLOAT = {
  rho: 1000,          // water, kg/m3
  rhoBody: 985,       // a body with air in its lungs (lean 1010 breathed out, fat 950): it just floats
  cd: 3.0,            // Cd 1.0 of a tumbling body, limbs out, on a frontal area three times its mean section (a feet-first
                      // jump at 8 m/s goes some 2 to 3 m down, as divers and jumpers find)
  ca: 0.5,            // added mass: the water a body drags along, a half of what it displaces (a cylinder broadside is 1)
  zeta: 0.15,         // the damping of its bob besides the drag, as a share of critical: the waves a heaving body sends
                      // out and a swimmer's own strokes (quadratic drag alone hardly stills a bob of a few centimetres)
  swimRest: 0.55,     // share of its height a swimmer holds under (chin up)
  chest: 0.16,        // a body lying in the water: its depth over its height
  sub: 1 / 120,       // longest substep, s
};
const G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Where a body of vertical extent E rests: depth of its bottom under the surface (m).
export function restDepth(E, swimming) { return swimming ? FLOAT.swimRest * E : Math.min(FLOAT.rhoBody / FLOAT.rho, 1) * E; }

// One step of dt for s = { y, vy } (height over its rest, m; its speed, m/s); E its vertical extent (m), swimming
// (kicks to hold its rest) or not; floor: the lowest y it may reach (the bed), Infinity-safe. Returns s.
export function floatStep(s, dt, E, swimming, floor = -1e9) {
  if (!(dt > 0) || !(E > 0)) return s;
  const r = FLOAT.rho / FLOAT.rhoBody, dRest = restDepth(E, swimming);
  const kick = swimming ? G * (1 - r * FLOAT.swimRest) : 0;
  const n = Math.min(Math.ceil(dt / FLOAT.sub), 64), h = dt / n;
  const lin = 2 * FLOAT.zeta * Math.sqrt(G * r / (E * (1 + FLOAT.ca * dRest / E)));
  let y = Number.isFinite(s.y) ? s.y : 0, v = Number.isFinite(s.vy) ? s.vy : 0;
  for (let i = 0; i < n; i++) {
    const d = clamp(dRest - y, 0, E), m = 1 + FLOAT.ca * d / E;
    const wet = d / E;      // (out of the water it falls freely; its drag acts on what is wet)
    v += h * (G * r * wet - G + (wet > 0 ? kick : 0)) / m;
    v /= 1 + h * (r * FLOAT.cd / (2 * E) * Math.abs(v) / m + lin) * wet;
    y += h * v;
    if (y < floor) { y = floor; if (v < 0) v = 0; }
  }
  s.y = y; s.vy = v; return s;
}

// What lies on the water drifts with the current and, a few per cent as fast, with the wind on the part that stands
// out of it (leeway: a flat leaf some 3%, a twig 2%, as sailors and search-and-rescue tables give for flat and low
// drifting things). It takes on that speed over tau seconds (the water's drag on a thing as light as a leaf: some
// 0.3 s; a twig 1 s). The same arithmetic as the particles' (PARTICLES): exact for any step.
export const DRIFT = { leafLeeway: 0.03, twigLeeway: 0.02, leafTau: 0.3, twigTau: 1.0 };
export function driftStep(vx, vz, curX, curZ, windX, windZ, dt, wood) {
  const lee = wood ? DRIFT.twigLeeway : DRIFT.leafLeeway, tau = wood ? DRIFT.twigTau : DRIFT.leafTau;
  const k = 1 - Math.exp(-Math.max(dt, 0) / tau);
  return [vx + (curX + lee * windX - vx) * k, vz + (curZ + lee * windZ - vz) * k];
}
