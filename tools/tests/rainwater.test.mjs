// Rain on water (physics round F8): game/rainwater.js, Marshall-Palmer drops, their speed, craters, and that the fine
// window carries the same law. node tools/tests/rainwater.test.mjs
import { drops, termV, MP, DROPS_WGSL } from '../../src/game/rainwater.js';
import { FINE } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
const mmh = R => R / 3.6e6;
check('Marshall-Palmer: 4.1 per mm at 1 mm/h; half the water in drops over 1.45 mm at 10 mm/h', Math.abs(drops(mmh(1)).lam - 4.1) < 1e-9 && Math.abs(drops(mmh(10)).D0 - 1.45) < 0.01);
check('terminal speeds (Atlas): 1 mm 4.0 m/s, 2 mm 6.5, 4 mm 8.8', Math.abs(termV(1) - 4.0) < 0.1 && Math.abs(termV(2) - 6.5) < 0.1 && Math.abs(termV(4) - 8.8) < 0.1);
// (the drops' water, the integral of N v (pi/6) D^3, comes back to the rain rate: the spectrum and the speeds agree)
for (const R of [1, 10, 50]) {
  const lam = MP.a * Math.pow(R, MP.b); let w = 0; const dD = 0.005;
  for (let D = dD / 2; D < 12; D += dD) w += MP.N0 * Math.exp(-lam * D) * termV(D) * Math.PI / 6 * D * D * D * 1e-9 * dD;
  check(`the drops at ${R} mm/h carry ${R} mm/h of water (within 25%)`, Math.abs(w * 3.6e6 / R - 1) < 0.25, { got: w * 3.6e6 });
}
const a = drops(mmh(1)), b = drops(mmh(10)), c = drops(mmh(50));
check('heavier rain: more, bigger, faster drops, wider craters', a.flux < b.flux && b.flux < c.flux && a.D0 < b.D0 && b.v < c.v && a.Rc < b.Rc && b.Vc < c.Vc);
check('craters of rain are millimetres to a centimetre across (0.75 D Fr^(1/4))', a.Rc > 0.003 && c.Rc < 0.015, { a: a.Rc, c: c.Rc });
check('no rain, no drops; every value a number', drops(0).flux === 0 && [0.1, 1, 10, 100, 300].every(R => Object.values(drops(mmh(R))).every(Number.isFinite)));
check('the fine window takes the same law, one draw a cell', FINE.includes(DROPS_WGSL.trim().split('\n')[0]) && FINE.includes('let dh = rd.y / (CELL * CELL) * nDrops / max(pHit, 1e-6);'));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
