// Craters without a GPU (physics round "ground"): the shape and its balance, the size from the energy, the lip's
// scale on a grid of cells, which run of each stage digs one (gpu/sim.js Sim._craterLanes), and the powers that
// dig them. Run: node tools/tests/crater.test.mjs
import { CRATER, SLAM_MARK, craterRadius, craterShape, lipScale, bowlDown, burstEnergy, slamEnergy, Craters } from '../../src/game/crater.js';
import { GRANULAR, GROUND } from '../../src/gpu/wgsl/sim.js';
import { readFileSync } from 'node:fs';
import { Sim, SCHEDULES } from '../../src/gpu/sim.js';
import { Powers } from '../../src/game/powers.js';
import { SIM_CRATER, SIM_FLOATS } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;

// ---- the shape
const f = CRATER.floor, h = CRATER.rim;
check('rim crest to floor is a fifth of the width (depth / diameter 0.2)', near((f + h) / 2, 0.2, 1e-3), { f, h });
check('the rim stands 0.048 of the width above the land (the game\'s choice; Pike 1977: 0.036)', near(h / 2, 0.048, 2e-3), { h });
let sum = 0; const dr = 1e-5;
for (let x = dr / 2; x < CRATER.reach; x += dr) sum += craterShape(x) * 2 * Math.PI * x * dr;
check('over the plane the lip holds what the bowl lost (in R^3, within 1e-4)', Math.abs(sum) < 1e-4, { sum });
let steep = 0;
for (let x = 0; x < CRATER.reach; x += 1e-3) steep = Math.max(steep, Math.abs(craterShape(x + 1e-3) - craterShape(x)) / 1e-3);
check('no wall steeper than 0.8 (the marks hold 1.2 against a neighbour, running sand 0.51 to 0.66)', steep <= 0.801, { steep });
check('the shape is continuous at the crest and at the reach', near(craterShape(1 - 1e-9), h, 1e-6) && near(craterShape(1), h, 1e-6) && near(craterShape(CRATER.reach - 1e-9), 0, 1e-6), {});
let v = 0; for (let x = dr / 2; x < 1; x += dr) v -= Math.min(craterShape(x), 0) * 2 * Math.PI * x * dr;
check('the bowl below the old land is 0.3622 R^3 (what the energy throws)', near(v, CRATER.fill, 2e-3) && near(CRATER.fill, Math.PI * f * f / (2 * (f + h)), 1e-4), { v });

// ---- the size
check('energy to radius: E = 0.3622 rho g R^4', near(CRATER.fill * CRATER.rho * CRATER.g * craterRadius(1e7) ** 4, 1e7, 1), {});
check('a giant bolt at full digs 8.52 m', near(craterRadius(CRATER.giant), 8.52, 0.01), { R: craterRadius(CRATER.giant) });
check('a fireball\'s biggest burst (14 m) digs 3.25 m (the game\'s choice: about twice the field rule\'s radius), its smallest (3 m) under a cell', near(craterRadius(burstEnergy(14)), 3.25, 0.01) && craterRadius(burstEnergy(3)) < 3, { a: craterRadius(burstEnergy(14)), b: craterRadius(burstEnergy(3)) });
check('a Slam at full over 12 m digs 9.1 m, over 50 m 18.6 m', near(craterRadius(slamEnergy(12, 5.5)), 9.10, 0.01) && near(craterRadius(slamEnergy(50, 5.5)), 18.58, 0.01), {});
check('nothing for no energy or not a number', craterRadius(0) === 0 && craterRadius(NaN) === 0 && craterRadius(-5) === 0, {});

