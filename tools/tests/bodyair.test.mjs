// H10: the body feels the air (game/bodyair.js), through the real Player (game/player.js) and the traveller's pose.
//  - the hero's heights from its own skeleton (printed)
//  - a steady lean against tan th = F HP / (m g HC) at 10, 20, 25 m/s, frontal and side-on (within 0.5 deg)
//  - the pace against the air: walk and run in head- and tailwinds, against the power balance
//  - a gust 0 -> 15 m/s in 0.3 s takes one recovery step, to the extrapolated centre of mass (within 5 cm); a 5 s ramp
//    to 15 m/s none
//  - on ice a 15 m/s wind slides the body within a second; on dry grass no slide below 30 m/s
//  - in the air the horizontal drag is F / m
//  - still air: the pose exactly as without (pose-identity's own script is run by pose-identity.test)
//  - finite at 30 and 60 fps through 60 m/s, a jump of 500 m and dt 0.1; no garbage a frame
// node tools/tests/bodyair.test.mjs   (it runs itself again with --expose-gc and a 64 MB young generation)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import v8 from 'node:v8';
if (!process.execArgv.includes('--max-semi-space-size=64')) {
  try { execFileSync(process.execPath, ['--expose-gc', '--min-semi-space-size=64', '--max-semi-space-size=64', new URL(import.meta.url).pathname], { stdio: 'inherit' }); }
  catch { process.exit(1); }
  process.exit(0);
}
const { gunzipSync } = await import('node:zlib');
const { TravellerMotion, TRAVELLER_FLOATS } = await import('../../src/game/traveller.js');
const { BodyAir, BODY_AIR, footMu } = await import('../../src/game/bodyair.js');
const { Player, WALK, RUN } = await import('../../src/game/player.js');

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const M0 = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
const hip = M0.bind[1], head = M0.bind[19 * 3 + 1];
const body = () => { const b = new BodyAir(); b.setBody(hip, head); return b; };
const B = body();
console.log(`the hero: hips ${hip.toFixed(3)} m (the centre of mass), head top ${head.toFixed(3)} m, the air's centre of pressure ${B.HP.toFixed(3)} m, ${BODY_AIR.m} kg`);
const { rho, m, g } = BODY_AIR;
// a player standing at the origin facing -z (yaw 0), on flat ground
function around(b, wx, wz, ice = 0) {
  return { solid: 0, water: 0, ice, windX: wx, windZ: wz, gravity: 1, pullX: 0, pullY: 0, pullZ: 0, slopeX: 0, slopeZ: 0, flowX: 0, flowZ: 0, shockX: 0, shockZ: 0, snow: 0, sand: 0, body: b };
}
const idle = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, flyPressed: false, descend: false };
function frames(P, b, A, n, dt, input = idle, ice = 0, wet = 0) { for (let i = 0; i < n; i++) { b.step(dt, P, { wx: A.windX, wz: A.windZ }, ice, wet); P.update(dt, input, 0, A, 0); } }
const fresh = () => { const P = new Player(); P.x = 0; P.y = 0; P.z = 0; P.yaw = 0; P.onGround = true; P.vx = P.vz = P.vy = 0; return P; };

