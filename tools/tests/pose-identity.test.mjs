// The pose, frame for frame (the lead, before the garbage restructure, and widened after the review of aae9ffa): a
// fixed script through TravellerMotion with its Cast and Hands. Every joint's turn (global quaternions, float32 as
// they are kept), every hand's shape (Hands.now, float32) and each cast arm's place, turn and weight (float64) are
// recorded per frame; a refactor must reproduce them to within 1e-9.
// The script, at 30 fps (and the base powers again at 60): idle; every power and ability at three aims, held (slid
// and sent where it is sent), let go with the cursor moving on; taps; the forms (Gravity's fields, Water's Surge,
// Time's Rewind / Slow / Fast, Storm's Chain); the water ball held and let go; a storm's strikes; the sword drawn,
// kinds 1-10 in realms I and II, put away; a hard landing; a run into a crouching cast; flight.
//   node tools/tests/pose-identity.test.mjs            compare with the fixture
//   node tools/tests/pose-identity.test.mjs --record   write the fixture from the code as it is (only before a change)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS } from '../../src/game/traveller.js';
import { figTip } from '../../src/gpu/figure.js';
import { ABILITIES } from '../../src/game/powers.js';

const FIXTURE = new URL('./fixtures/pose-identity.v2.gz', import.meta.url);
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const f32 = [], f64 = [], marks = [];
function script(fps, full) {
  const K = fps / 30, dt = 1 / fps;
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: .3, speed: 0, stride: 0, onGround: true, flying: false, flyBlend: 0, vy: 0, airSpeed: 0, landed: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), palm = new Float32Array(11), clock = [0];
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castLetGoAbility: '', castLetGoTap: false, castAbility: '', castForm: '', castSent: false,
    castBall: false, castStrike: false, castStrikeAt: new Float64Array(3), castThrown: 0, castAim: new Float64Array([4, 0, -12]), castDir: new Float64Array(3) };
  const cam = { yaw: .3, pitch: 0 };
  const record = () => {
    const g = m.global; for (let i = 0; i < g.length; i++) f32.push(g[i]);
    for (const s of [0, 1]) { const h = m.hands.now[s]; for (let i = 0; i < h.length; i++) f32.push(h[i]); }
    for (const s of [0, 1]) { const a = m.cast.arm[s]; for (let i = 0; i < 3; i++) f64.push(a.p[i]); for (let i = 0; i < 4; i++) f64.push(a.q[i]); f64.push(a.w); }
  };
  const step = () => {
    let att = false;
    if (fu[8] > 0) { fu[0] = pl.x; fu[1] = pl.y; fu[2] = pl.z; fu[3] = pl.yaw; att = figTip(fu, clock, palm, null); }
    m.blade = att ? palm.subarray(6, 9) : null;
    pl.stride += pl.speed * dt; fu[7] = pl.flyBlend;
    m.step(dt, pl, fu, w, cam, u, att ? palm : null); record();
  };
  const n = k => Math.round(k * K);
  const mark = label => marks.push(fps + ' ' + label + ' @' + f32.length);
  const clear = () => { w.castKind = -1; w.castTap = -1; w.castLetGo = -1; w.castLetGoTap = false; w.castSent = false; w.castBall = false; w.castStrike = false; w.castThrown = 0; w.castForm = ''; w.castAbility = ''; w.castDir.fill(0); };
  const AIMS = [[4, 0, -12], [-9, 0, -1], [10, 2, 3]];
  // a cast: held `hold` frames (charging), slid and sent (if `send`), let go, followed with the cursor moving on
  const cast = (kind, ab, aim, { form = '', send = false, ball = false, strike = false, hold = 10, after = 10 } = {}) => {
    clear(); w.castAim.set(aim); w.castKind = kind; w.castAbility = ab; w.castForm = form; w.castBall = ball;
    for (let i = 0; i < n(hold); i++) { w.castCharge = Math.min(1, i / n(hold)); if (strike && i === n(4)) { w.castStrike = true; w.castStrikeAt.set([aim[0] + 1, 0, aim[2] - 2]); } else w.castStrike = false; step(); }
    if (send) { w.castSent = true; w.castDir[0] = .5; w.castDir[1] = -.8; w.castDir[2] = .7; for (let i = 0; i < n(6); i++) step(); }
    w.castKind = -1; w.castSent = false; w.castLetGo = kind; w.castLetGoAbility = ab; w.castThrown = kind === 1 ? 4000 : 0; step(); w.castLetGo = -1; w.castThrown = 0;
    for (let i = 0; i < n(after); i++) { w.castAim[0] += .3; w.castAim[2] += .2; step(); }
  };
  mark('idle'); for (let i = 0; i < n(15); i++) step();
  for (let kind = 0; kind < 10; kind++) for (const a of ABILITIES[kind]) for (const aim of (full ? AIMS : [AIMS[kind % 3]])) {
    if (!full && a.key) continue;
    mark('cast ' + kind + ' ' + a.key + ' ' + aim); cast(kind, a.key, aim, { send: a.on === 'send' });
  }
  if (full) {
    mark('forms');
    for (const [kind, ab, form] of [[3, 'fields', 'Field: heavy'], [3, 'fields', 'Field: crushing'], [3, 'fields', 'Field: weightless'], [2, '', 'Surge'], [8, '', 'Rewind'], [8, '', 'Slow'], [8, '', 'Fast'], [5, '', 'Chain lightning']]) cast(kind, ab, AIMS[0], { form });
    mark('ball'); cast(3, '', AIMS[0], { ball: true });
    mark('strikes'); cast(5, '', AIMS[1], { strike: true, hold: 14 });
    mark('taps'); for (let kind = 0; kind < 10; kind++) { clear(); w.castTap = kind; w.castLetGo = kind; w.castLetGoTap = true; step(); w.castTap = -1; w.castLetGo = -1; w.castLetGoTap = false; for (let i = 0; i < n(10); i++) step(); }
    clear();
    mark('sword'); for (const realm of [1, 2]) { fu[11] = realm; for (let i = 0; i < n(6); i++) { fu[8] = Math.min(1, i / n(4)); fu[10] = 0; step(); }
      for (let kind = 1; kind <= 10; kind++) { fu[10] = kind; for (let i = 0; i < n(10); i++) { fu[9] = i / n(10); step(); } }
      fu[10] = 0; fu[9] = 0; for (let i = 0; i < n(6); i++) { fu[8] = Math.max(0, 1 - i / n(4)); step(); } }
    fu[8] = 0; fu[11] = 0;
    mark('landing'); pl.onGround = false; pl.vy = -9; for (let i = 0; i < n(10); i++) step(); pl.onGround = true; pl.vy = 0; pl.landed = 9; step(); pl.landed = 0; for (let i = 0; i < n(25); i++) step();
    mark('run then crouch'); pl.speed = 5.5; for (let i = 0; i < n(20); i++) step(); pl.speed = 0; cast(4, '', AIMS[0], { hold: 20 });
    mark('flight'); pl.flying = true; pl.onGround = false; for (let i = 0; i < n(20); i++) { pl.flyBlend = Math.min(1, i / n(10)); pl.speed = pl.airSpeed = 20; step(); }
    pl.flying = false; pl.onGround = true; pl.speed = pl.airSpeed = 0; for (let i = 0; i < n(15); i++) { pl.flyBlend = Math.max(0, 1 - i / n(8)); step(); }
  }
  mark('sword I');
  fu[11] = 1; for (let i = 0; i < n(12); i++) { fu[8] = Math.min(1, i / n(6)); fu[10] = 0; step(); }
  for (const kind of [1, 2]) { fu[10] = kind; for (let i = 0; i < n(18); i++) { fu[9] = i / n(18); step(); } }
  fu[10] = 0; fu[9] = 0; for (let i = 0; i < n(12); i++) { fu[8] = Math.max(0, 1 - i / n(6)); step(); }
}
script(30, true); script(60, false);
const a = new Float32Array(f32), b = new Float64Array(f64);
if (process.argv.includes('--record')) {
  const head = Buffer.alloc(8); head.writeUInt32LE(a.length, 0); head.writeUInt32LE(b.length, 4);
  writeFileSync(FIXTURE, gzipSync(Buffer.concat([head, Buffer.from(a.buffer), Buffer.from(b.buffer)]), { level: 9 }));
  console.log('pose-identity: recorded ' + a.length + ' float32 and ' + b.length + ' float64 values, ' + (f64.length / 16) + ' frames');
} else {
  const buf = gunzipSync(readFileSync(FIXTURE)), na = buf.readUInt32LE(0), nb = buf.readUInt32LE(4);
  assert.equal(a.length, na, 'the script records ' + a.length + ' float32 values, the fixture ' + na);
  assert.equal(b.length, nb, 'the script records ' + b.length + ' float64 values, the fixture ' + nb);
  const A = new Float32Array(buf.buffer.slice(buf.byteOffset + 8, buf.byteOffset + 8 + 4 * na)), B = new Float64Array(buf.buffer.slice(buf.byteOffset + 8 + 4 * na, buf.byteOffset + 8 + 4 * na + 8 * nb));
  let most = 0, at = -1; for (let i = 0; i < na; i++) { const d = Math.abs(a[i] - A[i]); if (!(d <= most)) { most = d; at = i; } }
  let mostB = 0; for (let i = 0; i < nb; i++) { const d = Math.abs(b[i] - B[i]); if (!(d <= mostB)) mostB = d; }
  const where = at < 0 ? '' : ' (' + (marks.filter(x => +x.split('@')[1] <= at).pop() || '') + ')';
  // (each part of the script that differs, and by how much: what a change moved)
  const ends = marks.map(x => +x.split('@')[1]).concat([na]), seg = [];
  for (let k = 0; k < marks.length; k++) { let d = 0; for (let i = ends[k]; i < ends[k + 1]; i++) d = Math.max(d, Math.abs(a[i] - A[i])); if (d >= 1e-9) seg.push(marks[k].split(' @')[0] + ' ' + d.toExponential(1)); }
  if (seg.length) console.log('differs in: ' + seg.join('; '));
  console.log('pose-identity: ' + (f64.length / 16) + ' frames; joints and hands differ at most ' + most + where + ', the cast arms ' + mostB);
  assert.ok(most < 1e-9 && mostB < 1e-9, 'the pose differs by ' + Math.max(most, mostB) + where);
  console.log('pose-identity: all passed');
}
