// Wrists a wrist can do (the full review's blocker 1 and minor 8): every power, aimed ahead, left and right, tapped and
// held, at 24, 30 and 36 frames a second: at 0.25 s the casting wrist is within 0.15 m of where the cast asks it
// (once the arm is given to the cast), and on every frame no wrist bends further than 90 degrees from its forearm.
// node tools/tests/wrists.test.mjs [--table]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, ROLL_TURN } from '../../src/game/traveller.js';
import { ABILITIES } from '../../src/game/powers.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const AIMS = { ahead: [2, 0, -12], left: [-10, 0, -2], right: [10, 0, -2] };
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1)))) * 180 / Math.PI;
// the bend of a wrist: the forearm (elbow to wrist) against the hand (wrist to the middle finger's knuckle)
function bend(j, side) {
  const e = (side ? 22 : 14) * 3, w = (side ? 23 : 15) * 3, m = (side ? 38 : 28) * 3;
  return ang([j[w] - j[e], j[w + 1] - j[e + 1], j[w + 2] - j[e + 2]], [j[m] - j[w], j[m + 1] - j[w + 1], j[m + 2] - j[w + 2]]);
}
let worstBend = 0, worstOff = 0, whereBend = '', whereOff = '', shareStep = 0;
// (review 5: the bend split on the hand's own axes: flexion / extension (toward the palm / its back) and deviation
// in the palm's plane, radial (toward the thumb) or ulnar; a wrist goes about 75, 25 and 40 degrees)
const TH = [meta.names.indexOf('LeftHandThumb1'), meta.names.indexOf('RightHandThumb1')];
const worst = { flex: 0, ext: 0, radial: 0, ulnar: 0 }, wherePart = { flex: '', ext: '', radial: '', ulnar: '' };
function parts(m, s, label) {
  const j = m.joints, e = (s ? 22 : 14) * 3, w = (s ? 23 : 15) * 3, mi = (s ? 38 : 28) * 3, t = 3 * TH[s], N = m.palmN;
  const F = [j[w] - j[e], j[w + 1] - j[e + 1], j[w + 2] - j[e + 2]], A = [j[mi] - j[w], j[mi + 1] - j[w + 1], j[mi + 2] - j[w + 2]];
  const la = Math.hypot(...A); A[0] /= la; A[1] /= la; A[2] /= la;
  let n = [N[3 * s], N[3 * s + 1], N[3 * s + 2]]; const d = n[0] * A[0] + n[1] * A[1] + n[2] * A[2]; n = [n[0] - A[0] * d, n[1] - A[1] * d, n[2] - A[2] * d]; const ln = Math.hypot(...n); n = n.map(x => x / ln);
  let L = [A[1] * n[2] - A[2] * n[1], A[2] * n[0] - A[0] * n[2], A[0] * n[1] - A[1] * n[0]];
  const T = [j[t] - j[w], j[t + 1] - j[w + 1], j[t + 2] - j[w + 2]]; if (T[0] * L[0] + T[1] * L[1] + T[2] * L[2] < 0) L = L.map(x => -x);   // (toward the thumb)
  const a = F[0] * A[0] + F[1] * A[1] + F[2] * A[2], b = F[0] * n[0] + F[1] * n[1] + F[2] * n[2], c = F[0] * L[0] + F[1] * L[1] + F[2] * L[2];
  // (flexion in the hand's own plane of flexion, then the deviation out of it, as a two-axis wrist turns)
  const flex = Math.atan2(-b, a) * 180 / Math.PI, dev = Math.asin(Math.max(-1, Math.min(1, -c / Math.hypot(a, b, c)))) * 180 / Math.PI;   // (+: toward the palm; +: toward the thumb)
  const put = (k, v) => { if (v > worst[k]) { worst[k] = v; wherePart[k] = label + ', ' + (s ? 'right' : 'left'); } };
  put('flex', flex); put('ext', -flex); put('radial', dev); put('ulnar', -dev);
}
const rows = [];
for (const fps of [24, 30, 36]) for (const [aimName, aim] of Object.entries(AIMS)) for (let kind = 0; kind < 10; kind++) for (const tap of [true, false]) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castAim: new Float64Array(aim) };
  const dt = 1 / fps, step = () => m.step(dt, pl, fu, w, { yaw: 0, pitch: 0 }, u);
  for (let i = 0; i < 10; i++) step();
  const label = `${kind} ${aimName} ${tap ? 'tap' : 'hold'} ${fps} fps`;
  let t = 0, checked = false;
  if (tap) { w.castLetGo = kind; w.castLetGoTap = true; w.castTap = kind; step(); w.castLetGo = -1; w.castTap = -1; t = dt; }
  else { w.castKind = kind; w.castCharge = .8; }
  for (; t < 1.2; t += dt) {
    step();
    for (const s of [0, 1]) { parts(m, s, label); const b = bend(m.joints, s); if (b > 90 && process.argv.includes('--table')) rows.push(label + ' ' + t.toFixed(2) + ' ' + (s ? 'R' : 'L') + ' ' + b.toFixed(0)); if (b > worstBend) { worstBend = b; whereBend = label + ' at ' + t.toFixed(2) + ' s, ' + (s ? 'right' : 'left'); } }
    if (!checked && t >= .25 - 1e-6) {
      checked = true;
      const c = m.cast, A = c.arm[c.lead], j = m.joints, h = (c.lead ? 23 : 15) * 3;
      const off = Math.hypot(j[h] - A.p[0], j[h + 1] - A.p[1], j[h + 2] - A.p[2]); if (process.argv.includes('--offs') && off > .15) console.log('OFF', label, off.toFixed(2), 'w', A.w.toFixed(2)); if (off > worstOff) { worstOff = off; whereOff = label + ' (weight ' + A.w.toFixed(2) + ')'; }
    }
  }
  if (!tap) { w.castKind = -1; w.castLetGo = kind; step(); w.castLetGo = -1; for (let i = 0; i < 30; i++) { step(); for (const s of [0, 1]) { parts(m, s, label + ' let go'); const b = bend(m.joints, s); if (b > worstBend) { worstBend = b; whereBend = label + ' let go, ' + (s ? 'right' : 'left'); } } } }
}
// (minor 8) every ability too, held, sent where it is sent and let go, at 30 fps: the fireball's tray and its
// follow-through, the gravity throw's off hand
for (let kind = 0; kind < 10; kind++) for (const ab of ABILITIES[kind].map(a => a.key)) for (const [aimName, aim] of Object.entries(AIMS)) {
  if (!ab) continue;
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castAim: new Float64Array(aim) }, label = `${kind} ${ab} ${aimName}`;
  const step = () => { const s0 = m.shareN[0], s1 = m.shareN[1]; m.step(1 / 30, pl, fu, w, { yaw: 0, pitch: 0 }, u);
    // (review 3: the forearm's share of the roll changes no more than ROLL_TURN / 2 rad/s, every cast and aim)
    shareStep = Math.max(shareStep, Math.abs(m.shareN[0] - s0), Math.abs(m.shareN[1] - s1));
    for (const s of [0, 1]) { parts(m, s, label); const b = bend(m.joints, s); if (b > worstBend) { worstBend = b; whereBend = label + ', ' + (s ? 'right' : 'left'); } } };
  for (let i = 0; i < 10; i++) step();
  w.castKind = kind; w.castAbility = ab; w.castCharge = .8; for (let i = 0; i < 30; i++) step();
  if (ABILITIES[kind].find(a => a.key === ab).on === 'send') { w.castSent = true; w.castDir = new Float64Array([0, -1, .7]); for (let i = 0; i < 8; i++) step(); }
  w.castKind = -1; w.castSent = false; w.castLetGo = kind; w.castLetGoAbility = ab; step(); w.castLetGo = -1; for (let i = 0; i < 30; i++) step();
}
console.log('the wrist on its own axes: ' + Object.keys(worst).map(k => k + ' ' + worst[k].toFixed(0) + ' (' + wherePart[k] + ')').join('; '));
const MOST = { flex: 76, ext: 76, radial: 26, ulnar: 41 };
if (!process.argv.includes('--measure')) for (const k in MOST) assert.ok(worst[k] <= MOST[k], 'a wrist ' + k + ' ' + worst[k].toFixed(0) + ' degrees (' + wherePart[k] + ')');
console.log('the forearm\'s share of the roll: ' + (shareStep * 180 / Math.PI).toFixed(2) + ' degrees a frame at most (cap ' + (ROLL_TURN * .5 / 30 * 180 / Math.PI).toFixed(2) + ')');
assert.ok(shareStep <= ROLL_TURN * .5 / 30 + 1e-9, 'the forearm share jumped ' + shareStep);
if (rows.length) { const by = {}; for (const r of rows) { const f = r.split(' '); const k = f.slice(0, 5).join(' ') + ' ' + f[6]; by[k] = Math.max(by[k] || 0, +f.at(-1)); } console.log(Object.entries(by).map(([k, v]) => k + ' ' + v).join('\n')); }
console.log('wrists: bent at most ' + worstBend.toFixed(0) + ' degrees (' + whereBend + '); the casting wrist at 0.25 s at most ' + (worstOff * 100).toFixed(1) + ' cm from its wish (' + whereOff + ')');
assert.ok(worstOff <= .15, 'a wrist ' + worstOff.toFixed(3) + ' m from its wish at 0.25 s (' + whereOff + ')');
assert.ok(worstBend <= 90, 'a wrist bent ' + worstBend.toFixed(0) + ' degrees (' + whereBend + ')');
console.log('wrists: all passed');
