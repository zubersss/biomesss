// Sand and dust, two sizes (round G7, game/fines.js), without a GPU: the thresholds, the fall speeds, the dust that
// saltation knocks up, how it hangs and is washed out, and that nothing is made or lost.
// Run: node tools/tests/fines.test.mjs
import { FINES, FINES_CLAY, alphaFor, shaoLu, stokes, alphaOf, emission, finesStep, visibility, concentration } from '../../src/game/fines.js';
import { GRANULAR } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!ok || !cond) ok = ok && cond; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const near = (a, b, e) => Math.abs(a - b) <= e;
check('Shao & Lu: sand of 250 um starts at u* 0.28 m/s, dust of 20 um not till 0.40 (cohesion), the easiest ~75 um at 0.25',
  near(shaoLu(250e-6), 0.281, 0.002) && near(shaoLu(20e-6), 0.399, 0.002) && shaoLu(75e-6) < shaoLu(250e-6) && shaoLu(75e-6) < shaoLu(20e-6), { s: shaoLu(250e-6), d: shaoLu(20e-6) });
check('Stokes: dust of 20 um falls at 3.2 cm/s; its Reynolds number is well under 1, so the law holds',
  near(stokes(), 0.0321, 0.0005) && stokes() * FINES.d * FINES.rhoA / FINES.mu < 0.1, { ws: stokes() });
check('sandblasting efficiency for 5 % clay: 4.7e-4 per m (Marticorena & Bergametti)', near(alphaOf(5), 4.68e-4, 0.02e-4), { a: alphaOf(5) });
check('no dust below the sand\'s own threshold (6.3 m/s at 10 m): it comes up only with saltation', emission(6) === 0 && emission(8) > 0, { e6: emission(6), e8: emission(8) });
// one column, no wind to carry it off: what came up is what hangs plus what came down (1e-12)
{
  let L = 0, h = 2, up = 0, down = 0;
  for (let t = 0; t < 600 * 30; t++) { const r = finesStep(L, h, 25, 1 / 30); L = r.L; h = r.h; up += r.up; down += r.down; }
  const L10 = L, h10 = h, vis = visibility(L, h);
  for (let t = 0; t < 3600 * 30; t++) { const r = finesStep(L, h, 0, 1 / 30); L = r.L; h = r.h; up += r.up; down += r.down; }
  check('nothing made or lost: what came up hangs or came down (1e-12 mm)', near(up, L + down, 1e-12), { up, L, down });
  check('a storm of 25 m/s for 10 min: a wall of dust, a few tens of metres\' sight (a haboob\'s), the layer some hundreds of metres deep', vis < 100 && h10 > 200 && h10 < FINES.top, { vis, h10, L10 });
  check('the storm over, an hour later most of it still hangs (the layer a kilometre deep, Stokes 3.2 cm/s: ~9 h)', L / L10 > 0.8, { left: L / L10 });
  let Lr = L10, hr = h10; for (let t = 0; t < 3600 * 30; t++) { const r = finesStep(Lr, hr, 0, 1 / 30, 10); Lr = r.L; hr = r.h; }
  check('an hour of 10 mm/h rain washes most of it out', Lr / L10 < 0.2, { left: Lr / L10 });
  check('concentration: the load over the layer\'s depth', near(concentration(1, 100), 1 / 1000 * FINES.rhoBed / 100, 1e-15), {});
}
// one step and many agree (the settling is an exponential share)
{
  let a = { L: 1, h: FINES.top }, b = { L: 1, h: FINES.top };
  for (let k = 0; k < 60; k++) a = finesStep(a.L, a.h, 0, 1);
  b = finesStep(b.L, b.h, 0, 60);
  check('settling is the same over 60 steps of a second as one of a minute, once the layer is at its top (1e-6)', near(a.L, b.L, 1e-6), { a, b });
}
// the steady load: where the wind holds, emission F balances the fall-out L w_s / h (both in real time: no MORFAC on
// either, so no factor between them)
{
  let L = 0, h = FINES.top; const u = 15, F = emission(u);
  for (let t = 0; t < 40 * 3600; t++) { const r = finesStep(L, h, u, 1); L = r.L; h = r.h; }
  check('in a steady wind the dust settles to F h / w_s (within 1 %)', Math.abs(L / (F * h / stokes()) - 1) < 0.01, { L, want: F * h / stokes() });
}
check('each place\'s clay gives alpha inside Marticorena & Bergametti\'s 1e-5..1e-2 per m', Object.keys(FINES_CLAY).every(k => alphaFor(k) >= 1e-5 && alphaFor(k) <= 1e-2), Object.fromEntries(Object.keys(FINES_CLAY).map(k => [k, alphaFor(k)])));
// the shader's form: the same laws, the dust paid from and laid back as the bed's sand, its own pair gate
check('the shader knocks dust up by alpha x Owen, settles it as fines.js does, and pays it from the bed',
  GRANULAR.includes('fn finesEmit(u : f32) -> f32 { return U.crater[0].w') && GRANULAR.includes('fn finesSettle(dt : f32, h : f32, r : f32) -> f32') && GRANULAR.includes('sand += (fDown - fUp) * 1e-6;') && GRANULAR.includes('let gateF = step(vec4f(GATE * 1000.0)'), {});
console.log(ok ? 'all passed' : 'SOME FAILED');
if (!ok) process.exitCode = 1;
