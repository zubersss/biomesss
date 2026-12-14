// Avalanches without a GPU (round G6, game/avalanche.js, the twin of GRANULAR's snow flow): Foehn's release index,
// the Voellmy-Salm speed against its terminal speed, a slab down a 35-degree slope onto the flat (speed, run-out alpha,
// nothing made or lost), at every frame and at the phone's step. Run: node tools/tests/avalanche.test.mjs
import { AVAL, CARRY, stability, terminalSpeed, speedStep, flowStep, flowingCells, carryVelocity } from '../../src/game/avalanche.js';
import { GRANULAR } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
const t = deg => Math.tan(deg * Math.PI / 180);
// release: tau = 350 g h sin cos; tau_p 1500 Pa
check('a 1 m slab on 35 deg holds by itself (S = 1500 / 1612 under 1? no: 0.93, it goes)', near(stability(1, t(35)), 1500 / (350 * 9.81 * Math.sin(35 * Math.PI / 180) * Math.cos(35 * Math.PI / 180)), 1e-9) && stability(1, t(35)) < 1, { S: stability(1, t(35)) });
check('0.6 m on 35 deg holds alone (S 1.55), and goes with a trigger of 1 kPa (S 0.79)', stability(0.6, t(35)) > 1 && stability(0.6, t(35), 1000) < 1, { a: stability(0.6, t(35)), b: stability(0.6, t(35), 1000) });
check('under 0.3 m, under 30 or over 50 degrees: never', stability(0.25, t(40), 1e4) === Infinity && stability(2, t(25), 1e4) === Infinity && stability(2, t(55), 1e4) === Infinity, {});
check('a foot alone (300 Pa) does not release 0.5 m on 38 deg; a ring of force (2 kPa) does', stability(0.5, t(38), AVAL.foot) > 1 && stability(0.5, t(38), AVAL.blast) < 1, { foot: stability(0.5, t(38), AVAL.foot), ring: stability(0.5, t(38), AVAL.blast) });
// speed
const th35 = 35 * Math.PI / 180;
check('terminal speed 1 m deep on 35 deg: sqrt(1500 x 1 x (sin - 0.2 cos)) = 24.8 m/s', near(terminalSpeed(1, th35), 24.8, 0.05), { u: terminalSpeed(1, th35) });
let u = 0; for (let k = 0; k < 1800; k++) u = speedStep(u, 1, th35, 1 / 30);
let v = 0; for (let k = 0; k < 450; k++) v = speedStep(v, 1, th35, 4 / 30);
check('on a uniform slope the speed reaches the terminal speed (1e-6), at every frame and at the phone\'s step alike', near(u, 24.8, 0.05) && near(u, v, 1e-6), { u, v });
let w = 20; for (let k = 0; k < 600; k++) w = speedStep(w, 1, 0, 1 / 30);
check('on the flat it stops (friction g mu and drag), never below nought', w === 0, { w });
// a slab down 180 m of a 35-degree slope onto the flat
const run = dt => {
  const cell = 3, n = 400, g = new Float64Array(n), h = new Float64Array(n), sp = new Float64Array(n), go = new Uint8Array(n);
  for (let i = 0; i < n; i++) g[i] = i < 60 ? (60 - i) * cell * t(35) : 0;
  for (let i = 0; i < 20; i++) { h[i] = 1; go[i] = 1; }
  const m0 = h.reduce((a, b) => a + b, 0); let umax = 0;
  for (let s = 0; s < 120; s += dt) { flowStep(g, h, sp, go, dt, cell); umax = Math.max(umax, ...sp); }
  let far = 0; for (let i = 0; i < n; i++) if (h[i] > 0.01) far = i;
  return { umax, alpha: Math.atan(g[0] / (far * cell)) * 180 / Math.PI, dm: h.reduce((a, b) => a + b, 0) - m0 };
};
const a = run(1 / 30), b = run(4 / 30);
check('every frame: a dense flow of 20..30 m/s, running out to an alpha of 20..26 degrees (Lied & Bakkehoi)', a.umax >= 18 && a.umax <= 30 && a.alpha >= 20 && a.alpha <= 26, a);
check('at the phone\'s step: the same speed; the run-out shorter (a quarter of a cell\'s snow a step at most: 5.6 m/s across), alpha under 30', b.umax >= 18 && b.alpha <= 30, b);
check('nothing made or lost (1e-12 m x cells)', Math.abs(a.dm) < 1e-12 && Math.abs(b.dm) < 1e-12, { a: a.dm, b: b.dm });
check('the shader: speed in M.y as 2 + u / ' + AVAL.umax + ', Foehn\'s index, Voellmy\'s step, a quarter a side',
  GRANULAR.includes('slideN = 2.0 + min(u / AV_UMAX, 1.0);') && GRANULAR.includes('if (' + AVAL.tauP + '.0 < tau + dtau)') && GRANULAR.includes('fn avSpeed(') && GRANULAR.includes('lay[0].y * keep[0] * 0.25); flowOut += outN;'), {});
// bodies: a flowing cell is told from snowfall and drift by how fast the cover changes between read-backs (0.5 s)
{ const prev = new Float32Array([1, 1, 1, 1]), now = new Float32Array([1 + 0.003 * 0.5, 1 + 0.001 * 0.5, 1 - 0.3 * 0.5, 1 + 0.2 * 0.5]);
  const f = flowingCells(prev, now, 0.5);
  check('the heaviest snowfall and a walking dune are not a flow; snow leaving or arriving at 0.2..0.3 m/s is', f[0] === 0 && f[1] === 0 && f[2] === 1 && f[3] === 1, Array.from(f));
  const [vx, vz] = carryVelocity(1, Math.tan(35 * Math.PI / 180), 0);
  check('a body in a flow 1 m deep on 35 deg is carried down it at the flow\'s 24.8 m/s; on the flat not at all', near(vx, -24.8, 0.05) && vz === 0 && carryVelocity(1, 0.1, 0)[0] === 0, { vx, vz }); }
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