// steady lean, frontal (a wind into the face: from -z, blowing +z) and side-on (from the right, blowing -x)
for (const [name, dir, cda, axis] of [['frontal', [0, 1], BODY_AIR.cdaFront, 0], ['side-on', [-1, 0], BODY_AIR.cdaSide, 1]]) {
  const row = [];
  for (const U of [10, 20, 25]) {
    const b = body(), P = fresh(), A = around(b, dir[0] * U, dir[1] * U);
    frames(P, b, A, 600, 1 / 60);
    const F = .5 * rho * cda * U * U, want = Math.atan(F * b.HP / (m * g * b.HC)) * 180 / Math.PI, got = Math.abs(b.lean[axis]) * 180 / Math.PI;
    row.push(`${U} m/s ${got.toFixed(2)} deg (predicted ${want.toFixed(2)}, ${F.toFixed(0)} N)`);
    assert.ok(Math.abs(got - want) < .5, name + ' at ' + U + ' m/s leans ' + got.toFixed(2) + ', not ' + want.toFixed(2));
  }
  console.log('steady lean, ' + name + ': ' + row.join('; '));
}
// the pace: walking (stick at the walk) and running, head- and tailwind
{
  const rows = [];
  for (const [gait, mag] of [['walk', .55], ['run', .93]]) for (const U of [-10, 0, 10, 20]) {
    const b = body(), P = fresh(), A = around(b, 0, 0);    // (moving -z, forward: a wind blowing +z is a headwind U)
    // (the wind brought up over 5 s, as weather does: a sudden one staggers, see below), then 4 s at it
    for (let i = 0; i < 150; i++) { A.windZ = U * i / 150; frames(P, b, A, 1, 1 / 30, { ...idle, moveY: mag }); }
    frames(P, b, A, 120, 1 / 30, { ...idle, moveY: mag });
    const v0 = gait === 'walk' ? WALK : RUN, F0 = gait === 'walk' ? BODY_AIR.F0.walk : BODY_AIR.F0.run;
    // the power balance solved here by bisection, the way the module does with Newton
    let lo = 0, hi = v0 * BODY_AIR.tailMost; for (let i = 0; i < 60; i++) { const v = (lo + hi) / 2, a = v + U, gv = F0 * v + .5 * rho * BODY_AIR.cdaFront * a * Math.abs(a) * v - F0 * v0; if (gv > 0) hi = v; else lo = v; }
    const want = Math.min((lo + hi) / 2, v0 * BODY_AIR.tailMost), got = -P.vz;
    rows.push(`${gait} ${U >= 0 ? 'headwind' : 'tailwind'} ${Math.abs(U)}: ${got.toFixed(2)} m/s (balance ${want.toFixed(2)})`);
    assert.ok(Math.abs(got - want) < .05 + .02 * want, gait + ' at ' + U + ' goes ' + got.toFixed(2) + ', not ' + want.toFixed(2));
  }
  console.log('the pace: ' + rows.join('; '));
}
// a gust: 0 -> 15 m/s into the face in 0.3 s; a 5 s ramp to 15
{
  const run = (rise) => { const b = body(), P = fresh(), A = around(b, 0, 0); let first = null, x0 = 0;
    for (let i = 0; i < 360; i++) { const t = i / 60; A.windZ = 15 * Math.min(1, t / rise); const s = b.steps;
      // (the extrapolated centre of mass when the step is taken: from the state just before)
      const HC = b.HC, w0 = Math.sqrt(g / HC), e = HC * (Math.sin(b.th[0]) - Math.sin(b.ref[0])), xc = e + HC * b.om[0] * Math.cos(b.th[0]) / w0;
      b.step(1 / 60, P, { wx: A.windX, wz: A.windZ }, 0, 0); P.update(1 / 60, idle, 0, A, 0);
      if (b.steps > s && !first) { first = { t, L: b.lastStep[1], axis: b.lastStep[0] }; x0 = xc; } }
    return { b, first, x0 }; };
  const gust = run(.3), ramp = run(5);
  console.log(`a gust to 15 m/s in 0.3 s: ${gust.b.steps} step(s)` + (gust.first ? `, the first at ${gust.first.t.toFixed(2)} s, ${(gust.first.L * 100).toFixed(1)} cm ${gust.first.axis ? 'sideways' : 'back'} (the extrapolated centre of mass ${(gust.x0 * 100).toFixed(1)} cm)` : '') + `; a 5 s ramp: ${ramp.b.steps}`);
  assert.ok(gust.b.steps >= 1, 'a sudden gust takes no step');
  assert.ok(Math.abs(gust.first.L - gust.x0) < .05, 'the step lands ' + gust.first.L + ' for an extrapolated centre of mass at ' + gust.x0);
  assert.ok(ramp.b.steps === 0, 'a slow ramp takes ' + ramp.b.steps + ' steps');
}
// the feet: ice at 15 m/s; dry grass up to 30
{
  // (a wind into the face: 94 N frontal at 15 m/s against the ice's 48 N; side-on it is 40 N and holds)
  const slideAfter = (U, ice) => { const b = body(), P = fresh(), A = around(b, 0, U, ice); let t = -1;
    for (let i = 0; i < 120; i++) { b.step(1 / 60, P, { wx: 0, wz: U }, ice, 0); P.update(1 / 60, idle, 0, A, 0); if (t < 0 && b.slide[1] > 0 && P.vz > .05) t = i / 60; } return { t, v: P.vz, steps: b.steps }; };
  const ice = slideAfter(15, 1); console.log(`on ice in 15 m/s into the face: sliding at ${ice.t.toFixed(2)} s, ${ice.v.toFixed(2)} m/s after 2 s (mu ${footMu(1, 0)})`);
  assert.ok(ice.t >= 0 && ice.t <= 1, 'ice does not slide within a second');
  for (const U of [10, 20, 29]) { const b = body(); b._load(U, 0, 0, 0, 0); const F = Math.hypot(b.Fw[0], b.Fw[1]); assert.ok(F < footMu(0, 0) * m * g, 'dry grass slides at ' + U); }
  console.log(`dry grass: the load at 29 m/s side-on ${(.5 * rho * BODY_AIR.cdaSide * 841).toFixed(0)} N, frontal ${(.5 * rho * BODY_AIR.cdaFront * 841).toFixed(0)} N, against the feet's ${(footMu(0, 0) * m * g).toFixed(0)} N: no slide`);
}
// in the air: the horizontal drag is F / m
{
  const b = body(), P = fresh(); P.onGround = false; P.y = 50; const A = around(b, 10, 0); A.solid = -100;
  b.step(1 / 60, P, { wx: 10, wz: 0 }, 0, 0); const v0 = P.vx; P.update(1 / 60, idle, 0, A, 0);
  const a = (P.vx - v0) * 60, want = .5 * rho * b.cda * 100 / m;
  console.log(`in the air in 10 m/s: ${a.toFixed(3)} m/s^2 (F / m ${want.toFixed(3)}; before H10 ${(0.06 * 100).toFixed(1)})`);
  assert.ok(Math.abs(a - want) < .01, 'airborne drag ' + a);
}
// still air: nothing at all
{
  const b = body(), P = fresh(), A = around(b, 0, 0); frames(P, b, A, 120, 1 / 30);
  assert.ok(b.lean[0] === 0 && b.lean[1] === 0 && b.steps === 0 && P.vx === 0 && P.vz === 0, 'still air moves the body');
  console.log('still air: no lean, no step, no slide');
}
// finite, at 30 and 60 fps, through 60 m/s, a jump of 500 m, dt 0.1
for (const fps of [30, 60]) {
  const b = body(), P = fresh(), A = around(b, 60, -40); frames(P, b, A, 3 * fps, 1 / fps);
  P.x += 500; b.reset(); frames(P, b, A, 5, .1);
  for (const v of [...b.th, ...b.om, ...b.lean, P.x, P.z, P.vx, P.vz]) assert.ok(Number.isFinite(v), 'not finite at ' + fps);
}
console.log('60 m/s, a 500 m jump, dt 0.1: finite at 30 and 60 fps');
// no garbage a frame: the body's step in a gusting wind
{
  const b = body(), P = fresh(), A = around(b, 0, 0), W = { wx: 0, wz: 0 };
  const go = (from, n) => { for (let i = from; i < from + n; i++) { W.wx = 8 + 6 * Math.sin(i * .05); W.wz = 4 * Math.cos(i * .031); b.step(1 / 30, P, W, 0, .2); b.top(4.8, 0, -1, W.wx, W.wz); } };
  go(0, 60000);
  const young = () => v8.getHeapSpaceStatistics().find(x => x.space_name === 'new_space').space_used_size;
  let least = Infinity; for (let k = 0; k < 3; k++) { gc(); const h0 = young(); go(60000 + k * 20000, 20000); least = Math.min(least, (young() - h0) / 20000); }
  console.log(`garbage: ${least.toFixed(2)} bytes a frame`);
  assert.ok(least <= 4, 'the body makes ' + least + ' bytes a frame');
  const t0 = process.hrtime.bigint(); go(200000, 20000); console.log(`a frame's body: ${(Number(process.hrtime.bigint() - t0) / 1e3 / 20000).toFixed(2)} us here`);
}
console.log('bodyair: all passed');
