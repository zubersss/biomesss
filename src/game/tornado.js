// The Tornado made honest (physics round W12; ?tornado=0 for the build before). The Wind power's whirls (the Tornado,
// a whirl held still) and the dust devils were a Rankine-like swirl, speed x / (0.5 + 0.5 x2) with x = d / (0.33 R),
// drawing in at 0.4 of it everywhere and rising at half the speed over a core of about half the radius. Now:
//
//   the swirl  Burgers-Rott (Burgers 1948, Rott 1958), the steady vortex that the stretching of an updraft holds
//              against the spreading of its eddies:  v(r) = Gamma / (2 pi r) (1 - exp(-r2 / rc2)).
//              It turns as a solid body in the core, falls as 1 / r outside it (what stays is the circulation
//              Gamma), and is fastest at r = 1.1209 rc (where 2 x2 exp(-x2) = 1 - exp(-x2)). v_max sits where it
//              was drawn, a third of the whirl's radius out (CORE): rc = 0.33 R / 1.1209.
//   the inflow at the ground the air runs in as well as round, held back by the ground's drag: it crosses the
//              circles at the surface layer's inflow angle, atan 0.4 = 22 degrees (INFLOW; 45 at the ground in an
//              Ekman layer, less up through it), u_r = -0.4 v(r). Near the middle v grows as r, and so u_r =
//              -alpha r / 2: Burgers' own inflow.
//   the updraft what runs in goes up the core. Through a circle of radius r over the inflow layer's depth delta,
//              2 pi r delta 0.4 v(r) = 0.4 delta Gamma (1 - exp(-r2 / rc2)) comes in; an updraft w0 exp(-r2 / rc2)
//              (the vortex's own Gaussian) carries w0 pi rc2 (1 - exp(-r2 / rc2)) up: the same at every r when
//              w0 = 0.4 delta Gamma / (pi rc2). That is Burgers' w = alpha z with alpha = 0.4 Gamma / (pi rc2),
//              held at alpha delta above the layer: w0 = 1.25 (delta / rc) v_max. delta, the inflow layer's depth, is
//              half the core's radius (DELTA): that gives w0 = 0.63 v_max, 44 m/s for the Tornado at full and 10.7 for
//              a dust devil, as what is observed: a dust devil's updraft is some 0.5 to 0.7 of its swirl (Sinclair
//              1973), a tornado core's no more than about v_max (Doppler on Wheels: Wurman and Gill 2000; Kosiba and
//              Wurman 2013, who found the inflow in the lowest tens of metres). (A layer as deep as the core gave
//              1.25 v_max, 87 m/s: more than any observed.) What runs in still goes up, at every r, by construction.
//   its speed  the Tornado's v_max, as it was: 24 to 70 m/s by how long it is held (SPEED; powers.js TORNADO), EF3 at
//              full (the 3 s gust: EF3 61 to 74 m/s). A vortex 36 m across turning at 70 m/s is a real tornado's.
//   its lift   what it carries rises no faster than the air does: inside the core, where the updraft is alpha z, a
//              body (the player, the folk) is lifted no faster than alpha times the height of its middle (BODY_MID)
//              (airUpAt), so none is shot out of the top. Outside the core the debris cloud's funnel carries it.
//   its walk   a tornado goes with the wind of the storm it hangs from, the mean of the wind from the ground to
//              3 km (STEER_TOP): the W9 profile (game/shear.js) averaged up the column, so faster than the wind at
//              10 m and turned to its right. A slide of the thumb adds its own way and speed. Its ground speed is
//              in its air (the air in a vortex goes along with it): the simulation adds it over the whirl's area
//              (Sim.whirlGo), less the wind already there.
//   its end    while the power holds it (the thumb down) it is fed; let go, the ground's drag spins it down: the
//              stress Cd v2 over the inflow layer (layerOf), dv/dt = -Cd v2 / delta, so v = v0 / (1 + Cd v0 t / delta)
//              (exactly, step by step: SPIN), with Cd = (kappa / ln(delta / z0))2 by the land (game/shear.js
//              landOf). Over the desert's flats (z0 1 mm) it keeps 74 % of its swirl after 12 s, over grass 51 %,
//              over the jungle's crowns (z0 1 m) 10 %. The pulse's own fade of its last 3 s stays (TORNADO.tail:
//              its parent storm's updraft going).
// The particles' and the folk's funnel (wgsl/sim.js funnel, game/folk.js funnelAir) keep their own swirl: it is the
// debris cloud's, held to the funnel's wall. (Burgers-Rott at the same v_max has 1.4 times the circulation of that
// Rankine swirl, and a villager carried in it was flung 22 m out of a 15 m funnel: tools/tests/whirl-carry.test.mjs.)
// tools/tests/tornado.test.mjs checks all of it, with the felling pattern a tornado leaves behind.
export const TORNADO_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('tornado') !== '0';
export const CORE = 0.33;              // (v_max at this share of the whirl's radius: where it always was)
export const INFLOW = 0.4;             // (tan of the inflow angle at the surface: 22 degrees)
export const SPEED = [24, 70];         // (m/s: the Tornado's v_max, EF3 at full)
export const DELTA = 0.5;            // (the inflow layer's depth as a share of the core's radius: see the updraft)
export const BODY_MID = 0.9;           // (m: the middle of a grown body over its feet, where the air's push on it acts)
export const STEER_TOP = 3000;         // (m: a tornado goes with the mean wind from the ground to here)
const KAPPA = 0.4;
// x at the swirl's peak: the root of 2 x2 exp(-x2) = 1 - exp(-x2), by Newton's method
export const PEAK_X = (() => { let x = 1.1; for (let i = 0; i < 30; i++) { const e = Math.exp(-x * x), g = 2 * x * x * e - 1 + e, dg = 4 * x * e - 4 * x * x * x * e - 2 * x * e; x -= g / dg; } return x; })();
const Fx = x => x > 1e-6 ? (1 - Math.exp(-x * x)) / x : x;
export const F_PEAK = Fx(PEAK_X);
// The core's radius rc (m) of a whirl drawn R m wide; its circulation Gamma (m2/s) for a peak of vmax m/s
export const coreOf = R => CORE * Math.max(R, 0) / PEAK_X;
export const gammaOf = (R, vmax) => 2 * Math.PI * PEAK_X * coreOf(R) * vmax / (1 - Math.exp(-PEAK_X * PEAK_X));
// The swirl (m/s) at d m from the middle
export const swirlAt = (d, R, vmax) => vmax * Fx(Math.max(d, 0) / Math.max(coreOf(R), 1e-3)) / F_PEAK;
// The inflow toward the middle (m/s, positive inward) at d m
export const inflowAt = (d, R, vmax) => INFLOW * swirlAt(d, R, vmax);
// The updraft (m/s) at d m from the middle and z m up (w0 exp(-d2 / rc2) above the inflow layer, alpha z in it)
// (delta: the inflow layer's depth, m; w0 = 0.4 Gamma delta / (pi rc2))
export const layerOf = R => DELTA * coreOf(R);
export const updraftTop = (R, vmax) => INFLOW * gammaOf(R, vmax) * DELTA / (Math.PI * Math.max(coreOf(R), 1e-3));
export const updraftAt = (d, z, R, vmax) => {
  const rc = Math.max(coreOf(R), 1e-3), dl = Math.max(layerOf(R), 1e-3);
  return updraftTop(R, vmax) * Math.min(Math.max(z, 0) / dl, 1) * Math.exp(-(d * d) / (rc * rc));
};
// The fastest a body whose middle is zb m over the ground may be lifted at (x, z) (m/s): inside a whirl's core the
// updraft there, alpha zb (held at w0 over the inflow layer); Infinity outside every core. wh: the whirls as main.js
// keeps them (world.whirls: x, z, radius, v_max, four of them)
export function airUpAt(wh, x, z, zb) {
  let cap = Infinity;
  if (!wh || !TORNADO_ON) return cap;
  for (let i = 0; i < 4; i++) {
    const s = wh[i * 4 + 3]; if (!(s > 0)) continue;
    const R = wh[i * 4 + 2], rc = Math.max(coreOf(R), 1e-3), d = Math.hypot(x - wh[i * 4], z - wh[i * 4 + 1]);
    if (d < rc) cap = Math.min(cap, updraftTop(R, s) * Math.min(Math.max(zb, 0) / Math.max(layerOf(R), 1e-3), 1));
  }
  return cap;
}
// The steering wind: the mean over 0..STEER_TOP of the W9 profile, as a turn and a factor on the grid's 10 m wind
// (a, b: steer(w) = (a wx - b wz, b wx + a wz)). Worked out once per land.
const steerCache = new Map();
export function steerOf(z0, d, profile) {
  const key = z0 + ':' + d; let s = steerCache.get(key);
  if (!s) {
    const out = [0, 0]; let a = 0, b = 0; const n = 600, dz = STEER_TOP / n;
    for (let i = 0; i < n; i++) { profile(1, 0, (i + 0.5) * dz, z0, d, out); a += out[0]; b += out[1]; }
    s = [a / n, b / n]; steerCache.set(key, s);
  }
  return s;
}
// The ground's drag coefficient under a vortex whose inflow layer is delta m deep, over roughness z0 (m)
export const dragOf = (delta, z0) => { const l = Math.log(Math.max(delta, 2 * z0) / Math.max(z0, 1e-5)); return (KAPPA / l) * (KAPPA / l); };
// v after t s of spinning down from v (exact for dv/dt = -Cd v2 / delta)
export const SPIN = (v, t, delta, z0) => v / (1 + dragOf(delta, z0) * Math.max(v, 0) * Math.max(t, 0) / Math.max(delta, 0.1));