// ---- the lip on a grid: the cells hold exactly what the bowl lost (also by the rim of the window)
let worst = 0, scales = [];
for (const [x, z, R] of [[400.3, 401.1, 8.75], [384, 384, 3.34], [91.7, 200.2, 19.1], [5, 300, 9.3], [760, 760, 8.75], [400, 400, 4.6]]) {
  const s = lipScale(x, z, R, 256, 3); scales.push(+s.toFixed(3));
  let b = 0, l = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const d = Math.hypot((i + 0.5) * 3 - x, (j + 0.5) * 3 - z) / R, c = craterShape(d, s); if (d < 1) b += c; else l += c; }
  worst = Math.max(worst, Math.abs(b + l) / Math.max(-b, 1e-9));
}
check('on a 3 m grid, the lip\'s cells hold the bowl\'s within 1e-9, by the window\'s rim too', worst < 1e-9, { worst, scales });
check('the scale is near 1 for a crater some cells wide in the open', near(lipScale(400.3, 401.1, 8.75, 256, 3), 1, 0.05), {});

// ---- which run of each stage digs it
const fake = (k) => {
  const st = {}; for (const name of ['ground state', 'sand and snow']) { const [period, phase] = SCHEDULES[k][name] || [1, 0]; st[name] = { period, phase }; }
  return { steps: 0, schedule: k, stageOf: { [k]: st }, off: new Set(), n: 256, map: { cell: 3 }, _crater: null };
};
for (let k = 0; k < SCHEDULES.length; k++) {
  const sim = fake(k), u = new Float32Array(SIM_FLOATS), world = { craters: new Craters() };
  const st = sim.stageOf[k];
  const runs = (name, s) => s % st[name].period === st[name].phase;
  let groundAt = -1, sandAt = -1, nG = 0, nS = 0, between = 0;
  for (let s = 0; s < 24; s++) {
    sim.steps = s;
    if (s === 1) world.craters.add(400, 400, CRATER.giant);
    Sim.prototype._craterLanes.call(sim, world, u);
    const fl = u[SIM_CRATER + 7];
    if (fl & 1) { nG++; groundAt = s; }
    if (fl & 2) { nS++; sandAt = s; }
    if (groundAt >= 0 && sandAt < 0 && s > groundAt && runs('sand and snow', s) && !(fl & 2)) between++;
  }
  // (in a step both stages run, the sand and snow runs first and both read the layers as they stood before it)
  check(`schedule ${k}: dug once by each stage, the sand and snow on its first run from the ground state's step on`,
    nG === 1 && nS === 1 && sandAt >= groundAt && between === 0 && runs('ground state', groundAt) && runs('sand and snow', sandAt), { nG, nS, groundAt, sandAt, between });
  check(`schedule ${k}: the crater's numbers are a radius, a floor and a crest, the lip's scale near 1`, near(u[SIM_CRATER + 2], 8.52, 0.01) && near(u[SIM_CRATER + 4], f * u[SIM_CRATER + 2], 1e-3) && near(u[SIM_CRATER + 3], 1, 0.05), { u: Array.from(u.slice(SIM_CRATER, SIM_CRATER + 8)) });
}
{
  const sim = fake(2), u = new Float32Array(SIM_FLOATS), world = { craters: new Craters() };
  world.craters.add(400, 400, burstEnergy(3));
  let any = false; for (let s = 0; s < 8; s++) { sim.steps = s; if (Sim.prototype._craterLanes.call(sim, world, u)) any = true; }
  check('one smaller than a cell is not dug', !any && u[SIM_CRATER + 7] === 0, {});
}

// ---- the powers that dig
{
  const p = new Powers(new Float32Array(96));
  p._strike(300, 300, 1, 0, 1, 'giant');
  const a = p.craters.list.length;
  p._strike(310, 300, 1, 0, 1, null);
  const b = p.craters.list.length;
  p.shift(10, 20);
  const c = p.craters.list[0];
  check('a giant bolt digs a crater where it strikes, a plain one none; they move with the window', a === 1 && b === 1 && near(c.x, 290, 1e-9) && near(c.z, 280, 1e-9) && near(c.R, 8.52, 0.01), { a, b, c });
  p.reset();
  check('reset clears what is waiting', p.craters.list.length === 0, {});
}

