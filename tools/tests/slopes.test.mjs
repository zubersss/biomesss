// Slopes that hold and slip without a GPU (round G3, game/slopes.js, the CPU twin of the ground state's slide): two
// craters one in the other slump to the angle of rest and keep their volume; the land as built is never moved; a hole
// fills no further than to the land as it was; the same at the phone's schedule as every frame.
// Run: node tools/tests/slopes.test.mjs
import { SLOPES, slumpStep } from '../../src/game/slopes.js';
import { craterShape, lipScale, CRATER } from '../../src/game/crater.js';
import { GROUND } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const n = 64, cell = 3;
const steepest = (g, d, onlyLoose) => { let s = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; if (onlyLoose && !(d[k] || d[k + 1])) continue; s = Math.max(s, Math.abs((g[k] - d[k]) - (g[k + 1] - d[k + 1])) / cell); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (onlyLoose && !(d[k] || d[k + n])) continue; s = Math.max(s, Math.abs((g[k] - d[k]) - (g[k + n] - d[k + n])) / cell); }
  return s; };
const sum = a => a.reduce((s, v) => s + v, 0);
check('the shader takes the twin\'s angle and share', GROUND.includes('const TAN_EARTH = ' + SLOPES.tan) && GROUND.includes('loose * ' + SLOPES.share), {});
// two giant craters, the second 6 m from the first, on flat land
const flat = new Float32Array(n * n);
const dig = (d, x, z, R) => { const lip = lipScale(x, z, R, n, cell); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] -= craterShape(Math.hypot((i + 0.5) * cell - x, (j + 0.5) * cell - z) / R, lip) * R; };
let d = new Float32Array(n * n); dig(d, 90, 96, 8.5); dig(d, 99, 96, 8.5);
const s0 = steepest(flat, d, true), v0 = sum(d);
for (let t = 0; t < 60 / 4; t++) d = slumpStep(flat, d, n, cell, 4);
const s1 = steepest(flat, d, true), v1 = sum(d);
check('two craters one in the other: walls steeper than 0.8 slump to it (within 0.05) in two seconds', s0 > SLOPES.tan + 0.05 && s1 <= SLOPES.tan + 0.05, { s0, s1 });
check('and keep their volume (1e-9)', Math.abs(v1 - v0) < 1e-9 * Math.max(1, Math.abs(v0)) + 1e-6, { v0, v1 });
// a natural cliff (the land as built) beside nothing a power touched: never moves
{ const g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = i > 30 ? 20 : 0;
  let dd = new Float32Array(n * n); for (let t = 0; t < 50; t++) dd = slumpStep(g, dd, n, cell, 4);
  check('a cliff of the land as built does not move', dd.every(v => v === 0), {}); }
// a hole dug at the foot of the cliff takes in the cliff's foot, no further than to fill it back to where it was
{ const g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = i > 30 ? 20 : 0;
  let dd = new Float32Array(n * n); for (let j = 20; j < 40; j++) dd[j * n + 30] = 2;      // a trench 2 m deep along the foot
  for (let t = 0; t < 200; t++) dd = slumpStep(g, dd, n, cell, 4);
  let trench = 0, above = 0; for (let j = 20; j < 40; j++) trench = Math.max(trench, dd[j * n + 30]);
  for (let k = 0; k < n * n; k++) if (g[k] === 0) above = Math.max(above, -dd[k]);
  check('a trench at a cliff\'s foot fills from the cliff, to the land as it was and no higher, nothing made', trench < 0.05 && above <= 1e-6 && Math.abs(sum(dd) - 40) < 1e-5, { trench, above, sum: sum(dd) }); }
// the same two seconds every frame and every fourth
{ let a = new Float32Array(n * n); dig(a, 90, 96, 8.5); dig(a, 99, 96, 8.5); let b = Float32Array.from(a);
  for (let t = 0; t < 15; t++) a = slumpStep(flat, a, n, cell, 4);
  for (let t = 0; t < 60; t++) b = slumpStep(flat, b, n, cell, 1);
  let diff = 0; for (let k = 0; k < n * n; k++) diff = Math.max(diff, Math.abs(a[k] - b[k]));
  check('every frame or every fourth, the settled ground agrees within 10 cm', diff < 0.1, { diff }); }
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
