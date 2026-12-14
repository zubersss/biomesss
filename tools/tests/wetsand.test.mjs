// Wet sand and mud (physics round F4): game/wetsand.js, the grip water gives sand and the speed mud takes, and that
// the shaders carry the same numbers. node tools/tests/wetsand.test.mjs
import { capillary, mudKeep, WET, CAPILLARY_WGSL } from '../../src/game/wetsand.js';
import { GROUND, FINE } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
check('dry sand: no grip from water', capillary(0) === 0 && capillary(0.02) === 0);
check('damp sand (20% to 70%) holds fully', [0.2, 0.35, 0.5, 0.7].every(s => Math.abs(capillary(s) - 1) < 1e-12));
check('saturated sand: none (it slumps)', capillary(0.97) === 0 && capillary(1) === 0 && capillary(0.85) < 0.6);
check('rises, holds, falls: never above 1 or below 0', Array.from({ length: 101 }, (_, i) => capillary(i / 100)).every(v => v >= 0 && v <= 1));
// the slope sand holds (the sand stage's tanSand at rest, gravity 1: 0.66 (1 + 2.2 hold))
const tan = s => 0.66 * (1 + 2.2 * capillary(s));
check('repose: dry 33 deg, damp 65 deg, saturated 33 deg', Math.abs(Math.atan(tan(0)) * 180 / Math.PI - 33.4) < 0.2 && Math.abs(Math.atan(tan(0.4)) * 180 / Math.PI - 64.6) < 0.3 && tan(1) === tan(0));
check('mud: wet bare soil keeps 65% of the speed; dry, or sand or snow over it, all', Math.abs(mudKeep(1, 0, 0) - 0.65) < 1e-12 && mudKeep(0.3, 0, 0) === 1 && mudKeep(1, 0.2, 0) === 1 && mudKeep(1, 0, 0.3) === 1);
check('the ground state carries the same grip', GROUND.includes(CAPILLARY_WGSL) && (GROUND.match(/capillary\(wet\)/g) || []).length === 2 && !/hold = min\(wet \*/.test(GROUND));
check('the fine window slumps prints in saturated sand', FINE.includes(WET.slump.toFixed(3) + ' * sandy * smoothstep(' + WET.floodFrom.toFixed(3)));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
