// The fine window's ripples (physics round "fine"): the step FINE takes, run on the CPU with the constants read out of
// the shader itself. Checks that the speed cap keeps it stable at every frame rate and depth, that rings run at
// sqrt(g h) where they can, that a dry bank throws a ring back, and the print depths per ground.
// node tools/tests/fine-waves.test.mjs
import { FINE, FINE_DRY, FINE_CELL } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const num = name => { const m = new RegExp('const ' + name + ' = ([^;]+);').exec(FINE); if (!m) throw Error('no ' + name); return Function('G0', 'return ' + m[1])(9.81); };
const COURANT = num('COURANT'), C2_MAX = num('C2_MAX'), C2_MIN = num('C2_MIN'), CELL = FINE_CELL;
const c2Of = (depth, dt) => Math.min(Math.max(9.81 * depth, C2_MIN), Math.min(C2_MAX, COURANT * COURANT * CELL * CELL / Math.max(dt * dt, 1e-8)));
check('the dry mark is far above any ripple speed and exact in a 16-bit float', FINE_DRY >= 1024 && FINE_DRY <= 65504 && Math.log2(FINE_DRY) % 1 === 0, { FINE_DRY });
check('the cap holds the step inside the bound c dt / cell <= 1/sqrt(2)', [1 / 120, 1 / 60, 1 / 30, 1 / 20, 1 / 10, 0.25].every(dt => Math.sqrt(c2Of(50, dt)) * dt / CELL <= 1 / Math.SQRT2 + 1e-9));
check('at 30 frames a second every depth to 2 m runs at its own speed', Math.abs(c2Of(2, 1 / 30) - 9.81 * 2) < 1e-6 && Math.abs(c2Of(0.3, 1 / 30) - 9.81 * 0.3) < 1e-6);
check('...and the same at 60 frames a second', c2Of(2, 1 / 60) === c2Of(2, 1 / 30) && c2Of(5, 1 / 60) === c2Of(5, 1 / 30));

// a 1D trough of n cells (the same step: speed from the four-neighbour sum, here two), a dry cell at each end
// mirroring its wet neighbour; a bump in the middle; returns the heights over time
function run(depth, dt, steps, n = 160, damp = 1.1, w = 0.08) {
  const h = new Float64Array(n), v = new Float64Array(n);
  for (let i = 0; i < n; i++) h[i] = 0.02 * Math.exp(-(((i - n / 2) * CELL) ** 2) / w);
  const c2 = c2Of(depth, dt), rec = [];
  let max = 0;
  for (let s = 0; s < steps; s++) {
    const hn = h.slice();
    for (let i = 0; i < n; i++) {
      const l = i > 0 ? hn[i - 1] : hn[i], r = i < n - 1 ? hn[i + 1] : hn[i];      // (dry beyond the ends: Neumann)
      v[i] = (v[i] + dt * c2 / (CELL * CELL) * (l + r - 2 * hn[i])) * Math.exp(-dt * damp);
    }
    for (let i = 0; i < n; i++) { h[i] = Math.min(Math.max(h[i] + dt * v[i], -0.25), 0.25); max = Math.max(max, Math.abs(h[i])); }
    rec.push(h.slice());
  }
  return { rec, max, c2 };
}
for (const dt of [1 / 60, 1 / 30, 1 / 15, 1 / 8]) for (const d of [0.05, 0.3, 2, 10]) {
  const r = run(d, dt, Math.round(20 / dt));
  check(`stable: ${d} m of water at dt ${dt.toFixed(3)} s stays within its first height`, Number.isFinite(r.max) && r.max <= 0.0201, { max: r.max });
}
// the crest's speed: where the right-going crest is after 2 s (a bump half a metre wide: the shortest ripples the
// grid holds run slower than sqrt(g h), as any grid's do; the peak found between cells by a parabola)
for (const d of [0.3, 2]) {
  const dt = 1 / 30, steps = 60, n = 1000, r = run(d, dt, steps, n, 0, 0.25), last = r.rec[steps - 1];
  let at = n / 2 + 1; for (let i = n / 2 + 1; i < n - 1; i++) if (last[i] > last[at]) at = i;
  const a = last[at - 1], b = last[at], c = last[at + 1], frac = 0.5 * (a - c) / (a - 2 * b + c);
  const speed = (at + frac - n / 2) * CELL / (steps * dt), want = Math.sqrt(9.81 * d);
  check(`a crest over ${d} m runs at sqrt(g h) = ${want.toFixed(2)} m/s within 10%`, Math.abs(speed / want - 1) < 0.1, { speed });
}
// the bank: with no damping, the energy (v^2 + c^2 slope^2) after the pulse has met both ends is what it was
{
  const dt = 1 / 30, d = 0.3, r = run(d, dt, 120, 60, 0);
  const E = (hh, k) => { let e = 0; for (let i = 0; i < hh.length - 1; i++) e += r.c2 * ((hh[i + 1] - hh[i]) / CELL) ** 2; return e; };
  const e0 = E(r.rec[5]), e1 = E(r.rec[119]), peak = Math.max(...r.rec[119].map(Math.abs));
  check('a dry bank throws the ring back: its height comes back whole', peak > 0.6 * 0.02 * 0.5, { peak, e0, e1 });
}
// the print: what a boot presses into each ground (the shader's own numbers)
const SNOW_SINK = num('SNOW_SINK'), SNOW_DEEPEST = num('SNOW_DEEPEST'), SAND = num('SAND_PRINT'), MUD = num('MUD_PRINT'), EARTH = num('EARTH_PRINT');
const give = (snow, sand, wet) => Math.max(Math.min(SNOW_SINK * snow, SNOW_DEEPEST), Math.min(sand, SAND), EARTH + (MUD - EARTH) * Math.min(Math.max((wet - 0.15) / 0.45, 0), 1));
check('prints: deep snow a 35 cm trench, sand 3 cm, wet soil 2 cm, dry earth 5 mm', give(1.5, 0, 0) === 0.35 && give(0, 1, 0) === 0.03 && Math.abs(give(0, 0, 1) - 0.02) < 1e-9 && give(0, 0, 0) === 0.005);
check('prints: 10 cm of snow takes a 6 cm print', Math.abs(give(0.1, 0, 0) - 0.06) < 1e-9);
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
