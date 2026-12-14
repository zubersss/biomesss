// Wet sand holds as far as it really does (round G4w, game/wetslope.js, the twin of GROUND's grip and tanSand), without
// a GPU: dry 33 degrees; damp sand a face of up to 0.40 m more (a print stands), so a tall damp slope only to ~38; full
// of water at rest as dry, moving it flows at 10 degrees; roots and glass as they were. A heap of sand, cell by cell,
// slides as GRANULAR's slides do. Run: node tools/tests/wetslope.test.mjs
import { WETSLOPE, capillary, gripOf, tanOf } from '../../src/game/wetslope.js';
import { GROUND, GRANULAR } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
const deg = t => Math.atan(t) * 180 / Math.PI;
check('H_c = 4 c / gamma tan(45 + phi/2) = 0.40 m for c 1 kPa, gamma 18.6 kN/m3, phi 33.4 deg', near(4 * 1000 / 18600 * Math.tan((45 + 33.4 / 2) * Math.PI / 180), 0.40, 0.005), {});
check('the curve: none dry or full, all from 0.2 to 0.7', capillary(0) === 0 && capillary(1) === 0 && capillary(0.2) === 1 && capillary(0.7) === 1 && capillary(0.5) === 1, {});
const cell = 3;
check('dry sand at rest 0.66 (33 deg), damp 0.79 (38 deg) on 3 m cells', near(tanOf(gripOf(0, 0, cell), 0), 0.66, 1e-9) && near(tanOf(gripOf(0.5, 0, cell), 0), 0.66 + 0.40 / cell, 1e-9) && near(deg(tanOf(gripOf(0.5, 0, cell), 0)), 38.4, 0.2), { damp: tanOf(gripOf(0.5, 0, cell), 0) });
check('saturated: at rest as dry (0.66), moving 0.18 (10 deg)', near(tanOf(gripOf(1, 0, cell, true), 0), 0.66, 1e-9) && near(tanOf(gripOf(1, 0, cell, true), 1), 0.18, 1e-9), {});
check('roots at rest as before (0.66 x 2.1), glass stands steep', near(tanOf(gripOf(0, 1, cell), 0), 0.66 * 2.1, 1e-9) && tanOf(gripOf(0, 0, cell, false, 1), 0) >= 2.5, {});
check('the shaders take the same law', GROUND.includes('= wetsand.js capillary()') && GROUND.includes(String(0.40 / (2.2 * 0.66)) + ' * capW / cell') && GRANULAR.includes('if (hold < -0.5) { return mix(0.66, 0.18, slide)'), {});

// a strip of cells of sand, sliding as GRANULAR does: rate a fifth of the excess, no more than 0.24 of the cell's sand a
// pair, the pair agreeing on the angle; run to rest
const settle = (h, hold, steps = 4000) => {
  const n = h.length; h = h.slice();
  for (let t = 0; t < steps; t++) { const d = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { const tp = 0.5 * (tanOf(hold[i], 0) + tanOf(hold[i + 1], 0)), ex = Math.abs(h[i] - h[i + 1]) - cell * tp;
      if (ex <= 0) continue; const f = Math.min(0.2 * ex, 0.24 * 10); if (h[i] > h[i + 1]) { d[i] -= f; d[i + 1] += f; } else { d[i] += f; d[i + 1] -= f; } }
    for (let i = 0; i < n; i++) h[i] += d[i]; }
  return h;
};
const slope = h => { let s = 0; for (let i = 0; i < h.length - 1; i++) s = Math.max(s, Math.abs(h[i + 1] - h[i]) / cell); return s; };
// a step of 0.3 m more than the dry angle allows over a cell: damp it stands, dry it slides
{
  const step = Array.from({ length: 20 }, (_, i) => i < 10 ? 10 + cell * 0.66 * (10 - i) * 0 + 0.66 * cell + 0.3 : 10);
  const damp = settle(step, new Array(20).fill(gripOf(0.5, 0, cell))), dry = settle(step, new Array(20).fill(gripOf(0, 0, cell)));
  check('a face 0.3 m over the dry angle: damp it stands, dry it slumps', near(damp[9] - damp[10], step[9] - step[10], 1e-9) && dry[9] - dry[10] < step[9] - step[10] - 0.05, { damp: damp[9] - damp[10], dry: dry[9] - dry[10] });
}
// a tall heap, 12 m over 4 cells (sheer): damp it goes to ~38 degrees, dry to ~33, saturated and moving to ~10
{
  const heap = Array.from({ length: 60 }, (_, i) => Math.abs(i - 30) < 2 ? 12 : 0);
  const d = slope(settle(heap, new Array(60).fill(gripOf(0.5, 0, cell)))), r = slope(settle(heap, new Array(60).fill(gripOf(0, 0, cell))));
  check('a tall damp heap settles to ~38 deg (0.79), dry to ~33 (0.66)', near(d, 0.79, 0.03) && near(r, 0.66, 0.03), { damp: d, dry: r });
  const total = h => h.reduce((s, v) => s + v, 0);
  check('nothing made or lost by the slides (1e-9)', near(total(settle(heap, new Array(60).fill(gripOf(0.5, 0, cell)))), total(heap), 1e-9), {});
}
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
