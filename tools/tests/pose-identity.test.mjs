// The pose, frame for frame (the lead, before the garbage restructure of Cast.step and poseOf): a fixed script, idle,
// every power held and let go, the sword drawn and two cuts, at 30 and at 60 fps, through TravellerMotion with its Cast
// and Hands. Every joint's turn (global quaternions), every hand's shape (Hands.now) and each cast arm's place and turn
// are recorded per frame; a refactor must reproduce them to within 1e-9.
//   node tools/tests/pose-identity.test.mjs            compare with the fixture
//   node tools/tests/pose-identity.test.mjs --record   write the fixture from the code as it is (only before a refactor)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS } from '../../src/game/traveller.js';
import { figTip } from '../../src/gpu/figure.js';

const FIXTURE = new URL('./fixtures/pose-identity.f64.gz', import.meta.url);
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const out = [];
for (const fps of [30, 60]) {
  const K = fps / 30, dt = 1 / fps;
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: .3, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), palm = new Float32Array(11), clock = [0];
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castLetGoAbility: '', castAbility: '', castThrown: 0, castAim: new Float64Array([4, 0, -12]), castDir: new Float64Array(3) };
  const cam = { yaw: .3, pitch: 0 };
  const record = () => {
    const g = m.global; for (let i = 0; i < g.length; i++) out.push(g[i]);
    for (const s of [0, 1]) { const h = m.hands.now[s]; for (let i = 0; i < h.length; i++) out.push(h[i]); }
    for (const s of [0, 1]) { const a = m.cast.arm[s]; for (let i = 0; i < 3; i++) out.push(a.p[i]); for (let i = 0; i < 4; i++) out.push(a.q[i]); out.push(a.w); }
  };
  const step = () => {
    let att = false;
    if (fu[8] > 0) { fu[0] = pl.x; fu[1] = pl.y; fu[2] = pl.z; fu[3] = pl.yaw; att = figTip(fu, clock, palm, null); }
    m.blade = att ? palm.subarray(6, 9) : null;
    m.step(dt, pl, fu, w, cam, u, att ? palm : null); record();
  };
  for (let i = 0; i < 15 * K; i++) step();                         // idle
  for (let kind = 0; kind < 10; kind++) {                          // every power held, then let go
    w.castAim[0] = kind % 3 === 0 ? 4 : kind % 3 === 1 ? -9 : 10; w.castThrown = 0;
    w.castKind = kind; for (let i = 0; i < 24 * K; i++) { w.castCharge = Math.min(1, i / (20 * K)); step(); }
    w.castKind = -1; w.castLetGo = kind; w.castThrown = kind === 1 ? 4000 : 0; step(); w.castLetGo = -1; w.castThrown = 0;
    for (let i = 0; i < 24 * K; i++) step();
  }
  for (let i = 0; i < 12 * K; i++) { fu[8] = Math.min(1, i / (6 * K)); fu[10] = 0; step(); }   // the sword drawn
  for (const kind of [1, 2]) { fu[10] = kind; for (let i = 0; i < 18 * K; i++) { fu[9] = i / (18 * K); step(); } }   // two cuts
  fu[10] = 0; fu[9] = 0; for (let i = 0; i < 12 * K; i++) { fu[8] = Math.max(0, 1 - i / (6 * K)); step(); }
}
const now = new Float64Array(out);
if (process.argv.includes('--record')) {
  writeFileSync(FIXTURE, gzipSync(Buffer.from(now.buffer), { level: 9 }));
  console.log('pose-identity: recorded ' + now.length + ' values');
} else {
  const was = new Float64Array(new Uint8Array(gunzipSync(readFileSync(FIXTURE))).buffer);
  assert.equal(now.length, was.length, 'the script records ' + now.length + ' values, the fixture ' + was.length);
  let most = 0, at = -1; for (let i = 0; i < now.length; i++) { const d = Math.abs(now[i] - was[i]); if (!(d <= most)) { most = d; at = i; } }
  console.log('pose-identity: ' + now.length + ' values, the most any differs ' + most);
  assert.ok(most < 1e-9, 'the pose differs by ' + most + ' at value ' + at);
  console.log('pose-identity: all passed');
}
