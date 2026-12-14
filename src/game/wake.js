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
// Water shallower than the waves feel (depth Froude number F = U / sqrt(g h) near 1) opens the wedge (Havelock 1908):
// solved, its half-angle is 19.6 deg at F 0.6, 20.5 at 0.7, 24.3 at 0.8, 28.3 at 0.85, 34.6 at 0.9, 46.1 at 0.95, 59.8
// at 0.98, 67.9 at 0.99 (HAVELOCK below, interpolated), and past 1 a Mach cone asin(sqrt(g h) / U); held under 75.6
// deg. The deep pattern is stretched onto that wedge (y' = y tan 19.47 / tan half-angle, in the phase and so in the
// slope), and the transverse waves, which cannot run faster than sqrt(g h), fade out from F 0.9 to 1. (Said plainly:
// the crests' spacing stays the deep one: an approximation in the shallows.)
// How tall: a body of length L throws waves as its length Froude number U / sqrt(g L) rises (hull theory: little
// below 0.2, most near 0.5); the pressure head U^2 / 2g sets the scale; a ring spreads as 1 / sqrt(r). No wave is
// steeper than it can stand: each system's height is held to 0.22 / |k| (its slope to 0.22, half Stokes' 0.44 between
// the two), and the whole to 0.39 of the depth (half McCowan's 0.78). The cusp line's Airy peak grows as (k0 r)^(1/6)
// and its edge fades over Airy's tail past the line (no seam where the pattern is steepest).
// The wake is the body's speed through the water (its velocity less the current's), drawn behind it as it goes now:
// it has no memory, so it turns with the body at once.
export const WAKE = {
  tanHalf: 1 / Math.sqrt(8),     // tan 19.47 deg
  length: 0.5,                   // L, m: a wading body's waterline length (legs and hips)
  scale: 0.3,                    // the wake's height near the body over the head U^2 / 2g (a rough hull's, a tenth to a third)
  reach: 14,                     // m behind the body over which it is drawn (fades from 8)
  least: 0.3,                    // m/s: slower than this, no wake is drawn
  steep: 0.22,                   // most slope of each wave system (half of Stokes' 0.44 for the two together)
  ofDepth: 0.39,                 // most height over the depth (half McCowan's 0.78)
};
export const HAVELOCK = { F: [0, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 0.98, 0.99], deg: [19.47, 19.6, 20.5, 24.3, 28.3, 34.6, 46.1, 59.8, 67.9] };
const G = 9.81, MOST = 0.42 * Math.PI;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Half-width of the wedge (tan of its half-angle) at depth Froude number frh.
export function wedgeTan(frh) {
  const F = HAVELOCK.F, D = HAVELOCK.deg;
  if (!(frh > 0)) return WAKE.tanHalf;
  if (frh >= 1) return Math.min(Math.tan(Math.asin(1 / frh)), Math.tan(MOST));
  if (frh >= F[F.length - 1]) { const t = (frh - 0.99) / 0.01; return Math.tan(Math.min((D[D.length - 1] + (90 - D[D.length - 1]) * t) * Math.PI / 180, MOST)); }
  let i = 0; while (frh > F[i + 1]) i++;
  const t = (frh - F[i]) / (F[i + 1] - F[i]);
  return Math.tan((D[i] + (D[i + 1] - D[i]) * t) * Math.PI / 180);
}

