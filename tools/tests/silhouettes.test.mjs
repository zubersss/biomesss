// Can the powers be told apart from where the player sees them? Each power's own cast is posed by the real
// TravellerMotion (game/gestures.js), skinned on the CPU with the pack's own weights (the near mesh), seen through the
// game's camera at play distance (behind, over the shoulder, 4.5 m, pitch 0.22, as camera.js places it) and filled
// as a figure-only mask; then every pair of powers is compared by intersection over union, at the anticipation (held,
// charged) and at the release. A pair above LIMIT at the release is too alike.
// Run: node tools/tests/silhouettes.test.mjs [--sheet out.png]   (a contact sheet of the masks, one row per key frame)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, deflateSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, PALETTE_OFFSET } from '../../src/game/traveller.js';

export const LIMIT = .85;
const NAMES = ['Wind', 'Fire', 'Water', 'Gravity', 'Ice', 'Storm', 'Mist', 'Bloom', 'Time', 'Space'];
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const L = meta.lod[1], N = L.vertices;
const P = new Float32Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4), I = new Uint16Array(L.indices);
for (let i = 0; i < N; i++) {
  const at = 4096 + L.v + 32 * i;
  for (let l = 0; l < 3; l++) P[3 * i + l] = bin.readFloatLE(at + 4 * l);
  for (let k = 0; k < 4; k++) { J[4 * i + k] = bin[at + 24 + k]; W[4 * i + k] = bin[at + 28 + k] / 255; }
}
for (let i = 0; i < L.indices; i++) I[i] = bin.readUInt16LE(4096 + L.i + 2 * i);

