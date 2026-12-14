// Trees under wind load (physics round W7, game/treeload.js): the numbers the plants' facts and the ground stage use.
//   critical  U_crit = sqrt(2 M_crit / (rho Cd A z G)) for the mature tree: 20 to 35 m/s (ForestGALES' range)
//   lean      the standing lean equals the old one at 8 m/s, grows as U^1.3 (Vogel -0.7), is capped while it holds
//   fell      a cell's trees are down (flat 0.5) within 2 s at 35 m/s and within 6 s at 30; never at 0.98 U_crit
//   weather   the places' own winds, at their strongest squall (turnWeather: x 1.48) and their gustiest (gustiness
//             x 1.6), times the Kaimal gust at 4096 spots: the share of spots over U_crit is nought in every place
//   shader    the ground stage's felling and the facts' lean carry these same numbers
// node tools/tests/treeload.test.mjs (exits 1 on a failure)
import { TREE, uCrit, leanAt, fellStep, canFell } from '../../src/game/treeload.js';
import { INFLOW } from '../../src/game/tornado.js';
import { BURST_MODE, heightShare } from '../../src/game/downburst.js';
import { gustAt } from '../../src/game/gusts.js';
import { speedAt, landOf } from '../../src/game/shear.js';
import { GROUND } from '../../src/gpu/wgsl/sim.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
const uc = uCrit();
out.uCrit = +uc.toFixed(2);
check('critical: U_crit within 20..35 m/s', uc > 20 && uc < 35, out);
const old = U => 1 - Math.exp(-0.05 * U);
out.lean = [4, 8, 12, 20, 27].map(U => [U, +old(U).toFixed(2), +leanAt(U).toFixed(2)]);
check('lean: as before at 8 m/s', Math.abs(leanAt(8) - old(8)) < 1e-9, out.lean);
check('lean: grows as U^1.3 between 8 and 16 m/s', Math.abs(leanAt(16) / leanAt(8) - 2 ** 1.3) < 1e-9, out.lean);
check('lean: capped at leanMax', leanAt(60) === TREE.leanMax, out.lean);
const downIn = U => { let f = 0, t = 0; while (f < 0.5 && t < 60) { f += fellStep(U, 1 / 30); t += 1 / 30; } return t; };
out.fell = { at35: +downIn(35).toFixed(2), at30: +downIn(30).toFixed(2), justUnder: downIn(0.98 * uc) };
check('fell: down within 2 s at 35 m/s, 6 s at 30, never just under U_crit', out.fell.at35 < 2 && out.fell.at30 < 6 && out.fell.justUnder >= 60, out.fell);
// (the same fall at 30 and 60 frames a second: the step is linear in dt)
check('fell: the same at 60 Hz', Math.abs(fellStep(31, 1 / 30) - 2 * fellStep(31, 1 / 60)) < 1e-12, {});
const places = { desert: [[6.0, 1.7], 0.3], jungle: [[2.2, 0.9], 0.4], prairie: [[5.4, 1.4], 0.6], snow: [[4.5, 1.0], 0.35] };
out.weather = {};
for (const [k, [w, g]] of Object.entries(places)) {
  const f = 1.48 * speedAt(13, landOf({ id: k }).z0), wx = w[0] * f, wz = w[1] * f, gs = g * 1.6; let over = 0, top = 0;   // (at the crowns: W9)
  for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { const U = Math.hypot(wx, wz) * gustAt(i * 31, j * 31, wx, wz, gs, 0, 0); top = Math.max(top, U); if (U > uc) over++; }
  out.weather[k] = { strongest: +top.toFixed(1), overShare: over / 4096 };
}
check('weather: no place\'s own wind fells a tree', Object.values(out.weather).every(v => v.overShare === 0), out.weather);
check('shader: the ground stage fells at U_crit with this rate', GROUND.includes(`uCr > ${uc.toFixed(2)}`) && GROUND.includes(`dt * ${TREE.rate.toFixed(2)} * (uCr * uCr / ${(uc ** 2).toFixed(2)} - 1.0)`), {});
{ // (review of W6-W8) the marks wake for what can fell: a brush of each kind alone, the weather's wind 13.5 m/s
  const z0 = id => landOf({ id }).z0, B13 = { mode: BURST_MODE, share: R => heightShare(13, R) }, w = [13.5, 0];
  const brush = (s, mode = 0, R = 0) => { const b = new Float32Array(96); b[3] = 1; b[6] = s; b[7] = mode; b[10] = R; return b; };
  const whirl = s => new Float32Array([0, 0, 36, s, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const none = new Float32Array(96);
  out.wake = {
    weather: canFell(none, null, null, w, z0('desert'), INFLOW, B13),
    stormGustsDesert: canFell(brush(25, 0.25), null, null, w, z0('desert'), INFLOW, B13),
    stormGustsJungle: canFell(brush(25, 0.25), null, null, w, z0('jungle'), INFLOW, B13),
    stream40: canFell(brush(40), null, null, w, z0('desert'), INFLOW, B13),
    burstFull: canFell(brush(33.75, BURST_MODE, 200), null, null, w, z0('desert'), INFLOW, B13),
    tornado: canFell(none, whirl(70), null, w, z0('desert'), INFLOW, B13),
    devil: canFell(none, new Float32Array([0, 0, 9, 17, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), null, [0, 0], z0('desert'), INFLOW, B13) };
  const k = out.wake;
  check('marks wake for what can fell: not the weather, nor a Storm\'s gusts over the desert (they can over the jungle); a 40 m/s stream, a full downburst, the Tornado', !k.weather && !k.stormGustsDesert && k.stormGustsJungle && k.stream40 && k.burstFull && k.tornado && !k.devil, k);
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('treeload: all pass');
