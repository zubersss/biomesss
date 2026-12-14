// WAKES AND SPLASHES (physics round F2). The numbers and formulas the picture's water (gpu/wgsl/painted.js, kelvinWake)
// and the splashes (game/splash.js) use, with a JS twin of the wake for tools/tests/wake.test.mjs.
//
// The wake: a body moving at U over deep water leaves Kelvin's pattern (stationary phase over the waves it makes):
// crests inside a wedge of half-angle asin(1/3) = 19.47 deg behind it, whatever U is; transverse waves across the track
// of wavelength 2 pi U^2 / g, divergent ones along the wedge's edge. A wave of heading psi (from the track) is the one
// whose phase stands still: with p = tan psi, a point x behind and y beside the track takes the two roots of
// 2 (y/x) p^2 - p + y/x = 0 (the stationary point of k0 (x cos psi - y sin psi) / cos^2 psi; none outside the wedge,
// y/x > 1/sqrt 8); its phase is k0 (x - y p) sqrt(1 + p^2) with k0 = g / U^2, and the gradient of that phase is the
// wavenumber, k0 sqrt(1 + p^2) (1, -p).
// Water shallower than the waves feel (depth Froude number U / sqrt(g h) near 1) opens the wedge (Havelock): to 90
// deg at U = sqrt(g h), then a Mach cone asin(sqrt(g h) / U) beyond. Here the deep pattern is stretched onto that
// wedge: the angle is Havelock's, the crests' spacing stays the deep one (said plainly: an approximation).
// How tall: a body of length L throws waves as its length Froude number U / sqrt(g L) rises (hull theory: little
// below 0.2, most near 0.5); the pressure head U^2 / 2g sets the scale; a ring spreads as 1 / sqrt(r).
export const WAKE = {
  tanHalf: 1 / Math.sqrt(8),     // tan 19.47 deg
  length: 0.5,                   // L, m: a wading body's waterline length (legs and hips)
  scale: 0.3,                    // the wake's height near the body over the head U^2 / 2g (a rough hull's, a tenth to a third)
  reach: 14,                     // m behind the body over which it is drawn (fades from 8)
  least: 0.3,                    // m/s: slower than this, no wake is drawn
};
const G = 9.81;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Half-width of the wedge (tan of its half-angle) at depth Froude number frh.
export function wedgeTan(frh) {
  if (!(frh > 0.6)) return WAKE.tanHalf;
  if (frh < 1) return WAKE.tanHalf + (Math.tan(Math.PI * 0.42) - WAKE.tanHalf) * smooth(0.6, 1.0, frh);
  return Math.min(Math.tan(Math.asin(1 / frh)), Math.tan(Math.PI * 0.42));
}

// The wake's height (m) and its slope (dh/dx, dh/dz in the world) at offset rel = point - body, for a body heading fwd
// (unit) at U m/s over water `depth` m deep. The same arithmetic as kelvinWake in painted.js.
export function kelvinAt(relx, relz, fwdx, fwdz, U, depth) {
  const out = { h: 0, gx: 0, gz: 0 };
  if (!(U > WAKE.least)) return out;
  const x = -(relx * fwdx + relz * fwdz);                       // m behind
  const side = relx * fwdz - relz * fwdx; const y = Math.abs(side);
  const r = Math.hypot(relx, relz);
  if (x <= 0.05 || r > WAKE.reach) return out;
  const frh = U / Math.sqrt(G * Math.max(depth, 0.02));
  const s = (y / x) * WAKE.tanHalf / wedgeTan(frh);             // the point's place in the deep wedge
  const q = 1 - 8 * s * s; if (q <= 0) return out;
  const root = Math.sqrt(q);
  const pT = 2 * s / (1 + root), pD = (1 + root) / (4 * Math.max(s, 1e-3));
  const k0 = G / (U * U);
  const sT = Math.sqrt(1 + pT * pT), sD = Math.sqrt(1 + pD * pD);
  const phT = k0 * (x - y * pT) * sT + Math.PI / 4, phD = k0 * (x - y * pD) * sD - Math.PI / 4;
  const kT = k0 * sT, kD = k0 * sD;
  // (divergent waves shorter than some 25 cm (wavenumber k0 (1 + p^2) over 15 to 40 per m), near the track, are not
  // drawn: capillarity and the water's own stillness take them; the cusp's Airy peak is held to 2.5 times)
  const wD = 0.6 * (1 - smooth(15, 40, kD * sD));
  const frL = U / Math.sqrt(G * WAKE.length);
  const amp = WAKE.scale * U * U / (2 * G) * smooth(0.1, 0.5, frL) * Math.sqrt(WAKE.length / (WAKE.length + r))
    * clamp(Math.pow(q, -0.25), 1, 2.5) * (1 - smooth(8, WAKE.reach, r)) * smooth(0.05, 0.3, depth);
  out.h = amp * (Math.cos(phT) + wD * Math.cos(phD));
  // (the slope: each branch's wavenumber, in (behind, beside) and turned into the world)
  const ga = -amp * (Math.sin(phT) * kT + wD * Math.sin(phD) * kD);
  const gb = amp * (Math.sin(phT) * kT * pT + wD * Math.sin(phD) * kD * pD);
  const sg = side >= 0 ? 1 : -1;
  out.gx = ga * -fwdx + gb * fwdz * sg; out.gz = ga * -fwdz + gb * -fwdx * sg;
  return out;
}

