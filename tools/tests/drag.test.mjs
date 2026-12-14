// Things carried by the air (physics round W2, game/drag.js): the drag step against the analytic solutions.
//   still air   a ball let go at v0 through still air: v = v0 / (1 + k v0 t), x = ln(1 + k v0 t) / k, at 30 and at
//               60 steps a second (the step is exact along a line: both agree with it to rounding)
//   crosswind   a ball flying at V0 along x through a crosswind u (no gravity): its way sideways through the air
//               dies as its way along does, u - vz = u / (1 + k V0 t), so it drifts z = u (t - ln(1 + k V0 t) / (k V0))
//               (exact for u << V0; here u = V0 / 25, within 3 %)
//   aim         aimThrow's throw lands on the mark through still air, stepped as the game steps it
//   fireball    a 1 m fireball (FIREBALL's rho and cd) thrown 100 m across a 12 m/s crosswind drifts 3 to 10 m
// node tools/tests/drag.test.mjs (exits 1 on a failure)
import { dragStep, ballK, aimThrow } from '../../src/game/drag.js';
import { FIREBALL } from '../../src/game/powers.js';
const fails = [], out = {};
const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); if (!ok) fails.push(name); };

{ const k = 0.004, v0 = 60, T = 3, res = {};
  for (const hz of [30, 60]) { const v = [v0, 0, 0], u = [0, 0, 0]; let x = 0; for (let i = 0; i < T * hz; i++) { dragStep(v, u, k, 1 / hz); x += v[0] / hz; } res[hz] = { v: v[0], x }; }
  const vA = v0 / (1 + k * v0 * T), xA = Math.log(1 + k * v0 * T) / k;
  out.still = { res, vA, xA };
  check('still air: speed as the analytic at 30 and 60 Hz', Math.abs(res[30].v - vA) < 1e-9 * vA && Math.abs(res[60].v - vA) < 1e-9 * vA, out.still);
  // (the distance is summed over steps, so it differs from the integral by the step's own rule: under 1 %)
  check('still air: distance within 1 % at both rates', Math.abs(res[30].x - xA) < 0.01 * xA && Math.abs(res[60].x - xA) < 0.01 * xA, out.still);
}
{ const k = 0.004, V0 = 50, uc = 2, T = 2.5, hz = 120, v = [V0, 0, 0], u = [0, 0, uc]; let z = 0;
  for (let i = 0; i < T * hz; i++) { dragStep(v, u, k, 1 / hz); z += v[2] / hz; }
  const zA = uc * (T - Math.log(1 + k * V0 * T) / (k * V0));
  out.cross = { z, zA };
  check('crosswind: drift as the analytic, within 3 %', Math.abs(z - zA) < 0.03 * zA, out.cross);
}
{ const k = ballK(1, FIREBALL.rho, FIREBALL.cd), d = 100, h = -1.5, T = FIREBALL.flight[0] + d / FIREBALL.flight[1];
  const [va, vu] = aimThrow(d, h, T, k);
  const fly = hz => { const v = [va, vu, 0], u = [0, 0, 0]; let x = 0, y = 0; for (let i = 0; i < Math.round(T * hz); i++) { v[1] -= 9.8 / hz; dragStep(v, u, k, 1 / hz); x += v[0] / hz; y += v[1] / hz; } return [x, y]; };
  const a30 = fly(30), a60 = fly(60);
  out.aim = { k, va, vu, a30, a60, noDrag: d / T };
  check('aim: lands on the mark at 30 Hz (within 5 cm)', Math.hypot(a30[0] - d, a30[1] - h) < 0.05, out.aim);
  check('aim: and within 1.5 m at 60 Hz', Math.hypot(a60[0] - d, a60[1] - h) < 1.5, out.aim);
  check('aim: it leaves the hand faster than without drag', va > d / T, out.aim);
  // the same throw across a 12 m/s crosswind
  const v = [va, vu, 0], u = [0, 0, 12]; let x = 0, y = 0, z = 0;
  for (let i = 0; i < Math.round(T * 30); i++) { v[1] -= 9.8 / 30; dragStep(v, u, k, 1 / 30); x += v[0] / 30; y += v[1] / 30; z += v[2] / 30; }
  out.fireball = { drift: z, along: x };
  check('fireball: a 1 m ball thrown 100 m across 12 m/s drifts 3 to 10 m', z > 3 && z < 10, out.fireball);
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('drag: all pass');
