// THINGS THAT FLOAT (physics round F3). A body in water: Archimedes' lift, the water it drags along (added mass) and
// the water's drag, one vertical degree of freedom about where it comes to rest. Used by game/folk.js for villagers and
// animals in deep water (a plunge goes under, slows, rises and bobs to its waterline instead of being set there), with
// tools/tests/float.test.mjs. And the drift of what lies on the water (leaves, petals, twigs), whose GPU form is in
// gpu/wgsl/sim.js PARTICLES with the same numbers.
//
// The body is a column of height E (m: standing or treading water, its height; lying, the depth of its chest), density
// rhoB, of even section. Submerged to depth d it is lifted by rho g (d / E) and weighs rhoB g, per unit of its volume:
//   a = [ g (rho / rhoB) (d / E) - g + kick - drag ] / (1 + Ca d / E)
//   drag = (rho / rhoB) (Cd' / (2 E)) |v| v + 2 zeta omega v w,   Cd' = Cd x (frontal area / mean section),
//   omega = sqrt(g (rho / rhoB) / (E (1 + Ca dRest / E))) its bob's own frequency,
//   w = min(1, s (1 - s) / (sR (1 - sR))): the waves a bob sends out come from the waterline (s = d / E its wet share,
//   sR that share at rest): all of it at rest, none when it is wholly under or out
// with d = clamp(dRest - y, 0, E), y its height over where it rests (m, up). A swimmer kicks to hold itself waist
// deep (swimRest: for the look; a person's chin is at some 0.87 of their height): `kick` is what makes it rest there,
// g (1 - (rho / rhoB) 0.55), given while any of it is wet, in full while it sinks, holds or rises slowly, less from
// 0.3 m/s up and none by 0.6 (a swimmer kicks against a plunge and up, but does not drive itself out of the water to the knees:
// at full kick it overshot half a metre). One knocked down
// floats as its density says, dRest = (rhoB / rho) E. Integrated in substeps of 1/120 s at most, the drag implicitly, so the result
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
                      // out from its waterline (quadratic drag alone hardly stills a bob of a few centimetres)
  swimRest: 0.55,     // share of its height a swimmer holds under (chin up)
  chest: 0.16,        // a body lying in the water: its depth over its height
  sub: 1 / 120,       // longest substep, s
};
const G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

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
  const sR = dRest / E, atRest = Math.max(sR * (1 - sR), 1e-4);
  let y = Number.isFinite(s.y) ? s.y : 0, v = Number.isFinite(s.vy) ? s.vy : 0;
  for (let i = 0; i < n; i++) {
    const d = clamp(dRest - y, 0, E), m = 1 + FLOAT.ca * d / E;
    const wet = d / E;      // (out of the water it falls freely; its drag acts on what is wet)
    const kicks = wet > 0 ? kick * clamp(1 - (v - 0.3) / 0.3, 0, 1) : 0;
    v += h * (G * r * wet - G + kicks) / m;
    v /= 1 + h * (r * FLOAT.cd / (2 * E) * Math.abs(v) * wet / m + lin * Math.min(1, wet * (1 - wet) / atRest));
    y += h * v;
    if (y < floor) { y = floor; if (v < 0) v = 0; }
  }
  s.y = y; s.vy = v; return s;
}

// What lies on the water drifts with the current, with the wind-driven surface current (the top of the water the wind
// drags along: 2.5% of the wind; `surfaceDrift` below is a stand-in, with the same signature, for the wind round's
// game/windwater.js surfaceDrift (claude/phys-wind), to be swapped for its import at the merge; ?surfdrift= sets its
// share for a test), and, a little more, with the wind on the part that stands out of the water (leeway, relative to
// the water: a flat leaf some 1.5%, a twig 1%): together some 4% and 3.5% of the wind, inside the 3-5% seen. It takes on that
// speed over tau seconds (the water's drag on a thing as light as a leaf: some 0.3 s; a twig 1 s). The same arithmetic
// as the particles' (PARTICLES): exact for any step.
export const FLOAT_DRIFT = { leafLeeway: 0.015, twigLeeway: 0.01, leafTau: 0.3, twigTau: 1.0 };
export const SURFACE_DRIFT = (() => { const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('surfdrift'); const v = q === null ? 0.025 : +q; return Number.isFinite(v) ? v : 0.025; })();
// The water's own wind-driven drift at the surface (m/s) under wind (windX, windZ): the hook the wind round fills.
export function surfaceDrift(windX, windZ) { return [SURFACE_DRIFT * windX, SURFACE_DRIFT * windZ]; }
export function driftStep(vx, vz, curX, curZ, windX, windZ, dt, wood) {
  const lee = wood ? FLOAT_DRIFT.twigLeeway : FLOAT_DRIFT.leafLeeway, tau = wood ? FLOAT_DRIFT.twigTau : FLOAT_DRIFT.leafTau;
  const k = 1 - Math.exp(-Math.max(dt, 0) / tau), sd = surfaceDrift(windX, windZ);
  return [vx + (curX + sd[0] + lee * windX - vx) * k, vz + (curZ + sd[1] + lee * windZ - vz) * k];
}
