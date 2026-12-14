// Things carried by the air (physics round W2, game/drag.js): the drag step against the analytic solutions.
//   still air   a ball let go at v0 through still air: v = v0 / (1 + k v0 t), x = ln(1 + k v0 t) / k, at 30 and at
//               60 steps a second (the step is exact along a line: both agree with it to rounding)
//   crosswind   a ball flying at V0 along x through a crosswind u (no gravity): its way sideways through the air
//               dies as its way along does, u - vz = u / (1 + k V0 t), so it drifts z = u (t - ln(1 + k V0 t) / (k V0))
//               (exact for u << V0; here u = V0 / 25, within 3 %)
//   aim         aimThrow's throw lands on the mark through still air, stepped as the game steps it
//   fireball    a 1 m fireball (FIREBALL's rho and cd) thrown 100 m across a 12 m/s crosswind drifts 3 to 10 m
// node tools/tests/drag.test.mjs (exits 1 on a failure)
import { dragStep, ballK, aimThrow, landsAt } from '../../src/game/drag.js';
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
{ // (review of W2) no throw faster than its cap for any mark in the reach: along the level 0 to 2500 m, 1000 m below
  // to 2500 m above, a ball of 0.8 to 3.2 m, as Powers._loose times and caps it
  let worst = 0, over = 0, nan = 0;
  for (const r of [0.8, 1.6, 3.2]) for (let d = 0; d <= 2500; d += 50) for (let dy = -1000; dy <= 2500; dy += 100) {
    const T3 = Math.min(FIREBALL.flight[0] + Math.hypot(d, dy) / FIREBALL.flight[1], FIREBALL.life * 0.9);
    const most = dy < 0 ? FIREBALL.fastest : Math.min(1.5 * Math.hypot(d / T3, dy / T3 + 4.9 * T3), FIREBALL.fastest);
    const [va, vu] = aimThrow(d, dy, T3, ballK(r, FIREBALL.rho, FIREBALL.cd), 9.8, 1 / 30, most, FIREBALL.life * 0.9), sp = Math.hypot(va, vu);
    if (!Number.isFinite(sp)) nan++; worst = Math.max(worst, sp); if (sp > most + 1e-6) over++;
  }
  out.reach = { fastest: +worst.toFixed(1), overCap: over, nan };
  check('reach: no throw over its cap (FIREBALL.fastest at most), none not a number', over === 0 && nan === 0 && worst <= FIREBALL.fastest + 1e-6, out.reach);
}
{ // (review of W6-W8) no cliff: along the level and to marks 60 m up and 60 m down, a 1.6 m ball, as Powers._loose
  // aims and caps it, comes down no nearer for a further mark (within a metre), and a 185 m mark is reached
  const r = 1.6, k = ballK(r, FIREBALL.rho, FIREBALL.cd), rows = {}; let bad = 0;
  for (const dy of [0, 60, -60]) {
    let prev = -Infinity; const row = [];
    for (let d = 10; d <= 400; d += 5) {
      const T3 = Math.min(FIREBALL.flight[0] + Math.hypot(d, dy) / FIREBALL.flight[1], FIREBALL.life * 0.9);
      const most = dy < 0 ? FIREBALL.fastest : Math.min(1.5 * Math.hypot(d / T3, dy / T3 + 4.9 * T3), FIREBALL.fastest);
      const [va, vu] = aimThrow(d, dy, T3, k, 9.8, 1 / 30, most, FIREBALL.life * 0.9), x = landsAt(va, vu, dy, k, 9.8, 1 / 30, FIREBALL.life);
      if (x < prev - 1) bad++; prev = Math.max(prev, x); if (d % 25 === 10) row.push([d, Math.round(x)]);
    }
    rows[dy] = row;
  }
  out.monotone = { notMonotone: bad, rows };
  const at185 = out.monotone.rows[0].find(q => q[0] === 185);
  check('landing distance never falls as the mark goes further, and a level 185 m mark is reached (within 2 m)', bad === 0 && at185 && Math.abs(at185[1] - 185) <= 2, out.monotone);
}
console.log(JSON.stringify(out));
if (fails.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
console.log('drag: all pass');
