// H9: the hero's cloth and hair in the real air (game/clothair.js), on the traveller standing as the game draws it.
// (a) a lock of hair in a steady 5 m/s side wind settles at atan(D / W), D = 0.5 rho Cd A v^2, W = m g
// (b) a gust along the casting arm's side lifts its sleeve
// (c) still air and a still body: every node exactly where the mesh has it (< 1e-9), at 30 and 60 fps
// (d) nothing not finite through a 40 m/s gust, a jump of 500 m and dt 0.1
// (e) the step's time (desktop CI), logged; the budget on the phone is 0.25 ms
// (f) a 10 m/s side wind: the hem on the windward side is held by the legs, the lee side blows out (offsets reported)
// node tools/tests/clothair.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, PALETTE_OFFSET, AIR_OFFSET } from '../../src/game/traveller.js';
import { AirCloth, NODES, AIR } from '../../src/game/clothair.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
// the traveller standing still (its own cloth off: these drive the cloth by hand)
function standing() {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  m.airCloth.on = false;
  const pl = { x: 100, y: 5, z: 200, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1 };
  for (let i = 0; i < 40; i++) m.step(1 / 30, pl, fu, w, { yaw: 0, pitch: 0 }, u);
  return { m, u, j: m.joints };
}
const still = { wx: 0, wz: 0, w: 0, pullX: 0, pullY: 0, pullZ: 0, gravity: 1 };
const run = (c, S, air, n, dt, fire = null, side = -1) => { for (let i = 0; i < n; i++) c.step(dt, S.u, PALETTE_OFFSET, S.j, air, fire, side, AIR_OFFSET); };
const S = standing(), rows = { push: r => console.log(r), join: () => "" };
const iOf = (kind, k = 0) => NODES.findIndex((d, i) => d.kind === kind && NODES.slice(0, i).filter(e => e.kind === kind).length === k);