// As WGSL: fn whirlProfile(d, R, vmax) -> vec3f (swirl, inflow, the updraft above the inflow layer), the
// constants written out
export function tornadoWGSL() {
  const f = x => x.toFixed(6);
  return `fn whirlProfile(d : f32, R : f32, vmax : f32) -> vec3f {
  let rc = max(${f(CORE / PEAK_X)} * R, 0.05); let x = d / rc; let e = exp(-x * x);
  let sw = vmax * select(x, (1.0 - e) / x, x > 1e-4) * ${f(1 / F_PEAK)};
  // (w0 = 0.4 Gamma delta / (pi rc2) = 0.4 x 2 x_p (delta / rc) v_max / (1 - exp(-x_p2)))
  return vec3f(sw, ${f(INFLOW)} * sw, vmax * ${f(INFLOW * 2 * PEAK_X * DELTA / (1 - Math.exp(-PEAK_X * PEAK_X)))} * e);
}`;
}
// The swirl as one WGSL statement, for the shaders that keep their own loop over the whirls (the plants' and the
// flowers' wind): declares `swirl` from the distance d, the whirl's radius R and its v_max s (names as given)
export const swirlLetWGSL = (d, R, s) => TORNADO_ON
  ? `let xr = ${d} / max(${(CORE / PEAK_X).toFixed(6)} * ${R}, 0.05); let swirl = ${s} * select(xr, (1.0 - exp(-xr * xr)) / xr, xr > 1e-4) * ${(1 / F_PEAK).toFixed(6)};`
  : `let x = ${d} / max(${R} * 0.33, 0.5); let swirl = ${s} * x / (0.5 + 0.5 * x * x);`;