// ---- craters dug one into another (the review: repeated Slams stacked floors of -5.6 / -11.2 / -28 m)
{
  // the ground state's rule on bare ground (no sand or snow), cell for cell, with the CPU's lip scale
  const N = 96, cs = 3, down = new Float64Array(N * N), prior = new Float32Array(N * N);
  const dig = (x, z, R) => {
    const s = lipScale(x, z, R, N, cs, prior); if (!(s > 0)) return false;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = Math.hypot((i + 0.5) * cs - x, (j + 0.5) * cs - z) / R, k = j * N + i; if (d >= CRATER.reach) continue;
      const v = craterShape(d, d < 1 ? 1 : s) * R;
      down[k] = v < 0 ? bowlDown(down[k], -v) : down[k] - v;
    }
    return true;
  };
  // (one dug over another's raised lip may dig once more, to its own floor under the land as built; then no more)
  const a = dig(140, 140, 9.1), b = dig(140, 140, 9.1), c = dig(146, 140, 9.1); dig(146, 140, 9.1); const d2 = dig(146, 140, 9.1);
  let net = 0, dugV = 0, deepest = 0; for (let k = 0; k < N * N; k++) { net += down[k]; if (down[k] > 0) dugV += down[k]; deepest = Math.max(deepest, down[k]); }
  check('a crater dug again where one as deep is digs nothing; one beside it digs what it adds, to its floor and no further', a && !b && c && !d2, { a, b, c, d2 });
  check('the floor never goes below one bowl under the land as built', deepest <= CRATER.floor * 9.1 + 1e-6, { deepest, floor: CRATER.floor * 9.1 });
  check('and what the lips hold is what the bowls lost (1e-4 of it)', Math.abs(net) < 1e-4 * dugV, { net, dugV });
  check('the shader caps the bowl the same way', GROUND.includes('down = min(down + max(-dz - cover, 0.0), max(down, -dz));'), {});
}
// ---- the Slam's pulse alone is a crater: a heavy field, Crushing, and a landed Throw press their hollow as before
{
  check('the shader takes a mode-1 gravity brush as the Slam only by its mark', GRANULAR.includes('b.d.w > 0.5 && b.d.w < 1.5 && b.e.w > ' + SLAM_MARK * 0.5), {});
  // the shader's heavyAt, for one brush at its middle: x, y with the slams, z, w without
  const heavy = (mode, s, last) => { const slam = mode > 0.5 && mode < 1.5 && last > SLAM_MARK * 0.5; let v = 0; if (mode > 0.5 && mode < 1.5) v = s; else if (mode > 2.5) v = Math.max(last, 0) * s; return { x: v, z: slam ? 0 : v }; };
  const src = readFileSync(new URL('../../src/game/powers.js', import.meta.url), 'utf8');
  const slamLast = /this\._pulse\(1\.1, ax, az, rr, 4, 0, 0, 5\.5 \* f, 1, ay, (\w+)\); hint = 'Slam'; this\.shake = /.exec(src);
  check('the Slam\'s pulse carries the mark, and its camera shake is live code', !!slamLast && slamLast[1] === 'SLAM_MARK', {});
  check('a Crushing field (mode 1, s 4, last 0) still presses: hv.z > 0', heavy(1, 4, 0).z > 0 && heavy(1, 1, 0).z > 0, {});
  check('a landed Throw\'s pulse (mode 1, last 0) still presses', /this\._pulse\(0\.5, a\[0\], a\[1\], a\[2\] \* 0\.7, 4, 0, 0, 3 \* k, 1, a\[8\], 0\)/.test(src) && heavy(1, 3, 0).z > 0, {});
  check('the Slam (mode 1, last SLAM_MARK) does not press: hv.z = 0, hv.x as before', heavy(1, 5.5, SLAM_MARK).z === 0 && heavy(1, 5.5, SLAM_MARK).x === 5.5, {});
  check('a giant bolt digs no lake bed', /if \(giant && !\(\(this\.waterAt\(bx, bz\) \|\| 0\) > 0\.05\)\) this\.craters\.add/.test(src), {});
}
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
