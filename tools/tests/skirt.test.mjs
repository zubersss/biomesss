// The robe's skirt in a crouch (lead's skirt-drape item): with the knees spread, the skirt below the hips drapes between
// them (the vertex shader blends a thigh's or a shin's share toward the two legs' mean by the drape the CPU sends in
// u[36]; gpu/wgsl/traveller.js, the same sum is done here on the real pack and palette). Checks, LOD0:
// - Gravity's hold and its release (0.15 s and 0.5 s on): the skirt's widest point at most 1.25x its standing width,
//   and no skirt edge stretched past 2x (against the longer of the mesh as made and standing: the idle stance
//   squeezes the cloth between the legs, so standing alone would read every edge there as stretched);
// - every other power's hold: the drape never stretches the skirt more than it was without it (a step's legs apart
//   fore and aft, Fire's, stretch the cloth between them as they always did: printed with --table);
// - walking and running: no drape at all (the skirt follows the legs as it always did).
// node tools/tests/skirt.test.mjs [--table]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { TravellerMotion, TRAVELLER_FLOATS, PALETTE_OFFSET } from '../../src/game/traveller.js';

const bin = gunzipSync(readFileSync(new URL('../../site/assets/hero/traveller-v3.bin.gz', import.meta.url)));
const meta = JSON.parse(bin.toString('utf8', 4, 4 + bin.readUInt32LE(0)));
const L = meta.lod[0], N = L.vertices, P = new Float32Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4);
for (let i = 0; i < N; i++) {
  const at = 4096 + L.v + 32 * i;
  for (let l = 0; l < 3; l++) P[3 * i + l] = bin.readFloatLE(at + 4 * l);
  for (let k = 0; k < 4; k++) { J[4 * i + k] = bin[at + 24 + k]; W[4 * i + k] = bin[at + 28 + k] / 255; }
}
const I = []; for (let t = 0; t < L.indices; t++) I.push(bin.readUInt16LE(4096 + L.i + 2 * t));
const LEGS = [1, 2, 5, 6];
// the skirt: below the hips and above the ground, a third or more on the legs
const skirt = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  let leg = 0; for (let k = 0; k < 4; k++) if (LEGS.includes(J[4 * i + k])) leg += W[4 * i + k];
  skirt[i] = leg > .3 && P[3 * i + 1] > .08 && P[3 * i + 1] < 1.0 ? 1 : 0;
}
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// the vertex shader's skin, drape and all
function skin(u) {
  const V = new Float32Array(N * 3), M = j => u.subarray(PALETTE_OFFSET + 16 * j, PALETTE_OFFSET + 16 * j + 16);
  const mean = (a, b) => { const A = M(a), B = M(b), o = new Float32Array(16); for (let l = 0; l < 16; l++) o[l] = (A[l] + B[l]) * .5; return o; };
  const thighs = mean(1, 5), shins = mean(2, 6), m = new Float32Array(16);
  for (let i = 0; i < N; i++) {
    const x0 = P[3 * i], y0 = P[3 * i + 1], z0 = P[3 * i + 2];
    const drape = u[36] * (1 - smooth(.80, 1.02, y0)) * Math.max(.8, 1 - smooth(.02, .35, Math.abs(x0 + .012)));
    const ws = W[4 * i] + W[4 * i + 1] + W[4 * i + 2] + W[4 * i + 3];
    let x = 0, y = 0, z = 0;
    for (let q = 0; q < 4; q++) {
      const w = W[4 * i + q] / ws; if (!w) continue;
      const j = J[4 * i + q]; m.set(M(j));
      if (drape > .001 && LEGS.includes(j)) { const t = j === 1 || j === 5 ? thighs : shins; for (let l = 0; l < 16; l++) m[l] += (t[l] - m[l]) * drape; }
      x += w * (m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]); y += w * (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]); z += w * (m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14]);
    }
    V[3 * i] = x; V[3 * i + 1] = y; V[3 * i + 2] = z;
  }
  return V;
}
function run(kind, after, speed = 0) {
  const m = new TravellerMotion(meta, bin.buffer, bin.byteOffset + 4096);
  const pl = { x: 0, y: 0, z: 0, yaw: 0, speed, onGround: true, flying: false, flyBlend: 0, vy: 0 }, u = new Float32Array(TRAVELLER_FLOATS), fu = new Float32Array(24);
  const w = { castKind: -1, castTap: -1, castCharge: 0, castLetGo: -1, castAim: new Float64Array([0, 0, -12]) };
  let most = 0; const step = () => { m.step(1 / 30, pl, fu, w, { yaw: 0, pitch: 0 }, u); most = Math.max(most, u[36]); };
  for (let i = 0; i < 10; i++) step();
  if (kind >= 0) {
    w.castKind = kind; w.castCharge = .8; for (let i = 0; i < 30; i++) step();
    if (after !== undefined) { w.castKind = -1; w.castLetGo = kind; step(); w.castLetGo = -1; for (let i = 1; i < Math.round(after * 30); i++) step(); }
  } else for (let i = 0; i < 60; i++) step();
  return { u, most };
}
const width = V => { let x = 0; for (let i = 0; i < N; i++) if (skirt[i]) x = Math.max(x, Math.abs(V[3 * i])); return 2 * x; };
const len = (X, a, b) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
function stretch(V, S) {
  let worst = 0, over = 0;
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]]; if (!v.every(i => skirt[i])) continue;
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3], ref = Math.max(len(S, a, b), len(P, a, b)); if (ref < .004) continue;
      const r = len(V, a, b) / ref; worst = Math.max(worst, r); if (r > 2) over++;
    }
  }
  return { worst, over };
}
const S = skin(run(-1).u), standing = width(S), rows = [];
for (const [name, kind, after] of [['Gravity held', 3], ['Gravity let go, 0.15 s', 3, .15], ['Gravity let go, 0.5 s', 3, .5]]) {
  const r = run(kind, after), V = skin(r.u), wd = width(V) / standing, st = stretch(V, S);
  rows.push(`${name.padEnd(24)} drape ${r.u[36].toFixed(2)}  widest ${wd.toFixed(3)}x standing  most stretched edge ${st.worst.toFixed(2)}x`);
  assert.ok(wd <= 1.25, name + ': the skirt is ' + wd.toFixed(3) + 'x as wide as standing');
  assert.ok(st.over === 0, name + ': ' + st.over + ' skirt edges stretched past 2x (most ' + st.worst.toFixed(2) + 'x)');
}
for (const kind of [0, 1, 2, 4, 5, 6, 7, 8, 9]) {
  const r = run(kind), st = stretch(skin(r.u), S), d = r.u[36]; r.u[36] = 0; const was = stretch(skin(r.u), S);
  rows.push(`power ${kind} held`.padEnd(24) + ` drape ${d.toFixed(2)}  most stretched edge ${st.worst.toFixed(2)}x (${st.over} past 2x; without the drape ${was.worst.toFixed(2)}x, ${was.over})`);
  assert.ok(st.worst <= was.worst + .02 && st.over <= was.over, 'power ' + kind + ' held: the drape stretches the skirt more (' + st.worst.toFixed(2) + 'x vs ' + was.worst.toFixed(2) + 'x)');
}
for (const speed of [1.5, 4, 7]) { const r = run(-1, undefined, speed); assert.ok(r.most < .01, 'moving at ' + speed + ' m/s the skirt drapes ' + r.most.toFixed(3)); }
if (process.argv.includes('--table')) console.log(rows.join('\n'));
console.log('skirt: all passed (standing width ' + standing.toFixed(3) + ' m; walking and running never drape)');