// The wake's height (m) and its slope (dh/dx, dh/dz in the world) at offset rel = point - body, for a body heading fwd
// (unit) at U m/s through water `depth` m deep. The same arithmetic as kelvinWake below (KELVIN_WGSL).
export function kelvinAt(relx, relz, fwdx, fwdz, U, depth) {
  const out = { h: 0, gx: 0, gz: 0 };
  if (!(U > WAKE.least) || !(depth > 0)) return out;
  const x = -(relx * fwdx + relz * fwdz);                       // m behind
  const side = relx * fwdz - relz * fwdx;
  const r = Math.hypot(relx, relz);
  if (x <= 0.05 || r > WAKE.reach) return out;
  const frh = U / Math.sqrt(G * Math.max(depth, 0.02));
  const sig = WAKE.tanHalf / wedgeTan(frh), y = Math.abs(side) * sig;   // (the point's place in the deep wedge)
  const s = y / x, q = 1 - 8 * s * s, k0 = G / (U * U), kr = k0 * r;
  // (past the cusp line Airy's tail, not a cut: it falls to 1/e by q = -1 / (0.32 (k0 r)^(2/3)))
  const tail = q < 0 ? Math.exp(q * 0.32 * Math.pow(kr, 2 / 3)) : 1;
  if (tail < 1e-3) return out;
  const root = Math.sqrt(Math.max(q, 0));
  const pT = 2 * s / (1 + root), pD = (1 + root) / (4 * Math.max(s, 1e-3));
  const sT = Math.sqrt(1 + pT * pT), sD = Math.sqrt(1 + pD * pD);
  const phT = k0 * (x - y * pT) * sT + Math.PI / 4, phD = k0 * (x - y * pD) * sD - Math.PI / 4;
  const kT = k0 * sT, kD = k0 * sD, kDm = kD * sD;                     // (x parts of the wavenumbers; the divergent's size)
  // (and their sizes as drawn, the beside part stretched with the wedge: the steepness is held on these)
  const kTe = kT * Math.sqrt(1 + pT * pT * sig * sig), kDe = kD * Math.sqrt(1 + pD * pD * sig * sig);
  // (divergent waves under some 25 cm (|k| over 15 to 40 per m), near the track, are not drawn: the pixels and the
  // body's own size do not resolve them)
  const frL = U / Math.sqrt(G * WAKE.length);
  const amp = WAKE.scale * U * U / (2 * G) * smooth(0.1, 0.5, frL) * Math.sqrt(WAKE.length / (WAKE.length + r))
    * clamp(Math.pow(Math.max(q, 1e-6), -0.25), 1, Math.max(1, Math.pow(kr, 1 / 6))) * tail * (1 - smooth(8, WAKE.reach, r));
  let aT = Math.min(amp * (1 - smooth(0.9, 1.0, frh)), WAKE.steep / kTe);
  let aD = Math.min(amp * 0.6 * (1 - smooth(15, 40, kDm)), WAKE.steep / kDe);
  const f = Math.min(1, WAKE.ofDepth * depth / Math.max(aT + aD, 1e-9)); aT *= f; aD *= f;
  out.h = aT * Math.cos(phT) + aD * Math.cos(phD);
  // (the slope: each system's wavenumber in (behind, beside'), beside' = sig beside, turned into the world)
  const ga = -(aT * Math.sin(phT) * kT + aD * Math.sin(phD) * kD);
  const gb = (aT * Math.sin(phT) * kT * pT + aD * Math.sin(phD) * kD * pD) * sig;
  const sg = side >= 0 ? 1 : -1;
  out.gx = ga * -fwdx + gb * fwdz * sg; out.gz = ga * -fwdz + gb * -fwdx * sg;
  return out;
}

// The speed through the water (m/s) and its heading (the player's yaw convention: 0 toward -z), packed in one float
// for the frame (F.grass[0].w): whole cm/s x 1024 + the heading in 1024ths of a turn, exact in a float32 to 163 m/s.
export function packWake(speed, yaw) {
  if (!(speed > 0) || !Number.isFinite(yaw)) return 0;
  const turn = ((yaw / (2 * Math.PI)) % 1 + 1) % 1;
  return Math.round(Math.min(speed, 160) * 100) * 1024 + (Math.round(turn * 1024) % 1024);
}
export function unpackWake(v) { const hi = Math.floor(v / 1024); return { speed: hi / 100, yaw: (v - hi * 1024) / 1024 * 2 * Math.PI }; }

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

