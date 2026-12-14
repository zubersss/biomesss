// Wet sand and mud (physics round F4): game/wetsand.js, the grip water gives sand (its curve: the ground's slide law
// uses it), the speed mud takes, and the print slump in the fine window. node tools/tests/wetsand.test.mjs
import { capillary, mudKeep, SAND_WET } from '../../src/game/wetsand.js';
import { FINE } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
check('dry sand: no grip from water', capillary(0) === 0 && capillary(0.02) === 0);
check('damp sand (20% to 70%) holds fully', [0.2, 0.35, 0.5, 0.7].every(s => Math.abs(capillary(s) - 1) < 1e-12));
check('saturated sand: none (it slumps)', capillary(0.97) === 0 && capillary(1) === 0 && capillary(0.85) < 0.6);
check('rises, holds, falls: never above 1 or below 0', Array.from({ length: 101 }, (_, i) => capillary(i / 100)).every(v => v >= 0 && v <= 1));
check('mud: wet bare soil keeps 65% of the speed; dry, or sand or snow over it, all', Math.abs(mudKeep(1, 0, 0) - 0.65) < 1e-12 && mudKeep(0.3, 0, 0) === 1 && mudKeep(1, 0.2, 0) === 1 && mudKeep(1, 0, 0.3) === 1);
check('mud: not on ice (a frozen pond is wet 1), not wading, not on fallen leaves', mudKeep(1, 0, 0, 0.05, 0, 0) === 1 && mudKeep(1, 0, 0, 0, 0.3, 0) === 1 && mudKeep(1, 0, 0, 0, 0, 0.05) === 1 && mudKeep(1, 0, 0, 0, 0.01, 0.005) < 0.7);
check('the fine window slumps prints in saturated sand', FINE.includes(SAND_WET.slump.toFixed(3) + ' * sandy * smoothstep(' + SAND_WET.floodFrom.toFixed(3)));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
