// A bobbing body's rings (physics round F7 and its review): FINE's forcing at a body's waterline, run on the CPU with
// the shader's own constants (a 2D grid, a body bobbing 0.2 m/s at its own frequency, 10 s settled then 10 s
// measured): the power its rings carry off (rho g h^2 over the water past 1 m, times the damping that takes it, steady)
// against what the bob loses to its own wave damping in game/float.js (0.15 of critical). They should agree.
// node tools/tests/bobrings.test.mjs
import { FINE, FINE_CELL } from '../../src/gpu/wgsl/sim.js';
import { FLOAT, restDepth } from '../../src/game/float.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const num = n => Function('G0', 'return ' + new RegExp('const ' + n + ' = ([^;]+);').exec(FINE)[1])(9.81);
const K = num('BOB_COUPLE'), PULL = num('LEVEL_PULL'), K0 = num('K0'), CELL = FINE_CELL, G = 9.81, n = 80, dt = 1 / 30;
const falloff = (d, r) => { const x = Math.min(Math.max(1 - d / Math.max(r, 0.01), 0), 1); return x * x * (3 - 2 * x); };
const c2 = G * Math.tanh(K0 * 1.5) / K0;
function radiated(S, A, w) {
  const H = new Float64Array(n * n), V = new Float64Array(n * n), R = Math.max(Math.sqrt(S / Math.PI), 0.5), wt = Math.min(1, S / (0.94 * R * R));
  let Esum = 0, cnt = 0;
  for (let s = 0; s < 600; s++) {
    const vb = A * Math.sin(w * s * dt), h0 = H.slice();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, at = (a, b) => h0[((b + n) % n) * n + ((a + n) % n)];
      let vel = (V[k] + dt * (c2 / (CELL * CELL) * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1) - 4 * h0[k]) - PULL * h0[k])) * Math.exp(-dt * 1.1);
      vel += (vb - vel) * falloff(Math.hypot((i - n / 2) * CELL, (j - n / 2) * CELL), R) * Math.min(dt * K, 1) * wt;
      V[k] = vel; H[k] = h0[k] + dt * vel;
    }
    if (s >= 300) { let e = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot((i - n / 2) * CELL, (j - n / 2) * CELL) > 1) e += 1000 * G * H[j * n + i] ** 2 * CELL * CELL; Esum += e; cnt++; }
  }
  return 1.1 * Esum / cnt;
}
// (the bob's own damping power: m x 2 zeta omega x <v^2>, a grown body of 70 kg, upright 1.7 m or lying its chest)
const r = FLOAT.rho / FLOAT.rhoBody, A = 0.2;
for (const [name, E, swim, S] of [['upright', 1.7, true, 0.08], ['lying', FLOAT.chest * 1.7, false, 0.2 * 1.7 * 1.7]]) {
  const d = restDepth(E, swim), w = Math.sqrt(G * r / (E * (1 + FLOAT.ca * d / E))), lin = 2 * FLOAT.zeta * w;
  const P = radiated(S, A, w), Pl = 70 * lin * A * A / 2;
  console.log(`  ${name}: rings carry ${P.toFixed(3)} W, the bob's damping takes ${Pl.toFixed(3)} W`);
  check(`a bobbing body's rings carry off what its own damping takes (${name}; within 35%)`, Math.abs(P / Pl - 1) < 0.35, { P, Pl });
}
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
