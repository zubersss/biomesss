// Ice under load (physics round F5): game/iceload.js and the water stage's use of it. node tools/tests/iceload.test.mjs
import { iceFails, iceLength, ICE } from '../../src/game/iceload.js';
import { WATER_DEPTH } from '../../src/gpu/wgsl/sim.js';
let ok = true;
const check = (name, cond, info) => { if (!cond) ok = false; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(info))); };
check('80 kg goes through ice under 2.1 cm (Gold, A = 17.5 kg/cm2)', Math.abs(iceFails() - 0.02138) < 1e-4, { h: iceFails() });
check('and is safe on 4.8 cm (A = 3.5)', Math.abs(iceFails(80, ICE.safeA) - 0.0478) < 1e-3);
check('heavier needs thicker, as the square root', Math.abs(iceFails(320) / iceFails(80) - 2) < 1e-12);
check('2 cm of ice bends over some 0.8 m (so it breaks over a couple of metres)', Math.abs(iceLength(0.02) - 0.786) < 0.01, { l: iceLength(0.02) });
check('the water stage breaks ice thinner than that under the foot, standing or swimming, where water lies under it', WATER_DEPTH.includes('if (ice < ' + iceFails().toFixed(4) + ' && d > 0.02 && all(abs(q - U.foot.xy)'));
// (the hole stays open as long as Stefan's law takes to grow the failing thickness back, held to 30 s - 5 min)
const stefan = T => 917 * 334000 * iceFails() ** 2 / (2 * 2.2 * Math.max(-T, 0.5));
check('a hole stays open by Stefan\'s law: 1.8 h at -5 C, held to 5 minutes; 30 s at the least', Math.abs(stefan(-5) / 3600 - 1.6) < 0.2 && WATER_DEPTH.includes('30.0, 300.0)') && WATER_DEPTH.includes('ice = -dither16(holeLeft'));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exitCode = ok ? 0 : 1;
