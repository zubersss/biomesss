// Things that float (physics round F3): game/float.js, the body afloat and what drifts on the water, and a villager
// thrown into a pond (folk.js). node tools/tests/float.test.mjs
import { floatStep, restDepth, driftStep, FLOAT, DRIFT } from '../../src/game/float.js';
import { PARTICLES } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const G = 9.81, r = FLOAT.rho / FLOAT.rhoBody;
const run = (y, vy, E, swim, dt, t, floor) => { const s = { y, vy }; let lo = y, hi = y; const tr = []; for (let k = 0; k < Math.round(t / dt); k++) { floatStep(s, dt, E, swim, floor); lo = Math.min(lo, s.y); hi = Math.max(hi, s.y); tr.push(s.y); } return { s, lo, hi, tr }; };

// rest
for (const swim of [true, false]) { const a = run(0, 0, 1.7, swim, 1 / 30, 10); check(`at rest it stays (${swim ? 'swimming' : 'knocked down'})`, Math.abs(a.s.y) < 1e-9 && Math.abs(a.s.vy) < 1e-9, a.s); }
check('knocked down it floats as deep as its density says (98.5% under)', Math.abs(restDepth(1, false) - 0.985) < 1e-12 && restDepth(1, true) === FLOAT.swimRest);
// small bobs: the period 2 pi sqrt(E (1 + Ca d/E) / (g rho/rhoB))
for (const [E, swim] of [[1.7, true], [0.27, false]]) {
  const dt = 1 / 120, a = run(swim ? 0.01 : 0.001, 0, E, swim, dt, 12);     // (knocked down it lies 98.5% under: a small bob, or it goes under whole)
  const ups = []; for (let k = 1; k < a.tr.length; k++) if (a.tr[k - 1] < 0 && a.tr[k] >= 0) ups.push(k * dt);
  const T = (ups[ups.length - 1] - ups[0]) / (ups.length - 1), d = restDepth(E, swim);
  const want = 2 * Math.PI * Math.sqrt(E * (1 + FLOAT.ca * d / E) / (G * r)) / Math.sqrt(1 - FLOAT.zeta * FLOAT.zeta);
  check(`it bobs with the period of its buoyancy, ${want.toFixed(2)} s (E ${E} m; within 3%)`, Math.abs(T / want - 1) < 0.03, { T, want });
}
// a plunge: feet first at 8 m/s goes some 2 to 3 m down, comes back up and settles
{
  const a = run(0, -8, 1.7, true, 1 / 30, 25);
  check('a feet-first plunge at 8 m/s goes 1.5 to 3.5 m under', -a.lo > 1.5 && -a.lo < 3.5, { deepest: a.lo });
  check('...comes back up and settles at its waterline within 25 s (to 2 cm)', Math.abs(a.s.y) < 0.02 && Math.abs(a.s.vy) < 0.05, a.s);
  const fast = run(0, -14, 1.7, true, 1 / 30, 3), slow = run(0, -4, 1.7, true, 1 / 30, 3);
  check('faster, deeper', fast.lo < a.lo && a.lo < slow.lo, { fast: fast.lo, slow: slow.lo });
}
// the same at every frame rate
{
  const ds = [1 / 15, 1 / 30, 1 / 60, 1 / 144].map(dt => run(0, -8, 1.7, true, dt, 4));
  const lo = ds.map(d => d.lo), end = ds.map(d => d.s.y);
  check('the same plunge at 15, 30, 60, 144 frames a second (deepest within 1 cm, where it is after 4 s within 2 cm)', Math.max(...lo) - Math.min(...lo) < 0.01 && Math.max(...end) - Math.min(...end) < 0.02, { lo, end });
}
// the bed
{ const a = run(0, -8, 1.7, true, 1 / 30, 2, -0.6); check('it goes no lower than the bed', a.lo >= -0.6 - 1e-9, { lo: a.lo }); }
// numbers only
{ let bad = 0; for (let i = 0; i < 5000; i++) { const s = { y: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 60 }; floatStep(s, Math.random() * 0.3, Math.random() * 3, Math.random() < 0.5, Math.random() < 0.5 ? -1e9 : -2); if (!Number.isFinite(s.y + s.vy)) bad++; } check('every value a number', bad === 0, { bad }); }

// drift on the water
{
  let v = [0, 0]; for (let k = 0; k < 300; k++) v = driftStep(v[0], v[1], 0.2, 0, 6, 0, 1 / 30, false);
  check('a leaf drifts at the current plus 3% of the wind (0.2 + 0.18 m/s)', Math.abs(v[0] - (0.2 + 0.03 * 6)) < 1e-6 && Math.abs(v[1]) < 1e-9, v);
  let a = [0, 0], b = [0, 0]; for (let k = 0; k < 30; k++) a = driftStep(a[0], a[1], 0.5, 0, 0, 0, 1 / 30, true); for (let k = 0; k < 60; k++) b = driftStep(b[0], b[1], 0.5, 0, 0, 0, 1 / 60, true);
  check('a twig takes on the current over its 1 s, the same at 30 and 60 frames a second', Math.abs(a[0] - b[0]) < 1e-12 && Math.abs(a[0] - 0.5 * (1 - Math.exp(-1))) < 1e-9, { a, b });
}
const P = PARTICLES || '';
check('the particles drift with the same numbers', P.includes(DRIFT.leafLeeway.toFixed(4)) && P.includes(DRIFT.twigTau.toFixed(4)) && P.includes('pt.vel.xz + (vec2f(sf.z, sf.w) + lee * wnd.xy - pt.vel.xz)'));

// a villager thrown into a pond 3 m deep (folk.js): under, back up, and at its waterline
{
  const { Folk } = await import('../../src/game/folk.js');
  const { Splashes } = await import('../../src/game/splash.js');
  const size = 3072, cell = 3, ground = 20;
  const map = { meta: { id: 'prairie', seed: 7, start: [1500, 1500], startYaw: 0 }, size, cell, n: size / cell, world: null,
    solidAt: () => ground, inside(x, z, m = 0) { return x >= m && z >= m && x <= size - m && z <= size - m; }, _bilinear: () => 0, soil: null, layers: null, ice: null, bloom: null };
  const F = new Folk(map); F._whirls = null; F._spl = new Splashes();
  const c = F.spawn(0, 1000, 1000, {});
  const surface = ground + 3, pond = { ground, surface, wx: 0, wz: 0, g: 1, px: 0, py: 0, pz: 0, sx: 0, sz: 0, depth: 3, fx: 0, fz: 0 };
  c.air = true; c.vx = 0; c.vz = 0; c.vy = -9; c.y = surface + 0.5;
  for (let i = 0; i < 30 && c.air; i++) F._fly(c, 1 / 30, pond);
  check('it strikes the water still going down, not set at its waterline', !c.air && c.fvy < -5, { fvy: c.fvy, y: c.y });
  // the swim step's own float part, as folk.js runs it for a body deep in water
  const E = c.K.h * c.scale, rest = surface - restDepth(E, true);
  let lo = c.y; const s = { y: 0, vy: 0 };
  for (let i = 0; i < 600; i++) { s.y = c.y - rest; s.vy = c.fvy; floatStep(s, 1 / 30, E, true, ground - rest); c.y = rest + s.y; c.fvy = s.vy; lo = Math.min(lo, c.y); }
  check('it goes under (some 1 to 3 m below where it rests, no lower than the bed) and comes back to rest within 2 cm', rest - lo > 0.5 && lo >= ground - 1e-9 && Math.abs(c.y - rest) < 0.02, { under: rest - lo, end: c.y - rest });
}
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
