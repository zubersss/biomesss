// Folds in the hand mesh: how many edges of the hand's triangles fold sharper than 100 degrees between their two faces in
// a hand shape that did not at rest (the spikes and pinches of a curled low-poly finger). Real TravellerMotion palette,
// LOD0, both hands. node tools/tests/creases.mjs [pack]   (exports count(shape) for traveller.test.mjs)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, PALETTE_OFFSET } from '../../src/game/traveller.js';
import { SHAPES, SHAPE_NAMES } from '../../src/game/hands.js';

const name = process.argv[2] && process.argv[2].endsWith('.gz') ? process.argv[2] : 'traveller-v3.bin.gz';
const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/' + name, import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const L = meta.lod[0], N = L.vertices;
const P = new Float32Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4);
for (let i = 0; i < N; i++) {
  const at = 4096 + L.v + 32 * i;
  for (let l = 0; l < 3; l++) P[3 * i + l] = bin.readFloatLE(at + 4 * l);
  for (let k = 0; k < 4; k++) { J[4 * i + k] = bin[at + 24 + k]; W[4 * i + k] = bin[at + 28 + k] / 255; }
}
// welded positions, and the hand's triangles (any corner on a hand or a digit)
const key = new Map(), weld = new Uint32Array(N);
for (let i = 0; i < N; i++) { const k = [0, 1, 2].map(l => Math.round(P[3 * i + l] * 1e4)).join(); if (!key.has(k)) key.set(k, i); weld[i] = key.get(k); }
const onHand = i => { for (let k = 0; k < 4; k++) { const j = J[4 * i + k]; if (W[4 * i + k] > .05 && (j === 15 || j === 23 || j >= 24)) return true; } return false; };
const tris = [];
for (let t = 0; t < L.indices; t += 3) {
  const v = [0, 1, 2].map(k => bin.readUInt16LE(4096 + L.i + 2 * (t + k)));
  if (v.some(onHand)) tris.push(v);
}
const edges = new Map();
tris.forEach((v, n) => { for (let k = 0; k < 3; k++) { const a = weld[v[k]], b = weld[v[(k + 1) % 3]]; const e = a < b ? a + ',' + b : b + ',' + a; if (!edges.has(e)) edges.set(e, []); edges.get(e).push(n); } });
const pairs = [...edges.values()].filter(l => l.length === 2);
function normals(V) {
  return tris.map(v => {
    const [a, b, c] = v.map(i => [V[3 * i], V[3 * i + 1], V[3 * i + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  });
}
const folded = ns => new Set(pairs.map((p, i) => [p, i]).filter(([[a, b]]) => Math.acos(Math.max(-1, Math.min(1, ns[a][0] * ns[b][0] + ns[a][1] * ns[b][1] + ns[a][2] * ns[b][2]))) > 100 * Math.PI / 180).map(([, i]) => i));
const atRest = folded(normals(P));
export function count(shape) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const k = SHAPE_NAMES.indexOf(shape), H = m.hands;
  H.set = function (s) { this.want[s].set(SHAPES[k]); }; H.mix = () => {};
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  for (let i = 0; i < 30; i++) m.step(1 / 30, pl, fu, { castKind: -1, castTap: -1 }, { yaw: 0, pitch: 0 }, u);
  const V = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) {
    const w = W[4 * i + q]; if (!w) continue;
    const o = PALETTE_OFFSET + 16 * J[4 * i + q], x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    for (let l = 0; l < 3; l++) V[3 * i + l] += w * (u[o + l] * x + u[o + 4 + l] * y + u[o + 8 + l] * z + u[o + 12 + l]);
  }
  let n = 0; for (const i of folded(normals(V))) if (!atRest.has(i)) n++;
  return n;
}
if (import.meta.url === 'file://' + process.argv[1]) console.log(SHAPE_NAMES.map(s => s + ' ' + count(s)).join(', '));
export function where(shape) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const k = SHAPE_NAMES.indexOf(shape), H = m.hands;
  H.set = function (s) { this.want[s].set(SHAPES[k]); }; H.mix = () => {};
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  for (let i = 0; i < 30; i++) m.step(1 / 30, pl, fu, { castKind: -1, castTap: -1 }, { yaw: 0, pitch: 0 }, u);
  const V = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let q = 0; q < 4; q++) {
    const w = W[4 * i + q]; if (!w) continue;
    const o = PALETTE_OFFSET + 16 * J[4 * i + q], x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    for (let l = 0; l < 3; l++) V[3 * i + l] += w * (u[o + l] * x + u[o + 4 + l] * y + u[o + 8 + l] * z + u[o + 12 + l]);
  }
  const by = {};
  for (const i of folded(normals(V))) if (!atRest.has(i)) { const t = tris[pairs[i][0]][0]; let best = 0, bj = 0; for (let q = 0; q < 4; q++) if (W[4 * t + q] > best) { best = W[4 * t + q]; bj = J[4 * t + q]; } const n = meta.names[bj]; by[n] = (by[n] || 0) + 1; }
  return by;
}
