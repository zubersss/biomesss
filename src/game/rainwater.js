// RAIN ON WATER (physics round F8). What rain does to the water near the player (gpu/wgsl/sim.js FINE), statistically
// per cell, with a JS twin for tools/tests/rainwater.test.mjs.
//
// The drops: Marshall and Palmer (1948): at a rain rate R (mm/h) there are N(D) = N0 exp(-L D) drops per m3 per mm of
// diameter D (mm), N0 = 8000, L = 4.1 R^-0.21 per mm; half the water falls in drops wider than D0 = 3.67 / L. They fall at
// their terminal speed, v(D) = 9.65 - 10.3 exp(-0.6 D) m/s (Atlas, Srivastava and Sekhon 1973). So drops strike a square
// metre N0 (9.65 / L - 10.3 / (L + 0.6)) times a second (the integral of N v).
// What one drop does: the splash law of F2 (game/wake.js splashOf) at a drop's size, Froude number Fr = v^2 / (g D):
// it opens a crater some R_c = 0.75 D Fr^(1/4) across (half a sphere, (2/3) pi R_c^3 of water pushed aside), a crown
// only over a Weber number rho v^2 D / sigma of 30 to 300 (a drizzle's drops coalesce: a third of the push). Its rings
// are as tall as that water spread over the cell it struck, and only where the water is deeper than the crater.
// Per cell and step the expected number of drops n = flux x cell area x dt; one draw decides whether any struck, and
// carries the expected water for all of them: the cost does not grow with the rain.
// ?rainwater=0: rain on water as before F8 (a fixed push, a twentieth of the cells struck at the most).
export const RAINWATER = typeof location === 'undefined' || new URLSearchParams(location.search).get('rainwater') !== '0';
export const MP = { N0: 8000, a: 4.1, b: -0.21, va: 9.65, vb: 10.3, vc: 0.6 };
const G = 9.81, RHO = 1000, SIGMA = 0.072;
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export const termV = D => Math.max(MP.va - MP.vb * Math.exp(-MP.vc * D), 0);         // D mm -> m/s
// For rain falling at `rain` m/s of water: drops a square metre a second, the median drop (mm), its speed, the crater
// radius (m) and the water a drop pushes aside (m3, with the crown's share).
export function drops(rain) {
  const R = Math.max(rain, 0) * 3.6e6; if (!(R > 0)) return { flux: 0, D0: 0, v: 0, Rc: 0, Vc: 0, We: 0, Fr: 0, lam: Infinity };
  const lam = MP.a * Math.pow(Math.max(R, 0.01), MP.b);
  const flux = MP.N0 * (MP.va / lam - MP.vb / (lam + MP.vc));
  const D0 = 3.67 / lam, v = termV(D0), Dm = D0 * 1e-3;
  const Fr = v * v / (G * Dm), We = RHO * v * v * Dm / SIGMA;
  const Rc = 0.75 * Dm * Math.pow(Fr, 0.25);
  const Vc = (2 / 3) * Math.PI * Rc * Rc * Rc * (0.3 + 0.7 * smooth(30, 300, We));
  return { flux, D0, v, Rc, Vc, We, Fr, lam };
}
// The same in WGSL, for FINE: x drops a square metre a second, y the water one pushes aside (m3), z the crater's radius.
export const DROPS_WGSL = /* wgsl */`
fn rainDrops(rain : f32) -> vec3f {
  let R = max(rain, 0.0) * 3.6e6;
  if (R <= 0.0) { return vec3f(0.0); }
  let lam = ${MP.a} * pow(max(R, 0.01), ${MP.b});
  let flux = ${MP.N0}.0 * (${MP.va} / lam - ${MP.vb} / (lam + ${MP.vc}));
  let D0 = 3.67 / lam; let v = max(${MP.va} - ${MP.vb} * exp(-${MP.vc} * D0), 0.0); let Dm = D0 * 1e-3;
  let Fr = v * v / (9.81 * Dm); let We = ${RHO}.0 * v * v * Dm / ${SIGMA};
  let Rc = 0.75 * Dm * pow(Fr, 0.25);
  return vec3f(flux, 2.0943951 * Rc * Rc * Rc * (0.3 + 0.7 * smoothstep(30.0, 300.0, We)), Rc);
}
`;
