// Things carried by the air (physics round W2): quadratic drag against the air a thing is in.
//   a = -k |v - u| (v - u),  k = rho Cd A / (2 m)  (1/m)
// with rho the air's density, Cd the shape's drag coefficient, A its area across the flow and m its mass. 1 / k is
// the thing's own length: the way it must go through the air to lose all but 1/e of its speed through it. The
// step is exact for a step whose way through the air keeps its direction:
// v_rel(t) = v_rel0 / (1 + k |v_rel0| t), so a slow frame never overshoots the air's own speed, and the same throw
// flies the same at 30 or 60 frames a second up to the turning of its way within a frame.
// ?drag=0 keeps the flight of the build before (game/powers.js reads DRAG).
export const DRAG = typeof location === 'undefined' || new URLSearchParams(location.search).get('drag') !== '0';
export const AIR_RHO = 1.2;                 // kg/m3, the air at the ground at some 15 deg C

// k (1/m) of a ball of radius r (m) and bulk density rho (kg/m3) with drag coefficient cd: rho_a cd pi r2 / (2 x
// 4/3 pi r3 rho) = 3 rho_a cd / (8 r rho)
export const ballK = (r, rho, cd) => (3 * AIR_RHO * cd) / (8 * Math.max(r, 1e-3) * Math.max(rho, 1e-3));

// One step of drag: v (x, y, z) is changed in place toward the air's u (x, y, z) over dt seconds.
export function dragStep(v, u, k, dt) {
  const rx = v[0] - u[0], ry = v[1] - u[1], rz = v[2] - u[2];
  const s = Math.sqrt(rx * rx + ry * ry + rz * rz), f = 1 / (1 + k * s * Math.max(dt, 0));
  v[0] = u[0] + rx * f; v[1] = u[1] + ry * f; v[2] = u[2] + rz * f;
  return v;
}

// The throw that, through still air with drag k and gravity g (m/s2, down), carries a thing from its start to a
// point d m away along the level and h m higher in T s, flown in steps of dt as the game does (gravity, then drag,
// then the move): returns [along, up] m/s. Two unknowns, two conditions: Newton's method with a numerical Jacobian,
// from the throw without drag (which it reaches exactly when k is 0), keeping the guess that came nearest. Through
// drag a far mark needs a throw exponentially faster in a set time (the review of W2: 505 m/s for 600 m in its T,
// 1e7 for 2 km), so it is held to `most` m/s: when the throw in T would be faster, or misses by more than a metre,
// a longer flight is looked for, up to Tmax s, and the slowest throw that still lands within a metre is taken (a lob
// rather than a hopeless line drive). Only when none lands is it the throw that goes furthest toward the mark at
// `most` (it falls short, as a real throw would). (Until the review of W6-W8 it fell back at once to the throw
// without drag, which landed far short: a 185 m mark was thrown 121 m when a throw at the cap reached 207.) The same
// throw every time.
const _v = [0, 0, 0], _u = [0, 0, 0];
function landAt(va, vu, k, g, T, dt) {
  _v[0] = va; _v[1] = vu; _v[2] = 0; let x = 0, y = 0;
  const n = Math.max(1, Math.round(T / dt)), h = T / n;
  for (let i = 0; i < n; i++) { _v[1] -= g * h; dragStep(_v, _u, k, h); x += _v[0] * h; y += _v[1] * h; }
  return [x, y];
}
// Where a throw comes down: how far along when it passes h going down (or at Tmax s), flown as the game flies it
export function landsAt(va, vu, h, k, g = 9.8, dt = 1 / 30, Tmax = 30) {
  _v[0] = va; _v[1] = vu; _v[2] = 0; let x = 0, y = 0;
  for (let t = 0; t < Tmax; t += dt) {
    const px = x, py = y; _v[1] -= g * dt; dragStep(_v, _u, k, dt); x += _v[0] * dt; y += _v[1] * dt;
    if (_v[1] < 0 && y <= h && py > h) return px + (x - px) * (py - h) / (py - y);
  }
  return x;
}
// The throw for a flight of T s by Newton's method: [along, up, how far it misses (m)]
function throwIn(d, h, T, k, g, dt, most) {
  const na = d / T, nu = h / T + 0.5 * g * T;
  let va = na, vu = nu, best = [na, nu], bestE = Infinity;
  for (let it = 0; it < 12; it++) {
    const [x, y] = landAt(va, vu, k, g, T, dt), ex = x - d, ey = y - h, e = Math.hypot(ex, ey);
    if (e < bestE) { bestE = e; best = [va, vu]; }
    if (e < 1e-3) break;
    const s = 1e-3 * Math.max(1, Math.abs(va) + Math.abs(vu));
    const [xa, ya] = landAt(va + s, vu, k, g, T, dt), [xu, yu] = landAt(va, vu + s, k, g, T, dt);
    const a = (xa - x) / s, b = (xu - x) / s, c = (ya - y) / s, dd = (yu - y) / s, det = a * dd - b * c;
    if (!(Math.abs(det) > 1e-9)) break;
    const na2 = va - (dd * ex - b * ey) / det, nu2 = vu - (-c * ex + a * ey) / det;
    if (!Number.isFinite(na2) || !Number.isFinite(nu2) || Math.hypot(na2, nu2) > 10 * Math.max(most, Math.hypot(na, nu))) break;
    va = na2; vu = nu2;
  }
  return [best[0], best[1], bestE];
}
export function aimThrow(d, h, T, k, g = 9.8, dt = 1 / 30, most = Infinity, Tmax = 4 * T) {
  const na = d / T, nu = h / T + 0.5 * g * T, ns = Math.hypot(na, nu);
  const plain = () => { const f = Math.min(1, most / Math.max(ns, 1e-9)); return [na * f, nu * f]; };
  if (!(k > 0)) return plain();
  const first = throwIn(d, h, T, k, g, dt, most);
  if (first[2] <= 1 && Math.hypot(first[0], first[1]) <= most) return [first[0], first[1]];
  // (longer flights, in 16 even steps of log T up to Tmax: the slowest that lands)
  let pick = null, pickS = Infinity;
  for (let i = 1; i <= 16 && Tmax > T; i++) {
    const Ti = T * Math.pow(Tmax / T, i / 16), r = throwIn(d, h, Ti, k, g, dt, most), sp = Math.hypot(r[0], r[1]);
    if (r[2] <= 1 && sp <= most && sp < pickS) { pick = r; pickS = sp; }
  }
  if (pick) return [pick[0], pick[1]];
  // (none lands: at `most`, the angle that comes down furthest along, in steps of 2.5 degrees)
  let bestX = -Infinity, best = plain();
  for (let a = -40; a <= 80; a += 2.5) {
    const va = most * Math.cos(a * Math.PI / 180), vu = most * Math.sin(a * Math.PI / 180), x = landsAt(va, vu, h, k, g, dt, Tmax);
    if (x > bestX && x <= d + 1) { bestX = x; best = [va, vu]; }
  }
  return best;
}
