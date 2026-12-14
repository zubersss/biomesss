// Slopes that hold and slip without a GPU (round G3, game/slopes.js, the CPU twin of the ground state's slide), in the
// cases it meets: two craters one in the other (dug as the shader digs them, capped: game/crater.js digTwin), the edge
// of a crush's hollow, a crater on a hillside, a trench at a cliff's foot; the land as built never moves where the
// marks are nought; nothing made or lost; the same at the phone's schedule as every frame.
// Run: node tools/tests/slopes.test.mjs
import { SLOPES, slumpStep } from '../../src/game/slopes.js';
import { digTwin } from '../../src/game/crater.js';
import { GROUND } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const n = 64, cell = 3;
const sum = a => a.reduce((s, v) => s + v, 0);
// the steepest rise between two cells beyond what the land as built has there, where a power moved either
const steepest = (g, d) => { let s = 0;
  const pair = (k, m) => { if (!(d[k] || d[m])) return; s = Math.max(s, (Math.abs((g[k] - d[k]) - (g[m] - d[m])) - Math.max(0, Math.abs(g[k] - g[m]) - cell * SLOPES.tan)) / cell); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n - 1; i++) pair(j * n + i, j * n + i + 1);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n; i++) pair(j * n + i, j * n + i + n);
  return s; };
const settle = (g, d, runs, period = 4) => { for (let t = 0; t < runs; t++) d = slumpStep(g, d, n, cell, period); return d; };
// (cells the marks never touched and whose four neighbours' marks are nought too must never change)
const untouched = (d0, d1) => { let moved = 0; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (d0[k] || d0[k - 1] || d0[k + 1] || d0[k - n] || d0[k + n]) continue; if (d1[k] !== 0) moved++; } return moved; };
check('the shader takes the twin\'s angle, share and rate, and counts the built relief', GROUND.includes('const TAN_EARTH = ' + SLOPES.tan) && GROUND.includes('loose * ' + SLOPES.share) && GROUND.includes('min(' + SLOPES.rate + ' * PERIOD, 0.2)') && GROUND.includes('max(vec4f(cell * TAN_EARTH), abs(dh0))'), {});

// two giant craters 6 m apart on flat land, dug capped as the shader digs them
{
  const g = new Float32Array(n * n); let d = new Float64Array(n * n); const c = new Float64Array(n * n);
  digTwin(d, c, n, cell, 90, 96, 8.5); digTwin(d, c, n, cell, 96, 96, 8.5);
  const s0 = steepest(g, d), v0 = sum(d); d = settle(g, Float32Array.from(d), 30);
  check('two craters one in the other: walls past 0.8 slump to it (within 0.05) in four seconds at the phone\'s schedule', s0 <= 0.8 + 0.05 || steepest(g, d) <= 0.8 + 0.05, { s0, s1: steepest(g, d) });
  check('and keep their volume (1e-4 m x cells)', Math.abs(sum(d) - v0) < 1e-4, { v0, v1: sum(d) });
}
// the edge of a crush's hollow: 4.9 m deep with a steep rim (the crush presses, the marks hold 1.2 a cell)
{
  const g = new Float32Array(n * n); let d = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(i - 32, j - 32) < 6) d[j * n + i] = 4.9;
  const s0 = steepest(g, d), v0 = sum(d), d1 = settle(g, d, 120);
  check('a crush\'s hollow with a sheer rim slumps to 0.8 (within 0.05) and keeps its volume', s0 > 1 && steepest(g, d1) <= 0.85 && Math.abs(sum(d1) - v0) < 1e-3, { s0, s1: steepest(g, d1), v0, v1: sum(d1) });
}
// a crater on a hillside (the land as built rises 0.5 a metre: gentler than 0.8, so the crater's walls are what slump)
{
  const g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = 0.5 * i * cell;
  let d = new Float64Array(n * n); const c = new Float64Array(n * n); digTwin(d, c, n, cell, 96, 96, 9.1);
  const d0 = Float32Array.from(d), v0 = sum(d0), d1 = settle(g, d0, 120);
  check('a crater on a hillside settles to 0.8 against the hill (within 0.05), its volume kept, the slope round it unmoved', steepest(g, d1) <= 0.85 && Math.abs(sum(d1) - v0) < 1e-3 && untouched(d0, d1) === 0, { s1: steepest(g, d1), v0, v1: sum(d1), moved: untouched(d0, d1) });
}
// a cliff of the land as built, nothing a power touched: never moves
{
  const g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = i > 30 ? 20 : 0;
  const d = settle(g, new Float32Array(n * n), 60);
  check('a cliff of the land as built does not move', d.every(v => v === 0), {});
  // a steep built face (1.5 a metre) beside a crater: the face behind the crater's reach stays as built
  const g2 = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g2[j * n + i] = Math.max(0, i - 30) * cell * 1.5;
  let e = new Float64Array(n * n); const c = new Float64Array(n * n); digTwin(e, c, n, cell, 80, 96, 8.5);
  const e0 = Float32Array.from(e), e1 = settle(g2, e0, 120);
  check('a crater at a cliff\'s foot: cells the marks never reached, and their neighbours, never move', untouched(e0, e1) === 0 && Math.abs(sum(e1) - sum(e0)) < 1e-3, { moved: untouched(e0, e1) });
}
// a trench at a cliff's foot takes from the cliff's edge only until the face is again as steep as it was built
{
  const g = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = i > 30 ? 20 : 0;
  let d = new Float32Array(n * n); for (let j = 20; j < 40; j++) d[j * n + 30] = 2;
  const d0 = Float32Array.from(d); d = settle(g, d, 200);
  let behind = 0; for (let j = 0; j < n; j++) for (let i = 32; i < n; i++) behind = Math.max(behind, Math.abs(d[j * n + i]));
  check('a trench at a cliff\'s foot: the cliff behind its edge cell never moves, nothing made', behind === 0 && Math.abs(sum(d) - sum(d0)) < 1e-5, { behind, sum: sum(d) });
}
// the same four seconds every frame and every fourth
{
  const g = new Float32Array(n * n); const c = new Float64Array(n * n); let a = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(i - 32, j - 32) < 6) a[j * n + i] = 4.9;
  let A = Float32Array.from(a), B = Float32Array.from(a);
  A = settle(g, A, 30, 4); B = settle(g, B, 120, 1);
  let diff = 0; for (let k = 0; k < n * n; k++) diff = Math.max(diff, Math.abs(A[k] - B[k]));
  check('every frame or every fourth, the settled ground agrees within 15 cm', diff < 0.15, { diff });
}
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
