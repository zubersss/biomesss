// Storm downbursts (physics round W10, game/downburst.js).
//   downdraft  W = sqrt(2 g H B / T), B = 3 K wet bulb + 2.3 K of rain's weight: 19 m/s from a 1 km base, 33 from 3 km
//              bare, held to the observed 25
//   height     the outflow's share by height (Vicroy): peak at z_m = 30 m, a 1.5 m body feels less than a 13 m crown
//   profile    the outflow is still in the middle, peaks at 1.12 R at U_max = 1.35 W, and beyond 3 R falls as 1 / r
//              (r u constant within 3 %); its volume out through any circle is what the column brings down over its
//              area into a layer some 0.24 R deep
//   life       it comes up over 2 s, holds, and is gone by 12 s; its column widens by 60 % as it runs out
//   felling    over open land (desert, z0 0.001) a burst from a 2 km base at full strength: the cells whose crowns (13 m)
//              feel more than U_crit lie in a ring round the middle, none in the middle, and every one of them falls
//              straight away from it (the starburst that tells a downburst from a whirl's inward-turning damage)
//   divergence the sink the wind stage takes for it is the profile's own divergence, (1 / r) d(r u)/dr, to 1e-3
// node tools/tests/downburst.test.mjs (exits 1 on a failure)
import { BURST, downdraft, downdraftBare, outflowAt, burstEnv, burstR, F_PEAK, heightShare, AT_TEN, wallUp, WALL, zmOf } from '../../src/game/downburst.js';
import { GRANULAR } from '../../src/gpu/wgsl/sim.js';
import { uCrit } from '../../src/game/treeload.js';
import { speedAt, landOf } from '../../src/game/shear.js';
import { WIND } from '../../src/gpu/wgsl/sim.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };
out.W = { bare1k: +downdraftBare(1000).toFixed(2), bare2k: +downdraftBare(2000).toFixed(2), bare3k: +downdraftBare(3000).toFixed(2), capped1k: downdraft(1000), capped3k: downdraft(3000) };
check('downdraft: the bare form 19 m/s from 1 km, 33 from 3 km; held to the observed 25 (Fujita; Wilson et al. 1984, JAWS)', out.W.bare1k > 17 && out.W.bare1k < 21 && out.W.bare3k > 31 && out.W.bare3k < 35 && out.W.capped3k === 25 && out.W.capped1k === downdraftBare(1000), out.W);
out.height = [1, 1.5, 10, 13, 30, 60, 120].map(z => [z, +heightShare(z, 200).toFixed(3)]);
check('height: the outflow peaks at z_m (30 m), weaker under it and over it; a 1.5 m body feels less than a 13 m crown', Math.abs(heightShare(30, 200) - 1) < 1e-9 && heightShare(1.5, 200) < heightShare(13, 200) && heightShare(60, 200) < 1 && heightShare(29, 200) < 1 && heightShare(31, 200) < 1, out.height);
const R = 200, U = BURST.outflow * downdraft(2000);
let best = 0, at = 0; for (let r = 0; r <= 4 * R; r += 0.5) { const u = outflowAt(r, R, U); if (u > best) { best = u; at = r; } }
out.profile = { peakAt: +(at / R).toFixed(3), peak: +best.toFixed(2), U: +U.toFixed(2), middle: outflowAt(0, R, U), ru3: +(3 * R * outflowAt(3 * R, R, U)).toFixed(1), ru6: +(6 * R * outflowAt(6 * R, R, U)).toFixed(1) };
check('profile: still in the middle, peak U_max at 1.12 R', out.profile.middle === 0 && Math.abs(out.profile.peakAt - 1.12) < 0.01 && Math.abs(best - U) < 0.01 * U, out.profile);
check('profile: r u constant beyond 3 R (within 3 %)', Math.abs(out.profile.ru6 / out.profile.ru3 - 1) < 0.03, out.profile);
// the outflow's volume at large r, 2 pi r h u, against the column's pi R2 W: the layer's depth h
out.layerOverR = +((Math.PI * R * R * downdraft(2000)) / (2 * Math.PI * 6 * R * outflowAt(6 * R, R, U)) / R).toFixed(3);
check('profile: the layer that carries it out is 0.2 to 0.3 R deep', out.layerOverR > 0.2 && out.layerOverR < 0.3, out);
out.life = { at1: burstEnv(1), at2: burstEnv(2), at8: +burstEnv(8).toFixed(3), at12: burstEnv(12), at13: burstEnv(13), widen: burstR(100, 12) / 100 };
check('life: up over 2 s, gone by 12 s, 60 % wider', out.life.at1 === 0.5 && out.life.at2 === 1 && out.life.at12 === 0 && out.life.at13 === 0 && Math.abs(out.life.widen - 1.6) < 1e-9, out.life);
{ // the starburst: cells of 3 m over 600 m round a full-strength burst over the desert
  const l = landOf({ id: 'desert' }), crown = heightShare(13, R) * speedAt(13, l.z0, l.d) / speedAt(10, l.z0, l.d), uc = uCrit();   // (the crowns' height: the burst's own shape, and the log law the ground stage adds)
  let fell = 0, middle = 0, worstDeg = 0, rIn = Infinity, rOut = 0;
  for (let i = -100; i <= 100; i++) for (let j = -100; j <= 100; j++) {
    const x = i * 3, z = j * 3, r = Math.hypot(x, z); if (r < 1e-6) continue;
    const u = outflowAt(r, R, U) * crown; if (u <= uc) continue;
    fell++; rIn = Math.min(rIn, r); rOut = Math.max(rOut, r); if (r < 0.4 * R) middle++;
    const dirX = x / r * u, dirZ = z / r * u;                        // (the wind there: straight out, so the fall)
    const ang = Math.abs(Math.atan2(dirX * z - dirZ * x, dirX * x + dirZ * z)) * 180 / Math.PI; worstDeg = Math.max(worstDeg, ang);
  }
  out.felling = { cells: fell, ringFrom: +(rIn / R).toFixed(2), ringTo: +(rOut / R).toFixed(2), inMiddle: middle, worstDegOffRadial: +worstDeg.toFixed(3), crownFactor: +crown.toFixed(3), uCrit: +uc.toFixed(2) };
  check('felling: a ring of felled trees round the middle, none in it, every one falling straight away from it', fell > 50 && middle === 0 && rIn > 0.4 * R && worstDeg < 1e-6, out.felling);
}
{ // the wind stage's sink against the profile's divergence, by differences
  let worst = 0; for (const r of [10, 50, 150, 224, 300, 500]) { const e = 0.01, d = ((r + e) * outflowAt(r + e, R, U) - (r - e) * outflowAt(r - e, R, U)) / (2 * e) / r, sink = 2 * U * Math.exp(-((r / R) ** 2)) / (R * F_PEAK); worst = Math.max(worst, Math.abs(d - sink) / Math.max(Math.abs(d), 1e-9)); }
  out.divErr = +worst.toExponential(2);
  check('divergence: the stage\'s sink is the profile\'s own divergence', worst < 1e-3 && WIND.includes('2.0 * a.w * ' + AT_TEN.toFixed(4) + ' * exp(-x * x) / (max(e.w, 1.0) * ' + F_PEAK.toFixed(6) + ')'), out);
}
{ // (round W11) the dust wall at a spot 1.6 R0 from the middle of a full burst (R0 100 m, H 2 km): the loft as the
  // sand stage works it, risen by the front's head and falling 1.5 m/s once it has passed
  const R0 = 100, U0 = BURST.outflow * downdraft(2000), dt = 1 / 30, top = Math.min(WALL.headZm * zmOf(R0), WALL.top);
  let loft = 0, t30 = null, peak = 0, peakAt = 0, downAt = null;
  for (let t = 0; t < 60; t += dt) {
    const env = burstEnv(t), R = burstR(R0, t), x = 1.6 * R0 / R, u = outflowAt(1.6 * R0, R, U0 * env) * heightShare(10, R);
    const wh = env > 0 ? wallUp(x, u) : 0;
    if (wh > 0) loft = Math.max(loft, Math.min(loft + dt * (wh + 1.5), top)); else loft = Math.max(loft - dt * 1.5, 0);
    loft = Math.max(loft - (wh > 0 ? 1.5 * dt : 0), 0);
    if (t30 === null && loft >= 30) t30 = t; if (loft >= peak) { peak = loft; peakAt = t; } if (peak > 1 && downAt === null && t > peakAt && loft < 1) downAt = t;
  }
  out.wall = { top, peak: +peak.toFixed(1), riseTo30: t30 === null ? null : +t30.toFixed(1), downAfterPeak: downAt === null ? null : +(downAt - peakAt).toFixed(1), fallTheory: +(peak / 1.5).toFixed(1) };
  check('wall: rises to 30 m within 6 s of the burst, comes down at the sand\'s 1.5 m/s once the front has gone', out.wall.riseTo30 !== null && out.wall.riseTo30 < 6 && out.wall.downAfterPeak !== null && Math.abs(out.wall.downAfterPeak - out.wall.fallTheory) < 0.15 * out.wall.fallTheory, out.wall);
  check('wall: the sand stage carries it', GRANULAR.includes('wh > 0.0') && GRANULAR.includes(String(WALL.rise) + ' * burstAt(dd, se.w, sa.w, 10.0)'), {});
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('downburst: all pass');