// The game camera at play distance: behind the player (camera yaw = player yaw), the point looked at 0.55 m to the
// right of the player and 1.72 m up, the eye `dist` back along a view pitched down by `pitch`.
const SIZE = 128, dist = 4.5, pitch = .22, fov = 1.0;
function mask(u, yaw = 0) {
  const out = new Uint8Array(SIZE * SIZE);
  // the camera orbited by `yaw` round the player (0: straight behind), as camera.js places it for that yaw
  const sp = Math.sin(pitch), cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const f = [sy * cp, -sp, -cy * cp], r = [cy, 0, sy], up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  if (up[1] < 0) { up[0] = -up[0]; up[1] = -up[1]; up[2] = -up[2]; }
  const t = [.55 * cy, 1.72, .55 * sy], eye = [t[0] - f[0] * dist, t[1] - f[1] * dist, t[2] - f[2] * dist];
  const k = 1 / Math.tan(fov / 2), V = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    let x = 0, y = 0, z = 0;
    for (let q = 0; q < 4; q++) {
      const w = W[4 * i + q]; if (!w) continue;
      const o = PALETTE_OFFSET + 16 * J[4 * i + q], px = P[3 * i], py = P[3 * i + 1], pz = P[3 * i + 2];
      x += w * (u[o] * px + u[o + 4] * py + u[o + 8] * pz + u[o + 12]);
      y += w * (u[o + 1] * px + u[o + 5] * py + u[o + 9] * pz + u[o + 13]);
      z += w * (u[o + 2] * px + u[o + 6] * py + u[o + 10] * pz + u[o + 14]);
    }
    const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
    const depth = dx * f[0] + dy * f[1] + dz * f[2];
    // the figure fills the middle of the picture: a square window round where the player stands
    V[2 * i] = (dx * r[0] + dy * r[1] + dz * r[2]) / depth * k * SIZE * 1.05 + SIZE * .5 + SIZE * .33;
    V[2 * i + 1] = SIZE * .38 - (dx * up[0] + dy * up[1] + dz * up[2]) / depth * k * SIZE * 1.05;
  }
  for (let n = 0; n < I.length; n += 3) {
    const a = I[n], b = I[n + 1], c = I[n + 2];
    const ax = V[2 * a], ay = V[2 * a + 1], bx = V[2 * b], by = V[2 * b + 1], cx = V[2 * c], cy = V[2 * c + 1];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(SIZE - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5;
      const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
      if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) out[y * SIZE + x] = 1;
    }
  }
  return out;
}
// Pose one power: held and charged for `hold` s (anticipation), then let go and followed for `after` s (release).
function pose(kind, after) {
  if (kind < 0) kind = 99;
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  // aimed where the player looks: ahead along the ground, a little right of the body like the camera's aim
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castAim: new Float64Array([.55, 0, -14]) };
  const go = n => { for (let i = 0; i < n; i++) m.step(1 / 30, pl, fu, w, { yaw: 0, pitch }, u); };
  go(20);
  for (let i = 0; i < 27; i++) { w.castKind = kind; w.castCharge = Math.min(1, i / 30); go(1); }
  if (after >= 0) { w.castKind = -1; w.castLetGo = kind; go(1); w.castLetGo = -1; go(Math.round(after * 30)); }
  return { ms: ANGLES.map(a => mask(u, a)), head: m.joints[17 * 3 + 1] };
}
export const ANGLES = [0, -Math.PI / 6, Math.PI / 6], ANGLE_NAMES = ['behind', '30 deg left', '30 deg right'];
function iou(a, b) { let i = 0, o = 0; for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; o += a[k] | b[k]; } return o ? i / o : 1; }
export function table(after, a) {
  const ps = NAMES.map((_, k) => pose(k, after));
  const ms = ps.map(p => p.ms[a]);
  const t = NAMES.map((_, x) => NAMES.map((_, y) => iou(ms[x], ms[y])));
  return { ms, t, heads: ps.map(p => p.head) };
}
function print(label, t) {
  console.log(label + '\n' + '         ' + NAMES.map(n => n.slice(0, 6).padStart(7)).join(''));
  t.forEach((row, a) => console.log(NAMES[a].padEnd(9) + row.map((v, b) => (b === a ? '   -   ' : v.toFixed(2).padStart(7))).join('')));
}
function png(file, rows) {
  const w = SIZE * NAMES.length, h = SIZE * rows.length, raw = Buffer.alloc((w + 1) * h);
  rows.forEach((ms, r) => ms.forEach((m, c) => { for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) raw[(r * SIZE + y) * (w + 1) + 1 + c * SIZE + x] = m[y * SIZE + x] ? 235 : (x === 0 || y === 0 ? 90 : 30); }));
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); let c = ~0; for (const x of b.subarray(4, 8 + data.length)) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xEDB88320 & -(c & 1)); } b.writeUInt32BE(~c >>> 0, 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const worstOf = t => { let v = 0, pair = ''; t.forEach((row, a) => row.forEach((x, b) => { if (b > a && x > v) { v = x; pair = NAMES[a] + '/' + NAMES[b]; } })); return { v, pair }; };
const verbose = process.argv.includes('--tables'), sheet = process.argv.indexOf('--sheet'), rows = [];
let worstAll = 0;
for (let a = 0; a < ANGLES.length; a++) {
  for (const [label, after] of [['hold', -1], ['release', .15]]) {
    const { ms, t } = table(after, a), w = worstOf(t);
    if (verbose) print(label + ', ' + ANGLE_NAMES[a] + ', IoU', t);
    console.log(('most alike, ' + label + ', ' + ANGLE_NAMES[a] + ':').padEnd(36) + w.pair + ' ' + w.v.toFixed(3));
    worstAll = Math.max(worstAll, w.v);
    if (a === 0) rows.push(ms);
  }
}
if (sheet > 0) png(process.argv[sheet + 1], rows);
// (review 5) each power's own release shows: its silhouette 0.15 s after the release unlike its own hold, from every
// angle (a release that only moved the hands within the hold's outline read as nothing happening)
const SELF = .85, selfWorst = NAMES.map(() => 0);
for (let a = 0; a < ANGLES.length; a++) {
  const h = table(-1, a).ms, r = table(.15, a).ms;
  NAMES.forEach((_, k) => { selfWorst[k] = Math.max(selfWorst[k], iou(h[k], r[k])); });
}
console.log('hold vs release, most alike over the angles: ' + NAMES.map((n, k) => n + ' ' + selfWorst[k].toFixed(2)).join(', '));
if (!process.argv.includes('--measure')) NAMES.forEach((n, k) => assert.ok(selfWorst[k] <= SELF, n + "'s release looks like its hold: IoU " + selfWorst[k].toFixed(3)));
// height reads from behind even when the arms do not: Gravity's release takes the head down 30 cm or more, Bloom's
// rises onto the toes
const still = pose(-1, -1).head, rel = table(.15, 0).heads;
console.log('head at the release, from standing: Gravity ' + ((rel[3] - still) * 100).toFixed(1) + ' cm, Bloom ' + ((rel[7] - still) * 100).toFixed(1) + ' cm');
assert.ok(still - rel[3] >= .30, 'Gravity sinks ' + (still - rel[3]).toFixed(3) + ' m');
assert.ok(rel[7] - still >= .05, 'Bloom rises ' + (rel[7] - still).toFixed(3) + ' m');
assert.ok(worstAll < LIMIT, 'two powers look alike from play distance: ' + worstAll.toFixed(3));
console.log('silhouettes: all passed (worst ' + worstAll.toFixed(3) + ', limit ' + LIMIT + ')');
