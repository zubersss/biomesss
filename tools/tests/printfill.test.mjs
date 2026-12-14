// Prints that fill (physics round F9): game/printfill.js, the ground round's Owen flux as a print's fill rate.
// node tools/tests/printfill.test.mjs
import { owenFlux, fillRate, DRIFT, USTAR_PER_U, FILL_WGSL } from '../../src/game/printfill.js';
import { FINE } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
check('u* = 0.0347 u (log law, z0 1e-4 m at 10 m)', Math.abs(USTAR_PER_U - 0.0347) < 2e-4);
check('Owen\'s flux at 12 m/s on sand some 0.0165 kg/m/s, none at the threshold (6.3 m/s)', Math.abs(owenFlux(USTAR_PER_U * 12, DRIFT.sand.ust) - 0.0165) < 0.0005 && owenFlux(USTAR_PER_U * 6.3, DRIFT.sand.ust) === 0);
check('a sand print fills some 3 cm a minute at 12 m/s (morfac 100 / (1600 kg/m3 x 2 m))', Math.abs(fillRate(12, DRIFT.sand) * 60 - 0.031) < 0.002, { perMin: fillRate(12, DRIFT.sand) * 60 });
check('snow, lighter, fills faster; neither below its threshold', fillRate(10, DRIFT.snow) > fillRate(10, DRIFT.sand) && fillRate(5, DRIFT.snow) === 0 && fillRate(6, DRIFT.sand) === 0);
check('the fill grows as u*^3 well over the threshold (15 vs 12 m/s: 2 to 2.5 x)', fillRate(15, DRIFT.sand) / fillRate(12, DRIFT.sand) > 2 && fillRate(15, DRIFT.sand) / fillRate(12, DRIFT.sand) < 2.5);
check('the fine window fills prints with it (and no longer at 0.002 per m/s)', FINE.includes(FILL_WGSL.trim().split('\n')[1]) && FINE.includes('let driftFill = printFill(wind, sandy, snowy);') && FINE.includes('let drifting = 0.0;'));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