// (c) still air, still body: exactly at rest
for (const fps of [30, 60]) {
  const c = new AirCloth(); run(c, S, still, 3 * fps, 1 / fps);
  let most = 0; for (let i = 0; i < c.off.length; i++) most = Math.max(most, Math.abs(c.off[i]));
  rows.push(`(c) still air at ${fps} fps: every node ${most.toExponential(1)} m off its rest place`);
  assert.ok(most < 1e-9, 'still air moves the cloth ' + most);
}
// (a) a lock of hair in a 5 m/s side wind: the angle between its rest hang and where it settles
{
  const c = new AirCloth(), i = iOf(0, 0), d = NODES[i];
  run(c, S, { ...still, wx: 5 }, 300, 1 / 60);
  const o = 3 * i, ax = c.A1[o], ay = c.A1[o + 1], az = c.A1[o + 2];
  const r = [c.T1[o] - ax, c.T1[o + 1] - ay, c.T1[o + 2] - az], q = [c.x[o] - ax, c.x[o + 1] - ay, c.x[o + 2] - az];
  const ang = Math.acos((r[0] * q[0] + r[1] * q[1] + r[2] * q[2]) / Math.hypot(...r) / Math.hypot(...q)) * 180 / Math.PI;
  const D = .5 * AIR.rho * d.Cd * d.A * 25, W = d.m * AIR.g, want = Math.atan(D / W) * 180 / Math.PI;
  rows.push(`(a) hair in 5 m/s side wind: ${ang.toFixed(1)} deg from its rest hang; drag ${D.toFixed(3)} N against weight ${W.toFixed(3)} N predict ${want.toFixed(1)} deg`);
  assert.ok(Math.abs(ang - want) < 2, 'the lock hangs at ' + ang.toFixed(1) + ' deg, not ' + want.toFixed(1));
}
// (b) a 10 m/s gust along the right arm's side (+x out from it) lifts the right sleeve
{
  const c = new AirCloth(), i = iOf(2, 1); run(c, S, { ...still, wx: 10 }, 120, 1 / 30);
  const lift = c.off[3 * i + 1];
  rows.push(`(b) a 10 m/s gust lifts the right sleeve ${(lift * 100).toFixed(1)} cm, out ${(c.off[3 * i] * 100).toFixed(1)} cm`);
  assert.ok(lift > .02, 'the sleeve rises ' + lift);
}
// (f) a 10 m/s side wind from the left (+x): the windward (left, -x) panels against the legs, the lee (+x) out
{
  const c = new AirCloth(); run(c, S, { ...still, wx: 10 }, 120, 1 / 30);
  const out = []; for (let k = 0; k < 6; k++) { const i = iOf(1, k), o = 3 * i; out.push(`${(k * 60)}deg x ${(c.off[o] * 100).toFixed(1)} y ${(c.off[o + 1] * 100).toFixed(1)} cm`); }
  rows.push('(f) the hem in a 10 m/s side wind (panel azimuth from the back, +x to the right): ' + out.join('; '));
  const lee = iOf(1, 2), wind = iOf(1, 4);   // (120 degrees: right side, lee of a wind blowing to +x? the wind blows toward +x: lee is +x)
  assert.ok(c.off[3 * lee] > c.off[3 * wind] + .02, 'the lee side blows out further than the windward side');
}
// (g) a Wind cast's own gust at the casting palm (outBuf[18]): the casting (right) sleeve rises more than in the
// prevailing wind alone; the other sleeve no differently
{
  const j = S.j, u = S.u, palm = { x: u[0] + j[69], y: u[1] + j[70], z: u[2] + j[71] };
  const base = { ...still, wx: 2 }, gust = { ...base, palm: 1, palmX: palm.x, palmY: palm.y, palmZ: palm.z, palmWx: 18, palmWz: 0, palmW: 1 };
  const a = new AirCloth(), b = new AirCloth(); run(a, S, base, 120, 1 / 30, null, 1); run(b, S, gust, 120, 1 / 30, null, 1);
  const R = 3 * iOf(2, 1), L = 3 * iOf(2, 0), up = c => c.off[R + 1], left = c => Math.hypot(c.off[L], c.off[L + 1], c.off[L + 2]);
  rows.push(`(g) the right sleeve casting Wind (18 m/s at the palm) rises ${(up(b) * 100).toFixed(1)} cm, in the prevailing 2 m/s alone ${(up(a) * 100).toFixed(1)} cm; the left sleeve ${(left(b) * 100).toFixed(2)} against ${(left(a) * 100).toFixed(2)} cm`);
  assert.ok(up(b) > up(a) + .005, 'the cast lifts its sleeve no more than the wind');
  assert.ok(Math.abs(left(b) - left(a)) < 1e-9, 'the other sleeve moves with the cast');
}
// (d) not finite never: a 40 m/s gust, a jump of 500 m, dt 0.1
{
  const c = new AirCloth(); run(c, S, { ...still, wx: 40, wz: -30, w: 12 }, 60, 1 / 30);
  S.u[0] += 500; run(c, S, { ...still, wx: -40 }, 5, .1); S.u[0] -= 500;
  run(c, S, { ...still, wx: 40, pullY: 30, gravity: 0 }, 30, 1 / 60, { x: S.u[0] + .3, y: S.u[1] + 1.2, z: S.u[2], r: 3 }, 1);
  for (let i = 0; i < c.x.length; i++) assert.ok(Number.isFinite(c.x[i]) && Number.isFinite(c.v[i]) && Number.isFinite(c.off[i]), 'not finite');
  rows.push('(d) a 40 m/s gust, a 500 m jump, dt 0.1, no gravity with a held fireball: all finite');
}
// (e) time a step (60 fps substeps, a wind)
{
  const c = new AirCloth(), air = { ...still, wx: 6, w: 1 }; run(c, S, air, 2000, 1 / 30);
  const t0 = process.hrtime.bigint(); run(c, S, air, 5000, 1 / 30); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 5000;
  rows.push(`(e) a step at 30 fps (4 substeps, ${NODES.length} nodes): ${(ms * 1000).toFixed(1)} us here`);
  assert.ok(ms < .25, 'a step takes ' + ms + ' ms');
}

console.log('clothair: all passed');