// A splash: something about `size` across (a grown villager 1 = some 0.45 m) striking water at `hit` m/s. Gravity
// rules it (Froude number Fr = V^2 / (g D)): the crown and jet rise to H = 0.25 D Fr = 0.25 V^2 / g (m: half the
// height the entry speed would carry a drop, the crown taking about half of it upward; a cannonball at 8 m/s throws
// some 1.6 m), its rim spreads to R = 0.75 D Fr^(1/4). Surface tension (Weber number We = rho V^2 D / sigma) decides
// only whether a crown forms at all: under We of some 30 the water takes it without one (a raindrop on a puddle), over
// 300 always; anything the size of a pebble or more is far over that.
// The splash's strength lane z lifts the spray (its fastest drop leaves at jetTop sqrt(z) m/s: set so that is
// sqrt(2 g H)); how many drops are born goes as z times the crown's area (R^2 / 0.45 m2, capped at 1: PARTICLES), so a
// rabbit throws as high as a man at the same speed, with fewer drops.
export const SPLASH_PHYS = { body: 0.45, rho: 1000, sigma: 0.072, jetTop: 7.0 };
export function splashOf(hit, size) {
  const D = SPLASH_PHYS.body * Math.max(size, 0.01), V = Math.max(hit, 0);
  const Fr = V * V / (G * D), We = SPLASH_PHYS.rho * V * V * D / SPLASH_PHYS.sigma;
  const H = 0.25 * D * Fr * smooth(30, 300, We);
  const z = 2 * G * H / (SPLASH_PHYS.jetTop * SPLASH_PHYS.jetTop);
  return { D, Fr, We, H, R: Math.max(0.3, 0.75 * D * Math.pow(Fr, 0.25)), z };
}

// The same wake in WGSL, for the picture's ground and water (painted.js, terrain.js).
export const KELVIN_WGSL = /* wgsl */`
// The wake the player leaves moving through water: Kelvin's pattern by stationary phase (game/wake.js says how, and
// holds its JS twin, which tools/tests/wake.test.mjs checks). Returns the height (m) and its slope dh/dx, dh/dz.
fn wedgeTan(frh : f32) -> f32 {
  let deep = ${WAKE.tanHalf};
  if (frh <= 0.6) { return deep; }
  if (frh < 1.0) { return deep + (tan(3.14159265 * 0.42) - deep) * smoothstep(0.6, 1.0, frh); }
  return min(tan(asin(1.0 / frh)), tan(3.14159265 * 0.42));
}
fn kelvinWake(rel : vec2f, fwd : vec2f, U : f32, depth : f32) -> vec3f {
  let x = -dot(rel, fwd);
  let side = rel.x * fwd.y - rel.y * fwd.x; let y = abs(side);
  let r = length(rel);
  if (U <= ${WAKE.least} || x <= 0.05 || r > ${WAKE.reach}.0) { return vec3f(0.0); }
  let frh = U / sqrt(9.81 * max(depth, 0.02));
  let s = (y / x) * ${WAKE.tanHalf} / wedgeTan(frh);
  let q = 1.0 - 8.0 * s * s;
  if (q <= 0.0) { return vec3f(0.0); }
  let root = sqrt(q);
  let pT = 2.0 * s / (1.0 + root); let pD = (1.0 + root) / (4.0 * max(s, 1e-3));
  let k0 = 9.81 / (U * U);
  let sT = sqrt(1.0 + pT * pT); let sD = sqrt(1.0 + pD * pD);
  let phT = k0 * (x - y * pT) * sT + 0.7853982; let phD = k0 * (x - y * pD) * sD - 0.7853982;
  let kT = k0 * sT; let kD = k0 * sD;
  let wD = 0.6 * (1.0 - smoothstep(15.0, 40.0, kD * sD));
  let frL = U / sqrt(9.81 * ${WAKE.length});
  let amp = ${WAKE.scale} * U * U / (2.0 * 9.81) * smoothstep(0.1, 0.5, frL) * sqrt(${WAKE.length} / (${WAKE.length} + r))
    * clamp(pow(q, -0.25), 1.0, 2.5) * (1.0 - smoothstep(8.0, ${WAKE.reach}.0, r)) * smoothstep(0.05, 0.3, depth);
  let h = amp * (cos(phT) + wD * cos(phD));
  let ga = -amp * (sin(phT) * kT + wD * sin(phD) * kD);
  let gb = amp * (sin(phT) * kT * pT + wD * sin(phD) * kD * pD);
  let sg = select(-1.0, 1.0, side >= 0.0);
  return vec3f(h, ga * -fwd.x + gb * fwd.y * sg, ga * -fwd.y + gb * -fwd.x * sg);
}
`;
