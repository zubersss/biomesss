// The skin between the fingers (review 13): this mesh's fingers are fused along their length, so a finger curled
// beside a straight one drags the skin they share. Held in POINT and in TWO (the storm's raised hand), no edge of a
// finger's skin is stretched past WEB_MOST times its length standing (3.6 and 5.9 before the fan of curls in hands.js).
// node tools/tests/hand-webs.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, PALETTE_OFFSET } from '../../src/game/traveller.js';
import { SHAPES, POINT, TWO, FIST } from '../../src/game/hands.js';

const WEB_MOST = { point: 2.2, two: 3.3, fist: 1.7 };
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v4.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const L = meta.lod[0], N = L.vertices;
const P = new Float32Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4), I = new Uint16Array(L.indices);
for (let i = 0; i < N; i++) { const at = 4096 + L.v + 32 * i; for (let l = 0; l < 3; l++) P[3 * i + l] = bin.readFloatLE(at + 4 * l); for (let k = 0; k < 4; k++) { J[4 * i + k] = bin[at + 24 + k]; W[4 * i + k] = bin[at + 28 + k] / 255; } }
for (let i = 0; i < L.indices; i++) I[i] = bin.readUInt16LE(4096 + L.i + 2 * i);
const fingerJ = new Set(meta.names.map((n, i) => /Thumb|Index|Middle|Ring|Pinky/.test(n) ? i : -1).filter(i => i >= 0));
const fingery = i => { let s = 0; for (let q = 0; q < 4; q++) if (fingerJ.has(J[4 * i + q])) s += W[4 * i + q]; return s > .3; };
function skin(u) {
  const V = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) { const w = W[4 * i + q]; if (!w) continue; const o = PALETTE_OFFSET + 16 * J[4 * i + q], x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    for (let l = 0; l < 3; l++) V[3 * i + l] += w * (u[o + l] * x + u[o + 4 + l] * y + u[o + 8 + l] * z + u[o + 12 + l]); }
  return V;
}
// the storm held (its raised hand in POINT), the shape swapped for the one looked at
function pose(kind) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096), pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 };
  const u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24), w = { castKind: kind, castTap: -1, castCharge: 1, castLetGo: -1, castAim: new Float64Array([2, 0, -12]) };
  for (let i = 0; i < 50; i++) m.step(1 / 30, pl, fu, w, { yaw: 0, pitch: 0 }, u);
  return u;
}
const rest = skin(pose(-1));
function stretch(u) {
  const V = skin(u); let most = 0;
  for (let n = 0; n < I.length; n += 3) for (let e = 0; e < 3; e++) {
    const a = I[n + e], b = I[n + (e + 1) % 3]; if (!fingery(a) && !fingery(b)) continue;
    const l0 = Math.hypot(rest[3 * a] - rest[3 * b], rest[3 * a + 1] - rest[3 * b + 1], rest[3 * a + 2] - rest[3 * b + 2]); if (l0 < 1e-4) continue;
    most = Math.max(most, Math.hypot(V[3 * a] - V[3 * b], V[3 * a + 1] - V[3 * b + 1], V[3 * a + 2] - V[3 * b + 2]) / l0);
  }
  return most;
}
const point = SHAPES[POINT].slice(), out = {};
for (const [name, shape] of [['point', POINT], ['two', TWO], ['fist', FIST]]) { SHAPES[POINT] = SHAPES[shape].slice(); out[name] = stretch(pose(5)); SHAPES[POINT] = point.slice(); }
console.log('finger skin stretched at most: ' + Object.entries(out).map(([k, v]) => k + ' ' + v.toFixed(2) + 'x').join(', '));
for (const k in out) assert.ok(out[k] <= WEB_MOST[k], k + ': the skin between the fingers stretched ' + out[k].toFixed(2) + ' times');
console.log('hand-webs: all passed');