// The same wake in WGSL, for the picture's ground and water (painted.js, terrain.js), and the unpacking of its lane.
const f8 = v => v.toFixed(6);
export const KELVIN_WGSL = /* wgsl */`
// The wake the player leaves moving through water: Kelvin's pattern by stationary phase (game/wake.js says how, and
// holds its JS twin, kelvinAt, which tools/tests/wake.test.mjs checks). Returns the height (m) and its slope.
fn wedgeTan(frh : f32) -> f32 {
  let F = array<f32, 9>(${HAVELOCK.F.map(f8).join(', ')});
  let D = array<f32, 9>(${HAVELOCK.deg.map(f8).join(', ')});
  if (frh <= 0.0) { return ${f8(WAKE.tanHalf)}; }
  if (frh >= 1.0) { return min(tan(asin(1.0 / frh)), tan(${f8(MOST)})); }
  if (frh >= 0.99) { return tan(min((D[8] + (90.0 - D[8]) * (frh - 0.99) / 0.01) * 0.017453293, ${f8(MOST)})); }
  var i = 0;
  for (var j = 1; j < 8; j++) { if (frh > F[j]) { i = j; } }
  let t = (frh - F[i]) / (F[i + 1] - F[i]);
  return tan((D[i] + (D[i + 1] - D[i]) * t) * 0.017453293);
}
fn kelvinWake(rel : vec2f, fwd : vec2f, U : f32, depth : f32) -> vec3f {
  let x = -dot(rel, fwd);
  let side = rel.x * fwd.y - rel.y * fwd.x;
  let r = length(rel);
  if (U <= ${WAKE.least} || depth <= 0.0 || x <= 0.05 || r > ${WAKE.reach}.0) { return vec3f(0.0); }
  let frh = U / sqrt(9.81 * max(depth, 0.02));
  let sig = ${f8(WAKE.tanHalf)} / wedgeTan(frh); let y = abs(side) * sig;
  let s = y / x; let q = 1.0 - 8.0 * s * s; let k0 = 9.81 / (U * U); let kr = k0 * r;
  let tail = select(1.0, exp(q * 0.32 * pow(kr, 0.6666667)), q < 0.0);
  if (tail < 1e-3) { return vec3f(0.0); }
  let root = sqrt(max(q, 0.0));
  let pT = 2.0 * s / (1.0 + root); let pD = (1.0 + root) / (4.0 * max(s, 1e-3));
  let sT = sqrt(1.0 + pT * pT); let sD = sqrt(1.0 + pD * pD);
  let phT = k0 * (x - y * pT) * sT + 0.7853982; let phD = k0 * (x - y * pD) * sD - 0.7853982;
  let kT = k0 * sT; let kD = k0 * sD; let kDm = kD * sD;
  let kTe = kT * sqrt(1.0 + pT * pT * sig * sig); let kDe = kD * sqrt(1.0 + pD * pD * sig * sig);
  let frL = U / sqrt(9.81 * ${WAKE.length});
  let amp = ${WAKE.scale} * U * U / (2.0 * 9.81) * smoothstep(0.1, 0.5, frL) * sqrt(${WAKE.length} / (${WAKE.length} + r))
    * clamp(pow(max(q, 1e-6), -0.25), 1.0, max(1.0, pow(kr, 0.1666667))) * tail * (1.0 - smoothstep(8.0, ${WAKE.reach}.0, r));
  var aT = min(amp * (1.0 - smoothstep(0.9, 1.0, frh)), ${WAKE.steep} / kTe);
  var aD = min(amp * 0.6 * (1.0 - smoothstep(15.0, 40.0, kDm)), ${WAKE.steep} / kDe);
  let f = min(1.0, ${WAKE.ofDepth} * depth / max(aT + aD, 1e-9)); aT *= f; aD *= f;
  let h = aT * cos(phT) + aD * cos(phD);
  let ga = -(aT * sin(phT) * kT + aD * sin(phD) * kD);
  let gb = (aT * sin(phT) * kT * pT + aD * sin(phD) * kD * pD) * sig;
  let sg = select(-1.0, 1.0, side >= 0.0);
  return vec3f(h, ga * -fwd.x + gb * fwd.y * sg, ga * -fwd.y + gb * -fwd.x * sg);
}
// (the frame's lane F.grass[0].w: speed through the water and heading, packed by game/wake.js packWake)
fn wakeOf(v : f32) -> vec3f {
  let hi = floor(v / 1024.0); let a = (v - hi * 1024.0) / 1024.0 * 6.2831853;
  return vec3f(hi / 100.0, sin(a), -cos(a));
}
`;
